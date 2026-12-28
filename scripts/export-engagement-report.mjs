#!/usr/bin/env node
import { removeTreeNoFollowSync } from "../lib/remove-tree.js";
/**
 * Export one engagement's score report as a portable delivery bundle:
 * `<outDir>/<target>-redteam-reproduction-report.md` + `<outDir>/shots/`.
 *
 * In the markdown the panel downloads, evidence screenshots use absolute paths, so they break
 * for whoever you forward it to. This copies shots/ into the output directory alongside the
 * report and switches the markdown to relative paths.
 *
 * How to run:
 *   node scripts/export-engagement-report.mjs
 *   node scripts/export-engagement-report.mjs --out ~/deliverables/target-name
 *   node scripts/export-engagement-report.mjs --engagement <id>
 */
import { mkdirSync, writeFileSync, copyFileSync, constants, lstatSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { RedteamStore } from "../lib/redteam/store-core.js";

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = argv.indexOf("--" + name);
  return i === -1 || argv[i + 1] === undefined ? fallback : argv[i + 1];
};

const root = process.env.REDTEAM_HOME || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "redteam");
const store = new RedteamStore(root);
const id = argOf("engagement", store.activeEngagementId());
if (!id) {
  console.error("No engagement available: create one in the panel first, or pass --engagement <id>");
  process.exit(1);
}
const outDir = resolve(argOf("out", process.cwd()));
let rep, shotsSrc;
try {
  shotsSrc = store.shotsDirOf(id);
  rep = store.scoreReport(id, { shotRef: "relative" });
} finally {
  store.close();
}
const name = String(rep.target || id).replace(/[/\\:*?"<>|]/g, "_");
const outFile = join(outDir, name + "-redteam-reproduction-report.md");
const shotsDst = join(outDir, "shots");
// The default destination is the caller's working directory. Never replace
// an existing report, follow links or recursively delete an unrelated shots/.
const entryAt = file => lstatSync(file, { throwIfNoEntry: false });
const source = entryAt(shotsSrc);
if (source && !source.isDirectory()) throw Error("The screenshots directory is unavailable; export stopped.");
const shots = source ? readdirSync(shotsSrc, { withFileTypes: true }) : [];
if (shots.some(entry => !entry.isFile())) throw Error("The screenshots directory contains a link or subdirectory; export stopped.");
if (entryAt(outFile) || entryAt(shotsDst)) throw Error("The destination already has a report or shots directory. Use --out to choose a new directory.");
mkdirSync(outDir, { recursive: true });
if (shots.length) {
  mkdirSync(shotsDst);
  for (const { name } of shots) copyFileSync(join(shotsSrc, name), join(shotsDst, name), constants.COPYFILE_EXCL);
}
writeFileSync(outFile, rep.markdown, { encoding: "utf8", flag: "wx" });

const imgs = (rep.markdown.match(/!\[[^\]]*\]\([^)]+\)/g) || []).length;
console.log("✓ Report: " + outFile);
console.log("  " + rep.summary.points + " points · " + rep.items.length + " items · " + imgs + " embedded screenshots"
  + (shots.length ? " (shots/ holds " + shots.length + " files; just copy them along with the report)" : ""));
