# `billshield-core`

Zero-dependency ESM library (Browser + Node.js 22+) for deterministic, privacy-preserving medical bill auditing.

## What it provides
- `auditMedicalBill({ lines, benchmarks, ncciPairs, context, privateHousehold })`: deterministic CPT duplicate detection, CMS NCCI Column 1/2 unbundling checks, CMS Medicare benchmark markup ratios, No Surprises Act checks, and IRS §501(r) charity-care FPL screening.
- `evaluateNoSurprisesAct(scenario)`: statutory rule evaluator for 42 U.S.C. §300gg-111 & Good Faith Estimate ≥ \$400 disputes.
- `evaluateCharityCare501r(householdSize, annualIncomeUsd, isNonprofitHospital)`: 2026 HHS Poverty Guidelines FPL calculation and IRS §501(r)(4)-(5) FAP tier screening.
- `scrubOutboundText(text, privateValues)`: client-side PII redactor for emails, SSNs, phones, MRN/account IDs, DOBs, and private browser-local fields before cross-origin requests.
- `sealAuditReceipt(payload)` & `verifyAuditReceipt(receipt)`: canonical-JSON Web Crypto SHA-256 receipt sealing with 1-byte tamper rejection.

## License
MIT
