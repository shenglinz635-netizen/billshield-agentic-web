// FeeBench Oracle — Deterministic CMS Medicare lookup (with 50-state GPCI),
// 30-rule NCCI PTP checker, Federal NSA/501(r) + 15-state statutory checker,
// and independent cross-origin BillShield SHA-256 receipt verifier.
import { OracleData } from "./oracle-data.js";
import { formatUsd, normalizeCode, sha256Hex, verifyAuditReceipt } from "./billshield-core.js";

export class OracleEngine {
  static getCatalog() {
    const codes = Object.values(OracleData.BENCHMARKS).map((entry) => ({
      code: entry.code,
      description: entry.description,
      category: entry.category,
      medicareUsd: entry.medicareUsd,
      medicareFormatted: formatUsd(entry.medicareUsd),
      typicalCommercialUsd: entry.typicalCommercialUsd,
      typicalCommercialFormatted: formatUsd(entry.typicalCommercialUsd),
      source: entry.source,
    }));
    const categories = Array.from(new Set(codes.map((c) => c.category))).sort();
    return {
      ok: true,
      version: OracleData.VERSION,
      publishedDate: OracleData.PUBLISHED_DATE,
      disclaimer: OracleData.DISCLAIMER,
      codeCount: codes.length,
      ncciRuleCount: OracleData.NCCI_PAIRS.length,
      stateGpciCount: Object.keys(OracleData.STATE_GPCI).length,
      stateStatuteCount: Object.keys(OracleData.STATE_PROTECTIONS).length,
      supportedStatuteStates: Object.keys(OracleData.STATE_PROTECTIONS),
      categories,
      codes,
      provenance: OracleData.DATASET_PROVENANCE,
      sources: OracleData.SOURCES,
    };
  }

  /**
   * Look up CPT/HCPCS benchmarks, optionally adjusted by a U.S. state's CMS GPCI multiplier.
   *
   * @param {string[]} codes
   * @param {string} [stateCode]
   */
  static lookupBenchmarks(codes, stateCode = "") {
    if (!Array.isArray(codes) || codes.length === 0) {
      return { ok: false, reason: "Provide at least one CPT or HCPCS code (for example 43239 or 99285).", field: "codes" };
    }
    const cleanCodes = codes.map(normalizeCode).filter(Boolean);
    if (cleanCodes.length === 0) {
      return { ok: false, reason: "No valid CPT/HCPCS codes were provided.", field: "codes" };
    }

    const rawSt = String(stateCode || "").trim().toUpperCase();
    let gpciEntry = null;
    if (rawSt) {
      if (!Object.hasOwn(OracleData.STATE_GPCI, rawSt)) {
        return {
          ok: false,
          reason: `Unknown U.S. state or DC code "${rawSt}". Provide a valid 2-letter code (50 U.S. states + DC) or omit stateCode for national baseline.`,
          field: "stateCode",
        };
      }
      gpciEntry = OracleData.STATE_GPCI[rawSt];
    }
    const stateMultiplier = gpciEntry ? gpciEntry.gpci : 1.0;

    const found = [];
    const notFound = [];

    for (const code of cleanCodes) {
      const entry = OracleData.BENCHMARKS[code];
      if (!entry) {
        notFound.push(code);
        continue;
      }
      // Restrict illustrative state composite regional multiplier strictly to CMS MPFS physician codes.
      // CLFS (labs), OPPS (hospital outpatient), AFS (ambulance), Anesthesia, ASP, and Status B remain national 1.0x.
      const srcUpper = String(entry.source || "").toUpperCase();
      const isMpfs = srcUpper.includes("MPFS");
      const appliedMultiplier = isMpfs ? stateMultiplier : 1.0;
      const adjustedMedicareUsd = Math.round(entry.medicareUsd * appliedMultiplier * 100) / 100;
      const fairTarget160Usd = Math.round(adjustedMedicareUsd * 1.6 * 100) / 100;
      found.push({
        code: entry.code,
        description: entry.description,
        category: entry.category,
        feeSchedule: isMpfs
          ? "CMS MPFS (Illustrative Regional Reference — approx. state composite, not locality Work/PE/MP payment)"
          : `${entry.source} (National Reference — MPFS GPCI not applied)`,
        nationalMedicareUsd: entry.medicareUsd,
        nationalMedicareFormatted: formatUsd(entry.medicareUsd),
        gpciApplied: isMpfs && Boolean(gpciEntry),
        gpciMultiplier: appliedMultiplier,
        illustrativeRegionalRefUsd: adjustedMedicareUsd,
        illustrativeRegionalRefFormatted: formatUsd(adjustedMedicareUsd),
        adjustedMedicareUsd,
        adjustedMedicareFormatted: formatUsd(adjustedMedicareUsd),
        fairTarget160Usd,
        fairTarget160Formatted: formatUsd(fairTarget160Usd),
        negotiationHeuristicNote: "160% Medicare is an illustrative negotiation heuristic, not a statutory rate cap.",
        typicalCommercialUsd: entry.typicalCommercialUsd,
        typicalCommercialFormatted: formatUsd(entry.typicalCommercialUsd),
        source: entry.source,
      });
    }

    return {
      ok: true,
      version: OracleData.VERSION,
      stateApplied: gpciEntry ? { code: rawSt, name: gpciEntry.state, compositeGpciEstimate: gpciEntry.gpci, gpciMultiplier: gpciEntry.gpci } : null,
      gpciMethodology: "Illustrative Regional Reference (approx. state composite applied to MPFS codes only — NOT official CMS locality-level 3-part Work/PE/MP GPCI payment; CLFS, OPPS, AFS, Anesthesia, and ASP codes stay at national 1.0x).",
      foundCount: found.length,
      found,
      notFound,
      disclaimer: OracleData.DISCLAIMER,
    };
  }

  static checkNcciPairs(codes) {
    if (!Array.isArray(codes) || codes.length < 2) {
      return {
        ok: false,
        reason: "Provide at least two CPT/HCPCS codes billed on the same date to check NCCI bundling rules.",
        field: "codes",
      };
    }
    const cleanSet = new Set(codes.map(normalizeCode).filter(Boolean));
    const conflicts = [];
    for (const pair of OracleData.NCCI_PAIRS) {
      if (cleanSet.has(pair.column1) && cleanSet.has(pair.column2)) {
        conflicts.push({
          column1: pair.column1,
          column1Description: OracleData.BENCHMARKS[pair.column1]?.description || pair.column1,
          column2: pair.column2,
          column2Description: OracleData.BENCHMARKS[pair.column2]?.description || pair.column2,
          ruleType: pair.ruleType || "CMS NCCI PTP Edit",
          ccmi: pair.ccmi ?? (pair.modifierAllowed ? 1 : 0),
          modifierAllowed: pair.modifierAllowed,
          rationale: pair.rationale,
          citation: pair.citation,
        });
      }
    }

    return {
      ok: true,
      version: OracleData.VERSION,
      checkedCodes: Array.from(cleanSet),
      conflictCount: conflicts.length,
      conflicts,
      screeningScope: "30-rule curated code-pair triage screener (does not evaluate per-line modifiers, CCMI, effective/termination dates, or practitioner vs. hospital PTP table selection; modifier-aware screening runs locally in BillShield Desk).",
      note: conflicts.length > 0
        ? "One or more curated CMS NCCI / OPPS / Status B bundling rules match these same-day codes (verify modifier documentation before disputing)."
        : "No bundling conflict found in FeeBench Oracle's 30-rule curated code-pair screener for these codes.",
      sourceUrl: "https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits",
    };
  }

  static checkFederalProtections(flags = {}) {
    const matched = [];
    if (flags.isEmergency) matched.push(OracleData.FEDERAL_CLAUSES.nsa_emergency);
    if (flags.inNetworkFacility && flags.hasOutOfNetworkAncillary) matched.push(OracleData.FEDERAL_CLAUSES.nsa_ancillary);
    if (flags.isUninsuredOrSelfPay && flags.exceedsGoodFaithEstimateBy400) matched.push(OracleData.FEDERAL_CLAUSES.nsa_gfe);
    if (flags.isNonprofitHospital) matched.push(OracleData.FEDERAL_CLAUSES.irs_501r);

    const st = String(flags.stateCode || "").trim().toUpperCase().slice(0, 2);
    const stateLaw = st && Object.hasOwn(OracleData.STATE_PROTECTIONS, st) ? OracleData.STATE_PROTECTIONS[st] : null;
    const stateGpci = st && Object.hasOwn(OracleData.STATE_GPCI, st) ? OracleData.STATE_GPCI[st] : null;

    return {
      ok: true,
      version: OracleData.VERSION,
      protectionCount: matched.length,
      protections: matched,
      stateCode: st || null,
      stateGpci,
      stateProtections: stateLaw || (st ? { note: `No state-specific summary in this oracle for ${st}; federal No Surprises Act and IRS 501(r) rules still apply.` } : null),
      helpdesk: "CMS No Surprises Help Desk: 1-800-985-3059",
      disclaimer: OracleData.DISCLAIMER,
    };
  }

  static checkStateProtections(stateCode) {
    const st = String(stateCode || "").trim().toUpperCase().slice(0, 2);
    if (!st || !Object.hasOwn(OracleData.STATE_GPCI, st)) {
      return {
        ok: false,
        reason: "Provide a valid 2-letter U.S. state or DC code (for example CA, NY, CO, WA, TX).",
        field: "stateCode",
      };
    }
    const gpci = OracleData.STATE_GPCI[st];
    const law = OracleData.STATE_PROTECTIONS[st] || null;
    return {
      ok: true,
      version: OracleData.VERSION,
      stateCode: st,
      stateName: gpci.state,
      illustrativeCompositeGpciEstimate: gpci.gpci,
      gpciMultiplier: gpci.gpci,
      gpciScopeNote: "Illustrative state composite regional estimate applied to MPFS entries only (not official CMS locality 3-part Work/PE/MP GPCI).",
      hasDetailedStatutes: Boolean(law),
      statutes: law || {
        charityCareCap: "Federal IRS § 501(r) governs nonprofit hospitals in this state.",
        creditReportingBan: "Standard federal FCRA rules apply; check your state Attorney General for recent updates.",
        surpriseBillingNote: "Federal No Surprises Act (42 U.S.C. § 300gg-111) governs emergency and OON ancillary care.",
        sourceUrl: "https://www.cms.gov/nosurprises",
      },
    };
  }

  /**
   * Independent second-origin verification of a BillShield Desk SHA-256 dispute-packet.json receipt.
   *
   * @param {string|object} receiptInput
   */
  static async verifyReceipt(receiptInput) {
    let parsed = receiptInput;
    if (typeof receiptInput === "string") {
      try {
        parsed = JSON.parse(receiptInput);
      } catch {
        return { ok: false, valid: false, reason: "Invalid JSON syntax. Paste the complete dispute-packet.json exported from BillShield Desk." };
      }
    }
    const verdict = await verifyAuditReceipt(parsed);
    return {
      ok: true,
      ...verdict,
      facilityName: parsed?.payload?.facilityName || null,
      totalBilledFormatted: parsed?.payload?.totalBilledFormatted || null,
      totalDisputableFormatted: parsed?.payload?.totalDisputableFormatted || null,
      piiIncludedInHash: parsed?.payload?.piiIncludedInHash ?? null,
    };
  }

  static async datasetSha256() {
    const canonical = JSON.stringify({
      version: OracleData.VERSION,
      benchmarks: OracleData.BENCHMARKS,
      ncci: OracleData.NCCI_PAIRS,
      gpci: OracleData.STATE_GPCI,
      stateProtections: OracleData.STATE_PROTECTIONS,
    });
    return sha256Hex(canonical);
  }
}
