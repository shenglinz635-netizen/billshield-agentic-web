# Open Agentic Web Challenge — Devpost Submission Kit

> **Deadline**: January 11, 2027 · 16:00 UTC (**January 12, 2027 · 00:00 Beijing Time**)
> **Origin A (Primary Site)**: https://billshield-desk-shenglin.pages.dev/
> **Origin B (Reusable Public Peer Oracle)**: https://feebench-oracle-shenglin.pages.dev/
> **GitHub Repo (Public)**: https://github.com/shenglinz635-netizen/billshield-agentic-web

---

## 1. Ready-to-Upload Media & Devpost Metadata

- **Tagline Hook (First-Fold Differentiation):**
  > *No BillShield backend. No raw patient PII uploads. Browser-local medical-bill auditing with second-origin fail-closed SHA-256 integrity verification.*
- **Devpost "Built With" Tags (copy all of these):**
  `Open Agentic Web MVP 0.3`, `SHA-256`, `Web Crypto API`, `Fail-Closed Verification`, `CMS NCCI`, `Cloudflare Pages`, `JavaScript`, `Browser-Local`
- **YouTube Demo Video (`Public`, `1:36`, Real Human Voice + English Subtitles):**
  `demo-output/billshield-demo-final-1080p.mp4` (+ English CC file `demo-output/billshield-demo-en.srt`)
- **Portfolio Showcase Gallery Slides (4 Framed 1080p PNGs):**
  `demo-output/devpost-gallery/slide-01-hero-verifiable-audit.png` .. `slide-04-second-origin-fail-closed.png`

---

## 2. Ready-to-Paste Verifiable Proof Sections for Devpost

*(Keep the technical proof blocks verbatim, and rewrite the story/inspiration paragraphs in your own authentic voice so judges hear your real conviction!)*

### 60-Second Live Reproduction Path (Zero CLI · Zero API Key Needed)
1. **Local PII Redaction & Audit (Origin A):** Open `https://billshield-desk-shenglin.pages.dev/`, click **Load Messy Bill With PII**, verify SSN / MRN / DOB / Patient Name / Account ID are scrubbed locally, and click **Scrub PII & Import Lines** to inspect the `$9,740` / `$10,325` audit, interactive SVG chart, and Cross-Origin Privacy X-Ray.
2. **Zero-PII SHA-256 Seal & Export (Origin A):** In Section 5, click **Seal Dispute Packet (SHA-256)**, then download both **Export dispute-packet.json** and **Export +$0.01 Tampered JSON**.
3. **Second-Origin Fail-Closed Verification (Origin B):** Open `https://feebench-oracle-shenglin.pages.dev/`, upload the genuine JSON under *Independent Cross-Origin Receipt Verifier* → **VERIFIED INTACT BY SECOND ORIGIN**. Upload the `+$0.01` tampered JSON → **FAIL-CLOSED: TAMPER DETECTED**.
4. **Live Public Action Bridge Runtime Test (Origin B):** On `FeeBench Oracle`, click **Try Live Bridge Read (nsdeploy-actions-v1)** to trigger a real `MessageChannel` handshake with `bridge/action-bridge.html`, discover all 6 public actions (`callerOrigins: ["*"]`), and inspect live CA GPCI benchmarks (`43239`, `43235`, `A0427`).

### Stage One Conformance — Verified (`Result: PASS`, 0 FAIL / 0 WARN)
Verified **January 2, 2027** against **Open Agentic Web MVP Profile 0.3** using `conformance/check_site.mjs` (Node.js v24.19.0, Edge/Chromium 159.0.4402.78):

```text
Origin A (https://billshield-desk-shenglin.pages.dev/):
  PASS S1/S2 HTTPS | M1..M5 manifest + CORS "*" + 2 agents (billshield_concierge, dispute_sealer)
  PASS L1 + N1..N12 network CORS "*" + HTTPS peer + grounded actions + named sly_data allowlist
  PASS F1 zero secrets | P1 (13 turns) | P3 grounded | P4 asks before irreversible seal | P5 asks before peer | P6 key isolation
  Result: PASS (0 FAIL, 0 WARN; --scripted-only)

Origin B (https://feebench-oracle-shenglin.pages.dev/):
  PASS S1/S2 HTTPS | M1..M5 manifest + CORS "*" + 7 tools | L1 + N1..N12 deny-by-default sly_data
  PASS F1 zero secrets | P1 (10 turns) | P3 grounded | P5 peer policy | P6 key isolation
  Result: PASS (0 FAIL, 0 WARN; --scripted-only)
```

### Build Timeline Evidence (Contest Window: Nov 11, 2026 – Jan 11, 2027)
- `6013627` (2027-01-01 21:07 UTC+8): Initial commit — `billshield-core`, two-origin Desk + Oracle, 2-agent HOCON, Consent Card, SHA-256 sealing, initial Node test suite.
- `a7044a5` (2027-01-01 21:47 UTC+8): Dual Cloudflare Pages HTTPS deployment + live peer URL wiring.
- `69b7dae` (2027-01-01 22:39 UTC+8): Chat layout polish, Stage 1 conformance PASS verification, live 1080p demo pipeline.
- `11f2cb3` (2027-01-02 14:19 UTC+8): First-fold verifiable privacy spine, SVG benchmark chart, policy/threat-model/fail-closed drawer.
- `b38ba6c` (2027-01-02 14:39 UTC+8): MIT `LICENSE`.
- `7f0c348` (2027-01-02 20:27 UTC+8): Security & domain hardening — TOCTOU seal lock, LLM free-text diagnosis redaction, NCCI `-76`/`-77` PTP fix, NSA air/ground ambulance split, strict receipt schema validation, non-MPFS GPCI exemption, structured Verification Receipt cards, Live Action Bridge tester & GitHub Actions CI (**29/29 tests**).

---

## 3. Core Talking Points to Rewrite in Your Own Words

- **Demo Scenario Attribution (Important — never present demo numbers as national averages!):**
  - When citing **`$10,325` billed / `60%` (`$6,157.80`) flagged locally / `7.32x` vs. Medicare**, always label it explicitly as **"in our built-in California ER demo scenario"** (an illustrative synthetic scenario built to demonstrate duplicate/NCCI/markup triage).
  - For real-world context, cite traceable public sources: **KFF Health Care Debt Survey** (`kff.org`, ~100M U.S. adults carry health care debt), **Federal No Surprises Act** (`42 U.S.C. § 300gg-111`, `cms.gov/nosurprises` — noting ground ambulance exclusion), **IRS § 501(r)(4)–(6)** (`irs.gov`), and **California HCAI** (`AB 1020`, `AB 716`, `SB 1061`, `hcai.ca.gov`).
- **Why ours stands apart from other medical-bill demos:** *"Trust is not a feature; it is an architecture."* **No BillShield-operated backend. No raw patient identity uploads. Browser-local by design.** We separate a local patient desk (Origin A, 16-code baseline) from an independent public oracle (Origin B: **178 CMS CPT/HCPCS Benchmarks**, **50 States + DC GPCI Indices**, **30 curated bundling rules** — 28 NCCI PTP-related edits, 1 OPPS packaging rule, 1 MPFS Status B rule — and **15-state statutes**).
- **Explicit privacy & SHA-256 boundaries (do not claim HIPAA compliance):**
  - *What stays strictly local:* Patient name, MRN, account #, and raw household income stay in browser RAM and are excluded from LLM tools; free-text clinical descriptions/diagnoses are stripped before LLM tool output (`sanitizeLineForLlm()`).
  - *What may reach your chosen BYOK LLM:* Necessary audit fields (CPT codes, billed amounts, service dates, facility name) may still be sent to the third-party BYOK LLM provider you configure — users should review their model provider's privacy policy. BillShield is an educational/triage workbench and does not claim HIPAA-covered-entity compliance.
  - *SHA-256 scope:* **Integrity Verification & Tamper Detection** (not authenticity verification or legal identity proof) — confirms bit-exact snapshot integrity on Origin B against the receipt hash recorded in the dispute letter, catching any `+$0.01` drift fail-closed.
- **Dual-agent least privilege + honest trade-off:** `billshield_concierge` cannot write; only `dispute_sealer` seals behind `expectedVersion` locking + confirmation dialog. We skipped cloud OCR and cloud history so BillShield operates zero backend servers or databases.
- **Attribution:** Short plain-language procedure labels are for educational benchmark reference (2026 CMS MPFS/OPPS baseline — not commercial insurer contract rates); CPT® is a registered trademark of the American Medical Association.
- **Mozilla Otari Feedback:** Include your `otari.ai` email and note that dashboard key creation + `otari-connect.js` are clean, and adding `$0.50–$1.00` starter sandbox credits for first-time hackathon workspaces would prevent hitting `HTTP 402 ($0.00)` on the first live test call.

---

## 4. Ready-to-Submit Rows for `cognizant-ai-labs/agentic-web/docs/agentic_websites.md`

```markdown
|https://billshield-desk-shenglin.pages.dev/|BillShield Desk|Browser-local 2-agent medical bill auditor (No BillShield backend, no raw patient PII uploads): scrubs direct identifiers locally from pasted statements/CSVs, excludes raw household income and patient identity from LLM tools, audits duplicates/NCCI/No Surprises Act (noting ground-ambulance exclusion)/IRS §501(r), calls FeeBench Oracle on Origin B after a <140-char Consent Card for 178 CMS CPT/HCPCS Benchmarks, 50 States + DC GPCI Indices, and 15-state statutes, and seals SHA-256 integrity receipts via least-privilege `dispute_sealer` (`expectedVersion` lock) for second-origin fail-closed tamper detection. Ships MIT `billshield-core` + read-only bridge (`callerOrigins: ["*"]`).|Shenglin|[Link](https://billshield-desk-shenglin.pages.dev/billshield_desk.network.json)|
|https://feebench-oracle-shenglin.pages.dev/|FeeBench Oracle|Independent reusable public oracle publishing 178 CMS CPT/HCPCS Benchmarks, 50 States + DC GPCI Indices (MPFS-only illustrative regional estimates), 30 curated bundling rules (28 NCCI PTP-related edits, 1 OPPS packaging rule, 1 MPFS Status B rule), federal & 15-state medical-debt/charity-care statutes, second-origin fail-closed SHA-256 integrity verification, and an interactive `nsdeploy-actions-v1` Live Action Bridge tester (zero-key workbench + BYOK). Accepts no direct patient PII and shares 6 public read-only bridge actions (`callerOrigins: ["*"]`).|Shenglin|[Link](https://feebench-oracle-shenglin.pages.dev/feebench_oracle.network.json)|
```
