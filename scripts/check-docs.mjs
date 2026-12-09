// Docs follow the version: the version number, the first line of the release notes, and the
// English README's version line must all agree. Runs in CI so the code cannot ship with a stale README.
import fs from "node:fs";
import { checkInstallExamples } from "./lib/check-install-examples.mjs";

const read = (file) => fs.readFileSync(file, "utf8");
const pkg = JSON.parse(read("package.json"));
const version = pkg.version;
// The READMEs must carry this repository's own installer download command. Deriving it from the
// manifest keeps the invariant correct for a fork instead of pinning one owner/repo forever.
const ownRepoPath = String(pkg.repository?.url || "")
  .replace(/^git\+/, "")
  .replace(/^https?:\/\/github\.com\//, "")
  .replace(/\.git$/, "");
const installerNeedle = `raw.githubusercontent.com/${ownRepoPath}/master/scripts/install.sh`;
const notesFirst = read("release-notes.md").split("\n")[0].trim();
const readme = read("README.md");
const readmeEn = read("docs/README.en.md");
const agents = read("AGENTS.md");

const problems = [];
const lock = JSON.parse(read("package-lock.json"));
if (lock.version !== version || lock.packages?.[""]?.version !== version)
  problems.push("package-lock.json must agree with package.json for both root package versions");
const releaseSummary = `docs/releases/${version}.md`;
if (!fs.existsSync(releaseSummary)) {
  problems.push(`${releaseSummary} is missing this release's summary`);
} else if (fs.statSync(releaseSummary).size > 8 * 1024) {
  problems.push(`${releaseSummary} exceeds 8 KiB. Keep this release's changes and known limitations, and turn the detailed record into a link.`);
}
// README.zh-CN.md is the maintained Chinese translation and no longer has to be byte-identical
// to the English README; it still has to carry the current version and the installer command.
const readmeZh = read("README.zh-CN.md");
if (!readmeZh.includes(`**${version}**`)) {
  problems.push(`README.zh-CN.md is missing the version number **${version}**`);
}
if (!readmeZh.includes(installerNeedle)) {
  problems.push("README.zh-CN.md is missing the installer download command");
}
for (const file of ["docs/MAINTENANCE.md", "docs/INSTALLATION.md"]) {
  if (!read(file).includes(`Current version **${version}**`)) problems.push(`${file} is not synced to version ${version}`);
}
for (const [file, needles] of [
  ["README.md", ["scripts/install.ps1", "issue #7", "before the plugin is loaded", "global npm source"]],
  ["AGENTS.md", ["scripts/install.ps1", "minimumReleaseAge=0", "Do not apply/restart automatically after installing"]],
]) {
  for (const needle of needles) if (!read(file).includes(needle)) problems.push(`${file} is missing the install boundary: ${needle}`);
}
if (notesFirst !== `# ${version}`) {
  problems.push(`release-notes.md should start with "# ${version}", but it starts with "${notesFirst}"`);
}
if (!readme.includes(`**${version}**`)) {
  problems.push(`README.md is missing the version number **${version}** above the fold`);
}
if (!readme.includes(installerNeedle)) {
  problems.push("README.md is missing the installer download command");
}
if (!readmeEn.includes(`Current version ${version}`)) {
  problems.push(`docs/README.en.md is missing "Current version ${version}"`);
}
if (!agents.includes(`Current version: **${version}**`)) {
  problems.push(`AGENTS.md is missing "Current version: **${version}**"`);
}
if (!agents.includes(`\`dsh-purge-community\` ${version}`)) {
  problems.push(`AGENTS.md §9 version table is not synced to ${version}`);
}
const hostLine = readme.match(/Compatible with \*\*DSH Desktop ([0-9a-z.\-]+)\*\*/i);
if (!hostLine) problems.push('README.md is missing the "Compatible with DSH Desktop …" version line');

// Copyable release commands must move with the package version, not retain an old TGZ.
for (const file of ["README.md", "docs/README.en.md"]) {
  const doc = read(file);
  const links = [...doc.matchAll(/releases\/download\/v([0-9.]+)\/dsh-purge-community-([0-9.]+)\.tgz/g)];
  if (!links.length) problems.push(`${file} is missing a version-pinned official CLI install source`);
  for (const [, tag, archive] of links) if (tag !== version || archive !== version)
    problems.push(`${file} CLI install link versions must be ${version}`);
}
if (/安装器不会改动 DSH 本体|installer leaves DSH itself untouched/.test(readme + readmeEn))
  problems.push("The install instructions must not promise that the installer leaves the host directory completely untouched");

// Historical examples remain intact, with a warning attached to the actual YAML.
// Parse entries so quote style cannot bypass the guard and prose is not mistaken for config.
for (const file of ["docs/upstream/README.md", "docs/upstream/README.zh-CN.md"])
  for (const problem of checkInstallExamples(read(file), { archive: true })) problems.push(`${file}: ${problem}`);
for (const file of ["README.md", "README.zh-CN.md", "docs/README.en.md", "docs/INSTALLATION.md", "docs/MAINTENANCE.md", "AGENTS.md"])
  for (const problem of checkInstallExamples(read(file))) problems.push(`${file}: ${problem}`);

if (problems.length) {
  console.error("✗ Docs and version disagree:");
  for (const p of problems) console.error("  - " + p);
  process.exit(1);
}
console.log(`✓ Docs and version agree: ${version} (README / release-notes / README.en all point at this version)`);
