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
| **DNS & Email Deliverability** | `hasValidMx`, `emailProvider` (`Google Workspace`, `Microsoft 365`, etc.), `mxRecords[]`, `hasSpf`, `hasDmarc`, `dmarcPolicy` (`reject` / `quarantine` / `none`) |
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
