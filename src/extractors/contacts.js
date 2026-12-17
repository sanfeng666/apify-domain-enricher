import { extractRootDomain } from "../utils/url.js";

const JUNK_EMAIL_DOMAINS = new Set([
  "example.com", "example.org", "example.net", "domain.com", "yourdomain.com", "yourdomain.org",
  "email.com", "yoursite.com", "company.com", "yourcompany.com", "mycompany.com", "companyname.com",
  "yourbusiness.com", "businessname.com", "brandname.com", "organization.com",
  "test.com", "sample.com", "demo.com", "placeholder.com", "sentry.io",
  "sentry-next.wixpress.com", "wixpress.com", "wix.com", "squarespace.com",
  "schema.org", "w3.org", "googleapis.com", "gstatic.com", "gravatar.com",
  "doubleclick.net", "googletagmanager.com", "mysite.com", "website.com",
  "name.com", "mail.com.example", "localhost", "ingest.sentry.io", "o450.ingest.sentry.io",
]);

const REAL_LONG_COM_TLDS = new Set([
  "company", "community", "computer", "compare", "comsec", "commbank",
  "network", "organic", "online", "org", "com", "net", "io",
]);

const ASSET_EXT_RE = /\.(png|jpe?g|gif|svg|webp|ico|css|js|mjs|cjs|woff2?|ttf|eot|otf|map|mp4|mp3|pdf|zip|avif)$/i;
const EMAIL_RE = /\b[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{2,253}\.[a-zA-Z]{2,18}\b/g;
const OBFUSCATED_EMAIL_RE = /\b([a-zA-Z0-9._%+-]{1,40})\s*(?:\[at\]|\(at\)|\s+at\s+)\s*([a-zA-Z0-9.-]{2,80})\s*(?:\[dot\]|\(dot\)|\s+dot\s+)\s*([a-zA-Z]{2,12})\b/gi;

const ROLE_PATTERNS = [
  { category: "noreply", re: /^(no-?reply|donotreply|do-not-reply|mailer-daemon|postmaster|bounce|notifications?|alerts?|automated)$/i, priority: 1 },
  { category: "sales", re: /^(sales|business|bd|partnerships?|enterprise|growth|revenue|commercial|deals|newbusiness|quotes?)$/i, priority: 95 },
  { category: "general", re: /^(hello|hi|hey|contact|info|team|office|inquiries|enquiries|inquiry|enquiry|mail|general|welcome|connect|admin)$/i, priority: 85 },
  { category: "marketing", re: /^(marketing|brand|collab|collaborations?|sponsorships?|sponsors?|affiliates?|advertising|ads)$/i, priority: 80 },
  { category: "press", re: /^(press|media|pr|news|comms|communications?)$/i, priority: 75 },
  { category: "support", re: /^(support|help|helpdesk|care|service|customerservice|customersupport|cs|success|feedback|desk)$/i, priority: 70 },
  { category: "hr", re: /^(careers?|jobs?|hiring|hr|talent|recruiting|recruitment|people)$/i, priority: 65 },
  { category: "billing", re: /^(billing|finance|accounts?|accounting|invoices?|ap|ar|payments?)$/i, priority: 60 },
  { category: "legal", re: /^(legal|privacy|dpo|gdpr|compliance|security|abuse|dmca|copyright|trust)$/i, priority: 50 },
];

export function decodeCloudflareEmail(hex) {
  if (!hex || typeof hex !== "string" || hex.length < 4 || hex.length % 2 !== 0) return null;
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
  try {
    const key = parseInt(hex.slice(0, 2), 16);
    let out = "";
    for (let i = 2; i < hex.length; i += 2) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
    }
    return out.trim();
  } catch {
    return null;
  }
}

export function isValidBusinessEmail(raw) {
  if (!raw || typeof raw !== "string") return false;
  const email = raw.trim().toLowerCase();
  if (email.length < 6 || email.length > 90) return false;
  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..") || !domain.includes(".")) return false;
  if (ASSET_EXT_RE.test(domain) || ASSET_EXT_RE.test(email)) return false;
  // Filter hex telemetry/hash addresses (e.g. Sentry DSNs / webpack hashes)
  if (/^[0-9a-f]{20,}$/i.test(local)) return false;
  // Filter npm/semver patterns like package@1.2.3
  if (/^\d+\.\d+/.test(domain)) return false;
  const root = extractRootDomain(domain);
  if (JUNK_EMAIL_DOMAINS.has(domain) || JUNK_EMAIL_DOMAINS.has(root)) return false;
  if (domain.endsWith(".sentry.io") || domain.endsWith(".wixpress.com")) return false;
  const tld = domain.split(".").pop();
  if (!tld || tld.length < 2 || tld.length > 12 || /\d/.test(tld)) return false;
  // Reject glued HTML text where words stuck onto .com/.org/.net (e.g. .comfor, .comphone)
  if (/^(com|org|net)[a-z]+$/i.test(tld) && !REAL_LONG_COM_TLDS.has(tld)) return false;
  return true;
}

function extractSpacedVisibleText($) {
  const clone = $.root().clone();
  clone.find("script, style, noscript, svg, template").remove();
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === "text") {
      if (node.data) parts.push(node.data);
      return;
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };
  walk(clone[0]);
  return parts.join(" ");
}

export function classifyEmail(email, targetRootDomain) {
  const lower = email.toLowerCase();
  const [local, domain] = lower.split("@");
  const emailRoot = extractRootDomain(domain);
  const matchesDomain = Boolean(targetRootDomain && emailRoot === targetRootDomain);

  let category = "personal";
  let priority = 90; // Named person email (e.g. jane@company.com) is high B2B value
  for (const rule of ROLE_PATTERNS) {
    if (rule.re.test(local)) {
      category = rule.category;
      priority = rule.priority;
      break;
    }
  }
  // Penalize third-party domains slightly relative to own domain
  if (!matchesDomain && category !== "noreply") {
    priority -= 25;
  }
  return {
    email: lower,
    category,
    matchesDomain,
    isGeneric: category !== "personal",
    priority,
  };
}

export function extractJsonLd($) {
  const items = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text();
    if (!raw || raw.length > 500_000) return;
    try {
      const parsed = JSON.parse(raw);
      const pushNode = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          for (const sub of node) pushNode(sub);
          return;
        }
        items.push(node);
        if (Array.isArray(node["@graph"])) {
          for (const sub of node["@graph"]) pushNode(sub);
        }
      };
      pushNode(parsed);
    } catch {
      // Ignore malformed JSON-LD
    }
  });
  return items;
}

function collectStringsFromJsonLd(nodes, keyNames) {
  const out = [];
  const wanted = new Set(keyNames.map((k) => k.toLowerCase()));
  const walk = (obj, depth = 0) => {
    if (!obj || typeof obj !== "object" || depth > 6) return;
    if (Array.isArray(obj)) {
      for (const item of obj) walk(item, depth + 1);
      return;
    }
    for (const [k, v] of Object.entries(obj)) {
      if (wanted.has(k.toLowerCase())) {
        if (typeof v === "string") out.push(v);
        else if (Array.isArray(v)) {
          for (const x of v) if (typeof x === "string") out.push(x);
        }
      }
      if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(nodes);
  return out;
}

export function extractEmailsFromPage($, html, jsonLdNodes, pageUrl, rootDomain) {
  const found = new Map(); // email -> { sources: Set, pageUrl }
  const add = (candidate, source) => {
    if (!candidate) return;
    const cleaned = String(candidate)
      .replace(/^mailto:/i, "")
      .split("?")[0]
      .replace(/^[\s<("']+|[.,;:!?)\s>"']+$/g, "")
      .trim()
      .toLowerCase();
    if (!isValidBusinessEmail(cleaned)) return;
    if (!found.has(cleaned)) {
      found.set(cleaned, { sources: new Set(), pageUrl });
    }
    found.get(cleaned).sources.add(source);
  };

  // 1. mailto: links
  $('a[href^="mailto:" i]').each((_, el) => {
    const href = $(el).attr("href") || "";
    let decoded = href;
    try {
      decoded = decodeURIComponent(href);
    } catch {
      // Keep raw
    }
    for (const part of decoded.replace(/^mailto:/i, "").split("?")[0].split(/[,;]/)) {
      add(part, "mailto");
    }
  });

  // 2. Cloudflare obfuscated emails (data-cfemail & /cdn-cgi/l/email-protection#HEX)
  $("[data-cfemail]").each((_, el) => {
    const hex = $(el).attr("data-cfemail");
    const decoded = decodeCloudflareEmail(hex);
    if (decoded) add(decoded, "cloudflare_decoded");
  });
  $('a[href*="/cdn-cgi/l/email-protection#"]').each((_, el) => {
    const href = $(el).attr("href") || "";
    const hex = href.split("#")[1];
    const decoded = decodeCloudflareEmail(hex);
    if (decoded) add(decoded, "cloudflare_decoded");
  });

  // 3. JSON-LD email fields
  for (const val of collectStringsFromJsonLd(jsonLdNodes, ["email"])) {
    add(val, "json_ld");
  }

  // 4. Visible text (spaced across DOM text nodes to avoid glued tags like "Legallegal@site.comfor")
  const visibleText = extractSpacedVisibleText($);

  for (const m of visibleText.matchAll(EMAIL_RE)) {
    add(m[0], "text");
  }
  for (const m of visibleText.matchAll(OBFUSCATED_EMAIL_RE)) {
    add(`${m[1]}@${m[2]}.${m[3]}`, "deobfuscated");
  }

  // 5. Fallback scan in raw HTML for mailto-like strings missed by DOM (e.g. inline JSON props)
  if (found.size === 0 && html) {
    for (const m of html.matchAll(EMAIL_RE)) {
      add(m[0], "html");
    }
  }

  return Array.from(found.entries()).map(([email, meta]) => ({
    ...classifyEmail(email, rootDomain),
    sources: Array.from(meta.sources),
    foundOn: meta.pageUrl,
  }));
}

function normalizePhone(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.replace(/^tel:/i, "").trim();
  const hasPlus = cleaned.startsWith("+");
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  // Reject obvious non-phones (repeated digits, years/dates, sequential)
  if (/^(\d)\1{6,}$/.test(digits)) return null;
  if (/^(19|20)\d{6}$/.test(digits)) return null;
  if (digits === "1234567890" || digits === "0123456789") return null;
  return {
    display: cleaned.replace(/\s+/g, " ").slice(0, 30),
    normalized: (hasPlus ? "+" : "") + digits,
    digits,
  };
}

// Strict international/formatted phone pattern for visible text
const TEXT_PHONE_RE = /(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{2,4}|\(\d{3}\)\s?\d{3}[\s.-]\d{4})/g;

export function extractPhonesFromPage($, jsonLdNodes) {
  const byDigits = new Map();
  const add = (raw, source) => {
    const p = normalizePhone(raw);
    if (!p) return;
    if (!byDigits.has(p.digits)) {
      byDigits.set(p.digits, { phone: p.display, normalized: p.normalized, source });
    }
  };

  $('a[href^="tel:" i]').each((_, el) => {
    add($(el).attr("href"), "tel_link");
  });

  for (const val of collectStringsFromJsonLd(jsonLdNodes, ["telephone", "phone"])) {
    add(val, "json_ld");
  }

  const text = extractSpacedVisibleText($);
  for (const m of text.matchAll(TEXT_PHONE_RE)) {
    add(m[0], "text");
  }

  return Array.from(byDigits.values());
}

const SOCIAL_RULES = [
  { key: "linkedin", re: /^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(company|in|school)\/[^/?#]+/i, ignore: /shareArticle|sharing\/share-offsite/i },
  { key: "twitter", re: /^https?:\/\/(?:www\.)?(twitter\.com|x\.com)\/([a-zA-Z0-9_]{1,30})(?:\/?$|\?)/i, ignore: /\/(intent|share|home|search|hashtag|i\/)/i },
  { key: "instagram", re: /^https?:\/\/(?:www\.)?instagram\.com\/([a-zA-Z0-9_.]{1,35})(?:\/?$|\?)/i, ignore: /\/(p|reel|explore|accounts|share)\//i },
  { key: "facebook", re: /^https?:\/\/(?:www\.|m\.)?facebook\.com\/([a-zA-Z0-9._-]{2,60})(?:\/?$|\?)/i, ignore: /sharer\.php|share\.php|dialog\/|plugins\/|tr\?|watch\/|events\//i },
  { key: "youtube", re: /^https?:\/\/(?:www\.)?youtube\.com\/(@[a-zA-Z0-9._-]+|channel\/[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)/i, ignore: /watch\?|embed\//i },
  { key: "tiktok", re: /^https?:\/\/(?:www\.)?tiktok\.com\/@[a-zA-Z0-9._-]+/i, ignore: /\/video\//i },
  { key: "github", re: /^https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9_-]{1,40})(?:\/?$|\?)/i, ignore: /\/(topics|features|pricing|login|signup|marketplace|sponsors|orgs)/i },
  { key: "discord", re: /^https?:\/\/(?:www\.)?(discord\.gg|discord\.com\/invite)\/[a-zA-Z0-9-]+/i, ignore: null },
  { key: "telegram", re: /^https?:\/\/(?:www\.)?(t\.me|telegram\.me)\/[a-zA-Z0-9_]+/i, ignore: /\/share\/url/i },
  { key: "whatsapp", re: /^https?:\/\/(?:www\.)?(wa\.me\/\d+|api\.whatsapp\.com\/send[^\s"'<>]*)/i, ignore: null },
  { key: "booking", re: /^https?:\/\/(?:www\.)?(calendly\.com|cal\.com)\/[a-zA-Z0-9._-]+/i, ignore: null },
];

const ATS_LINK_RULES = [
  { name: "Greenhouse", re: /boards\.greenhouse\.io|job-boards\.greenhouse\.io/i },
  { name: "Lever", re: /jobs\.lever\.co/i },
  { name: "Ashby", re: /jobs\.ashbyhq\.com/i },
  { name: "Workday", re: /myworkdayjobs\.com/i },
  { name: "SmartRecruiters", re: /jobs\.smartrecruiters\.com/i },
  { name: "Workable", re: /apply\.workable\.com/i },
  { name: "BambooHR", re: /\.bamboohr\.com\/careers/i },
  { name: "Recruitee", re: /\.recruitee\.com/i },
  { name: "Teamtailor", re: /\.teamtailor\.com/i },
  { name: "Personio", re: /\.jobs\.personio\./i },
];

export function extractSocialsAndLinks($, baseUrl, jsonLdNodes) {
  const socials = {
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
  const atsDetected = new Set();
  const specialPages = {
    contactUrl: null,
    careersUrl: null,
    pricingUrl: null,
    imprintUrl: null,
  };

  const candidateUrls = new Set();
  $("a[href]").each((_, el) => {
    const raw = ($(el).attr("href") || "").trim();
    if (!raw || raw.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(raw)) return;
    try {
      const abs = new URL(raw, baseUrl).toString();
      candidateUrls.add(abs);
      const pathAndText = `${new URL(abs).pathname} ${$(el).text()}`.toLowerCase();
      if (!specialPages.contactUrl && /(\/contact|contact[\s-]?us|get[\s-]?in[\s-]?touch|reach[\s-]?us)/i.test(pathAndText)) {
        specialPages.contactUrl = abs.split("#")[0];
      }
      if (!specialPages.careersUrl && /(\/careers|\/jobs|\/hiring|we'?re hiring|open roles|open positions)/i.test(pathAndText) && !/discord\.|slack\.|community\.|forum\./i.test(abs)) {
        specialPages.careersUrl = abs.split("#")[0];
      }
      if (!specialPages.pricingUrl && /(\/pricing|\/plans)/i.test(pathAndText)) {
        specialPages.pricingUrl = abs.split("#")[0];
      }
      if (!specialPages.imprintUrl && /(\/imprint|\/impressum|\/legal-notice)/i.test(pathAndText)) {
        specialPages.imprintUrl = abs.split("#")[0];
      }
    } catch {
      // Ignore malformed links
    }
  });

  // Also grab sameAs from JSON-LD
  for (const val of collectStringsFromJsonLd(jsonLdNodes, ["sameAs"])) {
    if (typeof val === "string" && /^https?:\/\//i.test(val)) {
      candidateUrls.add(val);
    }
  }

  for (const u of candidateUrls) {
    for (const rule of SOCIAL_RULES) {
      if (rule.ignore && rule.ignore.test(u)) continue;
      if (rule.re.test(u)) {
        const clean = u.replace(/^http:\/\//i, "https://").split("?")[0].replace(/\/$/, "");
        if (!socials[rule.key].includes(clean)) {
          socials[rule.key].push(clean);
        }
      }
    }
    for (const ats of ATS_LINK_RULES) {
      if (ats.re.test(u)) {
        atsDetected.add(ats.name);
      }
    }
  }

  return { socials, atsDetected: Array.from(atsDetected), specialPages };
}

export function extractCompanyMetadata($, jsonLdNodes, pageUrl) {
  const title = $("title").first().text().trim().replace(/\s+/g, " ").slice(0, 180) || null;
  const metaDescription =
    $('meta[name="description" i]').attr("content")?.trim() ||
    $('meta[property="og:description" i]').attr("content")?.trim() ||
    null;
  const ogSiteName = $('meta[property="og:site_name" i]').attr("content")?.trim() || null;
  const language = $("html").attr("lang")?.trim() || null;

  let orgName = ogSiteName;
  let logoUrl = $('meta[property="og:image" i]').attr("content")?.trim() || null;
  let address = null;
  let country = null;

  for (const node of jsonLdNodes) {
    const t = Array.isArray(node["@type"]) ? node["@type"].join(",") : String(node["@type"] || "");
    if (/(Organization|Corporation|LocalBusiness|Store|OnlineStore|SoftwareApplication|WebSite)/i.test(t)) {
      if (!orgName && typeof node.name === "string") orgName = node.name.trim();
      if (typeof node.logo === "string") logoUrl = node.logo;
      else if (node.logo && typeof node.logo.url === "string") logoUrl = node.logo.url;
      if (node.address && typeof node.address === "object") {
        const a = node.address;
        const parts = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry]
          .map((x) => (typeof x === "object" && x?.name ? x.name : x))
          .filter(Boolean);
        if (parts.length > 0 && !address) address = parts.join(", ");
        if (!country && a.addressCountry) {
          country = typeof a.addressCountry === "object" ? a.addressCountry.name : String(a.addressCountry);
        }
      }
    }
  }

  if (!orgName && title) {
    orgName = title.split(/\s*[|\-–—:]\s*/)[0].trim();
  }
  if (logoUrl) {
    try {
      logoUrl = new URL(logoUrl, pageUrl).toString();
    } catch {
      logoUrl = null;
    }
  }

  return {
    companyName: orgName || null,
    pageTitle: title,
    metaDescription: metaDescription ? metaDescription.slice(0, 320) : null,
    language,
    logoUrl,
    address,
    country,
  };
}
