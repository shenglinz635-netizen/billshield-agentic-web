// BillShield Desk — Thin adapter over single-source billshield-core.js (synced from packages/billshield-core).
// Zero duplicated business logic; all audit, parsing, PII redaction, and SHA-256 verification live in billshield-core.
import { BillShieldData } from "./billshield-data.js";
import {
  auditMedicalBill,
  buildDisputeLetterText,
  canonicalJson,
  evaluateCharityCare501r,
  evaluateNoSurprisesAct,
  formatUsd,
  normalizeCode,
  normalizeModifier,
  parseRawHospitalBill,
  scrubOutboundText,
  sealAuditReceipt,
  sha256Hex,
  verifyAuditReceipt,
} from "./billshield-core.js";

export {
  buildDisputeLetterText,
  canonicalJson,
  evaluateCharityCare501r,
  evaluateNoSurprisesAct,
  formatUsd,
  normalizeCode,
  normalizeModifier,
  parseRawHospitalBill,
  scrubOutboundText,
  sealAuditReceipt as sealPacketReceipt,
  sha256Hex,
  verifyAuditReceipt as verifyPacketReceipt,
};

export function runDeterministicAudit(lines, context = {}, privateHousehold = null) {
  return {
    ...auditMedicalBill({
      lines,
      benchmarks: BillShieldData.BENCHMARKS,
      ncciPairs: BillShieldData.NCCI_PAIRS,
      context,
      privateHousehold,
    }),
    benchmarkVersion: BillShieldData.LOCAL_BASELINE_VERSION,
  };
}
