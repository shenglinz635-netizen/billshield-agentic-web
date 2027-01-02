// FeeBench Oracle — Interactive page controller exporting App.page.
// Both the page's controls and the agent assistant call the exact same methods on App.page.
import { OracleData } from "./oracle-data.js";
import { OracleEngine } from "./oracle-engine.js";
import { formatUsd } from "./billshield-core.js";

export class App {
  static page = null;

  constructor() {
    this.category = "All";
    this.query = "";
    this.stateCode = "CA";
    this.lastLookup = null;
    this.lastNcciCheck = null;
    this.datasetHash = "";
    this.version = 1;
    this.bindEvents();
    this.render();
    this.loadHash();
  }

  async loadHash() {
    try {
      if (globalThis.crypto && globalThis.crypto.subtle) {
        this.datasetHash = await OracleEngine.datasetSha256();
        const hashEl = document.getElementById("oracle-sha256");
        if (hashEl) {
          hashEl.textContent = this.datasetHash;
        }
      }
    } catch {
      // Keep page functional even without subtle crypto.
    }
  }

  bindEvents() {
    const searchInput = document.getElementById("cpt-search-input");
    const categorySelect = document.getElementById("cpt-category-select");
    const gpciStateSelect = document.getElementById("gpci-state-select");
    const ncciForm = document.getElementById("ncci-checker-form");
    const stateLawForm = document.getElementById("state-law-form");
    const verifyForm = document.getElementById("receipt-verify-form");
    const verifyFile = document.getElementById("receipt-file-input");
    const tryBridgeBtn = document.getElementById("btn-try-bridge-read");

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        this.setExplorerFilter(searchInput.value, this.category);
      });
    }
    if (categorySelect) {
      categorySelect.addEventListener("change", () => {
        this.setExplorerFilter(this.query, categorySelect.value);
      });
    }
    if (gpciStateSelect) {
      gpciStateSelect.addEventListener("change", () => {
        this.stateCode = gpciStateSelect.value || "CA";
        this.renderCatalogTable();
        this.renderStateLaw(this.stateCode);
      });
    }
    if (ncciForm) {
      ncciForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = document.getElementById("ncci-codes-input");
        const raw = input ? input.value : "";
        const codes = raw.split(/[\s,;]+/).filter(Boolean);
        this.runNcciCheckOnPage(codes);
      });
    }
    if (stateLawForm) {
      stateLawForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const sel = document.getElementById("state-law-select");
        const st = sel ? sel.value : this.stateCode;
        this.renderStateLaw(st);
      });
    }
    if (verifyForm) {
      verifyForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const textarea = document.getElementById("receipt-json-input");
        await this.runReceiptVerificationOnPage(textarea ? textarea.value : "");
      });
    }
    if (verifyFile) {
      verifyFile.addEventListener("change", async () => {
        const file = verifyFile.files && verifyFile.files[0];
        if (!file) return;
        const text = await file.text();
        const textarea = document.getElementById("receipt-json-input");
        if (textarea) textarea.value = text;
        await this.runReceiptVerificationOnPage(text);
      });
    }
    if (tryBridgeBtn) {
      tryBridgeBtn.addEventListener("click", async () => {
        await this.runLiveBridgeDemo();
      });
    }
    const ncciStatChip = document.getElementById("stat-chip-ncci");
    if (ncciStatChip) {
      ncciStatChip.addEventListener("click", () => {
        const disc = document.getElementById("ncci-catalog-disclosure");
        if (disc) disc.open = true;
      });
    }
    const statesStatChip = document.getElementById("stat-chip-states");
    if (statesStatChip) {
      statesStatChip.addEventListener("click", () => {
        const disc = document.getElementById("state-catalog-disclosure");
        if (disc) disc.open = true;
      });
    }
  }

  async runLiveBridgeDemo() {
    const out = document.getElementById("bridge-live-result");
    const btn = document.getElementById("btn-try-bridge-read");
    if (!out) return;
    if (btn) btn.disabled = true;
    out.textContent = "Connecting to ./bridge/action-bridge.html via nsdeploy-actions-v1 MessageChannel…";
    out.className = "oracle-result";
    const t0 = performance.now();
    let client = null;
    try {
      const { ActionBridgeClient } = await import("../runtime/action-transport.js");
      const bridgeUrl = new URL("./bridge/action-bridge.html", window.location.href).href;
      client = new ActionBridgeClient(bridgeUrl, "FeeBench Oracle");
      await client.connect(false);
      const catalog = await client.request("catalog");
      const payload = { codes: ["43239", "43235", "A0427"], stateCode: "CA" };
      const res = await client.request("execute", {
        name: "lookup_cpt_benchmark",
        args: payload,
        requestId: `bridge-preview-${Date.now()}`,
        slyData: {},
      });
      const elapsedMs = Math.round(performance.now() - t0);
      const rows = (res?.found || []).map((m) => `  - ${m.code}: ${m.gpciApplied ? `Illustrative CA Regional Ref ${m.adjustedMedicareFormatted}` : `National Ref ${m.adjustedMedicareFormatted} (non-MPFS 1.0x)`} (${m.description})`);
      out.textContent = [
        `LIVE ACTION BRIDGE OK (${elapsedMs} ms) · protocol: nsdeploy-actions-v1`,
        `Bridge URL: ${bridgeUrl}`,
        `Caller Origin: ${window.location.origin} · Discovered Public Actions: ${catalog.length} (callerOrigins: ["*"])`,
        `Action Called: lookup_cpt_benchmark(${JSON.stringify(payload)})`,
        ...rows,
      ].join("\n");
      out.className = "oracle-result oracle-result-ok";
    } catch (err) {
      out.textContent = `Bridge test error: ${err?.message || String(err)}`;
      out.className = "oracle-result oracle-result-alert";
    } finally {
      if (client) client.dispose();
      if (btn) btn.disabled = false;
    }
  }

  getPageFacts() {
    const billshieldLink = document.getElementById("link-billshield-desk");
    return {
      siteTitle: "FeeBench Oracle",
      purpose: "Independent public CMS Medicare CPT/HCPCS benchmark (178 codes, 50 States + DC GPCI), 30-rule NCCI bundling edit, federal & 15-state patient-protection statutory oracle, and second-origin SHA-256 integrity verifier.",
      privacyNotice: document.getElementById("oracle-privacy-note")?.textContent.trim() || "Public medical code and statutory rules only. Never send patient names, MRNs, or income.",
      billshieldDeskUrl: billshieldLink ? billshieldLink.getAttribute("href") : "",
      datasetSha256: this.datasetHash || null,
    };
  }

  getState() {
    const catalog = OracleEngine.getCatalog();
    return {
      ok: true,
      version: this.version,
      catalogVersion: catalog.version,
      publishedDate: catalog.publishedDate,
      codeCount: catalog.codeCount,
      ncciRuleCount: catalog.ncciRuleCount,
      stateGpciCount: catalog.stateGpciCount,
      stateStatuteCount: catalog.stateStatuteCount,
      supportedStatuteStates: catalog.supportedStatuteStates,
      categories: catalog.categories,
      activeFilter: {
        query: this.query,
        category: this.category,
        stateCode: this.stateCode,
      },
      sources: catalog.sources,
      pageFacts: this.getPageFacts(),
    };
  }

  lookupBenchmarks(codes, stateCode = "") {
    return OracleEngine.lookupBenchmarks(codes, stateCode);
  }

  checkNcciPairs(codes) {
    return OracleEngine.checkNcciPairs(codes);
  }

  checkFederalProtections(flags) {
    return OracleEngine.checkFederalProtections(flags);
  }

  checkStateProtections(stateCode) {
    return OracleEngine.checkStateProtections(stateCode);
  }

  async verifyReceipt(receiptJson) {
    return OracleEngine.verifyReceipt(receiptJson);
  }

  setExplorerFilter(query, category = "All") {
    const cleanCategory = String(category || "All").trim();
    const validCategories = ["All", ...OracleEngine.getCatalog().categories];
    if (!validCategories.includes(cleanCategory)) {
      return {
        ok: false,
        reason: `Unknown category "${cleanCategory}". Valid categories are: ${validCategories.join(", ")}.`,
        field: "category",
      };
    }
    this.query = String(query || "").trim();
    this.category = cleanCategory;
    this.version += 1;

    const searchInput = document.getElementById("cpt-search-input");
    if (searchInput && searchInput.value !== this.query) {
      searchInput.value = this.query;
    }
    const categorySelect = document.getElementById("cpt-category-select");
    if (categorySelect && categorySelect.value !== this.category) {
      categorySelect.value = this.category;
    }
    this.renderCatalogTable();
    return {
      ok: true,
      version: this.version,
      query: this.query,
      category: this.category,
      matchingCount: this.filteredCodes().length,
    };
  }

  runNcciCheckOnPage(codes) {
    const result = OracleEngine.checkNcciPairs(codes);
    this.lastNcciCheck = result;
    const out = document.getElementById("ncci-result");
    if (!out) return result;
    if (!result.ok) {
      out.textContent = result.reason;
      out.className = "oracle-result oracle-result-warn";
      return result;
    }
    if (result.conflictCount === 0) {
      out.textContent = `Checked [${result.checkedCodes.join(", ")}]: ${result.note}`;
      out.className = "oracle-result oracle-result-ok";
    } else {
      const lines = result.conflicts.map(
        (c) => `CONFLICT ${c.column1} + ${c.column2}: ${c.rationale} [${c.citation}]`,
      );
      out.textContent = lines.join("\n");
      out.className = "oracle-result oracle-result-alert";
    }
    return result;
  }

  renderStateLaw(stateCode) {
    const out = document.getElementById("state-law-result");
    if (!out) return;
    const res = OracleEngine.checkStateProtections(stateCode);
    if (!res.ok) {
      out.textContent = res.reason;
      out.className = "oracle-result oracle-result-warn";
      return;
    }
    out.textContent = [
      `${res.stateName} (${res.stateCode}) · Illustrative State Composite Regional Estimate (MPFS only): ${res.illustrativeCompositeGpciEstimate}x`,
      `Charity Care / Financial Assistance: ${res.statutes.charityCareCap}`,
      `Medical Debt Credit Reporting: ${res.statutes.creditReportingBan}`,
      `Surprise Billing: ${res.statutes.surpriseBillingNote}`,
      `Source: ${res.statutes.sourceUrl}`,
    ].join("\n\n");
    out.className = "oracle-result oracle-result-ok";
  }

  async runReceiptVerificationOnPage(rawText) {
    const out = document.getElementById("receipt-verify-result");
    const cardEl = document.getElementById("oracle-receipt-card");
    if (!out) return;
    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
      if (cardEl) { cardEl.hidden = true; cardEl.innerHTML = ""; }
      out.textContent = "Paste or upload a dispute-packet.json exported from BillShield Desk to verify its SHA-256 integrity.";
      out.className = "oracle-result oracle-result-warn";
      return;
    }
    let parsed = null;
    try { parsed = JSON.parse(trimmed); } catch { /* handled by verifyReceipt */ }
    const res = await OracleEngine.verifyReceipt(trimmed);
    const ok = Boolean(res.ok && res.valid);
    if (cardEl) {
      const esc = (s) => String(s ?? "—").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
      cardEl.hidden = false;
      cardEl.className = `verification-receipt-card ${ok ? "vrc-pass" : "vrc-fail"}`;
      cardEl.innerHTML = `
        <div class="vrc-head">
          <span class="vrc-title">BillShield Verification Receipt (Origin B)</span>
          <span class="${ok ? "vrc-pill-ok" : "vrc-pill-fail"}">${ok ? "Passed · Independent Verification" : "Failed-Closed · Tamper Detected"}</span>
        </div>
        <div class="vrc-grid">
          <div class="vrc-field"><span class="vrc-label">Receipt ID</span><span class="vrc-val">${esc(res.receiptId || parsed?.receiptId)}</span></div>
          <div class="vrc-field"><span class="vrc-label">Bill State Version</span><span class="vrc-val">${parsed?.payload?.billVersion ? `v${esc(parsed.payload.billVersion)}` : "—"}</span></div>
          <div class="vrc-field"><span class="vrc-label">Seal Timestamp (ISO 8601)</span><span class="vrc-val">${esc(parsed?.sealedAt)}</span></div>
          <div class="vrc-field"><span class="vrc-label">Hash Algorithm</span><span class="vrc-val">SHA-256 (Web Crypto)</span></div>
        </div>
        <div class="vrc-scope">
          <span>${ok ? "✓" : "✕"} Receipt integrity</span>
          <span>${ok ? "✓" : "!"} Version consistency</span>
          <span>${ok ? "✓" : "✕"} Tamper detection</span>
          <span>${ok ? "✓" : "✕"} Origin B independent verify</span>
        </div>
        <p class="vrc-disclaimer">Verification scope: Integrity verification &amp; tamper detection only — not a digital signature or proof of original hospital bill authenticity.</p>
      `;
    }
    if (!ok) {
      out.textContent = [
        `FAIL-CLOSED: ${res.reason}`,
        res.expectedSha256 ? `Expected SHA-256: ${res.expectedSha256}` : "",
        res.computedSha256 ? `Computed SHA-256: ${res.computedSha256}` : "",
      ].filter(Boolean).join("\n");
      out.className = "oracle-result oracle-result-alert";
      return;
    }
    out.textContent = [
      `VERIFIED INTACT BY SECOND ORIGIN · ${res.receiptId}`,
      `Facility: ${res.facilityName || "N/A"} · Billed: ${res.totalBilledFormatted || "N/A"} · Disputable: ${res.totalDisputableFormatted || "N/A"}`,
      `No Direct PII in Digest: ${res.piiIncludedInHash === false ? "Confirmed (piiIncludedInHash: false)" : String(res.piiIncludedInHash)}`,
      `SHA-256: ${res.computedSha256}`,
    ].join("\n");
    out.className = "oracle-result oracle-result-ok";
  }

  filteredCodes() {
    const q = this.query.toLowerCase();
    return OracleEngine.getCatalog().codes.filter((item) => {
      if (this.category !== "All" && item.category !== this.category) {
        return false;
      }
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }

  renderCatalogTable() {
    const tbody = document.getElementById("cpt-table-body");
    const countEl = document.getElementById("cpt-match-count");
    const matches = this.filteredCodes();
    const gpciEntry = OracleData.STATE_GPCI[this.stateCode] || { state: "National", gpci: 1.0 };
    if (countEl) {
      countEl.textContent = `${matches.length} of ${Object.keys(OracleData.BENCHMARKS).length} CPT/HCPCS codes shown · GPCI: ${gpciEntry.state} (${gpciEntry.gpci}x)`;
    }
    if (!tbody) return;
    tbody.innerHTML = "";
    for (const item of matches) {
      const tr = document.createElement("tr");
      const srcUpper = String(item.source || "").toUpperCase();
      const isMpfs = srcUpper.includes("MPFS");
      const schedTag = srcUpper.includes("CLFS") ? "CLFS 1.0x"
        : srcUpper.includes("OPPS") ? "OPPS 1.0x"
        : srcUpper.includes("AFS") ? "AFS 1.0x"
        : "Natl 1.0x";
      const adj = isMpfs ? Math.round(item.medicareUsd * gpciEntry.gpci * 100) / 100 : item.medicareUsd;
      const cells = [
        item.code,
        item.category,
        item.description,
        item.medicareFormatted,
        isMpfs ? formatUsd(adj) : `${formatUsd(adj)} (${schedTag})`,
        item.typicalCommercialFormatted,
        item.source,
      ];
      for (const text of cells) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      }
      tbody.append(tr);
    }
  }

  renderNcciCatalogTable() {
    const tbody = document.getElementById("ncci-catalog-body");
    if (!tbody) return;
    tbody.innerHTML = "";
    OracleData.NCCI_PAIRS.forEach((rule, idx) => {
      const tr = document.createElement("tr");
      const cells = [
        String(idx + 1),
        rule.column1,
        rule.column2,
        rule.ruleType || "CMS NCCI PTP Edit",
        `${rule.ccmi} (${rule.modifierAllowed ? "mod allowed" : "no bypass"})`,
        `${rule.citation} — ${rule.rationale}`,
      ];
      for (const text of cells) {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      }
      tbody.append(tr);
    });
  }

  renderStateStatutesTable() {
    const tbody = document.getElementById("state-catalog-body");
    if (!tbody) return;
    tbody.innerHTML = "";
    for (const [abbr, law] of Object.entries(OracleData.STATE_PROTECTIONS)) {
      const gpciInfo = OracleData.STATE_GPCI[abbr];
      const tr = document.createElement("tr");
      const stateTd = document.createElement("td");
      stateTd.textContent = `${abbr} · ${law.state}`;
      const gpciTd = document.createElement("td");
      gpciTd.textContent = gpciInfo ? `${gpciInfo.gpci}x` : "1.00x";
      const summaryTd = document.createElement("td");
      summaryTd.textContent = `${law.charityCareCap} ${law.creditReportingBan} ${law.surpriseBillingNote}`;
      const srcTd = document.createElement("td");
      if (law.sourceUrl && /^https:\/\//i.test(law.sourceUrl)) {
        const a = document.createElement("a");
        a.href = law.sourceUrl;
        a.target = "_blank";
        a.rel = "noopener";
        try {
          a.textContent = new URL(law.sourceUrl).hostname;
        } catch {
          a.textContent = "Official .gov";
        }
        srcTd.append(a);
      } else {
        srcTd.textContent = "—";
      }
      tr.append(stateTd, gpciTd, summaryTd, srcTd);
      tbody.append(tr);
    }
  }

  render() {
    const categorySelect = document.getElementById("cpt-category-select");
    if (categorySelect && categorySelect.options && categorySelect.options.length <= 1) {
      const cats = ["All", ...OracleEngine.getCatalog().categories];
      categorySelect.innerHTML = "";
      for (const cat of cats) {
        categorySelect.append(new Option(cat, cat));
      }
      categorySelect.value = this.category;
    }
    for (const selId of ["gpci-state-select", "state-law-select"]) {
      const sel = document.getElementById(selId);
      if (sel && sel.options && sel.options.length <= 1) {
        sel.innerHTML = "";
        for (const [abbr, info] of Object.entries(OracleData.STATE_GPCI)) {
          sel.append(new Option(`${abbr} — ${info.state} (${info.gpci}x)`, abbr));
        }
        sel.value = this.stateCode;
      }
    }
    this.renderCatalogTable();
    this.renderNcciCatalogTable();
    this.renderStateStatutesTable();
    this.renderStateLaw(this.stateCode);
    const ncciCount = document.getElementById("ncci-rules-count");
    if (ncciCount) ncciCount.textContent = String(OracleData.NCCI_PAIRS.length);
    const codeCount = document.getElementById("cpt-total-count");
    if (codeCount) codeCount.textContent = String(Object.keys(OracleData.BENCHMARKS).length);
    const stateLawCount = document.getElementById("state-laws-count");
    if (stateLawCount) stateLawCount.textContent = String(Object.keys(OracleData.STATE_PROTECTIONS).length);
    const snippetEl = document.getElementById("oracle-connect-snippet");
    if (snippetEl && typeof window !== "undefined" && window.location && window.location.origin) {
      const origin = window.location.origin;
      snippetEl.textContent = [
        "// 1. agent-manifest.json",
        `"allowed_peers": ["${origin}"]`,
        "",
        "// 2. your_network.hocon",
        `"link_labels": { "${origin}/feebench_oracle": "FeeBench Oracle" }`,
        `"tools": ["${origin}/feebench_oracle"]`,
        "",
        "// 6 public read-only bridge actions (callerOrigins: [\"*\"]):",
        "// get_oracle_catalog, lookup_cpt_benchmark, check_ncci_pairs,",
        "// check_federal_protections, check_state_protections, verify_receipt_json",
      ].join("\n");
    }
  }
}

App.page = new App();
