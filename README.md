# Website Contact, Email, Phone & Tech Stack Enricher ($2.50 / 1k)

Fast, pure-HTTP B2B domain enricher that turns a list of company domains or URLs (e.g. from Google Maps, Apollo, or CRM exports) into structured **contacts, verified MX/email deliverability signals, social profiles, and 100+ tech stack detections** in a single run.

## Why Use This Actor?

- **All-in-one B2B enrichment (replaces 3 separate Actors)**: Combines website contact scraping, DNS MX/SPF/DMARC deliverability checks, and technology stack fingerprinting in one lightweight pass.
- **Flat per-domain pricing ($2.50 / 1,000 domains — zero per-page billing)**: Crawling 1 to 8 pages (`/contact`, `/about`, `/team`, `/imprint`, `/careers`) on a site still counts as **1 enriched domain ($0.0025)**.
- **Blocked or unreachable domains are free ($0)**: If a site times out or returns a bot challenge, you pay nothing while still receiving DNS MX/SPF/DMARC and DNS TXT SaaS signals when available.
- **Clean, de-obfuscated emails**: Decodes Cloudflare-protected `data-cfemail` links and `[at]`/`[dot]` patterns, strips asset/Sentry/placeholder noise, classifies emails by role (`sales`, `personal`, `general`, `support`, `hr`, `legal`, `noreply`), and surfaces the best `primaryEmail`.
- **DNS TXT SaaS intelligence**: Inspects public DNS MX and TXT verification records to identify email host (`Google Workspace`, `Microsoft 365`, `Zoho`, `Proton`, `Mimecast`, `Proofpoint`) plus hidden B2B SaaS tools (`Slack`, `Atlassian`, `Stripe`, `Salesforce`, `HubSpot`, `DocuSign`, `Notion`, `OpenAI Enterprise`, `Anthropic`, `1Password`, `Okta`).
- **Zero headless browser overhead**: Pure Node.js HTTP + native DNS runs at high concurrency in 256 MB RAM. Compatible with Apify MCP (`https://mcp.apify.com`), n8n, Make, Zapier, and AI agents.

## What Data Is Extracted Per Domain?

| Category | Fields |
| :--- | :--- |
| **Contacts** | `primaryEmail`, `emails[]`, `emailsDetailed[]` (category, domain match, source), `phones[]`, `contactPageUrl`, `imprintPageUrl`, `bookingUrl` (Calendly / Cal.com) |
| **DNS & Domain Mail Routing** | `hasValidMx`, `hasNullMx` (RFC 7505 `0 .`), `hasImplicitMxFallback` (RFC 5321 A/AAAA), `mailRoutingStatus` (`explicit_mx` / `implicit_a_aaaa` / `null_mx` / `none`), `emailProvider` (`Google Workspace`, `Microsoft 365`, etc.), `mxRecords[]`, `hasSpf`, `hasDmarc`, `dmarcPolicy` (`reject` / `quarantine` / `none`) |
| **Socials & Hiring** | `linkedin`, `twitter`, `instagram`, `facebook`, `youtube`, `github`, `whatsapp`, `socials{}`, `careersPageUrl`, `atsDetected[]` (Greenhouse, Lever, Ashby, Workday, etc.) |
| **Tech Stack (100+ signatures)** | `cms`, `ecommerce`, `cdnHosting[]`, `analytics[]`, `crmMarketing[]`, `chatSupport[]`, `payments[]`, `adsPixels[]`, `technologies[]` |
| **Company Metadata** | `companyName`, `pageTitle`, `metaDescription`, `language`, `address`, `country`, `pricingPageUrl` |

## Quick Start (Zero Configuration)

Click **Start** with the prefilled sample domains (`apify.com`, `supabase.com`, `allbirds.com`) to inspect full contact, DNS MX/DMARC, social, and tech stack enrichment in ~5 seconds.

## Input Example

```json
{
  "domains": [
    "apify.com",
    "supabase.com",
    "allbirds.com"
  ],
  "maxPagesPerDomain": 3,
  "includeDnsIntel": true,
  "includeTechStack": true,
  "concurrency": 8
}
```

You can also pass standard Apify `startUrls` (`[{ "url": "https://example.com" }]`) directly from Google Maps Scraper or any upstream Actor.

## Output Sample

```json
{
  "input": "allbirds.com",
  "domain": "allbirds.com",
  "finalUrl": "https://www.allbirds.com/",
  "httpStatus": 200,
  "status": "enriched",
  "pagesCrawled": 3,
  "companyName": "Allbirds",
  "primaryEmail": "help@allbirds.com",
  "emails": ["help@allbirds.com"],
  "phones": ["(424) 363-8064"],
  "emailProvider": "Microsoft 365",
  "hasValidMx": true,
  "hasSpf": true,
  "hasDmarc": true,
  "dmarcPolicy": "quarantine",
  "twitter": "https://twitter.com/allbirds",
  "contactPageUrl": "https://www.allbirds.com/pages/help",
  "ecommerce": "Shopify",
  "cdnHosting": ["Cloudflare"],
  "analytics": ["Google Tag Manager", "Microsoft Clarity"],
  "technologies": [
    "Shopify",
    "Google Tag Manager",
    "Microsoft Clarity",
    "Cloudflare",
    "Google Workspace",
    "Microsoft 365",
    "Miro",
    "DocuSign",
    "Apple Business"
  ]
}
```

## Pricing (Pay Per Event)

- **`domain-enriched`**: `$0.0025` per successfully enriched domain (`$2.50 / 1,000 domains`).
- **No startup fee**.
- **No charge for failed, timed-out, or bot-blocked domains** (`status: "dns_only"` or `"unreachable"`).
- **Automatic budget protection**: Respects Apify `maxTotalChargeUsd` (`eventChargeLimitReached`) and stops cleanly when your run budget cap is reached.

## Popular Use Cases

- **Google Maps & Local Lead Enrichment**: Pipe website URLs directly from Google Maps Scraper via `startUrls` to extract verified contact emails, phone numbers, social links, and booking URLs (`Calendly` / `Cal.com`).
- **Outbound Sales & Cold Email Deliverability**: Filter prospects by `hasValidMx`, `emailProvider` (`Google Workspace` vs `Microsoft 365`), `hasSpf`, and `dmarcPolicy` before importing into Instantly, Smartlead, or HubSpot.
- **Technographic ICP Qualification**: Identify accounts running specific stacks (`Shopify`, `HubSpot`, `Stripe`, `Salesforce`, `Intercom`, `Cloudflare`, `OpenAI Enterprise`, `Atlassian`) via both HTML signatures and public DNS TXT verification records.
- **AI Agent & MCP Enrichment Tool**: Give Claude Desktop, Cursor, or LangGraph agents instant company contact + tech stack research via Apify MCP (`https://mcp.apify.com`).

## Integrations (MCP, n8n, Make, API)

### Apify MCP Server (Claude Desktop / Cursor / AI Agents)

Connect to `https://mcp.apify.com` and enable Actor `dreamy_dobsonfly/apify-domain-enricher`:

```json
{
  "mcpServers": {
    "apify": {
      "url": "https://mcp.apify.com/?actors=dreamy_dobsonfly/apify-domain-enricher"
    }
  }
}
```

### Node.js / REST API Quickstart

```bash
curl -X POST "https://api.apify.com/v2/acts/dreamy_dobsonfly~apify-domain-enricher/run-sync-get-dataset-items?token=YOUR_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "domains": ["apify.com", "supabase.com", "allbirds.com"],
    "maxPagesPerDomain": 3,
    "includeDnsIntel": true,
    "includeTechStack": true
  }'
```

### n8n / Make Workflow Pattern

Import our ready-to-run sanitized n8n template directly: [`templates/n8n-b2b-lead-enrichment-workflow.json`](./templates/n8n-b2b-lead-enrichment-workflow.json) (and MCP snippet [`templates/mcp-claude-cursor.json`](./templates/mcp-claude-cursor.json)).

1. Trigger from Google Sheets, HubSpot, Airtable, or a Google Maps Scraper run.
2. Call the **Apify -> Run Actor** (or built-in HTTP Request) node with `dreamy_dobsonfly/apify-domain-enricher` and pass `domains` (or `startUrls`).
3. Route rows with `hasValidMx === true && primaryEmail` directly into your CRM or outbound sequencer.

### Live Public Example Tasks (Run in 1 Click)

- [B2B SaaS Email, MX & Tech Stack Enricher](https://apify.com/dreamy_dobsonfly/apify-domain-enricher/examples/b2b-saas-email-mx-tech-stack-enricher)
- [Shopify Store Contact, Email & Stack Finder](https://apify.com/dreamy_dobsonfly/apify-domain-enricher/examples/shopify-store-contact-email-stack-finder)
- [Google Maps Websites to Verified Emails Enricher](https://apify.com/dreamy_dobsonfly/apify-domain-enricher/examples/google-maps-websites-to-verified-emails-enricher)
- [Website Tech Stack & SaaS DNS Detector (BuiltWith Alt)](https://apify.com/dreamy_dobsonfly/apify-domain-enricher/examples/website-tech-stack-saas-dns-detector-builtwith-alt)
- [Bulk Domain MX, SPF & DMARC Email Host Checker](https://apify.com/dreamy_dobsonfly/apify-domain-enricher/examples/bulk-domain-mx-spf-dmarc-email-host-checker)
- [Company Careers Page & ATS Platform Finder](https://apify.com/dreamy_dobsonfly/apify-domain-enricher/examples/company-careers-page-ats-platform-finder)

## Limitations & Edge Cases

- Sites behind strict JavaScript-only anti-bot interstitials or password walls return `status: "dns_only"` or `"unreachable"` and are billed **$0** while still surfacing public DNS MX/SPF/DMARC and DNS TXT SaaS signals.
- DNS MX/SPF/DMARC checks validate **domain-level mail routing** (including RFC 7505 Null MX and RFC 5321 A/AAAA implicit fallback), not per-mailbox SMTP acceptance or catch-all behavior.

## FAQ

**Does crawling multiple pages (`/contact`, `/about`, `/team`) cost more?**
No. Billing is flat per enriched domain (`$0.0025`). Crawling 1 to 8 pages on a single domain still counts as 1 event.

**What if a website blocks bots or times out?**
You pay `$0`. The Actor still returns any public DNS MX/SPF/DMARC and DNS TXT SaaS signals it collected (`status: "dns_only"` or `"unreachable"`).

**How does it handle Cloudflare email obfuscation?**
It decodes Cloudflare `/cdn-cgi/l/email-protection` `data-cfemail` hex strings as well as common `[at]` / `[dot]` patterns and filters out image filenames, Sentry DSNs, and placeholder addresses.

**Does `hasValidMx` verify individual mailboxes or catch-all status?**
No. DNS checks validate **domain-level mail routing** (explicit MX, RFC 7505 Null MX `0 .` rejection, RFC 5321 A/AAAA implicit fallback, SPF, and DMARC policy) without opening SMTP connections. For individual mailbox verification or catch-all detection before cold email sends, pipe `primaryEmail` rows where `hasValidMx === true` into a dedicated SMTP verifier.

**How fast is it?**
Pure Node.js HTTP + native DNS runs in 256 MB RAM without launching Chrome, enriching typical batches of 3–20 domains in seconds at up to `concurrency: 25`.
