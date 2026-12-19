/**
 * Apify Pay-Per-Event + MCP Actor entrypoint:
 * Website Contact, Email, Phone, DNS MX/SPF/DMARC & Tech Stack Enricher ($2.50 / 1k).
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { Actor, log } from "apify";
import { enrichSingleTarget } from "./enricher.js";

const DEFAULT_SAMPLE_DOMAINS = ["apify.com", "supabase.com", "allbirds.com"];

async function safeCharge(eventName, count = 1) {
  try {
    if (typeof Actor.charge === "function") {
      return (await Actor.charge({ eventName, count })) || { eventChargeLimitReached: false };
    }
  } catch (err) {
    log.debug(`PPE charge skipped locally (${eventName}): ${err.message}`);
  }
  return { eventChargeLimitReached: false };
}

function coerceTargetList(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === "string" && val.trim()) {
    return val
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function collectInputTargets(input = {}) {
  const raw = [];
  raw.push(...coerceTargetList(input.domains));
  raw.push(...coerceTargetList(input.startUrls));
  raw.push(...coerceTargetList(input.domain));
  raw.push(...coerceTargetList(input.url));

  // Deduplicate by trimmed lowercase string
  const seen = new Set();
  const unique = [];
  for (const item of raw) {
    const key =
      typeof item === "string"
        ? item.trim().toLowerCase()
        : String(item?.url || item?.domain || item?.website || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

async function runPool(items, concurrency, shouldStop, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length && !shouldStop()) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

export async function runActor() {
  await Actor.init();
  try {
    let input = {};
    try {
      input = (await Actor.getInput()) || {};
    } catch (err) {
      log.info("No INPUT record found; using default sample domains.", { reason: err?.message });
    }
    const maxPagesPerDomain = Math.max(1, Math.min(8, Number(input.maxPagesPerDomain) || 3));
    const concurrency = Math.max(1, Math.min(25, Number(input.concurrency) || 8));
    const includeDnsIntel = input.includeDnsIntel !== false;
    const includeTechStack = input.includeTechStack !== false;
    const timeoutMs = Math.max(4000, Math.min(30000, Number(input.timeoutMs) || 12000));
    const maxItems = input.maxItems ? Math.max(1, Number(input.maxItems)) : null;

    let targets = collectInputTargets(input);
    if (targets.length === 0) {
      log.info("No domains/startUrls provided; running default 3-domain sample batch.", {
        sampleDomains: DEFAULT_SAMPLE_DOMAINS,
      });
      targets = [...DEFAULT_SAMPLE_DOMAINS];
    }
    if (maxItems && targets.length > maxItems) {
      targets = targets.slice(0, maxItems);
    }

    log.info(`Starting pure-HTTP enrichment for ${targets.length} domain(s)`, {
      maxPagesPerDomain,
      concurrency,
      includeDnsIntel,
      includeTechStack,
    });

    const summary = {
      totalTargets: targets.length,
      enrichedCount: 0,
      dnsOnlyCount: 0,
      unreachableCount: 0,
      invalidCount: 0,
      domainsWithEmail: 0,
      domainsWithPhone: 0,
      domainsWithValidMx: 0,
      totalEmailsFound: 0,
      billableEventsCharged: 0,
      startedAt: new Date().toISOString(),
    };

    let budgetExhausted = false;

    await runPool(
      targets,
      concurrency,
      () => budgetExhausted,
      async (rawTarget) => {
        if (budgetExhausted) return;
        const record = await enrichSingleTarget(rawTarget, {
          maxPagesPerDomain,
          includeDnsIntel,
          includeTechStack,
          timeoutMs,
        });

        const { billable, ...publicRecord } = record;
        await Actor.pushData(publicRecord);

        if (record.status === "enriched") summary.enrichedCount++;
        else if (record.status === "dns_only") summary.dnsOnlyCount++;
        else if (record.status === "unreachable") summary.unreachableCount++;
        else summary.invalidCount++;

        if (record.emails?.length > 0) {
          summary.domainsWithEmail++;
          summary.totalEmailsFound += record.emails.length;
        }
        if (record.phones?.length > 0) summary.domainsWithPhone++;
        if (record.hasValidMx) summary.domainsWithValidMx++;

        if (billable) {
          const chargeRes = await safeCharge("domain-enriched", 1);
          summary.billableEventsCharged++;
          if (chargeRes?.eventChargeLimitReached) {
            budgetExhausted = true;
            log.info("Max total charge budget reached; stopping enrichment cleanly.");
          }
        }
      }
    );

    summary.finishedAt = new Date().toISOString();
    await Actor.setValue("SUMMARY", summary);
    log.info("Domain enrichment batch complete", summary);
    const statusText = `Enriched ${summary.enrichedCount}/${summary.totalTargets} domains (${summary.domainsWithEmail} with email, ${summary.domainsWithValidMx} valid MX)`;
    if (typeof Actor.setStatusMessage === "function") {
      await Actor.setStatusMessage(statusText);
    }
    await Actor.exit();
  } catch (err) {
    log.exception(err, "Domain enrichment Actor failed");
    await Actor.fail(err?.message || "Actor failed");
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();
if (isDirectRun) {
  runActor();
}
