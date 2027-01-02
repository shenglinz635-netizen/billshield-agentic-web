# Open Agentic Web Challenge — Devpost Submission Kit

> **Deadline**: January 11, 2027 · 16:00 UTC (**January 12, 2027 · 00:00 Beijing Time**)
> **Live Primary Origin (Origin A)**: https://billshield-desk-shenglin.pages.dev/
> **Live Reusable Peer Oracle (Origin B)**: https://feebench-oracle-shenglin.pages.dev/

---

## 1. Ready-to-Use Media Assets (All Verified Locally)

- **Final Demo Video (1:36, 1080p, Real Human Voice + English Subtitles)**: `demo-output/billshield-demo-final-1080p.mp4` (upload to YouTube as **Public**; also attach `demo-output/billshield-demo-en.srt` as English CC).
- **Portfolio Showcase Gallery Slides (4 Framed 1080p PNGs for Devpost)**: `demo-output/devpost-gallery/slide-01.png` .. `slide-04.png`
- **Raw Live Screenshots**: `demo-output/screenshots/01-*.png` .. `04-*.png`

---

## 2. Devpost Project Description Blueprint (Rewrite in Your Own Voice!)

*(Remember Devpost's rule: adapt these points into your own natural words so it reads authentically, not like raw AI copy.)*

### Opening Hook
- A single emergency-room hospital bill can hit **$10,325** with **60%+ disputable overcharges** (7x–18x Medicare markups, unbundled NCCI labs, out-of-network balance billing) — yet checking whether you were illegally overcharged shouldn't require uploading your name, SSN, medical record number, and household income to some startup's cloud server.
- I built **BillShield Desk** and **FeeBench Oracle**: two independent Open Agentic Websites (MVP Profile 0.3) that turn medical bill auditing into a single verifiable privacy spine:
  **`Local PII Redaction & Audit → <140-Char Zero-PII Consent Card → Least-Privilege SHA-256 Seal → Second-Origin Fail-Closed Verification`**.

### Why This Matters (Policy Reality)
- Even after the federal **No Surprises Act** (`42 U.S.C. § 300gg-111`), patients struggle because CPT coding is opaque and protections diverge wildly between federal floors and state statutes (e.g., California's **SB 1061** banning medical debt from credit reports, **AB 1020** 400%-FPL charity care, **AB 716** ambulance cap, New York's **HFAL**, and Colorado's **HB 23-1126**).
- Putting sensitive patient identity on Origin A (strictly browser-local) while hosting public Medicare/NCCI/state law reference data on Origin B (**FeeBench Oracle**) is a textbook case for why the Open Agentic Web beats a centralized SaaS.

### Explicit 3-Party Threat Model
1. **Hospital billing opacity** → Deterministic browser-local audit (works with zero API key) + cross-origin verification against 178 CMS CPT benchmarks, 30 CMS NCCI rules, 51-state GPCI multipliers, and 15 state statutes on FeeBench Oracle.
2. **Your own BYOK LLM provider** → Patient name, account/MRN, and raw household income are **intentionally excluded from LLM tools**. They stay strictly in tab RAM (`Browser-Local Privacy Vault`); the AI assistant only ever sees an anonymized FPL band (e.g., `≤200% FPL`).
3. **Cross-origin leakage & post-audit tampering** → `sly_data` stays deny-by-default across origins; only a `<140`-character zero-PII query crosses to Origin B after clicking **Allow** on the Consent Card; sealed `dispute-packet.json` receipts verify **fail-closed** on Origin B so even a `+$0.01` edit is rejected immediately.

### Dual-Agent Least Privilege & Fail-Closed Design
- **Separate-permissions 2-agent network**: `billshield_concierge` reads anonymized bill state and calls `FeeBench Oracle`, but has **zero access** to irreversible sealing. Only `dispute_sealer` holds `website_seal_dispute_packet`, protected by optimistic `expectedVersion` locking and a human-readable confirmation dialog.
- **Fail-closed philosophy**: When a bill changes mid-flight or a receipt drifts by even 1 cent, BillShield refuses rather than guessing "probably safe."
- **Honest trade-off**: We deliberately gave up cloud PDF OCR, server-side bill history, and hosted AI memory so that **even we—the site operators—can never see, store, or leak your medical bill or income**.

### Reusable Ecosystem Contribution
- **FeeBench Oracle** (`https://feebench-oracle-shenglin.pages.dev/`) exposes **6 public read-only bridge actions** (`callerOrigins: ["*"]`) and a 5-line integration snippet so any other healthcare, insurance, or consumer-rights Open Agentic Website can call it today.
- **`packages/billshield-core`** is an MIT-licensed, zero-dependency ESM library (Node 22+ & Browser) synced byte-for-byte across both sites (`npm test`: 23/23 tests pass; both live HTTPS sites pass official `conformance/check_site.mjs` with **0 FAIL / 0 WARN**).

### Mozilla Otari Feedback (Fill in Your Otari Email + Honest Note)
- **Otari Account Email**: *(enter your `otari.ai` email here)*
- **Honest Feedback**: Creating an API key in the Otari dashboard was fast and clean, and the `otari-connect.js` OAuth integration works smoothly with the reference runtime. One friction point for hackathon builders: brand-new free workspaces start at `$0.00` balance and return `HTTP 402` on the very first test call unless you upgrade ($10 minimum). Including even `$0.50–$1.00` of starter sandbox credits for first-time hackathon accounts would let developers verify live end-to-end tool calls and `conformance/check_site.mjs` `P2 page.model` immediately on day one.

---

## 3. Ready-to-Submit Rows for `cognizant-ai-labs/agentic-web/docs/agentic_websites.md`

```markdown
|https://billshield-desk-shenglin.pages.dev/|BillShield Desk|Privacy-first 2-agent medical bill auditor running 100% in the browser (zero-key deterministic workbench + split-screen BYOK co-pilot): parses pasted hospital statements/CSVs with live local PII redaction (SSN/MRN/DOB/phone/email/name), keeps raw household income strictly in browser RAM (intentionally excluded from LLM tools so not even BYOK providers see raw income), checks duplicates, NCCI edits, No Surprises Act, and IRS §501(r) charity care locally, calls FeeBench Oracle on a second origin after a <140-char consent card for 178 extended CPT codes, 51-state CMS GPCI calibration, and 15-state medical-debt laws, and seals exportable zero-PII SHA-256 dispute packets behind a separate-permissions specialist (`dispute_sealer`) with optimistic version locking and fail-closed verification. Ships MIT `billshield-core`; callable by peers via its read-only anonymized audit bridge (`callerOrigins: ["*"]`).|Shenglin|[Link](https://billshield-desk-shenglin.pages.dev/billshield_desk.network.json)|
|https://feebench-oracle-shenglin.pages.dev/|FeeBench Oracle|Independent public CMS Medicare CPT/HCPCS benchmark (178 codes), 51-state CMS GPCI geographic multiplier, 30-rule CMS NCCI PTP bundling edit, federal & 15-state medical-debt/charity-care statute oracle, and second-origin fail-closed SHA-256 receipt verifier (zero-key workbench + BYOK). Accepts zero patient PII and shares six public read-only verification actions (`get_oracle_catalog`, `lookup_cpt_benchmark`, `check_ncci_pairs`, `check_federal_protections`, `check_state_protections`, `verify_receipt_json`) with every site (`callerOrigins: ["*"]`).|Shenglin|[Link](https://feebench-oracle-shenglin.pages.dev/feebench_oracle.network.json)|
```
