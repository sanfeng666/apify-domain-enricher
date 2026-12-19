import dns from "node:dns/promises";

const MX_PROVIDERS = [
  { name: "Google Workspace", re: /aspmx\.l\.google\.com|googlemail\.com|smtp\.google\.com/i },
  { name: "Microsoft 365", re: /\.mail\.protection\.outlook\.com|olc\.protection\.outlook\.com/i },
  { name: "Proofpoint", re: /pphosted\.com|ppe-hosted\.com/i },
  { name: "Mimecast", re: /mimecast\.com/i },
  { name: "Barracuda", re: /barracudanetworks\.com/i },
  { name: "Zoho Mail", re: /mx\.zoho\.|mx\d?\.zohomail\./i },
  { name: "Proton Mail", re: /mail\.protonmail\.ch|mailsec\.protonmail\.ch/i },
  { name: "Fastmail", re: /messagingengine\.com/i },
  { name: "Cloudflare Email Routing", re: /mx\.cloudflare\.net/i },
  { name: "Amazon WorkMail / SES", re: /inbound-smtp\..*\.amazonaws\.com/i },
  { name: "iCloud Custom Domain", re: /mx\d+\.mail\.icloud\.com/i },
  { name: "Rackspace Email", re: /emailsrvr\.com/i },
  { name: "GoDaddy / Titan", re: /secureserver\.net|titan\.email/i },
  { name: "Namecheap PrivateEmail", re: /privateemail\.com|registrar-servers\.com/i },
  { name: "Yandex 360", re: /mx\.yandex\./i },
  { name: "Tencent Enterprise Mail", re: /mxbiz\d\.qq\.com/i },
  { name: "Alibaba Enterprise Mail", re: /mx\d\.qiye\.aliyun\.com|mxn\.mxhichina\.com/i },
  { name: "NetEase Enterprise Mail", re: /qiye163mx\d\.qiye\.163\.com/i },
  { name: "OVH Mail", re: /mail\.ovh\.net/i },
  { name: "IONOS / 1&1", re: /mx\d+\.ionos\.|mx\d+\.perfora\.net/i },
  { name: "Infomaniak", re: /mta-gw\.infomaniak\.ch/i },
];

// Public DNS TXT verification & SPF-include fingerprints (reveals paid B2B SaaS stack even behind WAF!)
const TXT_SAAS_SIGNATURES = [
  { name: "Google Workspace", category: "Productivity", re: /google-site-verification=|include:_spf\.google\.com/i },
  { name: "Microsoft 365", category: "Productivity", re: /MS=ms\d+|include:spf\.protection\.outlook\.com/i },
  { name: "Slack", category: "Collaboration", re: /slack-domain-verification=/i },
  { name: "Atlassian (Jira/Confluence)", category: "Collaboration", re: /atlassian-domain-verification=/i },
  { name: "Notion", category: "Collaboration", re: /notion-domain-verification=/i },
  { name: "Figma", category: "Design", re: /figma-domain-verification=/i },
  { name: "Miro", category: "Collaboration", re: /miro-verification=/i },
  { name: "Zoom", category: "Collaboration", re: /ZOOM_verify_/i },
  { name: "HubSpot", category: "CRM & Marketing", re: /hubspot-developer-verification=|include:_spf\.hubspotemail\.net|hubspot/i },
  { name: "Salesforce", category: "CRM & Marketing", re: /include:_spf\.salesforce\.com|pardot/i },
  { name: "Stripe", category: "Payments", re: /stripe-verification=/i },
  { name: "DocuSign", category: "Sales & Legal", re: /docusign=/i },
  { name: "OpenAI Enterprise", category: "AI", re: /openai-domain-verification=/i },
  { name: "Anthropic Enterprise", category: "AI", re: /anthropic-domain-verification=/i },
  { name: "Linear", category: "Engineering", re: /linear-domain-verification=/i },
  { name: "GitHub Enterprise", category: "Engineering", re: /_github-challenge|github-domain-verification/i },
  { name: "Zendesk", category: "Support", re: /include:mail\.zendesk\.com|zendeskverification=/i },
  { name: "Intercom", category: "Support", re: /intercom-domain-verification=|include:intercom/i },
  { name: "Freshdesk", category: "Support", re: /include:email\.freshdesk\.com/i },
  { name: "Mailchimp", category: "Email Marketing", re: /include:servers\.mcsv\.net/i },
  { name: "SendGrid", category: "Transactional Email", re: /include:sendgrid\.net/i },
  { name: "Mailgun", category: "Transactional Email", re: /include:mailgun\.org/i },
  { name: "Postmark", category: "Transactional Email", re: /include:spf\.mtasv\.net/i },
  { name: "Amazon SES", category: "Transactional Email", re: /include:amazonses\.com/i },
  { name: "Klaviyo", category: "Email Marketing", re: /klaviyo-site-verification=|include:klaviyomail\.com/i },
  { name: "Brevo (Sendinblue)", category: "Email Marketing", re: /brevo-code:|sendinblue-code:|include:spf\.sendinblue\.com/i },
  { name: "Customer.io", category: "Email Marketing", re: /include:customeriomail\.com/i },
  { name: "Resend", category: "Transactional Email", re: /resend/i },
  { name: "Apple Business", category: "Productivity", re: /apple-domain-verification=/i },
  { name: "Facebook / Meta Business", category: "Ads & Pixels", re: /facebook-domain-verification=/i },
  { name: "Adobe", category: "Creative & Enterprise", re: /adobe-idp-site-verification=/i },
  { name: "Canva Enterprise", category: "Design", re: /canva-site-verification=/i },
  { name: "1Password Business", category: "Security", re: /1password-site-verification=/i },
  { name: "Okta", category: "Security", re: /okta-verification=/i },
];

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("DNS timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function identifyEmailProvider(mxRecords) {
  if (!mxRecords || mxRecords.length === 0) return null;
  const sorted = [...mxRecords].sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
  for (const mx of sorted) {
    const host = String(mx.exchange || "").toLowerCase();
    for (const p of MX_PROVIDERS) {
      if (p.re.test(host)) return p.name;
    }
  }
  return "Custom / Self-hosted";
}

export function parseDmarcPolicy(txtRecords) {
  for (const raw of txtRecords) {
    if (/v=DMARC1/i.test(raw)) {
      const m = raw.match(/\bp=(none|quarantine|reject)\b/i);
      return { hasDmarc: true, dmarcPolicy: m ? m[1].toLowerCase() : "present" };
    }
  }
  return { hasDmarc: false, dmarcPolicy: null };
}

export function extractSaasFromTxt(txtRecords) {
  const joined = txtRecords.join("\n");
  const found = [];
  const seen = new Set();
  for (const sig of TXT_SAAS_SIGNATURES) {
    if (!seen.has(sig.name) && sig.re.test(joined)) {
      seen.add(sig.name);
      found.push({ name: sig.name, category: sig.category, evidence: "dns_txt" });
    }
  }
  return found;
}

export function classifyMxRecords(rawMxRecords) {
  if (!Array.isArray(rawMxRecords) || rawMxRecords.length === 0) {
    return { hasNullMx: false, hasValidMx: false, mxRecords: [], emailProvider: null };
  }

  // RFC 7505 Null MX: priority 0 with root "." (Node dns.resolveMx often returns "" or ".")
  const hasNullMx = rawMxRecords.some((r) => {
    if (!r) return false;
    const ex = String(r.exchange ?? "").trim();
    return Number(r.priority) === 0 && (ex === "" || ex === ".");
  });

  if (hasNullMx) {
    return { hasNullMx: true, hasValidMx: false, mxRecords: [], emailProvider: null };
  }

  const validMx = rawMxRecords
    .filter((r) => {
      if (!r) return false;
      const ex = String(r.exchange ?? "").trim();
      return ex.length > 0 && ex !== ".";
    })
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));

  if (validMx.length === 0) {
    return { hasNullMx: false, hasValidMx: false, mxRecords: [], emailProvider: null };
  }

  return {
    hasNullMx: false,
    hasValidMx: true,
    mxRecords: validMx.slice(0, 5).map((r) => String(r.exchange).trim().toLowerCase().replace(/\.$/, "")),
    emailProvider: identifyEmailProvider(validMx),
  };
}

export async function inspectDomainDns(rootDomain, { timeoutMs = 6000 } = {}) {
  const result = {
    hasValidMx: false,
    hasNullMx: false,
    hasImplicitMxFallback: false,
    mailRoutingStatus: "none",
    emailProvider: null,
    mxRecords: [],
    hasSpf: false,
    hasDmarc: false,
    dmarcPolicy: null,
    dnsSaasSignals: [],
  };

  if (!rootDomain) return result;

  const [mxRes, txtRes, dmarcRes] = await Promise.allSettled([
    withTimeout(dns.resolveMx(rootDomain), timeoutMs),
    withTimeout(dns.resolveTxt(rootDomain), timeoutMs),
    withTimeout(dns.resolveTxt(`_dmarc.${rootDomain}`), timeoutMs),
  ]);

  if (mxRes.status === "fulfilled" && Array.isArray(mxRes.value)) {
    const mxInfo = classifyMxRecords(mxRes.value);
    result.hasNullMx = mxInfo.hasNullMx;
    result.hasValidMx = mxInfo.hasValidMx;
    result.mxRecords = mxInfo.mxRecords;
    result.emailProvider = mxInfo.emailProvider;
    if (mxInfo.hasNullMx) {
      result.mailRoutingStatus = "null_mx";
    } else if (mxInfo.hasValidMx) {
      result.mailRoutingStatus = "explicit_mx";
    }
  }

  // RFC 5321 Section 5.1: if no MX exists (and domain did NOT publish RFC 7505 Null MX),
  // check A / AAAA records as implicit mail-routing fallback.
  if (!result.hasValidMx && !result.hasNullMx) {
    const [aRes, aaaaRes] = await Promise.allSettled([
      withTimeout(dns.resolve4(rootDomain), Math.min(timeoutMs, 3000)),
      withTimeout(dns.resolve6(rootDomain), Math.min(timeoutMs, 3000)),
    ]);
    const hasAddressRecord =
      (aRes.status === "fulfilled" && Array.isArray(aRes.value) && aRes.value.length > 0) ||
      (aaaaRes.status === "fulfilled" && Array.isArray(aaaaRes.value) && aaaaRes.value.length > 0);
    if (hasAddressRecord) {
      result.hasImplicitMxFallback = true;
      result.mailRoutingStatus = "implicit_a_aaaa";
    }
  }

  if (txtRes.status === "fulfilled" && Array.isArray(txtRes.value)) {
    const flatTxt = txtRes.value.map((chunks) => chunks.join(""));
    result.hasSpf = flatTxt.some((line) => /^v=spf1\b/i.test(line.trim()));
    result.dnsSaasSignals = extractSaasFromTxt(flatTxt);
  }

  if (dmarcRes.status === "fulfilled" && Array.isArray(dmarcRes.value)) {
    const flatDmarc = dmarcRes.value.map((chunks) => chunks.join(""));
    const dmarc = parseDmarcPolicy(flatDmarc);
    result.hasDmarc = dmarc.hasDmarc;
    result.dmarcPolicy = dmarc.dmarcPolicy;
  }

  return result;
}
