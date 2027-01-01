// BillShield Desk — Public read-only Action Bridge for peer Open Agentic Websites.
// Shares ONLY public schema metadata and stateless anonymized CPT bill auditing (callerOrigins: ["*"]).
// NEVER reads or exposes any visitor's private page bill, patient name, account number, or income.
import { BillShieldData } from "../js/billshield-data.js";
import { runDeterministicAudit } from "../js/billshield-engine.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_bill_state",
      description: "Read public BillShield Desk capabilities, local baseline CPT codes, sample bill IDs, and privacy rules. Returns no visitor data or private bills. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        ok: true,
        localBaselineVersion: BillShieldData.LOCAL_BASELINE_VERSION,
        availableSamples: Object.values(BillShieldData.SAMPLE_BILLS).map((s) => ({
          id: s.id,
          title: s.title,
          stateCode: s.context.stateCode,
          lineCount: s.lines.length,
        })),
        supportedLocalCptCodes: Object.keys(BillShieldData.BENCHMARKS),
        privacyGuarantee: "Stateless public bridge; never accesses any visitor's private bill or Browser-Local Privacy Vault.",
      }),
    });

    actions.register({
      name: "run_bill_audit",
      description: "Audit a caller-supplied list of anonymized CPT/HCPCS line items for duplicates, local NCCI unbundling conflicts, and Medicare benchmark markup ratios. Never send patient PII. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          lines: {
            type: "array",
            maxItems: 25,
            description: "Anonymized CPT lines to audit.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["code", "billedUsd"],
              properties: {
                date: { type: "string", maxLength: 20, description: "Service date YYYY-MM-DD." },
                code: { type: "string", minLength: 4, maxLength: 10, description: "CPT or HCPCS code." },
                description: { type: "string", maxLength: 120, description: "Procedure label." },
                modifier: { type: "string", maxLength: 8, description: "Optional CPT modifier." },
                units: { type: "integer", minimum: 1, maximum: 99, description: "Units billed." },
                billedUsd: { type: "number", minimum: 0.01, maximum: 500000, description: "Billed amount in USD." },
                providerNetwork: { type: "string", enum: ["in-network", "out-of-network"], description: "Provider network status." },
              },
            },
          },
        },
      },
      execute: (args) => {
        const lines = args && Array.isArray(args.lines) && args.lines.length > 0
          ? args.lines
          : BillShieldData.SAMPLE_BILLS.er_surprise.lines;
        return runDeterministicAudit(lines, { stateCode: "CA", isEmergency: false, inNetworkFacility: true, isNonprofitHospital: true }, null);
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
