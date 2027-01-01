# BillShield Desk + FeeBench Oracle

**Privacy-First Medical Bill Auditing & Federal/State Patient Rights on the Open Agentic Web (MVP Profile 0.3)**

> **Why Open Agentic Web — Not a Centralized SaaS?**
> 1. **Privacy by Architecture (Not Even Your BYOK LLM Provider Sees Raw Income or PII)**: Patient name, hospital account/MRN, and raw household income are entered **only** in the browser-local Privacy Vault and are **intentionally excluded from LLM tools**. Raw pasted hospital statements/CSVs are parsed and scrubbed of SSNs, MRNs, DOBs, phones, emails, and names **100% locally in browser RAM** before auditing.
> 2. **Genuine Cross-Origin Peer Necessity**: `BillShield Desk` (Origin A) carries only a compact 16-code local baseline for instant zero-key offline triage. Extended **160+ CMS Medicare CPT/HCPCS benchmarks**, **30 CMS NCCI bundling edits**, **50-state + D.C. CMS GPCI geographic multipliers**, **15-state medical-debt & charity-care statutes** (e.g., CA AB 1020 / SB 1061, NY HFAL, CO HB 21-1198 / HB 23-1126), and **independent second-origin SHA-256 receipt verification** live on **FeeBench Oracle** (Origin B) — invoked only after a visible `<140`-character Consent Card carrying zero PII.

---

## Architecture & Components

| Component | Path | Purpose |
| --- | --- | --- |
| **BillShield Desk** (Origin A) | `billshield-desk/` | Split-screen workbench + sticky 2-agent Co-Pilot (`billshield_concierge` + separate-permissions `dispute_sealer`), local raw-bill/CSV parser with live PII redactor, interactive SVG Medicare comparison chart, Browser-Local Privacy Vault, Cross-Origin Privacy X-Ray, downloadable zero-PII SHA-256 `dispute-packet.json` + formal dispute letter, and public read-only Action Bridge (`callerOrigins: ["*"]`). |
| **FeeBench Oracle** (Origin B) | `feebench-oracle/` | Independent reusable public Open Agentic Website (`feebench_oracle_assistant`) publishing **160 CMS Medicare CPT/HCPCS benchmarks**, **30 CMS NCCI PTP bundling edits**, **51 U.S. state/DC CMS GPCI multipliers**, **15-state medical-debt/charity-care/surprise-billing statutes**, a **second-origin SHA-256 receipt verifier**, and a 5-line community integration snippet. Shares **6 public read-only bridge actions** (`callerOrigins: ["*"]`). |
| **`billshield-core`** | `packages/billshield-core/` | Single-source zero-dependency MIT ESM library (Browser + Node 22+) synced byte-for-byte into both sites (`scripts/sync_core.mjs --check` verified in tests). |
| **Scripts** | `scripts/` | `sync_core.mjs` (drift prevention) and `set_peer_urls.mjs` (one-command localhost ↔ production HTTPS switcher updating HOCON, manifest, HTML links, and `.network.json`). |

---

## Local Run & Full Verification

Requires **Node.js 22+**.

### 1. Run drift check + all unit & integration tests
```shell
npm test
```

### 2. Serve both sites on separate loopback hostnames (isolates BYOK cookies)
```shell
# Terminal 1 — Origin A (BillShield Desk)
node <AGENTIC_WEB_REPO>/skills/agentify-website/scripts/serve_site.mjs billshield-desk --port 8080 --open-as 127.0.0.1

# Terminal 2 — Origin B (FeeBench Oracle)
node <AGENTIC_WEB_REPO>/skills/agentify-website/scripts/serve_site.mjs feebench-oracle --port 8081 --open-as localhost
```
Open **http://127.0.0.1:8080/** and **http://localhost:8081/**.

### 3. Deploy to Two HTTPS Origins (Cloudflare Pages / Netlify / Vercel)
Both `feebench-oracle/` and `billshield-desk/` ship ready-to-use `_headers` and `vercel.json` with `Access-Control-Allow-Origin: *` on all public agent artifacts and strict CSP on `/runtime/sandbox-worker.js`.
1. Deploy `feebench-oracle/` first to get its HTTPS URL (e.g. `https://feebench-oracle.pages.dev`).
2. Switch peer URLs and rebuild:
   ```shell
   node scripts/set_peer_urls.mjs \
     --desk https://billshield-desk.pages.dev \
     --oracle https://feebench-oracle.pages.dev \
     --build-script <AGENTIC_WEB_REPO>/skills/agentify-website/scripts/build_network.mjs
   ```
3. Deploy `billshield-desk/`.
4. Run the official Stage 1 conformance checker on both live HTTPS URLs (with `CONFORMANCE_OTARI_API_KEY` set to also confirm `P2 page.model`):
   ```shell
   node <AGENTIC_WEB_REPO>/conformance/check_site.mjs https://billshield-desk.pages.dev/
   node <AGENTIC_WEB_REPO>/conformance/check_site.mjs https://feebench-oracle.pages.dev/
   ```

---

## License
MIT (unchanged browser runtime in `runtime/` is Apache-2.0 per `runtime/LICENSE.txt`).
