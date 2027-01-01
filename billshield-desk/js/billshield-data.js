// BillShield Desk — Compact Local Baseline (16 core high-frequency CPTs + 6 core NCCI edits)
// plus 3 realistic sample hospital bills and a raw-statement PII demo.
//
// Architectural Separation:
// - BillShield Desk holds ONLY a compact offline triage baseline (no state GPCI table, no state statutes,
//   and no extended specialty codes such as 43239, 43235, 72148, A0427).
// - Extended 160+ CMS CPT codes, 30 NCCI edits, 50-state CMS GPCI multipliers, and 15-state medical-debt
//   & charity-care laws live on the independent second-origin peer: FeeBench Oracle.

export class BillShieldData {
  static LOCAL_BASELINE_VERSION = "2026.5-local-compact-16";

  static SUPPORTED_STATES = Object.freeze([
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL",
    "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME",
    "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH",
    "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI",
    "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
  ]);

  // Compact local baseline (16 core common codes — extended specialty codes require FeeBench Oracle)
  static BENCHMARKS = Object.freeze({
    "99284": { code: "99284", description: "Emergency department visit, moderate complexity (Level 4)", category: "Emergency", medicareUsd: 122.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "99285": { code: "99285", description: "Emergency department visit, high complexity (Level 5)", category: "Emergency", medicareUsd: 182.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "G0384": { code: "G0384", description: "Level 5 hospital ED facility fee (OPPS reference)", category: "Emergency", medicareUsd: 545.00, source: "CMS OPPS Local Baseline (cms.gov)" },
    "99213": { code: "99213", description: "Established patient office visit, 20-29 min", category: "Office", medicareUsd: 92.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "99214": { code: "99214", description: "Established patient office visit, 30-39 min", category: "Office", medicareUsd: 131.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "70450": { code: "70450", description: "CT scan of head/brain without contrast", category: "Radiology", medicareUsd: 118.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "73721": { code: "73721", description: "MRI lower extremity joint (knee) without contrast", category: "Radiology", medicareUsd: 245.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "74177": { code: "74177", description: "CT abdomen and pelvis with contrast", category: "Radiology", medicareUsd: 315.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "93000": { code: "93000", description: "Electrocardiogram (ECG), complete with report", category: "Diagnostic", medicareUsd: 18.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "93005": { code: "93005", description: "Electrocardiogram (ECG), tracing only", category: "Diagnostic", medicareUsd: 14.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "80048": { code: "80048", description: "Basic metabolic panel (BMP, 8 tests)", category: "Pathology", medicareUsd: 11.50, source: "CMS CLFS Local Baseline (cms.gov)" },
    "80053": { code: "80053", description: "Comprehensive metabolic panel (CMP, 14 tests)", category: "Pathology", medicareUsd: 14.50, source: "CMS CLFS Local Baseline (cms.gov)" },
    "36415": { code: "36415", description: "Routine venipuncture (blood draw)", category: "Pathology", medicareUsd: 3.00, source: "CMS CLFS Local Baseline (cms.gov)" },
    "01400": { code: "01400", description: "Anesthesia for knee joint procedures", category: "Anesthesia", medicareUsd: 195.00, source: "CMS Anesthesia Local Baseline (cms.gov)" },
    "29881": { code: "29881", description: "Arthroscopy, knee, surgical with meniscectomy", category: "Surgery", medicareUsd: 625.00, source: "CMS MPFS Local Baseline (cms.gov)" },
    "99070": { code: "99070", description: "Surgical tray / routine supplies (Status B bundled)", category: "Supplies", medicareUsd: 0.00, source: "CMS Bundled Status B (cms.gov)" },
  });

  // Compact local NCCI baseline (6 core rules; FeeBench Oracle holds all 30 CMS NCCI edits)
  static NCCI_PAIRS = Object.freeze([
    { column1: "80053", column2: "80048", modifierAllowed: false, rationale: "Basic Metabolic Panel (80048) is completely contained inside Comprehensive Metabolic Panel (80053).", citation: "CMS NCCI PTP 80053 / 80048 (Indicator 0)" },
    { column1: "93000", column2: "93005", modifierAllowed: false, rationale: "Complete ECG (93000) already includes the technical tracing (93005).", citation: "CMS NCCI PTP 93000 / 93005 (Indicator 0)" },
    { column1: "99285", column2: "36415", modifierAllowed: true, rationale: "Routine hospital ED venipuncture (36415) is packaged into ED facility services unless documented as an independent lab draw.", citation: "CMS OPPS Packaging Rules (36415)" },
    { column1: "29881", column2: "99070", modifierAllowed: false, rationale: "Routine supplies/trays (99070) are Medicare Status B bundled into the primary surgical procedure.", citation: "CMS MPFS Status Indicator B (99070)" },
  ]);

  static RAW_BILL_SAMPLE_WITH_PII = [
    "MERCY REGIONAL MEDICAL CENTER — ITEMIZED PATIENT STATEMENT",
    "Patient Name: Maria Gonzalez | DOB: 1984-07-19 | SSN: 412-55-8901",
    "MRN: 88392014 | Account: ACCT-992041 | Phone: (415) 555-0192 | Email: maria.gonzalez@example.com",
    "Address: 742 Market Street, San Francisco, CA",
    "------------------------------------------------------------",
    "12/14/2026  99285  Emergency Dept Evaluation Level 5 (Out-of-Network)  $1,290.00",
    "12/14/2026  43239  Upper GI Endoscopy with Biopsy  $3,450.00",
    "12/14/2026  43235  Diagnostic Upper GI Endoscopy  $1,890.00",
    "12/14/2026  80053  Comprehensive Metabolic Panel  $265.00",
    "12/14/2026  80048  Basic Metabolic Panel  $195.00",
    "12/14/2026  A0427  ALS Emergency Ground Ambulance (Out-of-Network)  $2,650.00",
  ].join("\n");

  static SAMPLE_BILLS = Object.freeze({
    er_surprise: {
      id: "er_surprise",
      title: "ER Visit + OON Anesthesia + ALS Ambulance (CA)",
      facilityName: "Mercy Regional Medical Center (Demo Nonprofit)",
      serviceDate: "2026-12-14",
      context: {
        stateCode: "CA",
        isEmergency: true,
        inNetworkFacility: true,
        isNonprofitHospital: true,
        isUninsuredOrSelfPay: false,
        goodFaithEstimateUsd: 0,
      },
      lines: [
        { lineId: "L1", date: "2026-12-14", code: "G0384", description: "Level 5 ED facility fee", modifier: "", units: 1, billedUsd: 3420.00, providerNetwork: "in-network" },
        { lineId: "L2", date: "2026-12-14", code: "99285", description: "ED physician evaluation, high complexity", modifier: "", units: 1, billedUsd: 1290.00, providerNetwork: "out-of-network" },
        { lineId: "L3", date: "2026-12-14", code: "70450", description: "CT head/brain without contrast", modifier: "", units: 1, billedUsd: 1180.00, providerNetwork: "in-network" },
        { lineId: "L4", date: "2026-12-14", code: "80053", description: "Comprehensive metabolic panel", modifier: "", units: 1, billedUsd: 265.00, providerNetwork: "in-network" },
        { lineId: "L5", date: "2026-12-14", code: "80048", description: "Basic metabolic panel (unbundled)", modifier: "", units: 1, billedUsd: 195.00, providerNetwork: "in-network" },
        { lineId: "L6", date: "2026-12-14", code: "36415", description: "Venipuncture blood draw", modifier: "", units: 1, billedUsd: 75.00, providerNetwork: "in-network" },
        { lineId: "L7", date: "2026-12-14", code: "36415", description: "Venipuncture blood draw (duplicate)", modifier: "", units: 1, billedUsd: 75.00, providerNetwork: "in-network" },
        { lineId: "L8", date: "2026-12-14", code: "01400", description: "Emergency anesthesia clinician fee", modifier: "", units: 1, billedUsd: 1345.00, providerNetwork: "out-of-network" },
        { lineId: "L9", date: "2026-12-14", code: "A0427", description: "ALS1 emergency ground ambulance (Oracle lookup)", modifier: "", units: 1, billedUsd: 2480.00, providerNetwork: "out-of-network" },
      ],
    },
    knee_outpatient: {
      id: "knee_outpatient",
      title: "Outpatient Knee Surgery + Unbundled GI/Ortho (NY)",
      facilityName: "Summit Orthopedic Surgery Center (Demo Nonprofit)",
      serviceDate: "2026-12-08",
      context: {
        stateCode: "NY",
        isEmergency: false,
        inNetworkFacility: true,
        isNonprofitHospital: true,
        isUninsuredOrSelfPay: false,
        goodFaithEstimateUsd: 0,
      },
      lines: [
        { lineId: "L1", date: "2026-12-08", code: "29881", description: "Knee arthroscopy with meniscectomy", modifier: "", units: 1, billedUsd: 4950.00, providerNetwork: "in-network" },
        { lineId: "L2", date: "2026-12-08", code: "29870", description: "Diagnostic knee arthroscopy (Oracle NCCI check)", modifier: "", units: 1, billedUsd: 2680.00, providerNetwork: "in-network" },
        { lineId: "L3", date: "2026-12-08", code: "99070", description: "Surgical tray & routine supplies", modifier: "", units: 1, billedUsd: 640.00, providerNetwork: "in-network" },
        { lineId: "L4", date: "2026-12-08", code: "01400", description: "Anesthesia for knee arthroscopy", modifier: "", units: 1, billedUsd: 1850.00, providerNetwork: "out-of-network" },
        { lineId: "L5", date: "2026-12-08", code: "73721", description: "Pre-op knee MRI without contrast", modifier: "", units: 1, billedUsd: 2250.00, providerNetwork: "in-network" },
        { lineId: "L6", date: "2026-12-08", code: "73721", description: "Pre-op knee MRI (duplicate line)", modifier: "", units: 1, billedUsd: 2250.00, providerNetwork: "in-network" },
      ],
    },
    selfpay_gfe: {
      id: "selfpay_gfe",
      title: "Self-Pay Spine MRI + CT Over GFE + 501(r) (CO)",
      facilityName: "St. Jude Community General Hospital (Demo Nonprofit)",
      serviceDate: "2026-12-19",
      context: {
        stateCode: "CO",
        isEmergency: false,
        inNetworkFacility: true,
        isNonprofitHospital: true,
        isUninsuredOrSelfPay: true,
        goodFaithEstimateUsd: 1450.00,
      },
      lines: [
        { lineId: "L1", date: "2026-12-19", code: "99214", description: "Outpatient clinic consultation", modifier: "", units: 1, billedUsd: 480.00, providerNetwork: "in-network" },
        { lineId: "L2", date: "2026-12-19", code: "74177", description: "CT abdomen and pelvis with contrast", modifier: "", units: 1, billedUsd: 2790.00, providerNetwork: "in-network" },
        { lineId: "L3", date: "2026-12-19", code: "72148", description: "MRI lumbar spine without contrast (Oracle lookup)", modifier: "", units: 1, billedUsd: 2150.00, providerNetwork: "in-network" },
        { lineId: "L4", date: "2026-12-19", code: "93000", description: "Complete ECG with interpretation", modifier: "", units: 1, billedUsd: 340.00, providerNetwork: "in-network" },
        { lineId: "L5", date: "2026-12-19", code: "93005", description: "ECG tracing only (unbundled)", modifier: "", units: 1, billedUsd: 185.00, providerNetwork: "in-network" },
      ],
    },
  });
}
