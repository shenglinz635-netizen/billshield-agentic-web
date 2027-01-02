// FeeBench Oracle — Public read-only Action Bridge shared with every site on the Open Agentic Web.
// Shares 6 public read-only verification actions (callerOrigins: ["*"]) — zero DOM, zero visitor PII.
import { OracleEngine } from "../js/oracle-engine.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_oracle_catalog",
      description: "Read FeeBench Oracle metadata (178 CMS CPT/HCPCS benchmarks, 30 NCCI edits, 50 U.S. states + DC GPCI, 15-state statutes, .gov sources). Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const c = OracleEngine.getCatalog();
        return {
          ok: true,
          version: c.version,
          codeCount: c.codeCount,
          ncciRuleCount: c.ncciRuleCount,
          stateGpciCount: c.stateGpciCount,
          stateStatuteCount: c.stateStatuteCount,
          supportedStatuteStates: c.supportedStatuteStates,
          categories: c.categories,
          sources: c.sources,
        };
      },
    });

    actions.register({
      name: "lookup_cpt_benchmark",
      description: "Look up CMS Medicare benchmarks (178 codes) with optional U.S. state CMS GPCI multiplier adjustment. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["codes"],
        properties: {
          codes: {
            type: "array",
            minItems: 1,
            maxItems: 25,
            description: "List of CPT or HCPCS codes.",
            items: { type: "string", minLength: 4, maxLength: 10 },
          },
          stateCode: { type: "string", maxLength: 2, description: "Optional 2-letter U.S. state code for GPCI adjustment." },
        },
      },
      execute: (args) => OracleEngine.lookupBenchmarks(args.codes, args.stateCode || ""),
    });

    actions.register({
      name: "check_ncci_pairs",
      description: "Check same-day CPT/HCPCS codes against 30 CMS NCCI Column 1 / Column 2 unbundling rules. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["codes"],
        properties: {
          codes: {
            type: "array",
            minItems: 2,
            maxItems: 25,
            description: "Two or more same-day CPT/HCPCS codes.",
            items: { type: "string", minLength: 4, maxLength: 10 },
          },
        },
      },
      execute: (args) => OracleEngine.checkNcciPairs(args.codes),
    });

    actions.register({
      name: "check_federal_protections",
      description: "Check federal No Surprises Act, IRS 501(r), and optional state protections from anonymous flags only. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          isEmergency: { type: "boolean", description: "True for emergency care." },
          inNetworkFacility: { type: "boolean", description: "True if facility was in-network." },
          hasOutOfNetworkAncillary: { type: "boolean", description: "True if an ancillary clinician was out-of-network." },
          isUninsuredOrSelfPay: { type: "boolean", description: "True if uninsured or self-pay." },
          exceedsGoodFaithEstimateBy400: { type: "boolean", description: "True if bill exceeds GFE by >= $400." },
          isNonprofitHospital: { type: "boolean", description: "True if 501(c)(3) nonprofit hospital." },
          stateCode: { type: "string", maxLength: 2, description: "Optional 2-letter U.S. state code." },
        },
      },
      execute: (args) => OracleEngine.checkFederalProtections(args),
    });

    actions.register({
      name: "check_state_protections",
      description: "Look up a U.S. state's CMS GPCI multiplier plus state charity-care, credit-reporting-ban, and surprise-billing statutes. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["stateCode"],
        properties: {
          stateCode: { type: "string", minLength: 2, maxLength: 2, description: "2-letter U.S. state or DC code." },
        },
      },
      execute: (args) => OracleEngine.checkStateProtections(args.stateCode),
    });

    actions.register({
      name: "verify_receipt_json",
      description: "Independently verify a BillShield dispute-packet.json SHA-256 seal (fail-closed on 1-byte tamper). Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["receiptJson"],
        properties: {
          receiptJson: { type: "string", minLength: 10, maxLength: 20000, description: "Complete receipt JSON string." },
        },
      },
      execute: (args) => OracleEngine.verifyReceipt(args.receiptJson),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
