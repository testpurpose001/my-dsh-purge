#!/usr/bin/env node
/**
 * Build the offline release asset: `dsh-purge-community-<version>-offline.tgz`.
 *
 * The offline variant exists so an install needs no npm access: the only runtime
 * dependency (`yaml`) is vendored into `package/node_modules`, and the shipped
 * manifest declares no registry dependencies.
 *
 * Hard requirement (learned the hard way): the manifest inside the tarball must be
 * plain UTF-8 **without a BOM** and with LF line endings. DSH's plugin manager
 * validates the freshly installed package with `JSON.parse` on the raw file, and a
 * leading U+FEFF makes that throw:
 *
 *   dsh: installation rejected: Cannot validate installed package dsh-purge-community:
 *        SyntaxError: Unexpected token '\uFEFF' ... is not valid JSON
 *
 * so the install is rolled back to the previously installed version. Never write
 * this manifest from PowerShell `ConvertTo-Json` / `Set-Content -Encoding UTF8`
 * (PowerShell 5.1) — both add a BOM.
 *
 * Usage:
 *   node scripts/pack-offline.mjs            # pack the version in package.json
 *   node scripts/pack-offline.mjs --keep     # keep the temporary work directory
 *   node scripts/pack-offline.mjs --out DIR  # write the asset into DIR
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const keep = argv.includes('--keep');
const outIndex = argv.indexOf('--out');
const outDir = outIndex === -1 ? root : path.resolve(argv[outIndex + 1]);

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

function fail(message) {
  console.error(`pack-offline: ${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  return execFileSync(command, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', ...options });
}

/**
 * npm is a `.cmd` shim on Windows, which Node ≥ 20 refuses to spawn directly (`EINVAL`).
 * Go through a shell and quote anything carrying whitespace, so a checkout path like
 * "C:\\Users\\me\\My Projects\\dsh-purge" still works.
 */
function runNpm(args, options = {}) {
  const line = ['npm', ...args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg))].join(' ');
  return execFileSync(line, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', shell: true, ...options });
}

function stripBom(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.subarray(0, 3).equals(BOM)) {
    fs.writeFileSync(file, bytes.subarray(3));
    return true;
  }
  return false;
}

function assertNoBom(tree) {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && fs.readFileSync(full).subarray(0, 3).equals(BOM)) offenders.push(path.relative(tree, full));
    }
  };
  walk(tree);
  if (offenders.length > 0) fail(`BOM found in ${offenders.length} file(s): ${offenders.join(', ')}`);
}

const manifestPath = path.join(root, 'package.json');
const source = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (source.name !== 'dsh-purge-community') fail(`unexpected package name ${source.name}`);
const deps = Object.entries(source.dependencies ?? {});
if (deps.length !== 1 || deps[0][0] !== 'yaml') fail(`expected exactly the yaml runtime dependency, found ${JSON.stringify(source.dependencies)}`);
const [depName, depRange] = deps[0];

const normalName = `${source.name}-${source.version}.tgz`;
const offlineName = `${source.name}-${source.version}-offline.tgz`;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'purge-offline-'));

console.log(`pack-offline: ${source.name}@${source.version} → ${offlineName}`);

// 1. npm pack the ordinary tarball (this is what the release publishes as well).
//    Pack into a scratch directory so a checked-in/released asset in the repo root is never touched.
const packDir = path.join(work, 'pack');
fs.mkdirSync(packDir, { recursive: true });
const packed = runNpm(['pack', '--ignore-scripts', '--silent', '--pack-destination', packDir], { cwd: root }).trim().split(/\r?\n/).pop();
const packedPath = path.resolve(packDir, packed);
if (!fs.existsSync(packedPath)) fail(`npm pack produced no tarball (${packed})`);

// 2. Unpack and vendor the runtime dependency inside the package.
run('tar', ['-xzf', packedPath, '-C', work]);
const pkg = path.join(work, 'package');
if (!fs.existsSync(path.join(pkg, 'package.json'))) fail('extracted tree has no package.json');

// Vendor from the published tarball instead of running `npm install` inside the package:
// no lockfile, no `.bin`, and exactly the bytes npm would hand a fresh machine.
const vendor = path.join(work, 'vendor');
fs.mkdirSync(vendor, { recursive: true });
const exact = depRange.replace(/^[\^~]/, '');
const depTarball = runNpm(['pack', `${depName}@${exact}`, '--silent'], { cwd: vendor }).trim().split(/\r?\n/).pop();
run('tar', ['-xzf', path.resolve(vendor, depTarball), '-C', vendor]);
const vendored = path.join(vendor, 'package');
fs.mkdirSync(path.join(pkg, 'node_modules'), { recursive: true });
fs.cpSync(vendored, path.join(pkg, 'node_modules', depName), { recursive: true });
fs.rmSync(vendor, { recursive: true, force: true });
if (!fs.existsSync(path.join(pkg, 'node_modules', depName, 'package.json'))) fail(`vendoring ${depName} failed`);

// 3. Rewrite the shipped manifest: no registry dependencies, LF, no BOM.
const shipped = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
stripBom(path.join(pkg, 'package.json'));
shipped.dependencies = {};
fs.writeFileSync(path.join(pkg, 'package.json'), Buffer.from(`${JSON.stringify(shipped, null, 2)}\n`, 'utf8'));

// 4. Structural checks before packing: nothing must carry a BOM.
assertNoBom(pkg);
const reparsed = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
if (reparsed.version !== source.version) fail(`manifest version drifted to ${reparsed.version}`);
if (Object.keys(reparsed.dependencies).length !== 0) fail('manifest still declares registry dependencies');
if (!reparsed.dsh?.bundle) fail('manifest lost dsh.bundle');

// 5. Pack, then verify the produced asset the same way DSH will read it.
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, offlineName);
fs.rmSync(outPath, { force: true });
run('tar', ['-czf', outPath, 'package'], { cwd: work });

const verify = fs.mkdtempSync(path.join(os.tmpdir(), 'purge-offline-verify-'));
run('tar', ['-xzf', outPath, '-C', verify]);
assertNoBom(path.join(verify, 'package'));
JSON.parse(fs.readFileSync(path.join(verify, 'package', 'package.json'), 'utf8'));
const entries = run('tar', ['-tzf', outPath]).trim().split(/\r?\n/).length;
const digest = crypto.createHash('sha256').update(fs.readFileSync(outPath)).digest('hex');

if (!keep) {
  fs.rmSync(work, { recursive: true, force: true });
  fs.rmSync(verify, { recursive: true, force: true });
}
fs.rmSync(packedPath, { force: true });

console.log(`pack-offline: wrote ${outPath}`);
console.log(`pack-offline: ${entries} entries · sha256 ${digest}`);
console.log('pack-offline: add this line to SHA256SUMS.txt, then upload the asset to the matching release');
