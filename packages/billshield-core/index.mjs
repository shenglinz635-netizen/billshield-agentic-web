// billshield-core — Zero-dependency deterministic medical bill audit, raw-bill parser,
// PII egress redactor, HHS FPL / IRS 501(r) evaluator, and Web Crypto SHA-256 receipt verifier.
// Single source of truth shared by packages/billshield-core, billshield-desk, and feebench-oracle.

/**
 * 2026 HHS Federal Poverty Guidelines (48 Contiguous States and D.C.)
 * Source: https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines
 */
export const HHS_FPL_2026 = Object.freeze({
  year: 2026,
  region: "48 Contiguous States & D.C.",
  baseOnePersonUsd: 15960,
  additionalPersonUsd: 5680,
  sourceUrl: "https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines",
  citation: "HHS ASPE Poverty Guidelines (Contiguous U.S., reference baseline)",
});

/**
 * Valid CPT/HCPCS repeat-procedure modifiers explaining legitimate same-day repeat billing.
 */
export const REPEAT_MODIFIERS = Object.freeze(["59", "76", "77", "91", "XE", "XP", "XS", "XU", "LT", "RT"]);

/**
 * CMS NCCI Policy Manual Ch. I PTP-associated modifiers eligible when a pair's CCMI = 1.
 * Includes distinct-service (59, XE/XP/XS/XU, 25, 27, 91), global-surgery (24, 57, 58, 78, 79),
 * and anatomic-site (E1-E4, FA, F1-F9, TA, T1-T9, LT, RT, LC, LD, LM, RC, RI) modifiers.
 * Modifiers -76 and -77 are explicitly excluded (prohibited by CMS for NCCI PTP bypass).
 * Note: Triage screening only — verifying modifier placement (Column 1 vs 2) and clinical
 * documentation still requires full billing-coder review.
 */
export const NCCI_PTP_BYPASS_MODIFIERS = Object.freeze([
  "24", "25", "27", "57", "58", "59", "78", "79", "91",
  "E1", "E2", "E3", "E4",
  "FA", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9",
  "TA", "T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9",
  "LT", "RT", "LC", "LD", "LM", "RC", "RI",
  "XE", "XP", "XS", "XU",
]);

/**
 * Canonical JSON stringification with recursively sorted keys for deterministic SHA-256 digests.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

/**
 * Compute lowercase hex SHA-256 digest of a UTF-8 string using Web Crypto (browser & Node 22+).
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Format numeric USD as "$1,234.56".
 *
 * @param {number} amountUsd
 * @returns {string}
 */
export function formatUsd(amountUsd) {
  const safe = Number.isFinite(amountUsd) ? amountUsd : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Normalize a CPT / HCPCS code (uppercase alphanumeric).
 *
 * @param {string} code
 * @returns {string}
 */
export function normalizeCode(code) {
  return String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Normalize a CPT modifier (strip leading dash, uppercase).
 *
 * @param {string} mod
 * @returns {string}
 */
export function normalizeModifier(mod) {
  return String(mod || "").trim().toUpperCase().replace(/^-+/, "");
}

/**
 * Scrub PII (explicit private values + patient labels, emails, SSNs, phones, MRN/account IDs, DOBs)
 * from raw text. Returns redacted text plus itemized list of redactions for visual X-Ray display.
 *
 * @param {string} text
 * @param {string[]} [privateValues]
 * @returns {{ sanitized: string, redactedCount: number, redactions: Array<{ label: string, match: string }> }}
 */
export function scrubOutboundText(text, privateValues = []) {
  let out = String(text || "");
  const redactions = [];

  for (const secret of privateValues) {
    const clean = String(secret || "").trim();
    if (clean.length >= 2) {
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(escaped, "gi");
      out = out.replace(re, (m) => {
        redactions.push({ label: "PRIVATE_FIELD", match: m });
        return "[REDACTED_PRIVATE]";
      });
    }
  }

  const patterns = [
    { label: "SSN", re: /\b\d{3}-\d{2}-\d{4}\b/g },
    { label: "EMAIL", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
    { label: "PHONE", re: /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g },
    { label: "DOB", re: /\b(?:DOB|Date\s*of\s*Birth|Birth\s*Date)\s*[:#]\s*\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b/gi },
    { label: "PATIENT_NAME", re: /\b(?:Patient\s*Name|Member\s*Name|Guarantor|Patient)\s*:\s*([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+){1,2})/g },
    { label: "MRN_ACCOUNT", re: /\b(?:MRN|Account(?:\s*Number|\s*No\.?|\s*#)?|ACCT|Patient\s*ID|INV|CLM)\s*[:#-]\s*(?:[A-Z]{2,8}-)?[A-Z0-9-]*\d[A-Z0-9-]{2,18}\b/gi },
    { label: "MRN_ACCOUNT", re: /\b(?:ACCT|MRN|PAT|INV|CLM)-[A-Z0-9]*\d[A-Z0-9-]{2,16}\b/gi },
    { label: "ADDRESS", re: /\b\d{2,5}\s+[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Ln|Lane|Dr|Drive|Way|Ct)\b/g },
  ];

  for (const { label, re } of patterns) {
    out = out.replace(re, (m) => {
      redactions.push({ label, match: m });
      return `[REDACTED_${label}]`;
    });
  }

  return {
    sanitized: out.trim(),
    redactedCount: redactions.length,
    redactions,
  };
}

/**
 * Parse raw pasted hospital bill text or CSV entirely in-browser, scrubbing PII first
 * and extracting structured CPT/HCPCS charge lines.
 *
 * Supported formats per line:
 * - CSV: date,code,description,billedUsd,units,modifier,providerNetwork
 * - Free-form statement lines containing a 5-char CPT/HCPCS code (e.g. 99285, G0384, A0427)
 *   and a dollar amount (e.g. $1,290.00 or 1290.00).
 *
 * @param {string} rawText
 * @param {string[]} [privateValues]
 * @param {string} [defaultDate]
 * @returns {{ ok: boolean, lines: Array<object>, redactedText: string, redactions: Array<object>, skippedLines: number }}
 */
function splitCsvRow(row) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i];
    if (ch === "\"") {
      if (inQuotes && row[i + 1] === "\"") {
        cur += "\"";
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseDateValue(raw, fallback) {
  const isoMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(raw);
  if (isoMatch) return isoMatch[1];
  const usMatch = /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/.exec(raw);
  if (usMatch) return `${usMatch[3]}-${usMatch[1].padStart(2, "0")}-${usMatch[2].padStart(2, "0")}`;
  return fallback;
}

export function parseRawHospitalBill(rawText, privateValues = [], defaultDate = "2026-12-14") {
  const scrubbed = scrubOutboundText(rawText, privateValues);
  const rawLines = scrubbed.sanitized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parsed = [];
  let skippedLines = 0;

  const exactCodeRe = /^([A-Z]\d{4}|\d{5})(?:-([A-Z0-9]{2}))?$/i;
  const cptTokenRe = /\b([A-Z]\d{4}|\d{5})(?:-([A-Z0-9]{2}))?\b/;
  const isoDateRe = /\b(20\d{2}-\d{2}-\d{2})\b/;
  const usDateRe = /\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/;
  const dollarRe = /\$\s*([\d,]+(?:\.\d{1,2})?)/g;
  const plainAmountRe = /(?:^|[\s,|])([\d,]+(?:\.\d{2}))(?=$|[\s,|])/g;

  for (const row of rawLines) {
    // Skip CSV header rows
    if (/^(date|service.?date|cpt|code)[,\t|]/i.test(row)) {
      continue;
    }

    // 1. Structured CSV path: date,code,description,billedUsd[,units[,modifier[,providerNetwork]]]
    if (row.includes(",")) {
      const cols = splitCsvRow(row);
      const codeColIdx = cols.length >= 3 && exactCodeRe.test(cols[1]) ? 1 : (exactCodeRe.test(cols[0]) ? 0 : -1);
      if (codeColIdx !== -1) {
        const m = exactCodeRe.exec(cols[codeColIdx]);
        const date = codeColIdx === 1 ? parseDateValue(cols[0], defaultDate) : defaultDate;
        const descCol = cols[codeColIdx + 1] || "";
        const amtRaw = String(cols[codeColIdx + 2] || "").replace(/[$,\s]/g, "");
        const billedUsd = Number(amtRaw);
        if (Number.isFinite(billedUsd) && billedUsd > 0 && billedUsd <= 500000) {
          const unitsRaw = cols[codeColIdx + 3] !== undefined && cols[codeColIdx + 3] !== "" ? Number(cols[codeColIdx + 3]) : 1;
          const units = Number.isFinite(unitsRaw) && unitsRaw >= 1 && unitsRaw <= 99 ? Math.floor(unitsRaw) : 1;
          const modRaw = cols[codeColIdx + 4] || m[2] || "";
          const netRaw = cols[codeColIdx + 5] || "";
          const isOon = /\b(out[- ]of[- ]network|oon|non[- ]par|nonparticipating)\b/i.test(netRaw);
          parsed.push({
            date,
            code: m[1].toUpperCase(),
            description: descCol.replace(/\[REDACTED_[A-Z_]+\]/g, "").trim().slice(0, 120) || `Procedure ${m[1].toUpperCase()}`,
            modifier: normalizeModifier(modRaw),
            units,
            billedUsd: Math.round(billedUsd * 100) / 100,
            providerNetwork: isOon ? "out-of-network" : "in-network",
          });
          continue;
        }
      }
    }

    // 2. Free-form statement line path
    const date = parseDateValue(row, defaultDate);

    // Extract CPT/HCPCS code + optional inline modifier (e.g. 99285-25)
    const codeMatch = cptTokenRe.exec(row);
    if (!codeMatch) {
      skippedLines += 1;
      continue;
    }
    const code = codeMatch[1];
    let modifier = codeMatch[2] || "";

    // Extract billed dollar amount (prefer explicit $ amounts; fall back to trailing decimal amount)
    const dollarMatches = Array.from(row.matchAll(dollarRe)).map((m) => Number(m[1].replace(/,/g, "")));
    let billedUsd = dollarMatches.length > 0 ? dollarMatches[dollarMatches.length - 1] : NaN;
    if (!Number.isFinite(billedUsd)) {
      const plainMatches = Array.from(row.matchAll(plainAmountRe)).map((m) => Number(m[1].replace(/,/g, "")));
      if (plainMatches.length > 0) {
        billedUsd = plainMatches[plainMatches.length - 1];
      }
    }
    if (!Number.isFinite(billedUsd) || billedUsd <= 0 || billedUsd > 500000) {
      skippedLines += 1;
      continue;
    }

    const isOon = /\b(out[- ]of[- ]network|oon|non[- ]par|nonparticipating)\b/i.test(row);
    if (!modifier) {
      const modField = /\bmod(?:ifier)?[:\s-]+([A-Z0-9]{2})\b/i.exec(row);
      if (modField) modifier = normalizeModifier(modField[1]);
    }

    // Extract clean description by stripping date, code, money, network tags, and leftover empty parens
    let desc = row
      .replace(isoDateRe, " ")
      .replace(usDateRe, " ")
      .replace(cptTokenRe, " ")
      .replace(/\$\s*[\d,]+(?:\.\d{1,2})?/g, " ")
      .replace(/\b(?:out[- ]of[- ]network|in[- ]network|oon)\b/gi, " ")
      .replace(/\[REDACTED_[A-Z_]+\]/g, " ")
      .replace(/\(\s*\)/g, " ")
      .replace(/[,|\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);

    if (!desc) {
      desc = `Procedure ${code}`;
    }

    parsed.push({
      date,
      code,
      description: desc,
      modifier,
      units: 1,
      billedUsd: Math.round(billedUsd * 100) / 100,
      providerNetwork: isOon ? "out-of-network" : "in-network",
    });
  }

  return {
    ok: parsed.length > 0,
    lines: parsed,
    redactedText: scrubbed.sanitized,
    redactions: scrubbed.redactions,
    skippedLines,
  };
}

/**
 * Evaluate HHS Federal Poverty Level (FPL) % and IRS §501(r) nonprofit hospital Financial Assistance tier.
 *
 * @param {number} householdSize
 * @param {number} annualIncomeUsd
 * @param {boolean} [isNonprofitHospital]
 * @returns {object}
 */
export function evaluateCharityCare501r(householdSize, annualIncomeUsd, isNonprofitHospital = true) {
  const size = Math.max(1, Math.min(20, Math.floor(Number(householdSize) || 1)));
  const income = Math.max(0, Number(annualIncomeUsd) || 0);
  const fplThresholdUsd = HHS_FPL_2026.baseOnePersonUsd + (size - 1) * HHS_FPL_2026.additionalPersonUsd;
  const fplPercent = Math.round((income / fplThresholdUsd) * 1000) / 10;

  let tier = "above_typical_fap_threshold";
  let fplBand = "> 400% FPL";
  let estimatedDiscountRange = "0%–25% (prompt-pay / hardship)";
  let summary = `Household is at ${fplPercent}% of 2026 HHS FPL (${formatUsd(fplThresholdUsd)} baseline for ${size}). Above typical 400% FPL nonprofit charity-care caps; prompt-pay or catastrophic hardship discounts may still apply.`;

  if (!isNonprofitHospital) {
    tier = "for_profit_facility";
    fplBand = fplPercent <= 200 ? "<= 200% FPL" : fplPercent <= 400 ? "201%–400% FPL" : "> 400% FPL";
    estimatedDiscountRange = "State-dependent / self-pay discount";
    summary = `Facility is marked for-profit. Federal IRS §501(r) mandates apply only to 501(c)(3) nonprofit hospitals, though state laws (check FeeBench Oracle for your state) and self-pay discounts may still apply. Household FPL: ${fplPercent}%.`;
  } else if (fplPercent <= 200) {
    tier = "likely_full_charity_care";
    fplBand = "<= 200% FPL";
    estimatedDiscountRange = "100% (Full FAP Write-Off)";
    summary = `Likely eligible for 100% Charity Care write-off (${fplPercent}% FPL ≤ 200% FPL) under 26 U.S.C. §501(r)(4)-(5) at most 501(c)(3) nonprofit hospitals.`;
  } else if (fplPercent <= 400) {
    tier = "likely_sliding_scale_fap";
    fplBand = "201%–400% FPL";
    estimatedDiscountRange = "40%–85% (AGB / Sliding Scale)";
    summary = `Likely eligible for sliding-scale Financial Assistance (${fplPercent}% FPL, 201%–400% FPL) capped at Amounts Generally Billed (AGB) under 26 U.S.C. §501(r)(5).`;
  }

  return {
    householdSize: size,
    fplThresholdUsd,
    fplThresholdFormatted: formatUsd(fplThresholdUsd),
    fplPercent,
    fplBand,
    isNonprofitHospital: Boolean(isNonprofitHospital),
    tier,
    estimatedDiscountRange,
    summary,
    statute: "26 U.S.C. § 501(r)(4)-(6)",
    sourceUrl: "https://www.irs.gov/charities-non-profits/financial-assistance-policy-and-emergency-medical-care-policy-section-501r4",
  };
}

/**
 * Evaluate Federal No Surprises Act (NSA) protections deterministically from anonymous scenario flags.
 *
 * @param {object} scenario
 * @returns {object}
 */
export function evaluateNoSurprisesAct(scenario) {
  const protections = [];
  if (scenario.isEmergency) {
    protections.push({
      id: "nsa_emergency",
      title: "Emergency Services Balance-Billing Ban",
      statute: "42 U.S.C. § 300gg-111(a); 45 CFR § 149.110",
      sourceUrl: "https://www.cms.gov/nosurprises",
      explanation: "Emergency services must be billed at in-network cost-sharing rates without prior authorization; out-of-network emergency balance billing is prohibited.",
    });
  }
  if (scenario.inNetworkFacility && scenario.hasOutOfNetworkAncillary) {
    protections.push({
      id: "nsa_ancillary",
      title: "Out-of-Network Ancillary Provider Ban at In-Network Facility",
      statute: "42 U.S.C. § 300gg-111(b); 45 CFR § 149.120",
      sourceUrl: "https://www.cms.gov/nosurprises",
      explanation: "Out-of-network ancillary clinicians (anesthesiology, radiology, pathology, assistant surgeons) at an in-network hospital or ASC cannot balance-bill you or obtain a waiver.",
    });
  }
  if (scenario.hasOutOfNetworkAirAmbulance) {
    protections.push({
      id: "nsa_air_ambulance",
      title: "Out-of-Network Air Ambulance Balance-Billing Ban",
      statute: "42 U.S.C. § 300gg-112; 45 CFR § 149.130",
      sourceUrl: "https://www.cms.gov/nosurprises",
      explanation: "Out-of-network air ambulance providers (A0430/A0431) are prohibited from balance billing insured patients beyond in-network cost-sharing (note: ground ambulances are excluded federally and depend on state law).",
    });
  }
  const gfe = Number(scenario.goodFaithEstimateUsd || 0);
  const billed = Number(scenario.totalBilledUsd || 0);
  if (scenario.isUninsuredOrSelfPay && gfe > 0 && billed - gfe >= 400) {
    const overage = Math.round((billed - gfe) * 100) / 100;
    protections.push({
      id: "nsa_gfe_dispute",
      title: "Good Faith Estimate (GFE) ≥ $400 Dispute Right",
      statute: "42 U.S.C. § 300gg-136; 45 CFR § 149.620",
      sourceUrl: "https://www.cms.gov/nosurprises/consumers/understanding-costs-in-advance",
      explanation: `Billed total (${formatUsd(billed)}) exceeds written Good Faith Estimate (${formatUsd(gfe)}) by ${formatUsd(overage)} (≥ $400 threshold), eligible for federal Patient-Provider Dispute Resolution within 120 calendar days.`,
    });
  }
  return {
    protected: protections.length > 0,
    protections,
    helpdesk: "CMS No Surprises Help Desk: 1-800-985-3059",
  };
}

/**
 * Audit itemized medical bill line items deterministically against a benchmark table and NCCI rule set.
 * Flags codes not present in the local baseline so the visitor/assistant knows exactly which codes
 * require cross-origin lookup on FeeBench Oracle (along with state GPCI & state statutory checks).
 *
 * @param {object} params
 * @returns {object}
 */
export function auditMedicalBill({ lines, benchmarks, ncciPairs, context = {}, privateHousehold = null, gpciMultiplier = 1.0 }) {
  const mult = Number.isFinite(gpciMultiplier) && gpciMultiplier > 0 ? gpciMultiplier : 1.0;

  const normalizedLines = (lines || []).map((line, index) => {
    const code = normalizeCode(line.code);
    const modifier = normalizeModifier(line.modifier);
    const units = Math.max(1, Math.floor(Number(line.units) || 1));
    const billedUsd = Math.round(Math.max(0, Number(line.billedUsd) || 0) * 100) / 100;
    const bench = benchmarks[code] || null;
    const medicareUnitUsd = bench ? Math.round(bench.medicareUsd * mult * 100) / 100 : null;
    const medicareTotalUsd = bench ? Math.round(medicareUnitUsd * units * 100) / 100 : null;
    const fairTargetUsd = bench ? Math.round(medicareTotalUsd * 1.6 * 100) / 100 : null;
    const markupRatio = bench && medicareTotalUsd > 0
      ? Math.round((billedUsd / medicareTotalUsd) * 100) / 100
      : null;

    return {
      lineId: line.lineId || `L${index + 1}`,
      date: String(line.date || ""),
      code,
      description: String(line.description || (bench ? bench.description : `Procedure ${code}`)),
      modifier,
      units,
      billedUsd,
      billedFormatted: formatUsd(billedUsd),
      providerNetwork: line.providerNetwork === "out-of-network" ? "out-of-network" : "in-network",
      benchmarkFound: Boolean(bench),
      needsOracleLookup: !bench,
      medicareUnitUsd,
      medicareTotalUsd,
      medicareTotalFormatted: medicareTotalUsd !== null ? formatUsd(medicareTotalUsd) : "Ask Oracle",
      fairTargetUsd,
      fairTargetFormatted: fairTargetUsd !== null ? formatUsd(fairTargetUsd) : "Ask Oracle",
      markupRatio,
      category: bench ? bench.category : "Extended / Oracle",
      source: bench ? bench.source : null,
    };
  });

  const findings = [];
  let totalBilledUsd = 0;
  let totalMedicareUsd = 0;
  let benchmarkedBilledUsd = 0;
  let duplicateSavingsUsd = 0;
  let unbundlingSavingsUsd = 0;
  let markupReductionUsd = 0;
  const flaggedForRemoval = new Set();

  for (const line of normalizedLines) {
    totalBilledUsd += line.billedUsd;
    if (line.benchmarkFound) {
      totalMedicareUsd += line.medicareTotalUsd;
      benchmarkedBilledUsd += line.billedUsd;
    }
  }
  totalBilledUsd = Math.round(totalBilledUsd * 100) / 100;
  totalMedicareUsd = Math.round(totalMedicareUsd * 100) / 100;
  benchmarkedBilledUsd = Math.round(benchmarkedBilledUsd * 100) / 100;

  // 1. Exact duplicate CPT on same date without repeat modifier
  const seen = new Map();
  for (const line of normalizedLines) {
    const key = `${line.date}::${line.code}`;
    if (seen.has(key)) {
      const first = seen.get(key);
      const hasRepeatMod = REPEAT_MODIFIERS.includes(line.modifier) || REPEAT_MODIFIERS.includes(first.modifier);
      if (!hasRepeatMod) {
        duplicateSavingsUsd += line.billedUsd;
        flaggedForRemoval.add(line.lineId);
        findings.push({
          id: `dup_${line.lineId}`,
          severity: "high",
          kind: "duplicate_charge",
          codes: [line.code],
          lineIds: [first.lineId, line.lineId],
          estimatedOverchargeUsd: line.billedUsd,
          estimatedOverchargeFormatted: formatUsd(line.billedUsd),
          title: `Duplicate CPT ${line.code} on ${line.date || "same date"}`,
          evidence: `Line ${line.lineId} repeats CPT ${line.code} (${line.description}) for ${line.billedFormatted} on the same service date as ${first.lineId} without a repeat modifier (-59, -76, -77, -91, or X-modifier).`,
          actionStep: `Request billing audit removal of duplicate line ${line.lineId} (${line.billedFormatted}).`,
          citation: "CMS NCCI Policy Manual Ch. I (Duplicate Services)",
        });
      }
    } else {
      seen.set(key, line);
    }
  }

  // 2. NCCI Column 1 / Column 2 unbundling edits on same date
  const byDate = new Map();
  for (const line of normalizedLines) {
    const arr = byDate.get(line.date) || [];
    arr.push(line);
    byDate.set(line.date, arr);
  }
  for (const [date, dateLines] of byDate.entries()) {
    const codeIndex = new Map();
    for (const l of dateLines) {
      if (!codeIndex.has(l.code)) codeIndex.set(l.code, []);
      codeIndex.get(l.code).push(l);
    }
    for (const pair of ncciPairs || []) {
      const c1 = codeIndex.get(pair.column1);
      const c2 = codeIndex.get(pair.column2);
      if (c1 && c2) {
        const ccmi = pair.ccmi !== undefined ? pair.ccmi : (pair.modifierAllowed ? 1 : 0);
        // CMS CCMI = 9 indicates N/A (typically deleted edit where effective date == deletion date)
        if (ccmi === 9) continue;
        // Fail-closed for multiple Column 1 lines: only auto-bypass an unmodified Column 2 line when
        // ALL Column 1 lines carry a valid NCCI PTP modifier (a single modified C1 line must NOT
        // silently exempt C2 lines paired with separate unmodified C1 lines!).
        const c1AllValidMod = c1.every((l) => NCCI_PTP_BYPASS_MODIFIERS.includes(l.modifier));
        const c1SomeValidMod = c1.some((l) => NCCI_PTP_BYPASS_MODIFIERS.includes(l.modifier));
        for (const item of c2) {
          const itemHasValidMod = NCCI_PTP_BYPASS_MODIFIERS.includes(item.modifier);
          const bypassed = ccmi === 1 && (itemHasValidMod || c1AllValidMod);
          if (!bypassed) {
            const mixedC1ManualReview = ccmi === 1 && c1SomeValidMod && !c1AllValidMod && !itemHasValidMod;
            if (!mixedC1ManualReview && !flaggedForRemoval.has(item.lineId)) {
              unbundlingSavingsUsd += item.billedUsd;
              flaggedForRemoval.add(item.lineId);
            }
            findings.push({
              id: `ncci_${pair.column1}_${pair.column2}_${item.lineId}`,
              severity: mixedC1ManualReview ? "medium" : "high",
              kind: "ncci_unbundling",
              codes: [pair.column1, pair.column2],
              lineIds: [c1[0].lineId, item.lineId],
              estimatedOverchargeUsd: mixedC1ManualReview ? 0 : item.billedUsd,
              estimatedOverchargeFormatted: mixedC1ManualReview ? "Manual Review" : formatUsd(item.billedUsd),
              title: mixedC1ManualReview
                ? `Manual Coding Review Needed: ${pair.column2} with mixed modified/unmodified ${pair.column1}`
                : `NCCI Unbundling Conflict: ${pair.column2} bundled into ${pair.column1}`,
              evidence: mixedC1ManualReview
                ? `On ${date || "same date"}, multiple CPT ${pair.column1} lines exist (some modified, some unmodified) alongside unmodified CPT ${pair.column2} (${item.billedFormatted}). A modifier on one Column 1 line does not automatically exempt other service pairs without per-service clinical review.`
                : `On ${date || "same date"}, CPT ${pair.column2} (${item.billedFormatted}) was billed alongside comprehensive CPT ${pair.column1}. ${pair.rationale}`,
              actionStep: mixedC1ManualReview
                ? `Verify per-service modifier pairing and clinical documentation for ${item.lineId} (${pair.column2}) against each ${pair.column1} line before disputing.`
                : `Cite ${pair.citation} and request removal of unbundled CPT ${pair.column2} (${item.billedFormatted}).`,
              citation: pair.citation,
            });
          }
        }
      }
    }
  }

  // 3. Extreme markup (> 3.0x CMS Medicare benchmark)
  for (const line of normalizedLines) {
    if (line.benchmarkFound && line.markupRatio !== null && line.markupRatio >= 3.0 && !flaggedForRemoval.has(line.lineId)) {
      const reduction = Math.max(0, Math.round((line.billedUsd - line.fairTargetUsd) * 100) / 100);
      markupReductionUsd += reduction;
      findings.push({
        id: `markup_${line.lineId}`,
        severity: line.markupRatio >= 5.0 ? "high" : "medium",
        kind: "extreme_markup",
        codes: [line.code],
        lineIds: [line.lineId],
        estimatedOverchargeUsd: reduction,
        estimatedOverchargeFormatted: formatUsd(reduction),
        title: `CPT ${line.code} billed at ${line.markupRatio}x CMS Medicare`,
        evidence: `Line ${line.lineId} (${line.description}) is billed at ${line.billedFormatted} vs ${line.medicareTotalFormatted} CMS Medicare reference (${line.markupRatio}x). Illustrative 160% Medicare negotiation benchmark (non-statutory heuristic): ${line.fairTargetFormatted}.`,
        actionStep: `Use 150%–200% of Medicare (${line.fairTargetFormatted}) as an illustrative negotiation reference (not a statutory cap), potential reduction of ${formatUsd(reduction)}.`,
        citation: line.source || "CMS MPFS / OPPS Reference (cms.gov)",
      });
    }
  }

  // 4. Out-of-network ancillary / No Surprises Act check
  // Note: Federal No Surprises Act covers emergency care, OON ancillary clinicians at in-network
  // facilities, and AIR ambulances (A0430/A0431) — NOT ground ambulances (A0425/A0427/A0429),
  // which rely on state-level laws (e.g., CA AB 716) checked via FeeBench Oracle.
  const GROUND_AMBULANCE_CODES = new Set(["A0425", "A0427", "A0429"]);
  const AIR_AMBULANCE_CODES = new Set(["A0430", "A0431"]);
  const hasOutOfNetworkAirAmbulance = normalizedLines.some(
    (l) => l.providerNetwork === "out-of-network" && AIR_AMBULANCE_CODES.has(l.code),
  );
  const hasOutOfNetworkAncillary = normalizedLines.some(
    (l) => l.providerNetwork === "out-of-network"
      && !GROUND_AMBULANCE_CODES.has(l.code)
      && !AIR_AMBULANCE_CODES.has(l.code)
      && (
        ["Anesthesia", "Radiology", "Pathology", "Emergency"].includes(l.category)
        || /^0\d{4}$/.test(l.code)
        || /^7\d{4}$/.test(l.code)
        || /^8\d{4}$/.test(l.code)
      ),
  );
  const nsa = evaluateNoSurprisesAct({
    isEmergency: Boolean(context.isEmergency),
    inNetworkFacility: Boolean(context.inNetworkFacility),
    hasOutOfNetworkAncillary,
    hasOutOfNetworkAirAmbulance,
    isUninsuredOrSelfPay: Boolean(context.isUninsuredOrSelfPay),
    goodFaithEstimateUsd: Number(context.goodFaithEstimateUsd || 0),
    totalBilledUsd,
  });
  const nsaEligibleOon = normalizedLines.filter(
    (l) => l.providerNetwork === "out-of-network" && !GROUND_AMBULANCE_CODES.has(l.code),
  );
  for (const prot of nsa.protections) {
    findings.push({
      id: prot.id,
      severity: "high",
      kind: "federal_protection",
      codes: nsaEligibleOon.map((l) => l.code),
      lineIds: nsaEligibleOon.map((l) => l.lineId),
      estimatedOverchargeUsd: 0,
      estimatedOverchargeFormatted: "Balance-billing prohibited",
      title: `Federal Protection: ${prot.title}`,
      evidence: prot.explanation,
      actionStep: `Cite ${prot.statute} in writing; escalate to CMS No Surprises Help Desk (1-800-985-3059) if refused.`,
      citation: prot.statute,
    });
  }
  const oonGroundAmbulances = normalizedLines.filter(
    (l) => l.providerNetwork === "out-of-network" && GROUND_AMBULANCE_CODES.has(l.code),
  );
  if (oonGroundAmbulances.length > 0) {
    findings.push({
      id: "STATE_GROUND_AMBULANCE_NOTE",
      severity: "medium",
      kind: "state_protection_check",
      codes: oonGroundAmbulances.map((l) => l.code),
      lineIds: oonGroundAmbulances.map((l) => l.lineId),
      estimatedOverchargeUsd: 0,
      estimatedOverchargeFormatted: "Check State Law",
      title: "Ground Ambulance Excluded From Federal No Surprises Act — Verify State Cap",
      evidence: `Line(s) ${oonGroundAmbulances.map((l) => `${l.lineId} (${l.code})`).join(", ")} are out-of-network ground ambulance charges. Federal 42 U.S.C. § 300gg-111 excludes ground ambulances; balance-billing caps depend on state statutes (such as CA AB 716, CO, NY, or TX).`,
      actionStep: "Ask FeeBench Oracle (Origin B) to verify state-level ground ambulance balance-billing caps for this encounter state.",
      citation: "Federal NSA Ground Ambulance Exclusion · State Statutes via FeeBench Oracle",
    });
  }

  // 5. Optional browser-local IRS §501(r) Charity Care check
  let charityCare = null;
  if (privateHousehold && Number(privateHousehold.householdSize) > 0 && Number.isFinite(Number(privateHousehold.annualIncomeUsd))) {
    charityCare = evaluateCharityCare501r(
      privateHousehold.householdSize,
      privateHousehold.annualIncomeUsd,
      context.isNonprofitHospital !== false,
    );
  }

  const unlistedCodes = Array.from(new Set(normalizedLines.filter((l) => !l.benchmarkFound).map((l) => l.code)));
  const stateCode = String(context.stateCode || "CA").trim().toUpperCase().slice(0, 2);

  duplicateSavingsUsd = Math.round(duplicateSavingsUsd * 100) / 100;
  unbundlingSavingsUsd = Math.round(unbundlingSavingsUsd * 100) / 100;
  markupReductionUsd = Math.round(markupReductionUsd * 100) / 100;
  const totalDisputableUsd = Math.round((duplicateSavingsUsd + unbundlingSavingsUsd + markupReductionUsd) * 100) / 100;
  const estimatedFairTotalUsd = Math.max(0, Math.round((totalBilledUsd - totalDisputableUsd) * 100) / 100);
  const overallMarkupRatio = totalMedicareUsd > 0
    ? Math.round((benchmarkedBilledUsd / totalMedicareUsd) * 100) / 100
    : null;

  const uniqueCodes = Array.from(new Set(normalizedLines.map((l) => l.code)));
  const focusCodes = unlistedCodes.length > 0 ? unlistedCodes : uniqueCodes.slice(0, 6);
  const peerPreviewRaw = `Verify ${stateCode} GPCI & state laws + CPT ${focusCodes.join(",")} benchmarks & NCCI (${context.isEmergency ? "ED" : "non-ED"}, ${context.isNonprofitHospital ? "501r" : "FP"})`;
  const anonymizedPeerQueryPreview = peerPreviewRaw.length > 138 ? `${peerPreviewRaw.slice(0, 135)}...` : peerPreviewRaw;

  return {
    ok: true,
    lineCount: normalizedLines.length,
    lines: normalizedLines,
    unlistedLocalCodes: unlistedCodes,
    stateCode,
    needsOracleReasons: [
      ...(unlistedCodes.length > 0 ? [`${unlistedCodes.length} code(s) (${unlistedCodes.join(", ")}) are outside BillShield's compact 16-code local baseline and require FeeBench Oracle's 178 CMS CPT/HCPCS registry.`] : []),
      `${stateCode} regional CMS GPCI adjustment & ${stateCode} state medical-debt/charity-care laws are published exclusively by FeeBench Oracle.`,
    ],
    summary: {
      totalBilledUsd,
      totalBilledFormatted: formatUsd(totalBilledUsd),
      totalMedicareUsd,
      totalMedicareFormatted: formatUsd(totalMedicareUsd),
      overallMarkupRatio,
      duplicateSavingsUsd,
      duplicateSavingsFormatted: formatUsd(duplicateSavingsUsd),
      unbundlingSavingsUsd,
      unbundlingSavingsFormatted: formatUsd(unbundlingSavingsUsd),
      markupReductionUsd,
      markupReductionFormatted: formatUsd(markupReductionUsd),
      totalDisputableUsd,
      totalDisputableFormatted: formatUsd(totalDisputableUsd),
      estimatedFairTotalUsd,
      estimatedFairTotalFormatted: formatUsd(estimatedFairTotalUsd),
      highSeverityCount: findings.filter((f) => f.severity === "high").length,
      findingCount: findings.length,
      unlistedCodeCount: unlistedCodes.length,
    },
    findings,
    noSurprisesAct: nsa,
    charityCare501r: charityCare,
    anonymizedPeerQueryPreview,
  };
}

/**
 * Build a formal ready-to-send hospital dispute letter, embedding the SHA-256 receipt
 * fingerprint when a dispute packet has been sealed.
 *
 * @param {object} params
 * @returns {string}
 */
export function buildDisputeLetterText({ facilityName, serviceDate, audit, disputeBasis, patientLabel, accountLabel, sealedReceipt = null }) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines = [
    `Date: ${dateStr}`,
    `To: Patient Financial Services / Billing Audit Department, ${facilityName || "Hospital Billing Department"}`,
    `Patient: ${patientLabel || "[Insert Patient Name Locally Before Printing]"}`,
    `Account / Statement Reference: ${accountLabel || "[Insert Account # Locally Before Printing]"}`,
    `Date of Service: ${serviceDate || "See attached statement"}`,
    `Encounter State: ${audit.stateCode || "US"}`,
    ...(sealedReceipt ? [
      `Audit Receipt ID: ${sealedReceipt.receiptId} (Sealed ${sealedReceipt.sealedAt})`,
      `Tamper-Evident SHA-256: ${sealedReceipt.sha256}`,
    ] : []),
    "",
    `RE: Formal Itemized Bill Dispute, Coding Audit & Statutory Protections Notice (${disputeBasis})`,
    "",
    "Dear Billing Audit Team,",
    "",
    `I am formally disputing charges totaling ${audit.summary.totalBilledFormatted} on the statement referenced above. Please place this account on billing and collections hold while you review the following documented discrepancies (estimated locally verified disputable amount: ${audit.summary.totalDisputableFormatted}):`,
    "",
  ];

  audit.findings.forEach((f, idx) => {
    lines.push(`${idx + 1}. ${f.title}`);
    lines.push(`   Evidence: ${f.evidence}`);
    lines.push(`   Requested Action: ${f.actionStep}`);
    lines.push(`   Reference: ${f.citation}`);
    lines.push("");
  });

  if (audit.unlistedLocalCodes && audit.unlistedLocalCodes.length > 0) {
    lines.push(`Additional Codes Flagged for Extended CMS/State Verification (${audit.stateCode}): ${audit.unlistedLocalCodes.join(", ")}`);
    lines.push("");
  }

  if (audit.charityCare501r && audit.charityCare501r.isNonprofitHospital) {
    lines.push("Financial Assistance Policy (IRS § 501(r)(4)) Request:");
    lines.push("   Please also provide a copy of your written Financial Assistance Policy (FAP) and application pursuant to 26 U.S.C. § 501(r)(4)-(6), and suspend any Extraordinary Collection Actions (ECAs) during eligibility review.");
    lines.push("");
  }

  lines.push("Please provide a written response and an itemized UB-04 / CMS-1500 corrected statement within 30 calendar days.");
  lines.push("");
  lines.push("Sincerely,");
  lines.push(patientLabel || "[Patient / Authorized Representative]");
  return lines.join("\n");
}

/**
 * Seal an audit dispute packet with a deterministic SHA-256 integrity hash (tamper-evident).
 *
 * @param {object} payload
 * @returns {Promise<{ receiptId: string, sealedAt: string, sha256: string, payload: object }>}
 */
export async function sealAuditReceipt(payload) {
  const sealedAt = payload.sealedAt || new Date().toISOString();
  const body = {
    schemaVersion: payload.schemaVersion || "billshield-receipt/v1",
    piiIncludedInHash: payload.piiIncludedInHash === undefined ? false : payload.piiIncludedInHash,
    ...payload,
    sealedAt,
  };
  const sha256 = await sha256Hex(canonicalJson(body));
  return {
    receiptId: `BSD-${sha256.slice(0, 8).toUpperCase()}`,
    sealedAt,
    sha256,
    payload: body,
  };
}

/**
 * Verify a previously sealed receipt against its SHA-256 digest (fail-closed on 1-byte tamper
 * or schema/required-field drift). Integrity verification & tamper detection only — not a digital signature.
 *
 * @param {{ receiptId?: string, sha256: string, payload: object }} receipt
 * @returns {Promise<{ valid: boolean, reason: string, expectedSha256: string, computedSha256: string, receiptId: string }>}
 */
export async function verifyAuditReceipt(receipt) {
  if (
    !receipt
    || typeof receipt !== "object"
    || typeof receipt.receiptId !== "string"
    || !receipt.receiptId.trim()
    || typeof receipt.sealedAt !== "string"
    || !receipt.sealedAt.trim()
    || typeof receipt.sha256 !== "string"
    || !/^[0-9a-f]{64}$/.test(receipt.sha256)
    || !receipt.payload
    || typeof receipt.payload !== "object"
    || Array.isArray(receipt.payload)
  ) {
    return {
      valid: false,
      reason: "Invalid receipt JSON: expected receiptId, sealedAt, 64-char hex sha256, and payload object.",
      expectedSha256: typeof receipt?.sha256 === "string" ? receipt.sha256 : "",
      computedSha256: "",
      receiptId: typeof receipt?.receiptId === "string" ? receipt.receiptId : "",
    };
  }
  const p = receipt.payload;
  if (p.schemaVersion !== "billshield-receipt/v1") {
    return {
      valid: false,
      reason: `SCHEMA REJECTED (fail-closed): unsupported or missing schemaVersion "${String(p.schemaVersion ?? "")}" (expected "billshield-receipt/v1").`,
      expectedSha256: receipt.sha256,
      computedSha256: "",
      receiptId: receipt.receiptId,
    };
  }
  if (
    typeof p.facilityName !== "string" || !p.facilityName.trim()
    || typeof p.totalBilledUsd !== "number" || !Number.isFinite(p.totalBilledUsd) || p.totalBilledUsd < 0
    || p.piiIncludedInHash !== false
  ) {
    return {
      valid: false,
      reason: "SCHEMA REJECTED (fail-closed): payload missing required facilityName, finite totalBilledUsd, or piiIncludedInHash === false.",
      expectedSha256: receipt.sha256,
      computedSha256: "",
      receiptId: receipt.receiptId,
    };
  }
  const computedSha256 = await sha256Hex(canonicalJson(p));
  const expectedId = `BSD-${computedSha256.slice(0, 8).toUpperCase()}`;
  const hashMatches = computedSha256 === receipt.sha256;
  const idMatches = receipt.receiptId === expectedId;
  const timestampMatches = receipt.sealedAt === p.sealedAt;
  const valid = hashMatches && idMatches && timestampMatches;
  let reason = `SHA-256 integrity verified intact (0-byte drift; receipt ${expectedId}).`;
  if (!hashMatches) {
    reason = "TAMPER DETECTED (fail-closed): computed SHA-256 digest does not match sealed receipt.";
  } else if (!idMatches) {
    reason = `TAMPER DETECTED (fail-closed): receiptId "${receipt.receiptId}" does not match digest prefix "${expectedId}".`;
  } else if (!timestampMatches) {
    reason = "TAMPER DETECTED (fail-closed): top-level sealedAt does not match sealed payload.sealedAt.";
  }
  return {
    valid,
    reason,
    expectedSha256: receipt.sha256,
    computedSha256,
    receiptId: receipt.receiptId,
  };
}
