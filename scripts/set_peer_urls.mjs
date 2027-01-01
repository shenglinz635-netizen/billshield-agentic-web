#!/usr/bin/env node
// Switches BillShield Desk <-> FeeBench Oracle peer URLs cleanly between local dev
// and production HTTPS origins, updating HOCON, manifest, HTML links, AND .network.json
// (even when --build-script is omitted) so localhost URLs can NEVER leak to production.
//
// Usage:
//   node scripts/set_peer_urls.mjs --desk https://billshield-desk.pages.dev --oracle https://feebench-oracle.pages.dev
//   node scripts/set_peer_urls.mjs --local
import { readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
let deskUrl = "http://127.0.0.1:8080";
let oracleUrl = "http://localhost:8081";
let buildScript = "";

for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--local") {
    deskUrl = "http://127.0.0.1:8080";
    oracleUrl = "http://localhost:8081";
  } else if (args[i] === "--desk" && args[i + 1]) {
    deskUrl = args[++i].replace(/\/+$/, "");
  } else if (args[i] === "--oracle" && args[i + 1]) {
    oracleUrl = args[++i].replace(/\/+$/, "");
  } else if (args[i] === "--build-script" && args[i + 1]) {
    buildScript = args[++i];
  }
}

const oracleOrigin = new URL(oracleUrl).origin;
const oracleNetworkUrl = `${oracleUrl}/feebench_oracle`;
const deskPageUrl = `${deskUrl}/`;
const oraclePageUrl = `${oracleUrl}/`;

// 1. Update billshield-desk/billshield_desk.hocon
const hoconPath = path.join(root, "billshield-desk", "billshield_desk.hocon");
let hocon = await readFile(hoconPath, "utf8");
hocon = hocon.replace(/https?:\/\/[^"\s]+\/feebench_oracle/g, oracleNetworkUrl);
await writeFile(hoconPath, hocon, "utf8");

// 2. Update billshield-desk/agent-manifest.json
const manifestPath = path.join(root, "billshield-desk", "agent-manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
manifest.allowed_peers = [oracleOrigin];
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

// 3. Update page links in both index.html files
const deskHtmlPath = path.join(root, "billshield-desk", "index.html");
let deskHtml = await readFile(deskHtmlPath, "utf8");
deskHtml = deskHtml.replace(/(id="link-feebench-oracle"\s+href=")[^"]+(")/, `$1${oraclePageUrl}$2`);
await writeFile(deskHtmlPath, deskHtml, "utf8");

const oracleHtmlPath = path.join(root, "feebench-oracle", "index.html");
let oracleHtml = await readFile(oracleHtmlPath, "utf8");
oracleHtml = oracleHtml.replace(/(id="link-billshield-desk"\s+href=")[^"]+(")/, `$1${deskPageUrl}$2`);
await writeFile(oracleHtmlPath, oracleHtml, "utf8");

if (buildScript) {
  for (const [dir, net] of [["feebench-oracle", "feebench_oracle"], ["billshield-desk", "billshield_desk"]]) {
    const res = spawnSync(process.execPath, [
      buildScript,
      path.join(root, dir, `${net}.hocon`),
      "--manifest",
      path.join(root, dir, "agent-manifest.json"),
    ], { stdio: "inherit" });
    if (res.status !== 0) process.exit(res.status || 1);
  }
} else {
  // Also rewrite billshield_desk.network.json directly so it never stays stale with localhost URLs.
  const netJsonPath = path.join(root, "billshield-desk", "billshield_desk.network.json");
  let netJson = await readFile(netJsonPath, "utf8");
  netJson = netJson.replace(/https?:\/\/[^"\s]+\/feebench_oracle/g, oracleNetworkUrl);
  await writeFile(netJsonPath, netJson, "utf8");
}

console.log("Updated peer links across HOCON, manifest, network.json, and HTML:");
console.log(`  BillShield Desk -> FeeBench Oracle network: ${oracleNetworkUrl}`);
console.log(`  BillShield Desk allowed_peers: ["${oracleOrigin}"]`);
console.log(`  FeeBench Oracle -> BillShield Desk page: ${deskPageUrl}`);
