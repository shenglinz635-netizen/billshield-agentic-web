# BillShield Desk + FeeBench Oracle

**The Open Agentic Medical-Bill Auditor with Second-Origin Fail-Closed Verification**

> **No BillShield-operated backend. No raw patient identity uploads. Browser-local by design.**
> - Direct identifiers (patient name, MRN, account #, household income) stay strictly in browser RAM and are excluded from LLM tools.
> - Free-text clinical descriptions/diagnoses are stripped before LLM tool output (`sanitizeLineForLlm()`).
> - Necessary audit fields (CPT codes, billed amounts, service dates, facility name) may still be sent to the third-party BYOK LLM provider you configure — review your provider's data-handling policy. BillShield is an educational/triage tool and does **not** claim HIPAA-covered-entity compliance.
> - Extended curated CMS reference rates & state laws query **FeeBench Oracle** (Origin B) only after a `<140`-character Consent Card, and sealed **SHA-256 integrity receipts** verify **fail-closed** on Origin B for tamper detection (not digital signatures or proof of original-bill authenticity).
>
> - **Origin A — BillShield Desk (Patient Audit Workbench + 2-Agent Co-Pilot):** https://billshield-desk-shenglin.pages.dev/
> - **Origin B — FeeBench Oracle (Reusable Public CMS/NCCI/State Law Peer & Fail-Closed Verifier):** https://feebench-oracle-shenglin.pages.dev/

---

## 60-Second Live Reproduction Path (Zero CLI · Zero API Key Needed)

Judges can verify every privacy, cross-origin, and cryptographic claim directly in a browser in under 60 seconds:

1. **Local PII Redaction & Deterministic Audit (Origin A):** Open [BillShield Desk](https://billshield-desk-shenglin.pages.dev/), click **`Load Messy Bill With PII`**, inspect SSN / MRN / DOB / Patient Name / Account ID redacted locally in the preview, and click **`Scrub PII & Import Lines`** — observe the built-in California demo scenario audit, interactive SVG Medicare comparison chart, and Cross-Origin Privacy X-Ray.
2. **SHA-256 Integrity Seal & Export (Origin A):** Scroll to Section 5, click **`Seal Dispute Packet (SHA-256)`**, then click **`Export dispute-packet.json`** and **`Export +$0.01 Tampered JSON`** (notice the Receipt ID and SHA-256 hash auto-embed into the formal dispute letter).
3. **Second-Origin Fail-Closed Integrity Verification (Origin B):** Open [FeeBench Oracle](https://feebench-oracle-shenglin.pages.dev/), upload the genuine `dispute-packet.json` under *Independent Cross-Origin Receipt Verifier* → **`VERIFIED INTACT BY SECOND ORIGIN`** (0-byte drift, no direct PII in digest). Then upload the `+$0.01` tampered JSON → **`FAIL-CLOSED: TAMPER DETECTED`**.
4. **Live Public Action Bridge Runtime Proof (Origin B):** On [FeeBench Oracle](https://feebench-oracle-shenglin.pages.dev/), click **`Try Live Bridge Read (nsdeploy-actions-v1)`** — watch a real hidden `bridge/action-bridge.html` iframe complete a `MessageChannel` handshake, discover all 6 public read-only actions (`callerOrigins: ["*"]`), and return live California GPCI benchmarks (`43239`, `43235`, `A0427`) in milliseconds.

*(Optional BYOK live LLM verification: paste any Otari / DeepSeek / OpenRouter / OpenAI / Gemini key in `⚙ AI model settings` on Origin A and click **`Verify on FeeBench Oracle →`** to see the live `<140`-char Consent Card, then **`Seal Dispute Packet`** to see `dispute_sealer`'s version-locked confirmation modal.)*

---

## Stage One Conformance — Verified (`Result: PASS`, 0 FAIL / 0 WARN)

Verified on **January 2, 2027** against **Open Agentic Web MVP Profile 0.3** using official `cognizant-ai-labs/agentic-web/conformance/check_site.mjs` (Node.js v24.19.0, Edge/Chromium 159.0.4402.78):

```text
=== Origin A: https://billshield-desk-shenglin.pages.dev/ ===
Read: agent-manifest.json (200), links.json (200), billshield_desk.network.json (200)
PASS  S1/S2 site.url & site.https (HTTPS)
PASS  M1..M5 manifest.read, CORS ("*"), networks (2 agents: billshield_concierge, dispute_sealer), router, allowed_peers (1)
PASS  L1 links.read | N1..N12 network CORS ("*"), data_only, references, HTTPS partner URL, grounded actions, named sly_data allowlist
PASS  F1 files.secrets (0 API keys in public files) | R1 runtime.reference
PASS  P1 page.runs (13 model requests across billshield_concierge + dispute_sealer)
PASS  P3 page.grounded (website_get_bill_state called & returned)
PASS  P4 page.asks (website_seal_dispute_packet opened confirmation dialog first; Decline blocked write)
PASS  P5 page.partner (Consent Card opened before contacting feebench_oracle; Decline sent nothing)
PASS  P6 page.key (visitor key went only to model router)
Result: PASS. The files and the page meet the Stage 1 criteria. (0 FAIL, 0 WARN; --scripted-only)

=== Origin B: https://feebench-oracle-shenglin.pages.dev/ ===
Read: agent-manifest.json (200), links.json (200), feebench_oracle.network.json (200)
PASS  S1/S2 site.url & site.https (HTTPS)
PASS  M1..M5 manifest.read, CORS ("*"), networks (feebench_oracle_assistant, 7 tools), router, peer_policy
PASS  L1 links.read | N1..N12 network CORS ("*"), data_only, grounded actions, deny-by-default sly_data
PASS  F1 files.secrets (0 API keys in public files) | R1 runtime.reference
PASS  P1 page.runs (10 model requests) | P3 page.grounded | P5 page.partner | P6 page.key
Result: PASS. The files and the page meet the Stage 1 criteria. (0 FAIL, 0 WARN; --scripted-only)
```

---

## The Verifiable Privacy Spine

```text
1. Local Redact & Audit  ──▶  2. Consent Card (<140 chars, 0 PII)  ──▶  3. Least-Privilege SHA-256 Seal  ──▶  4. Second-Origin Fail-Closed Verify
   (Browser RAM only)           (Origin A → Origin B FeeBench)           (dispute_sealer + version lock)       (+$0.01 edit → rejected)
```

---

## Why This Matters (Policy Context)

According to the [KFF Health Care Debt Survey](https://www.kff.org/health-costs/report/kff-health-care-debt-survey/), roughly **100 million U.S. adults** carry health care debt — even after the federal **No Surprises Act** (`42 U.S.C. § 300gg-111`, [cms.gov/nosurprises](https://www.cms.gov/nosurprises)) banned balance billing for emergency and out-of-network ancillary care. Enforcement still breaks down because hospital itemized statements are opaque (Medicare benchmarks serve as public reference points for spotting potential overcharges, not commercial insurer contract prices), ground ambulances are excluded from federal NSA protections and depend on state statutes (such as California's **AB 716**, **SB 1061** credit-reporting ban, and **AB 1020** 400%-FPL charity care at [hcai.ca.gov](https://hcai.ca.gov/affordability/hospital-fair-billing-program/), New York's **HFAL**, and Colorado's **HB 23-1126**), and patients should not have to upload direct personal identifiers and household income to a centralized cloud server just to audit a bill.

---

## Explicit 3-Party Threat Model

| Adversary / Risk Surface | How BillShield Desk + FeeBench Oracle Defend |
| --- | --- |
| **1. Hospital billing opacity & unlawful charges** | Deterministic browser-local audit catches duplicates, core NCCI pairs, No Surprises Act protections (accurately excluding ground ambulances, which rely on state laws like CA AB 716), and IRS § 501(r) charity care immediately (zero AI key needed); **FeeBench Oracle** adds **178 CMS CPT/HCPCS Benchmarks** (2026 curated reference baseline — not commercial insurer contract rates), **30 curated bundling rules** (28 NCCI PTP-related edits, 1 OPPS packaging rule, 1 MPFS Status B rule), **50 States + DC GPCI Indices** (illustrative MPFS-only regional estimates), and **15-state statutes**. |
| **2. Your own BYOK LLM provider** | **Explicit Privacy Boundary**: No BillShield-operated backend exists; direct patient identifiers (name, SSN, DOB, MRN/account, phone, email, street address) and raw dollar household income are redacted locally and **structurally excluded from LLM tools** (tab RAM only; assistant sees only an anonymized FPL band). CPT procedure codes and service dates remain sensitive clinical context processed only by the third-party BYOK LLM provider you choose. Regex redaction is best-effort defense-in-depth — always review the preview and avoid manually typing personal names or income into chat. |
| **3. Cross-origin leakage & post-seal edits** | `sly_data` is deny-by-default across origins; every peer call requires an explicit `<140`-character Consent Card (no direct patient PII); sealed `dispute-packet.json` receipts provide **Integrity Verification & Tamper Detection (SHA-256)** verified **fail-closed** on Origin B against the hash recorded in your dispute letter — confirming bit-exact snapshot integrity, not original-bill authenticity or signer legal identity. |

---

## Dual-Agent Least-Privilege, Fail-Closed Philosophy & Honest Trade-Offs

- **Least-Privilege Separation**: `billshield_concierge` can read anonymized bill state and request `FeeBench Oracle` after consent, but **cannot execute irreversible writes**. Only `dispute_sealer` holds `website_seal_dispute_packet`, guarded by optimistic `expectedVersion` locking and a human-readable confirmation modal.
- **Fail-Closed Philosophy**: When a bill changes mid-flight (`expectedVersion` mismatch) or a sealed receipt drifts by even `+$0.01`, BillShield refuses rather than guessing "probably safe."
- **Honest Engineering Trade-Offs**: We deliberately gave up cloud PDF OCR, server-side bill history, and hosted AI memory so that **BillShield Desk operates zero backend servers or databases storing your medical bill or income**.
- **Data Scope & Attribution**: CMS Medicare rates (2026 MPFS/OPPS baseline) and NCCI PTP edits are informational reference benchmarks for audit triage — not contracted commercial insurer rates or legal advice. Short plain-language procedure labels are used for educational reference; CPT® is a registered trademark of the American Medical Association.

---

## Build Timeline Evidence (Within Contest Window: Nov 11, 2026 – Jan 11, 2027)

All code, tests, deployments, and demo assets were authored inside the official Open Agentic Web Challenge window:

| Commit | Timestamp (UTC+8) | Milestone |
| --- | --- | --- |
| `6013627` | 2027-01-01 21:07 | Initial commit: `billshield-core`, two-origin `billshield-desk` + `feebench-oracle`, 2-agent HOCON network, Consent Card, SHA-256 sealing & initial test suite |
| `a7044a5` | 2027-01-01 21:47 | Deployed dual Cloudflare Pages HTTPS origins, switched peer URLs & verified zero `localhost` references |
| `69b7dae` | 2027-01-01 22:39 | Fixed chat slot `min-height` layout, verified Stage 1 conformance PASS on both HTTPS origins, recorded live 1080p demo |
| `11f2cb3` | 2027-01-02 14:19 | First-fold verifiable privacy spine, enlarged KPIs, upgraded SVG benchmark chart, policy/threat-model/fail-closed drawer |
| `b38ba6c` | 2027-01-02 14:39 | Added MIT `LICENSE` |
| `7f0c348` | 2027-01-02 20:27 | Security & domain hardening: `sealDisputePacket` TOCTOU/re-entrancy lock, LLM free-text description redaction, NCCI `-76`/`-77` PTP fix, NSA air/ground ambulance split, strict receipt schema validation, non-MPFS GPCI exemption, structured Verification Receipt cards, Live Action Bridge tester & GitHub Actions CI (**29/29 tests**) |

---

## Architecture & Local Verification (Node.js 22+)

| Component | Path | Purpose |
| --- | --- | --- |
| **BillShield Desk** (Origin A) | `billshield-desk/` | Split-screen workbench + sticky 2-agent Co-Pilot (`billshield_concierge` + `dispute_sealer`), local raw-bill/CSV PII redactor, interactive SVG Medicare chart, Browser-Local Privacy Vault, Cross-Origin Privacy X-Ray, downloadable zero-PII SHA-256 `dispute-packet.json` + dispute letter, and public read-only Action Bridge (`callerOrigins: ["*"]`). |
| **FeeBench Oracle** (Origin B) | `feebench-oracle/` | Reusable public Open Agentic Website publishing **178 CMS CPT/HCPCS Benchmarks**, **30 curated bundling rules** (28 NCCI PTP-related edits, 1 OPPS packaging rule, 1 MPFS Status B rule), **50 States + DC GPCI Indices** (MPFS-only illustrative regional estimates), **15-state statutes**, a **second-origin fail-closed SHA-256 integrity verifier**, and an interactive **Live Action Bridge Tester** (`callerOrigins: ["*"]`, 6 public read-only actions). |
| **`billshield-core`** | `packages/billshield-core/` | Single-source zero-dependency MIT ESM library synced byte-for-byte into both sites (`scripts/sync_core.mjs --check`). |

```shell
# Run byte-for-byte sync check + all 29 unit & integration tests (also enforced in GitHub Actions CI)
npm test
```

## License
MIT (unchanged browser runtime in `runtime/` is Apache-2.0 per `runtime/LICENSE.txt`).
