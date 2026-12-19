import assert from "node:assert/strict";
import http from "node:http";
import * as cheerio from "cheerio";
import {
  classifyEmail,
  decodeCloudflareEmail,
  extractCompanyMetadata,
  extractEmailsFromPage,
  extractJsonLd,
  extractPhonesFromPage,
  extractSocialsAndLinks,
  isValidBusinessEmail,
} from "../src/extractors/contacts.js";
import { classifyMxRecords, extractSaasFromTxt, identifyEmailProvider, parseDmarcPolicy } from "../src/extractors/dnsIntel.js";
import { detectTechStack } from "../src/extractors/techStack.js";
import { collectInputTargets } from "../src/main.js";
import { assertSafeHttpUrl, extractRootDomain, normalizeTarget } from "../src/utils/url.js";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log("Running Website Contact, Email & Tech Stack Enricher test suite...\n");

await test("URL normalization & ccTLD extraction", () => {
  assert.equal(extractRootDomain("www.shop.acme.co.uk"), "acme.co.uk");
  assert.equal(extractRootDomain("blog.stripe.com"), "stripe.com");
  const t1 = normalizeTarget("stripe.com");
  assert.equal(t1.url, "https://stripe.com/");
  assert.equal(t1.rootDomain, "stripe.com");
  const t2 = normalizeTarget({ url: "https://www.linear.app/about" });
  assert.equal(t2.rootDomain, "linear.app");
  const t3 = normalizeTarget("mailto:founder@acme.io");
  assert.equal(t3.rootDomain, "acme.io");
});

await test("SSRF protection blocks localhost & private IPs", () => {
  for (const bad of [
    "http://localhost:8080/",
    "http://127.0.0.1/admin",
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "http://192.168.1.1/",
    "http://172.16.0.1/",
    "http://[::1]/",
    "ftp://example.com/",
  ]) {
    assert.throws(() => assertSafeHttpUrl(bad), `Expected block for ${bad}`);
  }
});

await test("Cloudflare data-cfemail XOR decoding", () => {
  // Encode "sales@acme.io" with key 0x42
  const plain = "sales@acme.io";
  const key = 0x42;
  const hex =
    key.toString(16).padStart(2, "0") +
    Array.from(plain)
      .map((c) => (c.charCodeAt(0) ^ key).toString(16).padStart(2, "0"))
      .join("");
  assert.equal(decodeCloudflareEmail(hex), plain);
});

await test("Email extraction, de-obfuscation, junk filtering & B2B ranking", () => {
  // Encode "founder@acme.io" with key 0x2a
  const cfPlain = "founder@acme.io";
  const cfHex =
    "2a" +
    Array.from(cfPlain)
      .map((c) => (c.charCodeAt(0) ^ 0x2a).toString(16).padStart(2, "0"))
      .join("");

  const html = `<!doctype html><html><body>
    <a href="mailto:noreply@acme.io">No Reply</a>
    <a href="mailto:sales@acme.io?subject=Demo">Sales</a>
    <a href="/cdn-cgi/l/email-protection#${cfHex}">Protected</a>
    <p>Press: press [at] acme [dot] io</p>
    <div><span>Legal</span><a href="/legal">legal@acme.io</a><span>for compliance</span></div>
    <p>Ignore junk: hero@2x.png, test@example.com, fake@yourcompany.com, 0123456789abcdef01234567@acme.io, bad@sentry.io, react@18.2.0</p>
  </body></html>`;
  const $ = cheerio.load(html);
  const emails = extractEmailsFromPage($, html, [], "https://acme.io/contact", "acme.io");
  const list = emails.map((e) => e.email);

  assert.ok(list.includes("sales@acme.io"));
  assert.ok(list.includes("founder@acme.io"));
  assert.ok(list.includes("press@acme.io"));
  assert.ok(list.includes("legal@acme.io"));
  assert.ok(list.includes("noreply@acme.io"));
  assert.ok(!list.includes("hero@2x.png"));
  assert.ok(!list.includes("test@example.com"));
  assert.ok(!list.includes("fake@yourcompany.com"));
  assert.ok(!list.includes("bad@sentry.io"));
  assert.equal(isValidBusinessEmail("react@18.2.0"), false);
  assert.equal(isValidBusinessEmail("help@allbirds.comphone"), false);

  const sorted = [...emails].sort((a, b) => b.priority - a.priority);
  assert.equal(sorted[0].email, "sales@acme.io");
  assert.equal(classifyEmail("noreply@acme.io", "acme.io").category, "noreply");
  assert.equal(classifyEmail("jane.doe@acme.io", "acme.io").category, "personal");
});

await test("Phone extraction accepts real numbers & rejects dates/fake sequences", () => {
  const html = `<html><body>
    <a href="tel:+1-415-890-2345">Call us</a>
    <p>Updated 2026-12-18. Support: +44 20 7946 0958. Fake: 1234567890, 0000000000.</p>
  </body></html>`;
  const $ = cheerio.load(html);
  const phones = extractPhonesFromPage($, []);
  const norms = phones.map((p) => p.normalized);
  assert.ok(norms.includes("+14158902345"));
  assert.ok(norms.includes("+442079460958"));
  assert.equal(phones.length, 2);
});

await test("Socials, ATS & JSON-LD metadata extraction filters share intents", () => {
  const html = `<html lang="en"><head>
    <title>Acme Corp | Cloud Platform</title>
    <meta name="description" content="Enterprise B2B workflow automation.">
    <script type="application/ld+json">
      {"@type":"Organization","name":"Acme Corp","sameAs":["https://www.linkedin.com/company/acme-corp"],"address":{"addressLocality":"Austin","addressCountry":"US"}}
    </script>
  </head><body>
    <a href="https://twitter.com/intent/tweet?text=hi">Share</a>
    <a href="https://x.com/acmecorp">X</a>
    <a href="https://github.com/acmecorp">GitHub</a>
    <a href="https://boards.greenhouse.io/acmecorp">Careers</a>
    <a href="https://calendly.com/acmecorp/demo">Book Demo</a>
    <a href="/contact-us">Contact Us</a>
  </body></html>`;
  const $ = cheerio.load(html);
  const jld = extractJsonLd($);
  const meta = extractCompanyMetadata($, jld, "https://acme.io/");
  const { socials, atsDetected, specialPages } = extractSocialsAndLinks($, "https://acme.io/", jld);

  assert.equal(meta.companyName, "Acme Corp");
  assert.equal(meta.country, "US");
  assert.deepEqual(socials.linkedin, ["https://www.linkedin.com/company/acme-corp"]);
  assert.deepEqual(socials.twitter, ["https://x.com/acmecorp"]);
  assert.deepEqual(socials.github, ["https://github.com/acmecorp"]);
  assert.deepEqual(socials.booking, ["https://calendly.com/acmecorp/demo"]);
  assert.deepEqual(atsDetected, ["Greenhouse"]);
  assert.equal(specialPages.contactUrl, "https://acme.io/contact-us");
});

await test("Tech stack & DNS SaaS fingerprinting", () => {
  const pages = [
    {
      headers: { "cf-ray": "abc123-SJC", "x-vercel-id": "sfo1::123" },
      setCookies: [],
      html: `<script src="https://cdn.shopify.com/s/files/x.js"></script>
             <script src="https://js.hs-scripts.com/12345.js"></script>
             <script src="https://js.stripe.com/v3/"></script>
             <script src="https://us.i.posthog.com/static/array.js"></script>`,
    },
  ];
  const dnsSaas = extractSaasFromTxt([
    "v=spf1 include:_spf.google.com include:sendgrid.net ~all",
    "slack-domain-verification=xyz",
    "atlassian-domain-verification=abc",
  ]);
  const tech = detectTechStack(pages, dnsSaas);

  assert.equal(tech.ecommerce, "Shopify");
  assert.ok(tech.cdnHosting.includes("Cloudflare"));
  assert.ok(tech.cdnHosting.includes("Vercel"));
  assert.ok(tech.crmMarketing.includes("HubSpot"));
  assert.ok(tech.payments.includes("Stripe"));
  assert.ok(tech.analytics.includes("PostHog"));
  assert.ok(tech.technologies.includes("Slack"));
  assert.ok(tech.technologies.includes("Atlassian (Jira/Confluence)"));
});

await test("DNS MX email provider, RFC 7505 Null MX & DMARC policy parsing", () => {
  assert.equal(
    identifyEmailProvider([{ priority: 1, exchange: "aspmx.l.google.com" }]),
    "Google Workspace"
  );
  assert.equal(
    identifyEmailProvider([{ priority: 0, exchange: "acme-com.mail.protection.outlook.com" }]),
    "Microsoft 365"
  );
  assert.deepEqual(classifyMxRecords([{ priority: 0, exchange: "" }]), {
    hasNullMx: true,
    hasValidMx: false,
    mxRecords: [],
    emailProvider: null,
  });
  assert.deepEqual(classifyMxRecords([{ priority: 0, exchange: "." }]), {
    hasNullMx: true,
    hasValidMx: false,
    mxRecords: [],
    emailProvider: null,
  });
  const okMx = classifyMxRecords([{ priority: 10, exchange: "ASPMX.L.GOOGLE.COM." }]);
  assert.equal(okMx.hasNullMx, false);
  assert.equal(okMx.hasValidMx, true);
  assert.equal(okMx.emailProvider, "Google Workspace");
  assert.deepEqual(okMx.mxRecords, ["aspmx.l.google.com"]);
  assert.deepEqual(parseDmarcPolicy(["v=DMARC1; p=reject; rua=mailto:dmarc@acme.io"]), {
    hasDmarc: true,
    dmarcPolicy: "reject",
  });
});

await test("Input deduplication & MCP string-to-array coercion across domains + startUrls", () => {
  const targets = collectInputTargets({
    domains: ["stripe.com", "STRIPE.COM", "https://linear.app"],
    startUrls: [{ url: "https://linear.app" }, { url: "https://apify.com" }],
  });
  assert.equal(targets.length, 3);
  const coerced = collectInputTargets({ domains: "stripe.com, linear.app\napify.com" });
  assert.deepEqual(coerced, ["stripe.com", "linear.app", "apify.com"]);
});

await test("HTTP parser handles multi-page HTML cleanly", async () => {
  // Quick local HTTP test of cheerio + contact extraction logic (loopback blocked by SSRF guard by design)
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end("<html><body><a href='mailto:hi@testbrand.io'>Email</a></body></html>");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  try {
    const resp = await fetch(`http://127.0.0.1:${port}/`);
    const html = await resp.text();
    const $ = cheerio.load(html);
    const emails = extractEmailsFromPage($, html, [], "https://testbrand.io/", "testbrand.io");
    assert.equal(emails[0].email, "hi@testbrand.io");
  } finally {
    server.close();
  }
});

console.log(`\nAll ${passed} tests passed!`);
