#!/usr/bin/env node
// Keeps self-contained site copies of packages/billshield-core/index.mjs byte-for-byte identical.
// Run with --check in tests/CI to fail on any drift.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const srcPath = path.join(root, "packages", "billshield-core", "index.mjs");
const targets = [
  path.join(root, "billshield-desk", "js", "billshield-core.js"),
  path.join(root, "feebench-oracle", "js", "billshield-core.js"),
];

const checkOnly = process.argv.includes("--check");
const srcText = await readFile(srcPath, "utf8");

let drifted = false;
for (const dst of targets) {
  let existing = "";
  try {
    existing = await readFile(dst, "utf8");
  } catch {
    existing = "";
  }
  if (existing !== srcText) {
    if (checkOnly) {
      console.error(`DRIFT: ${path.relative(root, dst)} differs from packages/billshield-core/index.mjs`);
      drifted = true;
    } else {
      await writeFile(dst, srcText, "utf8");
      console.log(`Synced: ${path.relative(root, dst)}`);
    }
  } else if (!checkOnly) {
    console.log(`Up to date: ${path.relative(root, dst)}`);
  }
}

if (checkOnly && drifted) {
  process.exit(1);
}
if (checkOnly) {
  console.log("OK: all billshield-core copies are byte-for-byte identical.");
}
