// Real OS-level file-lock verification (Windows).
//
// Note: Node's fs.open includes FILE_SHARE_DELETE by default, and a file it has open can still be renamed,
// so that does not represent a lock held by antivirus or an indexer. Here a PowerShell FileStream holds
// the handle with FileShare.Read (no Delete) — the kind of lock that makes MoveFile fail.
//
// Skipped on non-Windows (rename is unaffected by open handles on POSIX).
//
// Run: node --test test/windows-lock.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "purge-lock-")));
const isWindows = process.platform === "win32";

/** Hold the file with a share mode that excludes FILE_SHARE_DELETE; the lock is in effect when this resolves */
function holdExclusive(file) {
  const literal = String(file).replace(/'/g, "''");
  const script =
    `$ErrorActionPreference='Stop'; ` +
    `$fs=[IO.File]::Open('${literal}','Open','ReadWrite','Read'); ` +
    `Write-Output 'held'; ` +
    `try { Start-Sleep -Seconds 60 } finally { $fs.Close() }`;
  const child = spawn(
    "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
    { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
  );
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("holder did not report held")), 20000);
    child.stdout.once("data", () => {
      clearTimeout(timer);
      resolve();
    });
    child.once("error", reject);
  });
  const stop = () =>
    new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once("exit", () => resolve());
      try {
        child.kill();
      } catch {
        /* already exited */
      }
      setTimeout(resolve, 4000).unref();
    });
  return { ready, stop };
}

function tryRename(from, to) {
  try {
    fs.renameSync(from, to);
    return { ok: true };
  } catch (error) {
    return { ok: false, code: error.code };
  }
}

test("renaming is rejected while an exclusive handle is held and succeeds after release", { skip: !isWindows }, async () => {
  const dir = path.join(TMP, "hold");
  fs.mkdirSync(dir, { recursive: true });
  const source = path.join(dir, "app.asar");
  const target = path.join(dir, "app.asar.purge-test.bak");
  fs.writeFileSync(source, "ARCHIVE-BYTES");

  const holder = holdExclusive(source);
  await holder.ready;
  try {
    const blocked = tryRename(source, target);
    assert.equal(blocked.ok, false, "被占用时改名必须失败，否则会动到宿主正在读的归档");
    assert.ok(
      ["EPERM", "EBUSY", "EACCES", "EUNKNOWN"].includes(blocked.code),
      `期望占用类错误码，实际 ${blocked.code}`,
    );
    assert.equal(fs.existsSync(source), true, "失败后原文件必须原地不动");
    assert.equal(fs.existsSync(target), false, "失败后不得留下半个备份");
  } finally {
    await holder.stop();
  }

  const after = tryRename(source, target);
  assert.equal(after.ok, true, "释放后同一次改名必须成功");
  assert.equal(fs.readFileSync(target, "utf8"), "ARCHIVE-BYTES");
});

test("polling retry: repeated failures while locked, then the first attempt after release succeeds", { skip: !isWindows }, async () => {
  const dir = path.join(TMP, "poll");
  fs.mkdirSync(dir, { recursive: true });
  const source = path.join(dir, "app.asar");
  const target = path.join(dir, "app.asar.purge-poll.bak");
  fs.writeFileSync(source, "ARCHIVE");

  const holder = holdExclusive(source);
  await holder.ready;

  let failures = 0;
  let succeeded = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const result = tryRename(source, target);
    if (result.ok) {
      succeeded = true;
      break;
    }
    failures += 1;
    assert.ok(["EPERM", "EBUSY", "EACCES", "EUNKNOWN"].includes(result.code));
    if (failures === 3) await holder.stop(); // release after the third failure to simulate the host exiting
    await new Promise((r) => setTimeout(r, 100));
  }

  assert.ok(failures >= 3, `至少经历三次占用失败，实际 ${failures}`);
  assert.equal(succeeded, true, "释放后轮询必须收敛到成功");
  assert.equal(fs.readFileSync(target, "utf8"), "ARCHIVE");
});
