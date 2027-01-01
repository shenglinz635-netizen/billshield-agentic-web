# Open Agentic Web Challenge — Submission Kit (BillShield Desk + FeeBench Oracle)

> **Deadline**: January 11, 2027 · 16:00 UTC (**January 12, 2027 · 00:00 Beijing Time**)

---

## 1. Hard Rules & Red Lines (Do NOT Miss!)

- **Demo Video (< 2:00, Public YouTube)**:
  - Must show the **live site running in a real browser**.
  - **MUST be narrated in your own real human voice** — NO AI voiceover, NO AI-generated video segments!
- **Devpost Project Description**:
  - Write it in your **own authentic words** (no generic AI copy).
  - If you test with **Mozilla Otari**, include your Otari account email and 2–3 sentences of honest feedback on what worked well and what could be improved.
- **Stage 1 Conformance**:
  - Both sites MUST be deployed on **two distinct HTTPS origins** (zero `localhost` / `127.0.0.1` URLs!).
  - Run `CONFORMANCE_OTARI_API_KEY=<key> node conformance/check_site.mjs <YOUR_HTTPS_URL>` on BOTH sites and verify `Result: PASS` (including `P2 page.model` real request!).

---

## 2. 2-Minute Human-Narrated Demo Video Script (Target: 1:50)

- **0:00–0:15 — Problem & Split-Screen First Impression**
  - Open **BillShield Desk** (`https://<your-desk>.pages.dev/`): left workbench + sticky right-hand 2-agent Co-Pilot visible in one screen!
  - *"Millions of hospital bills have duplicate CPTs, unbundled labs, or illegal surprise bills — yet patients should never upload their name, MRN, SSN, or household income to a cloud AI startup."*
- **0:15–0:40 — Local Raw-Bill Paste + Live PII Redaction + Privacy Vault**
  - Click **Load Messy Bill With PII** → show SSN, MRN, DOB, phone, email, and patient name immediately redacted in the local preview → click **Scrub PII & Import Lines**!
  - Point out the **Browser-Local Privacy Vault**: *"We intentionally do NOT expose household income as an AI tool — so not even your own BYOK LLM provider sees raw income; the agent only sees an anonymized FPL band."*
- **0:40–1:15 — True Cross-Origin Necessity: Consent Card → FeeBench Oracle (Origin B)**
  - Point to the blue banner: `43239`, `43235`, `A0427` + California GPCI & CA AB 1020 / SB 1061 state laws are **not** in BillShield's compact 16-code local baseline — they require **FeeBench Oracle** on Origin B!
  - Click the quick prompt **Verify on FeeBench Oracle →** and send.
  - Pause 2 seconds on the **Consent Card** (`FeeBench Oracle`, second origin, `<140`-char anonymized CPT+state query, zero PII). Click **Allow**.
  - Show `FeeBench Oracle`'s 160+ CPT registry, 50-state GPCI (`1.14x` CA), 30-rule NCCI (`43239/43235` conflict!), and CA SB 1061 credit-reporting ban returning live in the browser!
- **1:15–1:42 — Separate-Permissions Specialist → Confirmation Dialog → Cross-Origin SHA-256 Verification**
  - Click **Seal Dispute Packet** quick prompt and send → `billshield_concierge` delegates to `dispute_sealer` → custom confirmation dialog opens (`expectedVersion` lock) → click **Seal dispute packet**.
  - Show the green **VERIFIED SHA-256 SEAL** + Receipt ID now embedded inside the formal dispute letter!
  - Click **Export dispute-packet.json** and **Export +$0.01 Tampered JSON** → switch tab to **FeeBench Oracle** (Origin B) → upload the intact JSON (**VERIFIED INTACT BY SECOND ORIGIN**), then upload the `+$0.01` tampered JSON (**FAIL-CLOSED: TAMPER DETECTED**)!
- **1:42–1:55 — Closing**
  - Flash the 5-line integration snippet on FeeBench Oracle + `conformance/check_site.mjs` `Result: PASS`.
  - *"Zero backend, zero PII uploads, reusable `billshield-core` library and 6-action public `FeeBench Oracle` any Open Agentic Website can call today."*

---

## 3. Ready-to-Submit Rows for `cognizant-ai-labs/agentic-web/docs/agentic_websites.md`

```markdown
|https://billshield-desk.pages.dev/|BillShield Desk|Privacy-first 2-agent medical bill auditor running 100% in the browser (zero-key deterministic workbench + split-screen BYOK co-pilot): parses pasted hospital statements/CSVs with live local PII redaction (SSN/MRN/DOB/phone/email/name), keeps raw household income strictly in browser RAM (intentionally excluded from LLM tools so not even BYOK providers see raw income), checks duplicates, NCCI edits, No Surprises Act, and IRS §501(r) charity care locally, calls FeeBench Oracle on a second origin after a <140-char consent card for 160+ extended CPT codes, 50-state CMS GPCI calibration, and 15-state medical-debt laws, and seals exportable zero-PII SHA-256 dispute packets behind a separate-permissions specialist (`dispute_sealer`) with optimistic version locking. Ships MIT `billshield-core`; callable by peers via its read-only anonymized audit bridge (`callerOrigins: ["*"]`).|<Your Team Name>|[Link](https://billshield-desk.pages.dev/billshield_desk.network.json)|
|https://feebench-oracle.pages.dev/|FeeBench Oracle|Independent public CMS Medicare CPT/HCPCS benchmark (160+ codes), 50-state CMS GPCI geographic multiplier, 30-rule CMS NCCI PTP bundling edit, federal & 15-state medical-debt/charity-care statute oracle, and second-origin SHA-256 receipt verifier (zero-key workbench + BYOK). Accepts zero patient PII and shares six public read-only verification actions (`get_oracle_catalog`, `lookup_cpt_benchmark`, `check_ncci_pairs`, `check_federal_protections`, `check_state_protections`, `verify_receipt_json`) with every site (`callerOrigins: ["*"]`).|<Your Team Name>|[Link](https://feebench-oracle.pages.dev/feebench_oracle.network.json)|
```
