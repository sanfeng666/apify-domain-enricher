import { enrichSingleTarget } from "../src/enricher.js";

const DOMAINS = [
  "apify.com",
  "posthog.com",
  "supabase.com",
  "basecamp.com",
  "allbirds.com",
  "vercel.com",
];

console.log(`Live pure-HTTP smoke test on ${DOMAINS.length} real domains...\n`);
const t0 = Date.now();
const results = await Promise.all(
  DOMAINS.map((d) => enrichSingleTarget(d, { maxPagesPerDomain: 3, timeoutMs: 12000 }))
);

for (const r of results) {
  console.log(`=== ${r.domain} (${r.status}, HTTP ${r.httpStatus}, ${r.pagesCrawled} pages, ${r.elapsedMs}ms, billable=${r.billable}) ===`);
  console.log(`  Company   : ${r.companyName}`);
  console.log(`  PrimaryEm : ${r.primaryEmail} | All Emails (${r.emails.length}): ${r.emails.slice(0, 5).join(", ")}`);
  console.log(`  Phones    : ${r.phones.join(", ") || "-"}`);
  console.log(`  DNS Intel : MX=${r.hasValidMx} (${r.emailProvider}) | SPF=${r.hasSpf} | DMARC=${r.hasDmarc}(${r.dmarcPolicy})`);
  console.log(`  Socials   : LI=${r.linkedin || "-"} | X=${r.twitter || "-"} | GH=${r.github || "-"}`);
  console.log(`  Pages/ATS : contact=${r.contactPageUrl || "-"} | ATS=${r.atsDetected.join(",") || "-"}`);
  console.log(`  Tech (${r.technologies.length}): ${r.technologies.slice(0, 12).join(", ")}`);
  if (r.error) console.log(`  Error     : ${r.error}`);
}
console.log(`\nTotal wall time for ${DOMAINS.length} domains in parallel: ${Date.now() - t0}ms`);
