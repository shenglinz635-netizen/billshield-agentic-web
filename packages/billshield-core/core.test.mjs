import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  auditMedicalBill,
  buildDisputeLetterText,
  evaluateCharityCare501r,
  evaluateNoSurprisesAct,
  parseRawHospitalBill,
  scrubOutboundText,
  sealAuditReceipt,
  verifyAuditReceipt,
} from "./index.mjs";
import { OracleData } from "../../feebench-oracle/js/oracle-data.js";
import { BillShieldData } from "../../billshield-desk/js/billshield-data.js";

test("billshield-core copies in billshield-desk and feebench-oracle are byte-for-byte identical", async () => {
  const canonical = await readFile(new URL("./index.mjs", import.meta.url), "utf8");
  const deskCopy = await readFile(new URL("../../billshield-desk/js/billshield-core.js", import.meta.url), "utf8");
  const oracleCopy = await readFile(new URL("../../feebench-oracle/js/billshield-core.js", import.meta.url), "utf8");
  assert.equal(deskCopy, canonical);
  assert.equal(oracleCopy, canonical);
});

test("detects duplicate CPT without repeat modifier and allows valid -76 modifier", () => {
  const dupAudit = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "36415", billedUsd: 75 },
      { lineId: "L2", date: "2026-12-14", code: "36415", billedUsd: 75 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.equal(dupAudit.summary.duplicateSavingsUsd, 75);
  assert.ok(dupAudit.findings.some((f) => f.kind === "duplicate_charge"));

  const validRepeat = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "36415", billedUsd: 75 },
      { lineId: "L2", date: "2026-12-14", code: "36415", modifier: "76", billedUsd: 75 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.equal(validRepeat.summary.duplicateSavingsUsd, 0);
});

test("detects CMS NCCI unbundling (80053 + 80048, 43239 + 43235) and extreme markup", () => {
  const audit = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "80053", billedUsd: 265 },
      { lineId: "L2", date: "2026-12-14", code: "80048", billedUsd: 195 },
      { lineId: "L3", date: "2026-12-14", code: "43239", billedUsd: 3450 },
      { lineId: "L4", date: "2026-12-14", code: "43235", billedUsd: 1890 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.equal(audit.summary.unbundlingSavingsUsd, 2085);
  assert.ok(audit.findings.some((f) => f.kind === "ncci_unbundling" && f.codes.includes("43235")));
});

test("parses demo RAW_BILL_SAMPLE_WITH_PII with EMPTY privateValues without leaking name or account number", () => {
  const parsed = parseRawHospitalBill(BillShieldData.RAW_BILL_SAMPLE_WITH_PII, []);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.lines.length, 6);
  // Zero PII leakage even when user has NOT entered anything in Privacy Vault
  for (const secret of ["Maria Gonzalez", "1984-07-19", "412-55-8901", "88392014", "992041", "555-0192", "maria.gonzalez@example.com", "742 Market Street"]) {
    assert.ok(!parsed.redactedText.includes(secret), `PII leaked in redacted preview: ${secret}`);
  }
  // Heading word PATIENT must NOT be falsely redacted
  assert.ok(parsed.redactedText.includes("ITEMIZED PATIENT STATEMENT"), "English word PATIENT was falsely redacted");
  // Descriptions must have no stray empty parentheses "( )"
  for (const line of parsed.lines) {
    assert.ok(!/\(\s*\)/.test(line.description), `Stray empty parentheses in description: ${line.description}`);
  }
  assert.equal(parsed.lines[0].code, "99285");
  assert.equal(parsed.lines[0].billedUsd, 1290);
  assert.equal(parsed.lines[0].providerNetwork, "out-of-network");
  assert.equal(parsed.lines[5].code, "A0427");
});

test("parses standard multi-column CSV rows accurately (date,code,description,billedUsd,units,modifier,providerNetwork)", () => {
  const csv = [
    "date,code,description,billedUsd,units,modifier,providerNetwork",
    "2026-12-14,99285,ED Visit,1290.00,2,25,out-of-network",
    "2026-12-14,43239,\"Upper GI Endoscopy, Biopsy\",$3450.00,1,,in-network",
  ].join("\n");
  const parsed = parseRawHospitalBill(csv, []);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.lines.length, 2);
  assert.deepEqual(parsed.lines[0], {
    date: "2026-12-14",
    code: "99285",
    description: "ED Visit",
    modifier: "25",
    units: 2,
    billedUsd: 1290,
    providerNetwork: "out-of-network",
  });
  assert.equal(parsed.lines[1].code, "43239");
  assert.equal(parsed.lines[1].description, "Upper GI Endoscopy, Biopsy");
  assert.equal(parsed.lines[1].billedUsd, 3450);
});

test("evaluates No Surprises Act and HHS FPL 501(r) charity care tiers", () => {
  const nsa = evaluateNoSurprisesAct({
    isEmergency: true,
    inNetworkFacility: true,
    hasOutOfNetworkAncillary: true,
    isUninsuredOrSelfPay: true,
    goodFaithEstimateUsd: 1450,
    totalBilledUsd: 3890,
  });
  assert.equal(nsa.protected, true);
  assert.equal(nsa.protections.length, 3);

  const full = evaluateCharityCare501r(3, 45000, true);
  assert.equal(full.tier, "likely_full_charity_care");
  assert.equal(full.fplBand, "<= 200% FPL");
});

test("seals SHA-256 receipt, embeds into dispute letter, and rejects 1-cent tamper fail-closed", async () => {
  const audit = auditMedicalBill({
    lines: [{ lineId: "L1", date: "2026-12-14", code: "99285", billedUsd: 1290 }],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
    context: { stateCode: "CA", isEmergency: true, isNonprofitHospital: true },
  });
  const receipt = await sealAuditReceipt({
    facilityName: "Mercy Regional",
    totalBilledUsd: 1290,
    totalDisputableUsd: 998.8,
  });
  const okVerdict = await verifyAuditReceipt(receipt);
  assert.equal(okVerdict.valid, true);

  const letter = buildDisputeLetterText({
    facilityName: "Mercy Regional",
    serviceDate: "2026-12-14",
    audit,
    disputeBasis: "comprehensive",
    sealedReceipt: receipt,
  });
  assert.ok(letter.includes(receipt.receiptId));
  assert.ok(letter.includes(receipt.sha256));

  const badVerdict = await verifyAuditReceipt({
    ...receipt,
    payload: { ...receipt.payload, totalBilledUsd: 1290.01 },
  });
  assert.equal(badVerdict.valid, false);

  // Stripped receiptId or forged top-level sealedAt must fail closed
  const noId = { sealedAt: receipt.sealedAt, sha256: receipt.sha256, payload: receipt.payload };
  assert.equal((await verifyAuditReceipt(noId)).valid, false);
  const forgedTs = { ...receipt, sealedAt: "2020-01-01T00:00:00.000Z" };
  assert.equal((await verifyAuditReceipt(forgedTs)).valid, false);
});

test("scrubs PII patterns cleanly from outbound text", () => {
  const res = scrubOutboundText("Patient Elena Vance (MRN-994821, elena@example.com, 123-45-6789) CPT 99285", ["Elena Vance"]);
  assert.ok(!res.sanitized.includes("Elena Vance"));
  assert.ok(!res.sanitized.includes("123-45-6789"));
  assert.ok(res.sanitized.includes("99285"));
});

test("NCCI PTP edits reject -76/-77 bypass modifiers (CMS prohibition) while allowing -59/-XE when permitted", () => {
  // 96374 / 96360 has modifierAllowed: true; -76 must NOT bypass NCCI PTP edit
  const mod76 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "96374", billedUsd: 400 },
      { lineId: "L2", date: "2026-12-14", code: "96360", modifier: "76", billedUsd: 250 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.ok(mod76.findings.some((f) => f.kind === "ncci_unbundling" && f.codes.includes("96360")));

  const mod77 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "96374", billedUsd: 400 },
      { lineId: "L2", date: "2026-12-14", code: "96360", modifier: "77", billedUsd: 250 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.ok(mod77.findings.some((f) => f.kind === "ncci_unbundling" && f.codes.includes("96360")));

  const mod59 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "96374", billedUsd: 400 },
      { lineId: "L2", date: "2026-12-14", code: "96360", modifier: "59", billedUsd: 250 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.ok(!mod59.findings.some((f) => f.kind === "ncci_unbundling"));

  // CCMI = 0 pair (80053 / 80048) MUST NOT be bypassed even with -59 or anatomical modifiers
  const ccmi0 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "80053", billedUsd: 265 },
      { lineId: "L2", date: "2026-12-14", code: "80048", modifier: "59", billedUsd: 195 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.ok(ccmi0.findings.some((f) => f.kind === "ncci_unbundling" && f.codes.includes("80048")));

  // CCMI = 1 accepts full CMS PTP-associated modifier set on EITHER Column 1 OR Column 2 (e.g. -24 / -59)
  const mod24 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "96374", billedUsd: 400 },
      { lineId: "L2", date: "2026-12-14", code: "96360", modifier: "24", billedUsd: 250 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.ok(!mod24.findings.some((f) => f.kind === "ncci_unbundling"));

  const col1Mod59 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "96374", modifier: "59", billedUsd: 400 },
      { lineId: "L2", date: "2026-12-14", code: "96360", billedUsd: 250 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  assert.ok(!col1Mod59.findings.some((f) => f.kind === "ncci_unbundling"));

  // Mixed multiple Column 1 lines (one modified -59, one unmodified) MUST NOT auto-exempt unmodified Column 2 lines
  const mixedC1 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "96374", modifier: "59", billedUsd: 400 },
      { lineId: "L2", date: "2026-12-14", code: "96374", billedUsd: 400 },
      { lineId: "L3", date: "2026-12-14", code: "96360", billedUsd: 250 },
      { lineId: "L4", date: "2026-12-14", code: "96360", billedUsd: 250 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
  });
  const mixedNcci = mixedC1.findings.filter((f) => f.kind === "ncci_unbundling");
  assert.equal(mixedNcci.length, 2);
  assert.ok(mixedNcci.every((f) => f.estimatedOverchargeFormatted === "Manual Review"));

  // CCMI = 9 (CMS N/A / deleted edit) must be ignored
  const ccmi9 = auditMedicalBill({
    lines: [
      { lineId: "L1", date: "2026-12-14", code: "80053", billedUsd: 265 },
      { lineId: "L2", date: "2026-12-14", code: "80048", billedUsd: 195 },
    ],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: [{ column1: "80053", column2: "80048", ccmi: 9, modifierAllowed: false, rationale: "Deleted edit", citation: "Test" }],
  });
  assert.ok(!ccmi9.findings.some((f) => f.kind === "ncci_unbundling"));
});

test("Federal NSA separates air ambulance (42 U.S.C. 300gg-112) from ground ambulance exclusion", () => {
  const groundOnly = auditMedicalBill({
    lines: [{ lineId: "L1", date: "2026-12-14", code: "A0427", providerNetwork: "out-of-network", billedUsd: 2650 }],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
    context: { stateCode: "CA", isEmergency: false, inNetworkFacility: true },
  });
  assert.equal(groundOnly.noSurprisesAct.protected, false);
  assert.ok(groundOnly.findings.some((f) => f.id === "STATE_GROUND_AMBULANCE_NOTE"));

  const airOnly = auditMedicalBill({
    lines: [{ lineId: "L1", date: "2026-12-14", code: "A0430", providerNetwork: "out-of-network", billedUsd: 28000 }],
    benchmarks: OracleData.BENCHMARKS,
    ncciPairs: OracleData.NCCI_PAIRS,
    context: { stateCode: "CA", isEmergency: false, inNetworkFacility: false },
  });
  assert.equal(airOnly.noSurprisesAct.protected, true);
  assert.ok(airOnly.findings.some((f) => f.id === "nsa_air_ambulance" && f.citation.includes("300gg-112")));
});

test("verifyAuditReceipt fails closed on missing/invalid schemaVersion or required fields", async () => {
  const valid = await sealAuditReceipt({ facilityName: "Mercy", totalBilledUsd: 500 });
  assert.equal((await verifyAuditReceipt(valid)).valid, true);

  const badSchema = await sealAuditReceipt({
    schemaVersion: "evil/v99",
    facilityName: "Mercy",
    totalBilledUsd: 500,
  });
  const resSchema = await verifyAuditReceipt(badSchema);
  assert.equal(resSchema.valid, false);
  assert.match(resSchema.reason, /schemaVersion/i);

  const piiTrue = await sealAuditReceipt({
    facilityName: "Mercy",
    totalBilledUsd: 500,
    piiIncludedInHash: true,
  });
  assert.equal((await verifyAuditReceipt(piiTrue)).valid, false);
});
