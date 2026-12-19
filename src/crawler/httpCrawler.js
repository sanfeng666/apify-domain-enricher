import * as cheerio from "cheerio";
import { assertSafeHttpUrl, resolveSafeInternalUrl } from "../utils/url.js";

const MAX_HTML_BYTES = 2.5 * 1024 * 1024; // 2.5 MB cap per page

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PRIORITY_LINK_RULES = [
  { re: /\/(contact|contact-us|contactus|get-in-touch|reach-us|connect)(\/|$|\?)/i, score: 100 },
  { re: /\/(imprint|impressum|legal-notice)(\/|$|\?)/i, score: 92 },
  { re: /\/(about|about-us|aboutus|company|who-we-are)(\/|$|\?)/i, score: 85 },
  { re: /\/(team|leadership|people|founders)(\/|$|\?)/i, score: 80 },
  { re: /\/(support|help|customer-service)(\/|$|\?)/i, score: 70 },
  { re: /\/(press|media|newsroom)(\/|$|\?)/i, score: 65 },
  { re: /\/(careers|jobs)(\/|$|\?)/i, score: 60 },
  { re: /\/(privacy|privacy-policy|legal|terms)(\/|$|\?)/i, score: 50 },
];

export function fetchPage(rawUrl, opts = {}) {
  return fetchPageWithRetry(rawUrl, opts);
}

async function fetchPageOnce(rawUrl, { timeoutMs = 12_000 } = {}) {
  const safeUrl = assertSafeHttpUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();
  try {
    const resp = await fetch(safeUrl.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
    });

    // Verify redirect target is still safe
    const finalUrl = resp.url || safeUrl.toString();
    assertSafeHttpUrl(finalUrl);

    const headers = {};
    for (const [k, v] of resp.headers.entries()) {
      headers[k.toLowerCase()] = v;
    }
    const setCookies = typeof resp.headers.getSetCookie === "function" ? resp.headers.getSetCookie() : [];

    const contentType = headers["content-type"] || "";
    const status = resp.status;
    const isHtmlLike =
      !contentType ||
      contentType.includes("text/html") ||
      contentType.includes("application/xhtml") ||
      contentType.includes("text/plain") ||
      contentType.includes("application/xml");

    if (!isHtmlLike) {
      await resp.body?.cancel?.();
      return {
        ok: false,
        status,
        finalUrl,
        headers,
        setCookies,
        html: "",
        elapsedMs: Date.now() - startedAt,
        error: `Non-HTML content-type: ${contentType.split(";")[0]}`,
      };
    }

    // Stream with byte cap to prevent OOM on huge responses
    const chunks = [];
    let totalBytes = 0;
    if (resp.body) {
      for await (const chunk of resp.body) {
        totalBytes += chunk.byteLength;
        if (totalBytes <= MAX_HTML_BYTES) {
          chunks.push(chunk);
        } else {
          const remaining = MAX_HTML_BYTES - (totalBytes - chunk.byteLength);
          if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
          break;
        }
      }
    }
    const html = Buffer.concat(chunks).toString("utf-8");

    // Detect Cloudflare / Bot-wall challenge pages
    const isBlocked =
      status === 403 ||
      status === 429 ||
      status === 503 ||
      (/just a moment\.\.\./i.test(html.slice(0, 4000)) && /cf-browser-verification|challenge-platform/i.test(html));

    return {
      ok: status >= 200 && status < 400 && !isBlocked,
      blocked: isBlocked,
      status,
      finalUrl,
      headers,
      setCookies,
      html,
      elapsedMs: Date.now() - startedAt,
      error: isBlocked ? `Blocked or challenge (HTTP ${status})` : status >= 400 ? `HTTP ${status}` : null,
    };
  } catch (err) {
    const msg = err?.name === "AbortError" ? `Timeout after ${timeoutMs}ms` : err?.cause?.code || err?.message || "Fetch error";
    return {
      ok: false,
      blocked: false,
      status: 0,
      finalUrl: safeUrl.toString(),
      headers: {},
      setCookies: [],
      html: "",
      elapsedMs: Date.now() - startedAt,
      error: String(msg),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPageWithRetry(rawUrl, { timeoutMs = 12_000, retries = 1 } = {}) {
  let last = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetchPageOnce(rawUrl, { timeoutMs });
    last = res;
    const isTransientStatus = res.status === 502 || res.status === 503 || res.status === 504;
    const isTransientNet =
      res.status === 0 &&
      /ECONNRESET|ETIMEDOUT|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|Timeout/i.test(String(res.error || ""));
    if (res.ok || attempt === retries || (!isTransientStatus && !isTransientNet)) {
      return res;
    }
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  return last;
}

export function discoverContactSubpages($, baseUrl, rootDomain, maxExtraPages = 2) {
  if (maxExtraPages <= 0) return [];
  const scored = new Map();
  const baseNormalized = baseUrl.replace(/\/$/, "");

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    const resolved = resolveSafeInternalUrl(href, baseUrl, rootDomain);
    if (!resolved) return;
    const norm = resolved.replace(/\/$/, "");
    if (norm === baseNormalized) return;

    const u = new URL(resolved);
    const linkText = $(el).text().trim().toLowerCase();
    let score = 0;
    for (const rule of PRIORITY_LINK_RULES) {
      if (rule.re.test(u.pathname)) {
        score = Math.max(score, rule.score);
      }
    }
    if (score === 0 && /^(contact|contact us|about|about us|team|imprint|impressum|support|careers|press)$/i.test(linkText)) {
      score = 75;
    }
    if (score > 0) {
      // Prefer shorter, cleaner paths (e.g. /contact over /en/blog/how-to-contact)
      const depthPenalty = Math.max(0, u.pathname.split("/").filter(Boolean).length - 2) * 12;
      const finalScore = score - depthPenalty;
      if (!scored.has(norm) || scored.get(norm).score < finalScore) {
        scored.set(norm, { url: resolved, score: finalScore });
      }
    }
  });

  return Array.from(scored.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, maxExtraPages)
    .map((x) => x.url);
}

export async function crawlDomainPages(target, { maxPagesPerDomain = 3, timeoutMs = 12_000 } = {}) {
  const pages = [];

  // Attempt 1: Target URL (default https://...)
  let home = await fetchPage(target.url, { timeoutMs });

  // Attempt 2: Try www. prefix if bare domain failed DNS/network
  if (!home.ok && !home.blocked && home.status === 0 && !target.host.startsWith("www.")) {
    const wwwUrl = target.url.replace(`://${target.host}`, `://www.${target.host}`);
    const retryWww = await fetchPage(wwwUrl, { timeoutMs });
    if (retryWww.ok || retryWww.status > 0) home = retryWww;
  }

  // Attempt 3: Fallback to http:// if https failed at TLS/connection level
  if (!home.ok && !home.blocked && home.status === 0 && target.url.startsWith("https://")) {
    const httpUrl = target.url.replace(/^https:\/\//i, "http://");
    const retryHttp = await fetchPage(httpUrl, { timeoutMs });
    if (retryHttp.ok || retryHttp.status > 0) home = retryHttp;
  }

  if (!home.ok || !home.html) {
    return { ok: false, blocked: home.blocked, homepage: home, pages: [] };
  }

  const $home = cheerio.load(home.html);
  pages.push({ ...home, $: $home, isHomepage: true });

  const extraBudget = Math.max(0, Math.min(maxPagesPerDomain - 1, 7));
  if (extraBudget > 0) {
    const discovered = discoverContactSubpages($home, home.finalUrl, target.rootDomain, extraBudget);

    // If homepage didn't expose /contact link explicitly (e.g. JS-rendered nav), probe /contact as fallback
    const candidates = [...discovered];
    if (candidates.length === 0) {
      const origin = new URL(home.finalUrl).origin;
      candidates.push(`${origin}/contact`);
      if (extraBudget >= 2) candidates.push(`${origin}/about`);
    }

    const subResults = await Promise.all(
      candidates.slice(0, extraBudget).map((u) => fetchPage(u, { timeoutMs: Math.min(timeoutMs, 9_000) }))
    );

    const seenFinal = new Set([home.finalUrl.replace(/\/$/, "")]);
    for (const sub of subResults) {
      if (!sub.ok || !sub.html) continue;
      const norm = sub.finalUrl.replace(/\/$/, "");
      if (seenFinal.has(norm)) continue;
      seenFinal.add(norm);
      pages.push({ ...sub, $: cheerio.load(sub.html), isHomepage: false });
    }
  }

  return { ok: true, blocked: false, homepage: home, pages };
}
