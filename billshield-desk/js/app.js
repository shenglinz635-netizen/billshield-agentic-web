// BillShield Desk — Interactive page controller exporting App.page.
// Fixes all state/UI invariants and powers:
// - Compact local offline triage + explicit FeeBench Oracle escalation banner
// - Local raw hospital bill / CSV parser with live PII redaction visualizer
// - Strictly browser-local Privacy Vault (never exposed as an LLM tool!)
// - Split-screen Co-Pilot quick-prompt actions + downloadable SHA-256 dispute-packet.json
import { BillShieldData } from "./billshield-data.js";
import {
  buildDisputeLetterText,
  formatUsd,
  normalizeCode,
  normalizeModifier,
  parseRawHospitalBill,
  runDeterministicAudit,
  scrubOutboundText,
  sealPacketReceipt,
  verifyPacketReceipt,
} from "./billshield-engine.js";

const VALID_BASES = ["coding_and_markup", "no_surprises_act", "charity_care_501r", "comprehensive"];

export class App {
  static page = null;

  static SAMPLE_IDS = Object.keys(BillShieldData.SAMPLE_BILLS);

  static VALID_DISPUTE_BASES = VALID_BASES;

  constructor() {
    this.version = 1;
    this.nextLineSeq = 1;
    this.sealingInProgress = false;
    this.activeSampleId = "er_surprise";
    this.facilityName = "";
    this.serviceDate = "";
    this.context = {
      stateCode: "CA",
      isEmergency: true,
      inNetworkFacility: true,
      isNonprofitHospital: true,
      isUninsuredOrSelfPay: false,
      goodFaithEstimateUsd: 0,
    };
    this.lines = [];
    // Private household/patient fields stay strictly in browser RAM — NEVER accepted via LLM tools or returned to model!
    this.privateVault = {
      patientName: "",
      accountNumber: "",
      householdSize: 3,
      annualIncomeUsd: 48000,
    };
    this.sealedReceipt = null;
    this.tamperedCopy = null;
    this.latestAudit = null;

    this.loadSampleInternal("er_surprise");
    this.bindEvents();
    this.render();
  }

  loadSampleInternal(sampleId) {
    const sample = BillShieldData.SAMPLE_BILLS[sampleId];
    this.activeSampleId = sample.id;
    this.facilityName = sample.facilityName;
    this.serviceDate = sample.serviceDate;
    this.context = { ...sample.context };
    this.lines = sample.lines.map((l, idx) => ({ ...l, lineId: `L${idx + 1}` }));
    this.nextLineSeq = this.lines.length + 1;
    this.sealedReceipt = null;
    this.tamperedCopy = null;
    this.recompute();
  }

  syncSampleInputs() {
    const recipEl = document.getElementById("dispute-recipient-input");
    if (recipEl) recipEl.value = this.facilityName;
    const dateInput = document.getElementById("new-date");
    if (dateInput) dateInput.value = this.serviceDate;
  }

  recompute() {
    this.latestAudit = runDeterministicAudit(
      this.lines,
      this.context,
      {
        householdSize: this.privateVault.householdSize,
        annualIncomeUsd: this.privateVault.annualIncomeUsd,
      },
    );
  }

  bindEvents() {
    const sampleSelect = document.getElementById("sample-bill-select");
    if (sampleSelect) {
      sampleSelect.addEventListener("change", () => {
        this.loadSampleBill(sampleSelect.value);
      });
    }

    const addForm = document.getElementById("add-line-form");
    if (addForm) {
      addForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const result = this.addBillLine({
          code: document.getElementById("new-code")?.value || "",
          description: document.getElementById("new-desc")?.value || "",
          billedUsd: Number(document.getElementById("new-billed")?.value || 0),
          units: Number(document.getElementById("new-units")?.value || 1),
          modifier: document.getElementById("new-modifier")?.value || "",
          providerNetwork: document.getElementById("new-network")?.value || "in-network",
          date: document.getElementById("new-date")?.value || this.serviceDate,
        });
        const errEl = document.getElementById("add-line-error");
        if (errEl) {
          errEl.textContent = result.ok ? "" : result.reason;
        }
        if (result.ok) {
          addForm.reset();
          const dateInput = document.getElementById("new-date");
          if (dateInput) dateInput.value = this.serviceDate;
          const unitsInput = document.getElementById("new-units");
          if (unitsInput) unitsInput.value = "1";
        }
      });
    }

    // Paste Raw Bill / CSV Import + Live PII Redaction
    const loadRawDemoBtn = document.getElementById("btn-load-raw-pii-demo");
    if (loadRawDemoBtn) {
      loadRawDemoBtn.addEventListener("click", () => {
        const box = document.getElementById("raw-bill-input");
        if (box) {
          box.value = BillShieldData.RAW_BILL_SAMPLE_WITH_PII;
          this.previewRawBillRedaction(box.value);
        }
      });
    }

    const rawInput = document.getElementById("raw-bill-input");
    if (rawInput) {
      rawInput.addEventListener("input", () => {
        this.previewRawBillRedaction(rawInput.value);
      });
    }

    const csvFileInput = document.getElementById("csv-bill-file");
    if (csvFileInput) {
      csvFileInput.addEventListener("change", async () => {
        const file = csvFileInput.files && csvFileInput.files[0];
        if (!file) return;
        const text = await file.text();
        const box = document.getElementById("raw-bill-input");
        if (box) box.value = text;
        this.previewRawBillRedaction(text);
      });
    }

    const parseRawBtn = document.getElementById("btn-import-raw-bill");
    if (parseRawBtn) {
      parseRawBtn.addEventListener("click", () => {
        const box = document.getElementById("raw-bill-input");
        const res = this.importRawBillText(box ? box.value : "");
        const statusEl = document.getElementById("raw-import-status");
        if (statusEl) {
          statusEl.textContent = res.ok
            ? `Imported ${res.importedCount} sanitized line(s) locally (redacted ${res.redactedCount} PII token(s) before audit).`
            : res.reason;
        }
      });
    }

    const ctxIds = ["ctx-state", "ctx-emergency", "ctx-in-network", "ctx-nonprofit", "ctx-selfpay", "ctx-gfe"];
    for (const id of ctxIds) {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("change", () => {
          this.updateBillContext({
            stateCode: document.getElementById("ctx-state")?.value || this.context.stateCode,
            isEmergency: Boolean(document.getElementById("ctx-emergency")?.checked),
            inNetworkFacility: Boolean(document.getElementById("ctx-in-network")?.checked),
            isNonprofitHospital: Boolean(document.getElementById("ctx-nonprofit")?.checked),
            isUninsuredOrSelfPay: Boolean(document.getElementById("ctx-selfpay")?.checked),
            goodFaithEstimateUsd: Number(document.getElementById("ctx-gfe")?.value || 0),
          });
        });
      }
    }

    // Bug 2 fix: re-render dispute letter whenever basis dropdown changes
    const basisSelect = document.getElementById("dispute-basis-select");
    if (basisSelect) {
      basisSelect.addEventListener("change", () => {
        this.renderDisputeLetter();
      });
    }

    const vaultForm = document.getElementById("privacy-vault-form");
    if (vaultForm) {
      vaultForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const res = this.savePrivateHouseholdInfo({
          patientName: document.getElementById("vault-patient-name")?.value || "",
          accountNumber: document.getElementById("vault-account-number")?.value || "",
          householdSize: Number(document.getElementById("vault-household-size")?.value || 1),
          annualIncomeUsd: Number(document.getElementById("vault-annual-income")?.value || 0),
        });
        const statusEl = document.getElementById("vault-status");
        if (statusEl) {
          statusEl.textContent = res.ok
            ? `Saved in browser RAM only (never sent to LLM or peers). Local 501(r) band: ${res.fplBand} (${res.charityCareTier}).`
            : res.reason;
        }
      });
    }

    const sealForm = document.getElementById("seal-packet-form");
    if (sealForm) {
      sealForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const basis = document.getElementById("dispute-basis-select")?.value || "comprehensive";
        const recipient = document.getElementById("dispute-recipient-input")?.value || this.facilityName;
        const result = await this.sealDisputePacket({
          disputeBasis: basis,
          recipientDepartment: recipient,
          expectedVersion: this.version,
        });
        const errEl = document.getElementById("seal-error");
        if (errEl) {
          errEl.textContent = result.ok ? "" : result.reason;
        }
      });
    }

    const tamperBtn = document.getElementById("btn-tamper-test");
    if (tamperBtn) {
      tamperBtn.addEventListener("click", () => { void this.runTamperSimulation(); });
    }

    const restoreBtn = document.getElementById("btn-restore-receipt");
    if (restoreBtn) {
      restoreBtn.addEventListener("click", () => { void this.restoreReceiptVerification(); });
    }

    const exportJsonBtn = document.getElementById("btn-export-receipt-json");
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", () => { this.downloadReceiptJson(false); });
    }

    const exportTamperedBtn = document.getElementById("btn-export-tampered-json");
    if (exportTamperedBtn) {
      exportTamperedBtn.addEventListener("click", () => { this.downloadReceiptJson(true); });
    }

    const copyBtn = document.getElementById("btn-copy-letter");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const text = document.getElementById("dispute-letter-preview")?.textContent || "";
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.textContent = "Copied!";
          setTimeout(() => { copyBtn.textContent = "Copy Letter"; }, 1800);
        } catch {
          copyBtn.textContent = "Select & Copy Above";
        }
      });
    }

    const dlLetterBtn = document.getElementById("btn-download-letter");
    if (dlLetterBtn) {
      dlLetterBtn.addEventListener("click", () => {
        const text = document.getElementById("dispute-letter-preview")?.textContent || "";
        this.triggerDownload("billshield-dispute-letter.txt", text, "text/plain;charset=utf-8");
      });
    }

    // Quick-prompt co-pilot buttons fill the live chat input cleanly
    const quickBtns = [
      ["btn-quick-oracle", () => `Ask FeeBench Oracle for ${this.context.stateCode} GPCI benchmarks for ${this.latestAudit.unlistedLocalCodes.length ? this.latestAudit.unlistedLocalCodes.join(", ") : "the codes on this bill"}, NCCI checks, and ${this.context.stateCode} state laws.`],
      ["btn-quick-audit", () => "Audit the current hospital bill and explain which issues are verified locally versus which codes and state laws need FeeBench Oracle."],
      ["btn-quick-seal", () => `Seal a comprehensive dispute packet for ${this.facilityName}.`],
    ];
    for (const [id, promptFn] of quickBtns) {
      const btn = document.getElementById(id);
      if (btn) {
        btn.addEventListener("click", () => {
          const input = document.querySelector("#ns-input");
          if (input) {
            input.value = promptFn();
            input.focus();
          }
        });
      }
    }
  }

  triggerDownload(filename, content, mimeType) {
    if (typeof Blob === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  downloadReceiptJson(tampered = false) {
    if (!this.sealedReceipt) return;
    const obj = tampered
      ? {
          ...this.sealedReceipt,
          payload: {
            ...this.sealedReceipt.payload,
            totalBilledUsd: Math.round((this.sealedReceipt.payload.totalBilledUsd + 0.01) * 100) / 100,
            totalBilledFormatted: formatUsd(this.sealedReceipt.payload.totalBilledUsd + 0.01),
          },
        }
      : this.sealedReceipt;
    const name = tampered
      ? `${this.sealedReceipt.receiptId}-tampered-1cent.json`
      : `${this.sealedReceipt.receiptId}-dispute-packet.json`;
    this.triggerDownload(name, `${JSON.stringify(obj, null, 2)}\n`, "application/json;charset=utf-8");
  }

  previewRawBillRedaction(rawText) {
    const out = document.getElementById("raw-redaction-preview");
    if (!out) return;
    if (!String(rawText || "").trim()) {
      out.textContent = "Paste any hospital statement text or load the PII demo above to inspect live browser-local redaction.";
      return;
    }
    const parsed = parseRawHospitalBill(
      rawText,
      [this.privateVault.patientName, this.privateVault.accountNumber],
      this.serviceDate,
    );
    const badges = parsed.redactions.map((r) => `${r.label}`).filter(Boolean);
    const uniqueLabels = Array.from(new Set(badges));
    out.textContent = [
      `Local PII Redacted: ${parsed.redactions.length} item(s) [${uniqueLabels.join(", ") || "none"}] · Extracted CPT lines: ${parsed.lines.length}`,
      "--- Sanitized Local Preview ---",
      parsed.redactedText,
    ].join("\n");
  }

  importRawBillText(rawText) {
    const parsed = parseRawHospitalBill(
      rawText,
      [this.privateVault.patientName, this.privateVault.accountNumber],
      this.serviceDate,
    );
    if (!parsed.ok) {
      return { ok: false, reason: "No CPT/HCPCS code + dollar amount lines were detected. Include lines like '12/14/2026 99285 Emergency Dept $1,290.00'." };
    }
    this.activeSampleId = "custom_import";
    this.facilityName = "Imported Hospital Statement (Local Redacted)";
    this.serviceDate = parsed.lines[0].date || this.serviceDate;
    this.lines = parsed.lines.map((l, idx) => ({ ...l, lineId: `L${idx + 1}` }));
    this.nextLineSeq = this.lines.length + 1;
    this.version += 1;
    this.sealedReceipt = null;
    this.tamperedCopy = null;
    this.recompute();
    this.syncSampleInputs();
    this.clearRefusalMessages();
    this.render();
    return {
      ok: true,
      version: this.version,
      importedCount: this.lines.length,
      redactedCount: parsed.redactions.length,
    };
  }

  getPageFacts() {
    const oracleLink = document.getElementById("link-feebench-oracle");
    return {
      siteTitle: "BillShield Desk",
      disclaimer: document.getElementById("site-disclaimer")?.textContent.trim()
        || "Informational hospital bill audit workbench. Not legal or medical advice.",
      cmsNoSurprisesHelpDesk: "1-800-985-3059 (https://www.cms.gov/nosurprises)",
      feeBenchOracleUrl: oracleLink ? oracleLink.getAttribute("href") : "",
      privacyGuarantee: "Patient name, account/MRN, and raw household income are entered ONLY in the browser-local Privacy Vault (never exposed as LLM tools) and are excluded from model tool results and peer queries.",
    };
  }

  /**
   * Strip user-supplied free-text descriptions (which may contain diagnoses or clinical notes)
   * before sending bill lines to LLM tools. Standardized CMS/generic labels only leave browser RAM.
   */
  sanitizeLineForLlm(line) {
    const bench = BillShieldData.BENCHMARKS[line.code];
    return {
      lineId: line.lineId,
      date: line.date,
      code: line.code,
      description: bench ? bench.description : `Procedure ${line.code}`,
      modifier: line.modifier || "",
      units: line.units || 1,
      billedUsd: line.billedUsd,
      providerNetwork: line.providerNetwork || "in-network",
    };
  }

  /**
   * Public state returned to the AI model via website_get_bill_state.
   * Excludes patientName, accountNumber, raw annualIncomeUsd, exact fplPercent,
   * AND free-text line descriptions (replaced by standardized benchmark labels only).
   */
  getState() {
    return {
      version: this.version,
      today: new Date().toISOString().slice(0, 10),
      localBaselineVersion: BillShieldData.LOCAL_BASELINE_VERSION,
      localBaselineCodeCount: Object.keys(BillShieldData.BENCHMARKS).length,
      activeSampleId: this.activeSampleId,
      availableSamples: Object.values(BillShieldData.SAMPLE_BILLS).map((s) => ({
        id: s.id,
        title: s.title,
        stateCode: s.context.stateCode,
        lineCount: s.lines.length,
      })),
      facilityName: this.facilityName,
      serviceDate: this.serviceDate,
      context: { ...this.context },
      lines: this.lines.map((l) => this.sanitizeLineForLlm(l)),
      unlistedLocalCodes: this.latestAudit.unlistedLocalCodes,
      needsOracleReasons: this.latestAudit.needsOracleReasons,
      auditSummary: this.latestAudit.summary,
      findingCount: this.latestAudit.findings.length,
      noSurprisesActProtected: this.latestAudit.noSurprisesAct.protected,
      charityCare501rSummary: this.latestAudit.charityCare501r
        ? {
            tier: this.latestAudit.charityCare501r.tier,
            fplBand: this.latestAudit.charityCare501r.fplBand,
            estimatedDiscountRange: this.latestAudit.charityCare501r.estimatedDiscountRange,
            statute: this.latestAudit.charityCare501r.statute,
          }
        : null,
      latestSealedReceipt: this.sealedReceipt
        ? {
            receiptId: this.sealedReceipt.receiptId,
            sealedAt: this.sealedReceipt.sealedAt,
            sha256: this.sealedReceipt.sha256,
            disputeBasis: this.sealedReceipt.payload.disputeBasis,
            totalBilledFormatted: this.sealedReceipt.payload.totalBilledFormatted,
            totalDisputableFormatted: this.sealedReceipt.payload.totalDisputableFormatted,
          }
        : null,
      anonymizedPeerQueryPreview: this.latestAudit.anonymizedPeerQueryPreview,
      pageFacts: this.getPageFacts(),
    };
  }

  runBillAudit(customLines = null, customContext = null) {
    if (Array.isArray(customLines) && customLines.length > 0) {
      const sanitizedCustom = customLines.map((l) => this.sanitizeLineForLlm(l));
      return runDeterministicAudit(sanitizedCustom, customContext || this.context, null);
    }
    this.recompute();
    // Re-audit sanitized lines for LLM output so free-text clinical descriptions/diagnoses never leak via findings/lines
    const sanitizedLines = this.lines.map((l) => this.sanitizeLineForLlm(l));
    const llmSafeAudit = runDeterministicAudit(sanitizedLines, this.context, this.privateVault);
    // Strip exact fplPercent/householdSize from LLM-visible audit output (keep only anonymized fplBand & tier)
    const safeCharity = llmSafeAudit.charityCare501r
      ? {
          tier: llmSafeAudit.charityCare501r.tier,
          fplBand: llmSafeAudit.charityCare501r.fplBand,
          estimatedDiscountRange: llmSafeAudit.charityCare501r.estimatedDiscountRange,
          statute: llmSafeAudit.charityCare501r.statute,
        }
      : null;
    return {
      ...llmSafeAudit,
      charityCare501r: safeCharity,
      version: this.version,
      facilityName: this.facilityName,
      serviceDate: this.serviceDate,
    };
  }

  loadSampleBill(sampleId) {
    if (!Object.hasOwn(BillShieldData.SAMPLE_BILLS, sampleId)) {
      return {
        ok: false,
        reason: `Unknown sample bill "${sampleId}". Choose one of: ${App.SAMPLE_IDS.join(", ")}.`,
        field: "sampleId",
      };
    }
    this.loadSampleInternal(sampleId);
    this.version += 1;
    // Bug 1 fix: always sync recipient hospital & service date when switching sample bills
    this.syncSampleInputs();
    this.clearRefusalMessages();
    this.render();
    return {
      ok: true,
      version: this.version,
      activeSampleId: this.activeSampleId,
      facilityName: this.facilityName,
      stateCode: this.context.stateCode,
      lineCount: this.lines.length,
      unlistedLocalCodes: this.latestAudit.unlistedLocalCodes,
      summary: this.latestAudit.summary,
    };
  }

  addBillLine(input) {
    const code = normalizeCode(input.code);
    if (!code || code.length < 4 || code.length > 8) {
      return { ok: false, reason: "Enter a valid 5-character CPT or HCPCS code (for example 99285 or 43239).", field: "code" };
    }
    const billedUsd = Math.round(Number(input.billedUsd) * 100) / 100;
    if (!Number.isFinite(billedUsd) || billedUsd <= 0 || billedUsd > 500000) {
      return { ok: false, reason: "Billed amount must be greater than $0.00 and at most $500,000.00.", field: "billedUsd" };
    }
    const units = Math.floor(Number(input.units || 1));
    if (!Number.isFinite(units) || units < 1 || units > 99) {
      return { ok: false, reason: "Units must be a whole number between 1 and 99.", field: "units" };
    }
    const network = input.providerNetwork === "out-of-network" ? "out-of-network" : "in-network";
    const bench = BillShieldData.BENCHMARKS[code];
    // Bug 3 fix: monotonic sequence guarantees unique lineId even after deletions
    const lineId = `L${this.nextLineSeq}`;
    this.nextLineSeq += 1;
    const line = {
      lineId,
      date: String(input.date || this.serviceDate || "2026-12-14").trim(),
      code,
      description: String(input.description || (bench ? bench.description : `Procedure ${code}`)).trim().slice(0, 120),
      modifier: normalizeModifier(input.modifier),
      units,
      billedUsd,
      providerNetwork: network,
    };
    this.lines.push(line);
    this.version += 1;
    this.sealedReceipt = null;
    this.tamperedCopy = null;
    this.recompute();
    this.clearRefusalMessages();
    this.render();
    return {
      ok: true,
      version: this.version,
      addedLine: line,
      needsOracleLookup: !bench,
      summary: this.latestAudit.summary,
    };
  }

  removeBillLine(lineId) {
    const idx = this.lines.findIndex((l) => l.lineId === lineId);
    if (idx === -1) {
      return { ok: false, reason: `Line ${lineId} was not found in the current bill.`, field: "lineId" };
    }
    this.lines.splice(idx, 1);
    this.version += 1;
    this.sealedReceipt = null;
    this.tamperedCopy = null;
    this.recompute();
    this.clearRefusalMessages();
    this.render();
    return {
      ok: true,
      version: this.version,
      lineCount: this.lines.length,
      summary: this.latestAudit.summary,
    };
  }

  updateBillContext(patch) {
    if (patch.stateCode !== undefined) {
      const st = String(patch.stateCode).trim().toUpperCase();
      if (!BillShieldData.SUPPORTED_STATES.includes(st)) {
        return { ok: false, reason: `State code must be one of: ${BillShieldData.SUPPORTED_STATES.join(", ")}.`, field: "stateCode" };
      }
      this.context.stateCode = st;
    }
    if (patch.goodFaithEstimateUsd !== undefined) {
      const gfe = Number(patch.goodFaithEstimateUsd);
      if (!Number.isFinite(gfe) || gfe < 0 || gfe > 500000) {
        return { ok: false, reason: "Good Faith Estimate must be between $0 and $500,000.", field: "goodFaithEstimateUsd" };
      }
      this.context.goodFaithEstimateUsd = Math.round(gfe * 100) / 100;
    }
    if (patch.isEmergency !== undefined) this.context.isEmergency = Boolean(patch.isEmergency);
    if (patch.inNetworkFacility !== undefined) this.context.inNetworkFacility = Boolean(patch.inNetworkFacility);
    if (patch.isNonprofitHospital !== undefined) this.context.isNonprofitHospital = Boolean(patch.isNonprofitHospital);
    if (patch.isUninsuredOrSelfPay !== undefined) this.context.isUninsuredOrSelfPay = Boolean(patch.isUninsuredOrSelfPay);

    this.version += 1;
    this.sealedReceipt = null;
    this.tamperedCopy = null;
    this.recompute();
    this.clearRefusalMessages();
    this.render();
    return {
      ok: true,
      version: this.version,
      context: { ...this.context },
      noSurprisesActProtected: this.latestAudit.noSurprisesAct.protected,
      summary: this.latestAudit.summary,
    };
  }

  /**
   * Browser-local ONLY (intentionally NOT exposed as an LLM tool so raw income never reaches any LLM provider).
   */
  savePrivateHouseholdInfo(input) {
    const size = Math.floor(Number(input.householdSize));
    if (!Number.isFinite(size) || size < 1 || size > 20) {
      return { ok: false, reason: "Household size must be between 1 and 20.", field: "householdSize" };
    }
    const income = Number(input.annualIncomeUsd);
    if (!Number.isFinite(income) || income < 0 || income > 10000000) {
      return { ok: false, reason: "Annual household income must be between $0 and $10,000,000.", field: "annualIncomeUsd" };
    }
    this.privateVault = {
      patientName: String(input.patientName || "").trim().slice(0, 80),
      accountNumber: String(input.accountNumber || "").trim().slice(0, 40),
      householdSize: size,
      annualIncomeUsd: Math.round(income * 100) / 100,
    };
    this.version += 1;
    this.recompute();
    this.clearRefusalMessages();
    this.render();

    const charity = this.latestAudit.charityCare501r;
    return {
      ok: true,
      version: this.version,
      storedLocallyOnly: true,
      charityCareTier: charity ? charity.tier : null,
      fplBand: charity ? charity.fplBand : null,
      fplPercent: charity ? charity.fplPercent : null,
      estimatedDiscountRange: charity ? charity.estimatedDiscountRange : null,
    };
  }

  checkDisputePacket(args) {
    if (!this.lines || this.lines.length === 0) {
      return { ok: false, reason: "Cannot seal a dispute packet while the bill has no line items.", field: "lines" };
    }
    const basis = String(args?.disputeBasis || "").trim();
    if (!VALID_BASES.includes(basis)) {
      return { ok: false, reason: `Dispute basis must be one of: ${VALID_BASES.join(", ")}.`, field: "disputeBasis" };
    }
    const recipient = String(args?.recipientDepartment || "").trim();
    if (recipient.length < 2 || recipient.length > 120) {
      return { ok: false, reason: "Provide the hospital or billing department name (2 to 120 characters).", field: "recipientDepartment" };
    }
    const expectedVersion = Number(args?.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion !== this.version) {
      return {
        ok: false,
        reason: `The bill changed since it was last read (expected version ${this.version}, received ${args?.expectedVersion}). Read the latest bill state and try again.`,
        field: "expectedVersion",
      };
    }
    this.recompute();
    return {
      ok: true,
      disputeBasis: basis,
      recipientDepartment: recipient,
      stateCode: this.context.stateCode,
      lineCount: this.lines.length,
      totalBilledFormatted: this.latestAudit.summary.totalBilledFormatted,
      totalDisputableFormatted: this.latestAudit.summary.totalDisputableFormatted,
      findingCount: this.latestAudit.findings.length,
      version: this.version,
    };
  }

  async sealDisputePacket(args) {
    if (this.sealingInProgress) {
      return {
        ok: false,
        reason: "A dispute packet seal is already in progress. Wait for it to finish and try again.",
        field: "expectedVersion",
      };
    }
    const check = this.checkDisputePacket(args);
    if (!check.ok) {
      return check;
    }

    const snapVersion = check.version;
    const payload = {
      schemaVersion: "billshield-receipt/v1",
      facilityName: check.recipientDepartment,
      stateCode: this.context.stateCode,
      serviceDate: this.serviceDate,
      disputeBasis: check.disputeBasis,
      billVersion: snapVersion,
      lineCount: this.lines.length,
      codes: this.lines.map((l) => l.code),
      unlistedLocalCodes: this.latestAudit.unlistedLocalCodes,
      totalBilledUsd: this.latestAudit.summary.totalBilledUsd,
      totalBilledFormatted: this.latestAudit.summary.totalBilledFormatted,
      totalMedicareUsd: this.latestAudit.summary.totalMedicareUsd,
      totalDisputableUsd: this.latestAudit.summary.totalDisputableUsd,
      totalDisputableFormatted: this.latestAudit.summary.totalDisputableFormatted,
      findingIds: this.latestAudit.findings.map((f) => f.id),
      noSurprisesActProtected: this.latestAudit.noSurprisesAct.protected,
      charityCareTier: this.latestAudit.charityCare501r ? this.latestAudit.charityCare501r.tier : null,
      piiIncludedInHash: false,
    };

    this.sealingInProgress = true;
    try {
      const receipt = await sealPacketReceipt(payload);
      // TOCTOU fail-closed guard: if bill state mutated during async Web Crypto hashing, discard and refuse!
      if (this.version !== snapVersion) {
        return {
          ok: false,
          reason: `Bill state changed while sealing (started at v${snapVersion}, now v${this.version}). Read the latest bill state and seal again.`,
          field: "expectedVersion",
        };
      }
      this.sealedReceipt = receipt;
      this.tamperedCopy = null;
      this.clearRefusalMessages();
      this.renderReceiptPanel();
      // Bug 5 fix: immediately re-render dispute letter with Receipt ID and SHA-256 fingerprint embedded
      this.renderDisputeLetter();

      return {
        ok: true,
        receiptId: receipt.receiptId,
        sealedAt: receipt.sealedAt,
        sha256: receipt.sha256,
        recipientDepartment: check.recipientDepartment,
        disputeBasis: check.disputeBasis,
        totalBilledFormatted: payload.totalBilledFormatted,
        totalDisputableFormatted: payload.totalDisputableFormatted,
        findingCount: payload.findingIds.length,
        sly_data: {
          sealed_receipt_id: `${receipt.receiptId} (SHA-256 ${receipt.sha256.slice(0, 16)}…)`,
        },
      };
    } finally {
      this.sealingInProgress = false;
    }
  }

  async runTamperSimulation() {
    if (!this.sealedReceipt) return;
    const tampered = {
      ...this.sealedReceipt,
      payload: {
        ...this.sealedReceipt.payload,
        totalBilledUsd: Math.round((this.sealedReceipt.payload.totalBilledUsd + 0.01) * 100) / 100,
        totalBilledFormatted: formatUsd(this.sealedReceipt.payload.totalBilledUsd + 0.01),
      },
    };
    this.tamperedCopy = tampered;
    await this.renderReceiptVerification(tampered, true);
  }

  async restoreReceiptVerification() {
    if (!this.sealedReceipt) return;
    this.tamperedCopy = null;
    await this.renderReceiptVerification(this.sealedReceipt, false);
  }

  clearRefusalMessages() {
    const addErr = document.getElementById("add-line-error");
    if (addErr) addErr.textContent = "";
    const sealErr = document.getElementById("seal-error");
    if (sealErr) sealErr.textContent = "";
  }

  render() {
    this.renderKpis();
    this.renderOracleCallout();
    this.renderBillTable();
    this.renderContextControls();
    this.renderSvgChart();
    this.renderFindings();
    this.renderPrivacyXRay();
    this.renderDisputeLetter();
    this.renderReceiptPanel();
  }

  renderKpis() {
    const s = this.latestAudit.summary;
    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    set("kpi-billed", s.totalBilledFormatted);
    set("kpi-medicare", s.totalMedicareFormatted);
    set("kpi-disputable", s.totalDisputableFormatted);
    set("kpi-markup", s.overallMarkupRatio ? `${s.overallMarkupRatio}x` : "N/A");
    set("bill-version-badge", `v${this.version}`);
    const pctEl = document.getElementById("kpi-disputable-pct");
    if (pctEl) {
      const pct = s.totalBilledUsd > 0 ? Math.round((s.totalDisputableUsd / s.totalBilledUsd) * 100) : 0;
      pctEl.textContent = pct > 0
        ? `${pct}% of statement flagged locally`
        : "Run FeeBench Oracle for extended CPT & state checks";
    }
  }

  renderOracleCallout() {
    const box = document.getElementById("oracle-needed-callout");
    if (!box) return;
    const reasons = this.latestAudit.needsOracleReasons || [];
    box.textContent = reasons.join(" ");
  }

  renderContextControls() {
    const sampleSelect = document.getElementById("sample-bill-select");
    if (sampleSelect && Object.hasOwn(BillShieldData.SAMPLE_BILLS, this.activeSampleId)) {
      sampleSelect.value = this.activeSampleId;
    }
    const stateSelect = document.getElementById("ctx-state");
    if (stateSelect) {
      if (stateSelect.options && stateSelect.options.length < BillShieldData.SUPPORTED_STATES.length) {
        stateSelect.innerHTML = "";
        for (const st of BillShieldData.SUPPORTED_STATES) {
          stateSelect.append(new Option(st, st));
        }
      }
      stateSelect.value = this.context.stateCode;
    }
    const setCheck = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    };
    setCheck("ctx-emergency", this.context.isEmergency);
    setCheck("ctx-in-network", this.context.inNetworkFacility);
    setCheck("ctx-nonprofit", this.context.isNonprofitHospital);
    setCheck("ctx-selfpay", this.context.isUninsuredOrSelfPay);
    const gfeEl = document.getElementById("ctx-gfe");
    if (gfeEl) gfeEl.value = String(this.context.goodFaithEstimateUsd || 0);
    const recipEl = document.getElementById("dispute-recipient-input");
    if (recipEl && !recipEl.value) recipEl.value = this.facilityName;
    const dateInput = document.getElementById("new-date");
    if (dateInput && !dateInput.value) dateInput.value = this.serviceDate;
  }

  renderBillTable() {
    const tbody = document.getElementById("bill-lines-body");
    if (!tbody) return;
    tbody.innerHTML = "";
    for (const line of this.latestAudit.lines) {
      const tr = document.createElement("tr");
      const values = [
        line.lineId,
        line.code,
        line.description,
        line.providerNetwork === "out-of-network" ? "OON" : "In-Net",
        line.billedFormatted,
        line.medicareTotalFormatted,
        line.markupRatio ? `${line.markupRatio}x` : (line.needsOracleLookup ? "Oracle →" : "—"),
      ];
      for (const text of values) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      }
      const actionTd = document.createElement("td");
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-remove";
      removeBtn.textContent = "×";
      removeBtn.setAttribute("aria-label", `Remove ${line.lineId}`);
      removeBtn.addEventListener("click", () => { this.removeBillLine(line.lineId); });
      actionTd.append(removeBtn);
      tr.append(actionTd);
      tbody.append(tr);
    }
  }

  renderSvgChart() {
    const container = document.getElementById("markup-chart-container");
    if (!container) return;
    const items = this.latestAudit.lines.filter((l) => l.billedUsd > 0).slice(0, 10);
    if (items.length === 0) {
      container.textContent = "Add line items to render the CMS Medicare comparison chart.";
      return;
    }
    const maxVal = Math.max(...items.map((i) => Math.max(i.billedUsd, i.medicareTotalUsd || 0)), 100);
    const niceMax = Math.ceil(maxVal / 500) * 500;
    const rowH = 44;
    const topPad = 32;
    const bottomPad = 24;
    const chartH = topPad + items.length * rowH + bottomPad;
    const leftPad = 96;
    const barMaxW = 328;
    const rightEdge = leftPad + barMaxW;

    const ticks = [0, 0.25, 0.5, 0.75, 1];
    const gridSvg = ticks.map((frac) => {
      const x = Math.round(leftPad + frac * barMaxW);
      const val = Math.round(niceMax * frac);
      const label = val === 0 ? "$0" : `$${val.toLocaleString("en-US")}`;
      return `
        <line x1="${x}" y1="${topPad - 6}" x2="${x}" y2="${chartH - bottomPad}" stroke="${frac === 0 ? "#cbd5e1" : "#e6edf1"}" stroke-width="${frac === 0 ? "1.2" : "1"}" stroke-dasharray="${frac === 0 ? "" : "3,3"}"></line>
        <text x="${x}" y="${chartH - 8}" text-anchor="middle" font-size="9.5" fill="#64748b">${label}</text>
      `;
    }).join("");

    const rowsSvg = items.map((item, idx) => {
      const y = topPad + idx * rowH;
      const billedW = Math.max(4, Math.round((item.billedUsd / niceMax) * barMaxW));
      const medW = item.medicareTotalUsd ? Math.max(4, Math.round((item.medicareTotalUsd / niceMax) * barMaxW)) : 0;
      const isOracle = !item.medicareTotalUsd;
      const billedColor = isOracle ? "#c2410c" : (item.markupRatio >= 5 ? "#b42318" : "#d97706");
      const ratioText = item.markupRatio ? `${item.markupRatio}x CMS` : "Ask FeeBench Oracle";
      const safeDesc = String(item.description || "").replace(/[<>&"]/g, "");
      const tooltip = `${item.lineId} (${item.code}) ${safeDesc} — Hospital Billed: ${item.billedFormatted} | CMS Ref: ${item.medicareTotalFormatted} (${ratioText})`;
      return `
        <g class="chart-row">
          <title>${tooltip}</title>
          <rect x="0" y="${y - 4}" width="620" height="${rowH - 4}" rx="6" fill="transparent"></rect>
          <text x="6" y="${y + 12}" font-size="11.5" font-weight="700" fill="#13202b">${item.lineId} · ${item.code}</text>
          <text x="6" y="${y + 25}" font-size="9.2" fill="#64748b">${item.providerNetwork === "out-of-network" ? "Out-of-Network" : "In-Network"}</text>
          <rect class="chart-bar-anim" style="animation-delay:${idx * 45}ms" x="${leftPad}" y="${y}" width="${billedW}" height="12" rx="4" fill="${billedColor}"></rect>
          <text x="${Math.min(leftPad + billedW + 7, rightEdge + 12)}" y="${y + 10}" font-size="10.5" font-weight="700" fill="${isOracle ? "#9a3412" : "#7f1d1d"}">${item.billedFormatted} · ${ratioText}</text>
          ${medW > 0
            ? `<rect class="chart-bar-anim" style="animation-delay:${idx * 45 + 60}ms" x="${leftPad}" y="${y + 16}" width="${medW}" height="9" rx="3" fill="#0d4a5a"></rect>
               <text x="${leftPad + medW + 7}" y="${y + 24}" font-size="9.8" font-weight="600" fill="#0d4a5a">CMS Ref: ${item.medicareTotalFormatted}</text>`
            : `<rect x="${leftPad}" y="${y + 16}" width="112" height="12" rx="6" fill="#e8f4f6" stroke="#9ac4cf" stroke-width="0.8"></rect>
               <text x="${leftPad + 8}" y="${y + 25}" font-size="9" font-weight="700" fill="#0d4a5a">Origin B Oracle Lookup →</text>`
          }
        </g>
      `;
    }).join("");

    container.innerHTML = `<svg class="chart-svg" viewBox="0 0 620 ${chartH}" role="img" aria-label="Hospital billed charge versus CMS Medicare benchmark bar chart" style="width:100%;height:auto;display:block">
      <rect x="6" y="4" width="12" height="10" rx="3" fill="#b42318"></rect>
      <text x="23" y="13" font-size="11" font-weight="600" fill="#334155">Hospital Billed (hover bar for details)</text>
      <rect x="238" y="4" width="12" height="10" rx="3" fill="#0d4a5a"></rect>
      <text x="255" y="13" font-size="11" font-weight="600" fill="#334155">Local CMS Ref</text>
      <rect x="355" y="4" width="12" height="10" rx="3" fill="#c2410c"></rect>
      <text x="372" y="13" font-size="11" font-weight="600" fill="#334155">Extended Code → FeeBench Oracle</text>
      ${gridSvg}
      ${rowsSvg}
    </svg>`;
  }

  renderFindings() {
    const listEl = document.getElementById("findings-list");
    if (listEl) {
      listEl.innerHTML = "";
      if (this.latestAudit.findings.length === 0) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = "No duplicate charges, local NCCI conflicts, or >3x Medicare markups detected locally. Ask FeeBench Oracle to check extended NCCI edits, state GPCI, and state laws.";
        listEl.append(p);
      } else {
        for (const f of this.latestAudit.findings) {
          const card = document.createElement("article");
          card.className = `finding-item finding-${f.severity}`;
          const head = document.createElement("div");
          head.className = "finding-head";
          const title = document.createElement("strong");
          title.textContent = f.title;
          const badge = document.createElement("span");
          badge.className = `pill pill-${f.severity}`;
          badge.textContent = f.estimatedOverchargeFormatted;
          head.append(title, badge);

          const ev = document.createElement("p");
          ev.textContent = f.evidence;
          const act = document.createElement("p");
          act.className = "finding-action";
          act.textContent = `Recommended action: ${f.actionStep}`;
          const cite = document.createElement("p");
          cite.className = "finding-cite";
          cite.textContent = `Source: ${f.citation}`;

          card.append(head, ev, act, cite);
          listEl.append(card);
        }
      }
    }

    // Bug 4 fix: ALWAYS update 501(r) charity-care summary even when findings.length === 0
    const fapBox = document.getElementById("charity-care-summary");
    if (fapBox && this.latestAudit.charityCare501r) {
      const c = this.latestAudit.charityCare501r;
      fapBox.textContent = `${c.summary} Estimated relief: ${c.estimatedDiscountRange}. (${c.statute})`;
    }
  }

  renderPrivacyXRay() {
    const localEl = document.getElementById("xray-local-only");
    const outboundEl = document.getElementById("xray-outbound-peer");
    if (localEl) {
      localEl.textContent = [
        `Patient Name: ${this.privateVault.patientName ? "[Stored in tab RAM — never sent]" : "(blank)"}`,
        `Account / MRN: ${this.privateVault.accountNumber ? "[Stored in tab RAM — never sent]" : "(blank)"}`,
        `Household Income: [Tab RAM ONLY — not even an LLM tool! Local band: ${this.latestAudit.charityCare501r?.fplBand ?? "N/A"}]`,
        `sly_data Policy: deny-by-default across origins`,
      ].join("\n");
    }
    if (outboundEl) {
      const scrubbed = scrubOutboundText(this.latestAudit.anonymizedPeerQueryPreview, [
        this.privateVault.patientName,
        this.privateVault.accountNumber,
      ]);
      outboundEl.textContent = `${scrubbed.sanitized}\n(${scrubbed.sanitized.length}/140 chars · 0 PII fields · requires Consent Card)`;
    }
  }

  renderDisputeLetter() {
    const letterEl = document.getElementById("dispute-letter-preview");
    if (!letterEl) return;
    const basis = document.getElementById("dispute-basis-select")?.value || "comprehensive";
    letterEl.textContent = buildDisputeLetterText({
      facilityName: this.facilityName,
      serviceDate: this.serviceDate,
      audit: this.latestAudit,
      disputeBasis: basis,
      patientLabel: this.privateVault.patientName,
      accountLabel: this.privateVault.accountNumber,
      sealedReceipt: this.sealedReceipt,
    });
  }

  renderReceiptPanel() {
    const statusEl = document.getElementById("receipt-status");
    const cardEl = document.getElementById("receipt-card");
    const detailEl = document.getElementById("receipt-details");
    if (!statusEl || !detailEl) return;
    if (!this.sealedReceipt) {
      statusEl.textContent = "No sealed dispute receipt yet. Seal locally or ask the co-pilot to seal one behind confirmation.";
      statusEl.className = "receipt-badge receipt-empty";
      if (cardEl) { cardEl.hidden = true; cardEl.innerHTML = ""; }
      detailEl.textContent = "";
      return;
    }
    void this.renderReceiptVerification(this.tamperedCopy || this.sealedReceipt, Boolean(this.tamperedCopy));
  }

  async renderReceiptVerification(receiptObj, isTamperedView) {
    const statusEl = document.getElementById("receipt-status");
    const cardEl = document.getElementById("receipt-card");
    const detailEl = document.getElementById("receipt-details");
    if (!statusEl || !detailEl) return;
    const verdict = await verifyPacketReceipt(receiptObj);
    if (verdict.valid) {
      statusEl.textContent = `VERIFIED SHA-256 INTEGRITY · ${receiptObj.receiptId} · 0-byte drift`;
      statusEl.className = "receipt-badge receipt-valid seal-pulse-ok";
      const letterDisc = document.getElementById("letter-disclosure");
      if (letterDisc && "open" in letterDisc) letterDisc.open = true;
    } else {
      statusEl.textContent = "TAMPER DETECTED (FAIL-CLOSED) · +$0.01 drift broke SHA-256 seal!";
      statusEl.className = "receipt-badge receipt-tampered seal-shake-fail";
    }
    if (cardEl) {
      const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
      cardEl.hidden = false;
      cardEl.className = `verification-receipt-card ${verdict.valid ? "vrc-pass" : "vrc-fail"}`;
      cardEl.innerHTML = `
        <div class="vrc-head">
          <span class="vrc-title">BillShield Verification Receipt</span>
          <span class="${verdict.valid ? "vrc-pill-ok" : "vrc-pill-fail"}">${verdict.valid ? "Passed · Integrity Intact" : "Failed-Closed · Tamper Detected"}</span>
        </div>
        <div class="vrc-grid">
          <div class="vrc-field"><span class="vrc-label">Receipt ID</span><span class="vrc-val">${esc(receiptObj.receiptId)}</span></div>
          <div class="vrc-field"><span class="vrc-label">Bill State Version</span><span class="vrc-val">v${esc(receiptObj.payload?.billVersion ?? this.version)}</span></div>
          <div class="vrc-field"><span class="vrc-label">Seal Timestamp (ISO 8601)</span><span class="vrc-val">${esc(receiptObj.sealedAt)}</span></div>
          <div class="vrc-field"><span class="vrc-label">Hash Algorithm</span><span class="vrc-val">SHA-256 (Web Crypto)</span></div>
        </div>
        <div class="vrc-scope">
          <span>${verdict.valid ? "✓" : "✕"} Receipt integrity</span>
          <span>✓ Version consistency (v${esc(receiptObj.payload?.billVersion ?? this.version)})</span>
          <span>${verdict.valid ? "✓" : "!"} Tamper detection (+$0.01 fail-closed)</span>
          <span>→ Ready for Origin B verify</span>
        </div>
        <p class="vrc-disclaimer">Scope: Integrity verification &amp; tamper detection against this sealed snapshot — not a digital signature or proof of original hospital bill authenticity.</p>
      `;
    }
    detailEl.textContent = [
      `Recipient: ${receiptObj.payload.facilityName} (${receiptObj.payload.stateCode} · ${receiptObj.payload.disputeBasis})`,
      `Billed Total: ${receiptObj.payload.totalBilledFormatted} · Disputable: ${receiptObj.payload.totalDisputableFormatted}`,
      `Expected SHA-256: ${verdict.expectedSha256}`,
      `Computed SHA-256: ${verdict.computedSha256}`,
      isTamperedView
        ? "Status: Simulated +$0.01 mutation rejected fail-closed. Export and drop into FeeBench Oracle to test cross-origin rejection!"
        : "Status: Integrity verified (no direct patient PII inside digest). Export JSON to verify independently on FeeBench Oracle.",
    ].join("\n");
  }
}

App.page = new App();
