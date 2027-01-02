# BillShield Desk + FeeBench Oracle

**Verifiable, Privacy-First Medical Bill Auditing on the Open Agentic Web (MVP Profile 0.3)**

> **Live Deployed Origins**
> - **Origin A — BillShield Desk (Patient Audit Workbench + 2-Agent Co-Pilot):** https://billshield-desk-shenglin.pages.dev/
> - **Origin B — FeeBench Oracle (Reusable Public CMS / NCCI / State Law & Receipt Verifier):** https://feebench-oracle-shenglin.pages.dev/

---

## The Verifiable Privacy Spine

Every audit in BillShield Desk follows a single verifiable chain from raw hospital bill to cryptographic proof:

```text
1. Local Redact & Audit  ──▶  2. Consent Card (<140 chars, 0 PII)  ──▶  3. Least-Privilege SHA-256 Seal  ──▶  4. Second-Origin Fail-Closed Verify
   (Browser RAM only)           (Origin A → Origin B FeeBench)           (dispute_sealer + version lock)       (+$0.01 edit → rejected)
```

---

## Why This Matters (Policy Context)

Over 100 million Americans carry medical debt — even after the federal **No Surprises Act** (`42 U.S.C. § 300gg-111`) banned balance billing for emergency and out-of-network ancillary care. In practice, enforcement still breaks down for three reasons:
1. **Billing opacity**: Hospital itemized statements routinely contain duplicate CPT codes, CMS NCCI unbundled lab/procedure pairs, and 7x–18x markups over Medicare rates.
2. **Federal vs. state statutory fragmentation**: Federal rules set a floor, while stronger protections live at the state level — such as California's **SB 1061** (banning medical debt from consumer credit reports), **AB 1020** (400%-FPL charity care), **AB 716** (ground ambulance cap), New York's **HFAL**, and Colorado's **HB 23-1126**.
3. **The privacy trap**: Patients shouldn't have to upload their SSN, medical record number, diagnoses, and household income to a centralized cloud AI startup just to find out whether a hospital overcharged them.

---

## Explicit 3-Party Threat Model

| Adversary / Risk Surface | How BillShield Desk + FeeBench Oracle Defend |
| --- | --- |
| **1. Hospital billing opacity & unlawful charges** | Deterministic browser-local audit catches duplicates, core NCCI pairs, No Surprises Act violations, and IRS § 501(r) charity care immediately (zero AI key needed); **FeeBench Oracle** adds 178 CMS CPT/HCPCS benchmarks, 30 CMS NCCI edits, 51-state CMS GPCI multipliers, and 15-state statutes. |
| **2. Your own BYOK LLM provider** | **Privacy by Architecture**: Patient name, hospital account/MRN, and raw dollar household income are **intentionally excluded from LLM tools**. They stay strictly in browser tab RAM (`Privacy Vault`), and the assistant sees only an anonymized FPL band (e.g. `≤200% FPL`). |
| **3. Cross-origin leakage & post-audit tampering** | `sly_data` is deny-by-default across origins; every peer call requires an explicit `<140`-character zero-PII **Consent Card**; sealed `dispute-packet.json` receipts carry zero PII and verify **fail-closed** on a separate origin (`FeeBench Oracle`), rejecting even a `+$0.01` edit. |

---

## Dual-Agent Least-Privilege & Fail-Closed Philosophy

- **Privilege Separation**: `billshield_concierge` (front agent) can read anonymized bill summaries and ask `FeeBench Oracle` after visitor consent, but **has zero write permissions to seal dispute packets**. Only the isolated specialist `dispute_sealer` holds `website_seal_dispute_packet`, guarded by optimistic `expectedVersion` locking and a human-readable confirmation modal.
- **Fail-Closed Guarantee**: Rather than guessing "probably safe," BillShield refuses any seal when bill state drifted mid-flight (`expectedVersion` mismatch), refuses cross-origin transfer without explicit Consent Card approval, and rejects any receipt whose recomputed Web Crypto SHA-256 hash differs by even 1 cent.
- **Honest Engineering Trade-Offs**: We intentionally gave up cloud PDF OCR, server-side bill history, and hosted AI memory. Trading away cloud convenience delivers a structural guarantee: **even we—the operators of BillShield Desk—can never see, store, or leak your medical bill or income**.

---

## Architecture & Components

| Component | Path | Purpose |
| --- | --- | --- |
| **BillShield Desk** (Origin A) | `billshield-desk/` | Split-screen workbench + sticky 2-agent Co-Pilot (`billshield_concierge` + `dispute_sealer`), local raw-bill/CSV parser with live PII redactor, interactive SVG Medicare comparison chart, Browser-Local Privacy Vault, Cross-Origin Privacy X-Ray, downloadable zero-PII SHA-256 `dispute-packet.json` + formal dispute letter, and public read-only Action Bridge (`callerOrigins: ["*"]`). |
| **FeeBench Oracle** (Origin B) | `feebench-oracle/` | Independent reusable public Open Agentic Website (`feebench_oracle_assistant`) publishing **178 CMS Medicare CPT/HCPCS benchmarks**, **30 CMS NCCI PTP bundling edits**, **51 U.S. state/DC CMS GPCI multipliers**, **15-state medical-debt/charity-care/surprise-billing statutes**, a **second-origin SHA-256 receipt verifier**, and a 5-line community integration snippet. Shares **6 public read-only bridge actions** (`callerOrigins: ["*"]`). |
| **`billshield-core`** | `packages/billshield-core/` | Single-source zero-dependency MIT ESM library (Browser + Node 22+) synced byte-for-byte into both sites (`scripts/sync_core.mjs --check` enforced in `npm test`). |
| **Scripts** | `scripts/` | `sync_core.mjs` (drift prevention), `set_peer_urls.mjs` (localhost ↔ production HTTPS switcher), and `record_demo.mjs` (1080p Playwright demo director). |

---

## Local Run & Verification (Node.js 22+)

```shell
# 1. Run drift check + all 23 unit & integration tests
npm test

# 2. Serve both sites on separate loopback hostnames
node <AGENTIC_WEB_REPO>/skills/agentify-website/scripts/serve_site.mjs billshield-desk --port 8080 --open-as 127.0.0.1
node <AGENTIC_WEB_REPO>/skills/agentify-website/scripts/serve_site.mjs feebench-oracle --port 8081 --open-as localhost

# 3. Official Stage 1 Conformance Check on live HTTPS origins
node <AGENTIC_WEB_REPO>/conformance/check_site.mjs https://billshield-desk-shenglin.pages.dev/
node <AGENTIC_WEB_REPO>/conformance/check_site.mjs https://feebench-oracle-shenglin.pages.dev/
```

---

## License
MIT (unchanged browser runtime in `runtime/` is Apache-2.0 per `runtime/LICENSE.txt`).
