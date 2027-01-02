// Registers FeeBench Oracle's local site actions with the browser runtime.
import { App } from "./js/app.js";
import { OracleEngine } from "./js/oracle-engine.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getCatalogAction());
    actions.register(SiteActions.lookupBenchmarkAction());
    actions.register(SiteActions.checkNcciAction());
    actions.register(SiteActions.checkFederalAction());
    actions.register(SiteActions.checkStateAction());
    actions.register(SiteActions.verifyReceiptAction());
    actions.register(SiteActions.setFilterAction());
  }

  static getCatalogAction() {
    return {
      name: "get_oracle_catalog",
      description: "Read the FeeBench Oracle metadata: 178 CMS CPT/HCPCS code count, 30 curated bundling rules, 50 States + DC illustrative MPFS GPCI coverage, 15 supported state statute summaries, primary .gov sources, and current filter. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static lookupBenchmarkAction() {
    return {
      name: "lookup_cpt_benchmark",
      description: "Look up CMS Medicare benchmarks (178 codes) and optionally adjust MPFS codes by a 50 States + DC illustrative GPCI index (e.g. CA, NY, TX). Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["codes"],
        properties: {
          codes: {
            type: "array",
            minItems: 1,
            maxItems: 25,
            description: "List of CPT or HCPCS codes, such as [\"43239\", \"A0427\", \"99285\"].",
            items: { type: "string", minLength: 4, maxLength: 10 },
          },
          stateCode: {
            type: "string",
            maxLength: 2,
            description: "Optional 2-letter U.S. state or DC code for CMS GPCI geographic adjustment (e.g. CA, NY, CO).",
          },
        },
      },
      execute: (args) => App.page.lookupBenchmarks(args.codes, args.stateCode || ""),
    };
  }

  static checkNcciAction() {
    return {
      name: "check_ncci_pairs",
      description: "Check same-day CPT/HCPCS codes against FeeBench Oracle's 30-rule CMS NCCI Column 1 / Column 2 unbundling table. Changes nothing.",
      effect: "read",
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
      execute: (args) => App.page.checkNcciPairs(args.codes),
    };
  }

  static checkFederalAction() {
    return {
      name: "check_federal_protections",
      description: "Check federal No Surprises Act (42 U.S.C. 300gg-111), IRS 501(r), and optional state statutory protections from anonymous boolean flags and stateCode only. Never pass PII.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          isEmergency: { type: "boolean", description: "True for emergency care." },
          inNetworkFacility: { type: "boolean", description: "True if hospital/ASC was in-network." },
          hasOutOfNetworkAncillary: { type: "boolean", description: "True if ancillary clinician was out-of-network." },
          isUninsuredOrSelfPay: { type: "boolean", description: "True if uninsured or self-pay." },
          exceedsGoodFaithEstimateBy400: { type: "boolean", description: "True if bill exceeds GFE by >= $400." },
          isNonprofitHospital: { type: "boolean", description: "True if 501(c)(3) nonprofit hospital." },
          stateCode: { type: "string", maxLength: 2, description: "Optional 2-letter U.S. state code." },
        },
      },
      execute: (args) => App.page.checkFederalProtections(args),
    };
  }

  static checkStateAction() {
    return {
      name: "check_state_protections",
      description: "Look up a U.S. state's CMS GPCI multiplier plus state medical-debt credit reporting bans, state charity-care thresholds (e.g. CA AB 1020 / SB 1061, NY HFAL, CO HB 21-1198), and state surprise-billing laws. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["stateCode"],
        properties: {
          stateCode: {
            type: "string",
            minLength: 2,
            maxLength: 2,
            description: "2-letter U.S. state or DC code (e.g. CA, NY, CO, WA, IL, TX).",
          },
        },
      },
      execute: (args) => App.page.checkStateProtections(args.stateCode),
    };
  }

  static verifyReceiptAction() {
    return {
      name: "verify_receipt_json",
      description: "Independently verify a BillShield Desk dispute-packet.json SHA-256 integrity seal. Rejects any 1-byte tamper fail-closed. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["receiptJson"],
        properties: {
          receiptJson: {
            type: "string",
            minLength: 10,
            maxLength: 20000,
            description: "Complete JSON string of a BillShield dispute-packet.json receipt.",
          },
        },
      },
      execute: (args) => App.page.verifyReceipt(args.receiptJson),
    };
  }

  static setFilterAction() {
    const validCategories = ["All", ...OracleEngine.getCatalog().categories];
    return {
      name: "set_explorer_filter",
      description: "Call it only when the visitor asks to filter or search the visible CPT benchmark table on this page. Updates the table's search text and category filter.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query", "category"],
        properties: {
          query: { type: "string", maxLength: 60, description: "Search text or empty string." },
          category: { type: "string", enum: validCategories, description: "Category from website_get_oracle_catalog, or \"All\"." },
        },
      },
      execute: (args) => App.page.setExplorerFilter(args.query, args.category),
    };
  }
}

export const registerActions = SiteActions.registerActions;
