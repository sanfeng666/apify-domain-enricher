import { crawlDomainPages } from "./crawler/httpCrawler.js";
import {
  extractCompanyMetadata,
  extractEmailsFromPage,
  extractJsonLd,
  extractPhonesFromPage,
  extractSocialsAndLinks,
} from "./extractors/contacts.js";
import { inspectDomainDns } from "./extractors/dnsIntel.js";
import { detectTechStack } from "./extractors/techStack.js";
import { normalizeTarget } from "./utils/url.js";

export async function enrichSingleTarget(rawTarget, options = {}) {
  const {
    maxPagesPerDomain = 3,
    includeDnsIntel = true,
    includeTechStack = true,
    timeoutMs = 12_000,
  } = options;

  const startedAt = Date.now();
  let target;
  try {
    target = normalizeTarget(rawTarget);
  } catch (err) {
    return {
      input: typeof rawTarget === "string" ? rawTarget : JSON.stringify(rawTarget),
      domain: null,
      finalUrl: null,
      status: "invalid_input",
      billable: false,
      error: err.message,
      elapsedMs: Date.now() - startedAt,
    };
  }

  // Run pure-HTTP crawl and native DNS MX/SPF/DMARC/TXT checks concurrently!
  const [crawlResult, dnsIntel] = await Promise.all([
    crawlDomainPages(target, { maxPagesPerDomain, timeoutMs }),
    includeDnsIntel
      ? inspectDomainDns(target.rootDomain, { timeoutMs: Math.min(timeoutMs, 6000) })
      : Promise.resolve(null),
  ]);

  if (!crawlResult.ok) {
    const hasDns = Boolean(dnsIntel && (dnsIntel.hasValidMx || dnsIntel.dnsSaasSignals.length > 0));
    const techFromDns = includeTechStack && dnsIntel ? detectTechStack([], dnsIntel.dnsSaasSignals) : null;
    return {
      input: target.input,
      domain: target.rootDomain,
      finalUrl: crawlResult.homepage?.finalUrl || target.url,
      httpStatus: crawlResult.homepage?.status || 0,
      status: hasDns ? "dns_only" : "unreachable",
      billable: false, // Free when site is blocked or unreachable!
      error: crawlResult.homepage?.error || "Unable to fetch website",
      pagesCrawled: 0,
      companyName: null,
      primaryEmail: null,
      emails: [],
      emailsDetailed: [],
      phones: [],
      emailProvider: dnsIntel?.emailProvider || null,
      hasValidMx: dnsIntel?.hasValidMx ?? null,
      hasNullMx: dnsIntel?.hasNullMx ?? null,
      hasImplicitMxFallback: dnsIntel?.hasImplicitMxFallback ?? null,
      mailRoutingStatus: dnsIntel?.mailRoutingStatus || null,
      hasSpf: dnsIntel?.hasSpf ?? null,
      hasDmarc: dnsIntel?.hasDmarc ?? null,
      dmarcPolicy: dnsIntel?.dmarcPolicy || null,
      mxRecords: dnsIntel?.mxRecords || [],
      socials: {},
      contactPageUrl: null,
      careersPageUrl: null,
      atsDetected: [],
      cms: null,
      ecommerce: null,
      technologies: techFromDns?.technologies || [],
      techStack: techFromDns || null,
      elapsedMs: Date.now() - startedAt,
    };
  }

  // Merge contacts, metadata, socials across all crawled pages
  const emailMap = new Map();
  const phoneMap = new Map();
  const mergedSocials = {
    linkedin: [],
    twitter: [],
    instagram: [],
    facebook: [],
    youtube: [],
    tiktok: [],
    github: [],
    discord: [],
    telegram: [],
    whatsapp: [],
    booking: [],
  };
  const atsSet = new Set();
  const specialPages = {
    contactUrl: null,
    careersUrl: null,
    pricingUrl: null,
    imprintUrl: null,
  };
  let companyMeta = null;

  for (const page of crawlResult.pages) {
    const jsonLd = extractJsonLd(page.$);
    if (page.isHomepage) {
      companyMeta = extractCompanyMetadata(page.$, jsonLd, page.finalUrl);
    }

    const pageEmails = extractEmailsFromPage(page.$, page.html, jsonLd, page.finalUrl, target.rootDomain);
    for (const item of pageEmails) {
      const existing = emailMap.get(item.email);
      if (!existing) {
        emailMap.set(item.email, item);
      } else {
        existing.sources = Array.from(new Set([...existing.sources, ...item.sources]));
      }
    }

    const pagePhones = extractPhonesFromPage(page.$, jsonLd);
    for (const ph of pagePhones) {
      const key = ph.normalized.replace(/\D/g, "");
      if (!phoneMap.has(key)) phoneMap.set(key, ph);
    }

    const { socials, atsDetected, specialPages: sp } = extractSocialsAndLinks(page.$, page.finalUrl, jsonLd);
    for (const [k, vals] of Object.entries(socials)) {
      for (const v of vals) {
        if (!mergedSocials[k].includes(v)) mergedSocials[k].push(v);
      }
    }
    for (const ats of atsDetected) atsSet.add(ats);
    for (const k of Object.keys(specialPages)) {
      if (!specialPages[k] && sp[k]) specialPages[k] = sp[k];
    }
  }

  // Sort emails by B2B priority (own-domain personal/sales/general first, noreply last)
  const emailsDetailed = Array.from(emailMap.values()).sort((a, b) => b.priority - a.priority);
  const nonNoReply = emailsDetailed.filter((e) => e.category !== "noreply");
  const primaryEmail = nonNoReply[0]?.email || null;
  const emails = emailsDetailed.map((e) => e.email);
  const phones = Array.from(phoneMap.values()).map((p) => p.phone);

  const tech = includeTechStack
    ? detectTechStack(crawlResult.pages, dnsIntel?.dnsSaasSignals || [])
    : null;

  // Compact non-empty socials object
  const cleanSocials = {};
  for (const [k, v] of Object.entries(mergedSocials)) {
    if (v.length > 0) cleanSocials[k] = v;
  }

  return {
    input: target.input,
    domain: target.rootDomain,
    finalUrl: crawlResult.homepage.finalUrl,
    httpStatus: crawlResult.homepage.status,
    status: "enriched",
    billable: true,
    error: null,
    pagesCrawled: crawlResult.pages.length,
    crawledUrls: crawlResult.pages.map((p) => p.finalUrl),
    companyName: companyMeta?.companyName || null,
    pageTitle: companyMeta?.pageTitle || null,
    metaDescription: companyMeta?.metaDescription || null,
    language: companyMeta?.language || null,
    address: companyMeta?.address || null,
    country: companyMeta?.country || null,
    primaryEmail,
    emails,
    emailsDetailed: emailsDetailed.map(({ priority, ...rest }) => rest),
    phones,
    emailProvider: dnsIntel?.emailProvider || null,
    hasValidMx: dnsIntel?.hasValidMx ?? null,
    hasNullMx: dnsIntel?.hasNullMx ?? null,
    hasImplicitMxFallback: dnsIntel?.hasImplicitMxFallback ?? null,
    mailRoutingStatus: dnsIntel?.mailRoutingStatus || null,
    hasSpf: dnsIntel?.hasSpf ?? null,
    hasDmarc: dnsIntel?.hasDmarc ?? null,
    dmarcPolicy: dnsIntel?.dmarcPolicy || null,
    mxRecords: dnsIntel?.mxRecords || [],
    linkedin: mergedSocials.linkedin[0] || null,
    twitter: mergedSocials.twitter[0] || null,
    instagram: mergedSocials.instagram[0] || null,
    facebook: mergedSocials.facebook[0] || null,
    youtube: mergedSocials.youtube[0] || null,
    github: mergedSocials.github[0] || null,
    whatsapp: mergedSocials.whatsapp[0] || null,
    bookingUrl: mergedSocials.booking[0] || null,
    socials: cleanSocials,
    contactPageUrl: specialPages.contactUrl,
    careersPageUrl: specialPages.careersUrl,
    pricingPageUrl: specialPages.pricingUrl,
    imprintPageUrl: specialPages.imprintUrl,
    atsDetected: Array.from(atsSet),
    cms: tech?.cms || null,
    ecommerce: tech?.ecommerce || null,
    cdnHosting: tech?.cdnHosting || [],
    analytics: tech?.analytics || [],
    crmMarketing: tech?.crmMarketing || [],
    chatSupport: tech?.chatSupport || [],
    payments: tech?.payments || [],
    adsPixels: tech?.adsPixels || [],
    technologies: tech?.technologies || [],
    elapsedMs: Date.now() - startedAt,
  };
}
