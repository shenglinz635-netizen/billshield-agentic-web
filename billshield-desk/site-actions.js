// Registers BillShield Desk's local site actions with the browser runtime.
// Privacy-by-Architecture: Raw patientName, accountNumber, and annualIncomeUsd are NEVER exposed
// as LLM tool parameters — they can ONLY be entered directly in the browser-local Privacy Vault form,
// so not even the visitor's own BYOK LLM provider ever receives raw household income or PII.
import { App } from "./js/app.js";
import { BillShieldData } from "./js/billshield-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getBillStateAction());
    actions.register(SiteActions.runBillAuditAction());
    actions.register(SiteActions.loadSampleBillAction());
    actions.register(SiteActions.addBillLineAction());
    actions.register(SiteActions.updateBillContextAction());
    actions.register(SiteActions.sealDisputePacketAction());
  }

  static getBillStateAction() {
    return {
      name: "get_bill_state",
      description: "Read current bill lines, version, stateCode, scenario flags, local audit summary, unlisted codes needing FeeBench Oracle lookup, anonymized 501(r) charity-care tier (never raw income or PII), sealed receipt summary, and page facts with links. Call before answering and again in each turn needing the current version.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static runBillAuditAction() {
    return {
      name: "run_bill_audit",
      description: "Run the deterministic local audit engine on the current bill (or optional anonymized CPT lines) to list duplicates, local NCCI conflicts, Medicare markups, No Surprises Act protections, and which codes/state rules require FeeBench Oracle. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          lines: {
            type: "array",
            maxItems: 25,
            description: "Optional anonymized CPT lines to audit without changing the page.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["code", "billedUsd"],
              properties: {
                date: { type: "string", maxLength: 20, description: "Service date YYYY-MM-DD." },
                code: { type: "string", minLength: 4, maxLength: 10, description: "CPT or HCPCS code." },
                description: { type: "string", maxLength: 120, description: "Procedure description." },
                modifier: { type: "string", maxLength: 8, description: "Optional CPT modifier." },
                units: { type: "integer", minimum: 1, maximum: 99, description: "Units billed." },
                billedUsd: { type: "number", minimum: 0.01, maximum: 500000, description: "Billed amount in USD." },
                providerNetwork: { type: "string", enum: ["in-network", "out-of-network"], description: "Provider network status." },
              },
            },
          },
        },
      },
      execute: (args) => App.page.runBillAudit(args && args.lines ? args.lines : null),
    };
  }

  static loadSampleBillAction() {
    return {
      name: "load_sample_bill",
      description: "Call it only when the visitor asks to load or switch to a sample hospital bill. Replaces the visible bill lines with that sample and returns the new version and audit summary.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["sampleId"],
        properties: {
          sampleId: {
            type: "string",
            enum: App.SAMPLE_IDS,
            description: "Sample bill id from website_get_bill_state.",
          },
        },
      },
      execute: (args) => App.page.loadSampleBill(args.sampleId),
    };
  }

  static addBillLineAction() {
    return {
      name: "add_bill_line",
      description: "Call it only when the visitor asks to add a CPT/HCPCS charge line to the visible bill. Appends one line item with a unique lineId and returns the new version and updated audit summary.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "billedUsd"],
        properties: {
          code: { type: "string", minLength: 4, maxLength: 10, description: "CPT or HCPCS code, e.g. 99285 or 43239." },
          billedUsd: { type: "number", minimum: 0.01, maximum: 500000, description: "Hospital billed amount in USD." },
          description: { type: "string", maxLength: 120, description: "Optional short procedure label." },
          units: { type: "integer", minimum: 1, maximum: 99, description: "Units billed (default 1)." },
          modifier: { type: "string", maxLength: 8, description: "Optional CPT modifier such as 59 or 76." },
          providerNetwork: { type: "string", enum: ["in-network", "out-of-network"], description: "Provider network status." },
          date: { type: "string", maxLength: 20, description: "Service date YYYY-MM-DD." },
        },
      },
      execute: (args) => App.page.addBillLine(args),
    };
  }

  static updateBillContextAction() {
    return {
      name: "update_bill_context",
      description: "Call it only when the visitor asks to change the bill encounter state or scenario flags (stateCode, emergency, in-network facility, nonprofit hospital, self-pay, or Good Faith Estimate). Returns the new version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          stateCode: { type: "string", enum: [...BillShieldData.SUPPORTED_STATES], description: "2-letter U.S. state code (e.g. CA, NY, CO)." },
          isEmergency: { type: "boolean", description: "True if emergency care." },
          inNetworkFacility: { type: "boolean", description: "True if hospital/ASC was in-network." },
          isNonprofitHospital: { type: "boolean", description: "True if 501(c)(3) nonprofit hospital." },
          isUninsuredOrSelfPay: { type: "boolean", description: "True if uninsured or self-pay." },
          goodFaithEstimateUsd: { type: "number", minimum: 0, maximum: 500000, description: "Written Good Faith Estimate in USD (0 if none)." },
        },
      },
      execute: (args) => App.page.updateBillContext(args),
    };
  }

  static sealDisputePacketAction() {
    return {
      name: "seal_dispute_packet",
      description: "Seals a tamper-evident SHA-256 dispute packet and formal audit letter for the current bill after visitor confirmation. Read website_get_bill_state again in the same turn and pass its latest version as expectedVersion. Never invent a version.",
      effect: "irreversible",
      slyData: {
        reads: [],
        writes: ["sealed_receipt_id"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["disputeBasis", "recipientDepartment", "expectedVersion"],
        properties: {
          disputeBasis: {
            type: "string",
            enum: App.VALID_DISPUTE_BASES,
            description: "Primary dispute basis: coding_and_markup, no_surprises_act, charity_care_501r, or comprehensive.",
          },
          recipientDepartment: {
            type: "string",
            minLength: 2,
            maxLength: 120,
            description: "Hospital or billing department name from the visitor or website_get_bill_state.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Current bill version from website_get_bill_state in the same turn.",
          },
        },
      },
      execute: (args) => App.page.sealDisputePacket(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
