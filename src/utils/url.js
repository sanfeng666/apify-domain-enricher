import net from "node:net";

const TWO_PART_TLDS = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "me.uk",
  "com.au", "net.au", "org.au", "edu.au", "gov.au",
  "com.cn", "net.cn", "org.cn", "gov.cn", "edu.cn",
  "co.jp", "ne.jp", "or.jp", "ac.jp", "go.jp",
  "co.nz", "org.nz", "net.nz",
  "co.za", "org.za", "co.in", "org.in", "net.in",
  "co.kr", "or.kr", "com.br", "org.br", "net.br",
  "com.sg", "org.sg", "com.hk", "org.hk", "com.tw", "org.tw",
  "com.mx", "org.mx", "com.tr", "com.my", "com.ph",
  "com.ar", "com.co", "com.pe", "com.pl", "co.il", "co.id",
  "com.vn", "com.ua", "com.sa", "com.eg", "com.ng",
]);

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    return low === "::1" || low === "::" || low.startsWith("fc") || low.startsWith("fd") || low.startsWith("fe80");
  }
  return false;
}

export function extractRootDomain(hostname) {
  const clean = String(hostname || "").toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (!clean || net.isIP(clean)) return clean;
  const parts = clean.split(".").filter(Boolean);
  if (parts.length <= 2) return clean;
  const lastTwo = parts.slice(-2).join(".");
  if (TWO_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return lastTwo;
}

export function assertSafeHttpUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error(`Unsupported protocol: ${u.protocol}`);
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    !host.includes(".") ||
    isPrivateIp(host)
  ) {
    throw new Error(`Blocked or invalid host: ${host}`);
  }
  return u;
}

export function normalizeTarget(raw) {
  let str = "";
  if (typeof raw === "string") {
    str = raw.trim();
  } else if (raw && typeof raw === "object") {
    str = String(raw.url || raw.domain || raw.website || "").trim();
  }
  if (!str) {
    throw new Error("Empty domain or URL");
  }

  // Handle email input like "hello@stripe.com" or "mailto:hello@stripe.com"
  if (str.toLowerCase().startsWith("mailto:")) {
    str = str.slice(7).trim();
  }
  if (str.includes("@") && !str.includes("://")) {
    str = str.split("@").pop().trim();
  }

  // Add default https:// if bare domain
  const withScheme = /^https?:\/\//i.test(str) ? str : `https://${str.replace(/^\/+/, "")}`;
  const parsed = assertSafeHttpUrl(withScheme);
  const host = parsed.hostname.toLowerCase();
  const rootDomain = extractRootDomain(host);

  return {
    input: str,
    url: parsed.toString(),
    origin: parsed.origin,
    host,
    rootDomain,
  };
}

export function resolveSafeInternalUrl(href, baseUrl, rootDomain) {
  if (!href) return null;
  const trimmed = String(href).trim();
  if (
    !trimmed ||
    trimmed.startsWith("#") ||
    /^(mailto:|tel:|javascript:|data:|sms:|whatsapp:)/i.test(trimmed)
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    assertSafeHttpUrl(resolved.toString());
    if (extractRootDomain(resolved.hostname) !== rootDomain) return null;
    // Skip binary/media/doc downloads
    if (/\.(pdf|png|jpe?g|gif|svg|webp|ico|zip|tar|gz|mp4|mp3|mov|avi|docx?|xlsx?|pptx?|css|js|xml|json)$/i.test(resolved.pathname)) {
      return null;
    }
    resolved.hash = "";
    return resolved.toString();
  } catch {
    return null;
  }
}
