#!/usr/bin/env node
// Automated 1920x1080 Demo Director for BillShield Desk + FeeBench Oracle.
// Records a clean, silent 1080p browser video + 4 Devpost screenshots + exact timestamped CUE_SHEET.txt
// so the presenter only needs to add their real human voiceover in Clipchamp / Jianying and upload to YouTube.
//
// Usage (Real Live LLM Mode — recommended for final hackathon video):
//   $env:DEMO_API_KEY = "<your Otari / OpenRouter / OpenAI / Gemini key>"
//   node scripts/record_demo.mjs
//
// Usage (Scripted Choreography Dry-Run — verifies UI, real cross-origin bridge, exports & screenshots with no key):
//   node scripts/record_demo.mjs --dry-run
import { mkdir, readdir, rename, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const DESK_URL = (process.env.DEMO_DESK_URL || "https://billshield-desk-shenglin.pages.dev/").replace(/\/?$/, "/");
const ORACLE_URL = (process.env.DEMO_ORACLE_URL || "https://feebench-oracle-shenglin.pages.dev/").replace(/\/?$/, "/");
const DRY_RUN = process.argv.includes("--dry-run");

const OUT_DIR = path.join(root, "demo-output");
const SHOTS_DIR = path.join(OUT_DIR, "screenshots");
const DL_DIR = path.join(OUT_DIR, "downloads");

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error("Could not find Edge or Chrome executable. Set CHROME env var to its path.");
}

function detectProviderConfig() {
  if (DRY_RUN) {
    return {
      name: "Otari (Dry-Run)",
      router: "https://api.otari.ai/api/v1",
      model: "alibaba/qwen3.8-flash",
      key: "otk_dryrun_000000000000000000000000",
    };
  }
  const key = (
    process.env.DEMO_API_KEY
    || process.env.CONFORMANCE_OTARI_API_KEY
    || process.env.CONFORMANCE_OTARI_EU_API_KEY
    || process.env.CONFORMANCE_OPENROUTER_API_KEY
    || process.env.CONFORMANCE_OPENAI_API_KEY
    || process.env.CONFORMANCE_GEMINI_API_KEY
    || ""
  ).trim();
  if (!key) {
    console.error("ERROR: No API key found. Set $env:DEMO_API_KEY (or pass --dry-run to test choreography without a key).");
    process.exit(2);
  }
  let name = "OpenAI-Compatible";
  let router = "https://api.otari.ai/api/v1";
  let model = "alibaba/qwen3.8-flash";
  if (key.startsWith("otk_v1_eu_")) {
    name = "Otari EU";
    router = "https://eu.api.otari.ai/api/v1";
    model = "alibaba/qwen3.8-flash";
  } else if (key.startsWith("otk_")) {
    name = "Otari";
    router = "https://api.otari.ai/api/v1";
    model = "alibaba/qwen3.8-flash";
  } else if (key.startsWith("sk-or-")) {
    name = "OpenRouter";
    router = "https://openrouter.ai/api/v1";
    model = "openai/gpt-4o-mini";
  } else if (key.startsWith("AIza") || key.startsWith("AQ.")) {
    name = "Gemini";
    router = "https://generativelanguage.googleapis.com/v1beta/openai";
    model = "gemini-2.5-flash";
  } else if (key.startsWith("sk-")) {
    name = "OpenAI";
    router = "https://api.openai.com/api/v1";
    model = "gpt-4o-mini";
  }
  if (process.env.DEMO_ROUTER) router = process.env.DEMO_ROUTER.trim();
  if (process.env.DEMO_MODEL) model = process.env.DEMO_MODEL.trim();
  return { name, router, model, key };
}

function makeSseText(text) {
  const chunks = [
    { choices: [{ delta: { role: "assistant", content: text }, finish_reason: null }] },
    { choices: [{ delta: {}, finish_reason: "stop" }] },
  ];
  return `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("")}data: [DONE]\n\n`;
}

function makeSseToolCall(id, name, argsObj) {
  const chunks = [
    {
      choices: [{
        delta: {
          role: "assistant",
          tool_calls: [{ index: 0, id, type: "function", function: { name, arguments: JSON.stringify(argsObj) } }],
        },
        finish_reason: null,
      }],
    },
    { choices: [{ delta: {}, finish_reason: "tool_calls" }] },
  ];
  return `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("")}data: [DONE]\n\n`;
}

async function installDryRunModel(page) {
  let step = 0;
  await page.route("**/api/v1/models", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ data: [{ id: "alibaba/qwen3.8-flash" }] }),
    });
  });
  await page.route("**/api/v1/chat/completions", async (route) => {
    const req = route.request();
    let body = {};
    try { body = req.postDataJSON() || {}; } catch { body = {}; }
    const msgs = body.messages || [];
    const sys = String(msgs[0]?.content || "");
    const lastRole = msgs[msgs.length - 1]?.role || "";
    const lastText = String(msgs[msgs.length - 1]?.content || "");
    step += 1;

    let sse = "";
    // 1) FeeBench Oracle peer agent running inside browser via REAL cross-origin bridge!
    if (sys.includes("You are the assistant on the FeeBench Oracle website.")) {
      if (lastRole !== "tool") {
        sse = makeSseToolCall(`call_o_${step}`, "website_lookup_cpt_benchmark", {
          codes: ["43239", "43235", "A0427"],
          stateCode: "CA",
        });
      } else if (!msgs.some((m) => m.role === "tool" && String(m.content).includes("conflictCount"))) {
        sse = makeSseToolCall(`call_o_${step}`, "website_check_ncci_pairs", {
          codes: ["43239", "43235", "80053", "80048"],
        });
      } else if (!msgs.some((m) => m.role === "tool" && String(m.content).includes("SB 1061"))) {
        sse = makeSseToolCall(`call_o_${step}`, "website_check_state_protections", {
          stateCode: "CA",
        });
      } else {
        sse = makeSseText(
          "**FeeBench Oracle (Origin B) Verified Results for CA (GPCI 1.14x):**\n"
          + "- **CPT 43239** (Upper GI Endoscopy w/ Biopsy): CA Medicare **$367.08** vs. $3,450 billed (**9.4x**)\n"
          + "- **CPT A0427** (ALS Emergency Ambulance): CA Medicare **$552.90** vs. $2,650 billed (**4.8x**)\n"
          + "- **CMS NCCI Conflict**: **43239 / 43235** (diagnostic EGD bundled into biopsy EGD — remove $1,890) & **80053 / 80048**\n"
          + "- **California Laws**: **AB 1020** (charity care up to 400% FPL), **AB 716** (ground ambulance balance-billing cap), **SB 1061** (medical debt banned from credit reports).",
        );
      }
    }
    // 2) Separate-permissions dispute_sealer specialist
    else if (sys.includes("You seal tamper-evident SHA-256 dispute packets")) {
      if (lastRole !== "tool") {
        sse = makeSseToolCall(`call_s_${step}`, "website_get_bill_state", {});
      } else if (!msgs.some((m) => m.role === "tool" && String(m.content).includes("receiptId"))) {
        let ver = 2;
        try {
          const parsed = JSON.parse(lastText);
          ver = parsed?.result?.version || 2;
        } catch { ver = 2; }
        sse = makeSseToolCall(`call_s_${step}`, "website_seal_dispute_packet", {
          disputeBasis: "comprehensive",
          recipientDepartment: "Imported Hospital Statement (Local Redacted)",
          expectedVersion: ver,
        });
      } else {
        let rid = "BSD-SEALED";
        let sha = "";
        try {
          const parsed = JSON.parse(lastText);
          rid = parsed?.result?.receiptId || rid;
          sha = (parsed?.result?.sha256 || "").slice(0, 16);
        } catch { /* ignore */ }
        sse = makeSseText(`Sealed receipt ${rid} (SHA-256 ${sha}...) with zero PII included in the digest.`);
      }
    }
    // 3) Front agent billshield_concierge
    else {
      const userMsgs = msgs.filter((m) => m.role === "user").map((m) => String(m.content));
      const latestUser = userMsgs[userMsgs.length - 1] || "";
      if (/FeeBench Oracle/i.test(latestUser)) {
        if (lastRole !== "tool") {
          sse = makeSseToolCall(`call_c_${step}`, "feebench_oracle", {
            request: "CA GPCI benchmarks for 43239,43235,A0427, NCCI check, and CA medical-debt laws",
          });
        } else {
          sse = makeSseText(
            "Cross-origin verification from **FeeBench Oracle** (`feebench-oracle-shenglin.pages.dev`) completed in-browser:\n"
            + "- **CA GPCI (1.14x)**: CPT 43239 = **$367.08** (billed 9.4x), A0427 = **$552.90** (billed 4.8x)\n"
            + "- **Extended NCCI Conflict**: `43239 / 43235` — diagnostic EGD ($1,890) is bundled into biopsy EGD\n"
            + "- **California Statutes**: **CA AB 1020** (400% FPL charity care), **AB 716** (ambulance cap), and **SB 1061** (credit-reporting ban).",
          );
        }
      } else if (/Seal/i.test(latestUser)) {
        if (lastRole !== "tool") {
          sse = makeSseToolCall(`call_c_${step}`, "dispute_sealer", {
            request: "Seal a comprehensive dispute packet for Imported Hospital Statement (Local Redacted).",
          });
        } else {
          sse = makeSseText(`Your dispute packet is now sealed! ${lastText} You can export \`dispute-packet.json\` on the left and verify it independently on FeeBench Oracle.`);
        }
      } else {
        sse = makeSseText("Ready to audit your hospital bill.");
      }
    }

    await new Promise((r) => setTimeout(r, 450));
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: sse,
    });
  });
}

function fmtSec(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

async function smoothScrollTo(page, selector) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, selector);
  await page.waitForTimeout(900);
}

async function waitForTurnIdle(page, timeoutMs = 90000) {
  await page.waitForFunction(
    () => {
      const bar = document.querySelector("#agent-app .ns-inputbar");
      const send = document.querySelector("#ns-send");
      return bar && bar.getAttribute("data-turn-active") !== "true" && send && !send.disabled;
    },
    null,
    { timeout: timeoutMs },
  );
}

async function main() {
  const provider = detectProviderConfig();
  const executablePath = findBrowserExecutable();
  await mkdir(SHOTS_DIR, { recursive: true });
  await mkdir(DL_DIR, { recursive: true });

  console.log(`Mode: ${DRY_RUN ? "DRY-RUN (choreography + real cross-origin bridge)" : `LIVE LLM (${provider.name} · ${provider.model})`}`);
  console.log(`Browser: ${executablePath}`);

  const browser = await chromium.launch({
    executablePath,
    headless: false,
    args: ["--window-size=1920,1080", "--disable-infobars"],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    acceptDownloads: true,
    recordVideo: {
      dir: OUT_DIR,
      size: { width: 1920, height: 1080 },
    },
  });

  // Pre-seed BYOK profile ONLY on DESK_URL origin BEFORE recording begins (key never typed on screen!)
  const deskOrigin = new URL(DESK_URL).origin;
  const nowIso = new Date().toISOString();
  await context.addInitScript(({ origin, prof, now }) => {
    if (window.location.origin === origin) {
      const store = {
        version: 1,
        selectedId: "demo-byok",
        updatedAt: now,
        profiles: [{
          id: "demo-byok",
          name: prof.name,
          router: prof.router,
          model: prof.model,
          key: prof.key,
          updatedAt: now,
        }],
      };
      localStorage.setItem("nsweb-byok-profiles-v1", JSON.stringify(store));
    }
  }, { origin: deskOrigin, prof: provider, now: nowIso });

  const page = await context.newPage();
  if (DRY_RUN) {
    await installDryRunModel(page);
  }

  const startTime = Date.now();
  const cues = [];
  const sceneMarks = [];
  const mark = (scene, narration) => {
    const sec = Number(((Date.now() - startTime) / 1000).toFixed(3));
    const t = fmtSec(sec * 1000);
    cues.push(`[${t}] ${scene}\n    ${narration}`);
    sceneMarks.push({ index: sceneMarks.length + 1, scene, startSec: sec });
    console.log(`[${t}] (${sec.toFixed(2)}s) ${scene}`);
  };

  // === SCENE 1: Split-Screen Overview ===
  await page.goto(DESK_URL, { waitUntil: "networkidle" });
  await page.waitForSelector("#ns-input", { timeout: 25000 });
  // Ensure settings panel is closed for a super clean frame
  await page.evaluate(() => {
    const det = document.querySelector("#agent-app details.ns-settings");
    if (det) det.open = false;
  });
  await page.waitForTimeout(400);
  mark("SCENE 1 — Hook & Split-Screen Overview",
    "Hi! I built BillShield Desk and FeeBench Oracle — two connected Open Agentic Websites that let patients audit hospital bills privately in their browser, with zero backend and zero PII uploads.");
  await page.waitForTimeout(5500);

  // === SCENE 2: Messy Bill + Live PII Redaction + SVG Chart ===
  mark("SCENE 2 — Messy Hospital Bill & Live Local PII Redaction",
    "Watch what happens when I load a raw hospital statement containing a patient name, SSN, medical record number, and account ID. Deterministic local code redacts all eight PII fields inside the browser before importing the CPT codes.");
  await page.click("#btn-load-raw-pii-demo");
  await page.waitForTimeout(3600);
  await page.click("#btn-import-raw-bill");
  await page.waitForTimeout(2000);
  await smoothScrollTo(page, "#markup-chart-container");
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(SHOTS_DIR, "01-billshield-pii-redaction-chart.png") });

  // === SCENE 3: Browser-Local Privacy Vault & Cross-Origin X-Ray ===
  mark("SCENE 3 — Privacy Vault & Cross-Origin Privacy X-Ray",
    "Household income and patient identity are intentionally excluded from LLM tools — so not even your own BYOK model provider sees raw income. Privacy X-Ray shows only an anonymized under-140-character query can leave this origin.");
  await smoothScrollTo(page, ".vault-card");
  await page.waitForTimeout(3500);
  await smoothScrollTo(page, "#xray-payload-box");
  await page.waitForTimeout(3500);

  // === SCENE 4: Live Cross-Origin Consent Card -> FeeBench Oracle ===
  mark("SCENE 4 — Cross-Origin Consent Card -> FeeBench Oracle (Origin B)",
    "For extended CPT codes like 43239 and A0427, state GPCI rates, and California medical-debt laws, the agent asks our second-origin peer FeeBench Oracle — showing a Consent Card before anything is sent. I click Allow and FeeBench Oracle runs in-browser via its public read-only bridge.");
  await page.click("#btn-quick-oracle");
  await page.waitForTimeout(900);
  await page.click("#ns-send");
  const allowBtn = page.locator("#ns-msgs .ns-consent button[data-d='allow']").last();
  await allowBtn.waitFor({ state: "visible", timeout: 60000 });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: path.join(SHOTS_DIR, "02-cross-origin-consent-card.png") });
  await allowBtn.click();
  await waitForTurnIdle(page, 120000);
  await page.waitForTimeout(3600);

  // === SCENE 5: Separate-Permissions Specialist + Confirmation Dialog + SHA-256 Exports ===
  mark("SCENE 5 — Separate-Permissions dispute_sealer + Confirmation Dialog + SHA-256 Seal",
    "Next, I ask to seal a dispute packet. The concierge hands off to our separate-permissions dispute_sealer agent, opening a confirmation dialog with version locking. After confirming, it seals a zero-PII SHA-256 receipt into the formal dispute letter and exports both genuine and 1-cent tampered JSONs.");
  await smoothScrollTo(page, "#receipt-panel");
  await page.click("#btn-quick-seal");
  await page.waitForTimeout(900);
  await page.click("#ns-send");
  const confirmBtn = page.locator("dialog.assistant-review button").first();
  await confirmBtn.waitFor({ state: "visible", timeout: 60000 });
  await page.waitForTimeout(2600);
  await page.screenshot({ path: path.join(SHOTS_DIR, "03-confirmation-dialog-seal.png") });
  await confirmBtn.click();
  await waitForTurnIdle(page, 120000);
  await page.waitForTimeout(2200);

  // Download genuine and +$0.01 tampered JSONs
  const [dlGenuine] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#btn-export-receipt-json"),
  ]);
  const genuinePath = path.join(DL_DIR, dlGenuine.suggestedFilename());
  await dlGenuine.saveAs(genuinePath);
  await page.waitForTimeout(1000);

  const [dlTampered] = await Promise.all([
    page.waitForEvent("download"),
    page.click("#btn-export-tampered-json"),
  ]);
  const tamperedPath = path.join(DL_DIR, dlTampered.suggestedFilename());
  await dlTampered.saveAs(tamperedPath);
  await page.waitForTimeout(1400);

  // === SCENE 6: Independent Second-Origin Verification on FeeBench Oracle ===
  mark("SCENE 6 — Second-Origin Verification on FeeBench Oracle & Closing",
    "Switching to FeeBench Oracle on Origin B: uploading the genuine receipt verifies intact with zero-byte drift. Uploading the 1-cent tampered copy fails closed immediately. Both sites pass Stage 1 conformance, and any Open Agentic Website can connect in five lines. Thanks for watching!");
  await page.goto(ORACLE_URL, { waitUntil: "networkidle" });
  await smoothScrollTo(page, "#receipt-verify-form");
  await page.waitForTimeout(1400);

  await page.setInputFiles("#receipt-file-input", genuinePath);
  await page.waitForTimeout(3600);

  await page.setInputFiles("#receipt-file-input", tamperedPath);
  await page.waitForTimeout(3600);
  await page.screenshot({ path: path.join(SHOTS_DIR, "04-feebench-oracle-second-origin-verify.png") });

  await page.waitForTimeout(2200);
  const endSec = Number(((Date.now() - startTime) / 1000).toFixed(3));
  for (let i = 0; i < sceneMarks.length; i += 1) {
    sceneMarks[i].endSec = i + 1 < sceneMarks.length ? sceneMarks[i + 1].startSec : endSec;
    sceneMarks[i].durationSec = Number((sceneMarks[i].endSec - sceneMarks[i].startSec).toFixed(3));
  }
  await writeFile(
    path.join(OUT_DIR, "scene-timings.json"),
    JSON.stringify({ mode: DRY_RUN ? "dry-run" : "live", totalSec: endSec, scenes: sceneMarks }, null, 2),
    "utf8",
  );
  const totalElapsed = fmtSec(endSec * 1000);

  const video = page.video();
  await context.close();
  await browser.close();

  const rawVideoPath = await video.path();
  const baseName = DRY_RUN ? "billshield-demo-dryrun" : "billshield-demo-1080p";
  const finalVideoPath = path.join(OUT_DIR, `${baseName}.webm`);
  if (existsSync(finalVideoPath)) {
    await rename(finalVideoPath, `${finalVideoPath}.bak`).catch(() => {});
  }
  await rename(rawVideoPath, finalVideoPath);

  // Convert .webm -> universal .mp4 using Playwright's ffmpeg if present
  let mp4Path = null;
  try {
    const pwDir = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
    if (existsSync(pwDir)) {
      const entries = await readdir(pwDir);
      const ffDir = entries.find((e) => e.startsWith("ffmpeg-"));
      if (ffDir) {
        const ffExe = path.join(pwDir, ffDir, "ffmpeg-win64.exe");
        if (existsSync(ffExe)) {
          const targetMp4 = path.join(OUT_DIR, `${baseName}.mp4`);
          const res = spawnSync(ffExe, [
            "-y", "-i", finalVideoPath,
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart",
            targetMp4,
          ], { stdio: "ignore" });
          if (res.status === 0 && existsSync(targetMp4)) {
            mp4Path = targetMp4;
          }
        }
      }
    }
  } catch { /* keep .webm */ }

  const cueSheet = [
    `BillShield Desk + FeeBench Oracle — Demo Recording Cue Sheet`,
    `Mode: ${DRY_RUN ? "DRY-RUN" : `LIVE (${provider.name} / ${provider.model})`}`,
    `Total Recording Length: ${totalElapsed}`,
    `Video (WebM): ${finalVideoPath}`,
    ...(mp4Path ? [`Video (MP4):  ${mp4Path}`] : []),
    `Screenshots Folder: ${SHOTS_DIR}`,
    "",
    "=== SCENE TIMESTAMPS & NARRATION ===",
    ...cues,
    "",
    "Tip: Drop the .mp4 (or .webm) video into Windows Clipchamp or Jianying, trim any long LLM pause if needed so total length stays under 1:58, record your own real human voiceover following the timestamps above, and upload to YouTube as Public.",
  ].join("\n");
  const cuePath = path.join(OUT_DIR, "CUE_SHEET.txt");
  await writeFile(cuePath, cueSheet, "utf8");

  console.log("\n=== DONE ===");
  console.log(`Video (WebM):     ${finalVideoPath}`);
  if (mp4Path) console.log(`Video (MP4):      ${mp4Path}`);
  console.log(`Cue sheet saved:  ${cuePath}`);
  console.log(`Screenshots:      ${SHOTS_DIR}`);
  console.log(`Total duration:   ${totalElapsed}`);
}

main().catch((err) => {
  console.error("Demo recording failed:", err);
  process.exit(1);
});
