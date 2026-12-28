// Serializes maintenance and recovery. A lease age is never proof of death.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {harmonyLinkDenied} from './atomic-writers.js?backup=638';

const host = os.hostname();
const born = Date.now() - process.uptime() * 1000;
const pendingReleases = new Map(); // Only closures for this process's explicitly released locks.
const absent = error => error?.code === 'ENOENT';
// Windows AV / a concurrent rmdir can transiently block a directory read.
const transientIo = error => absent(error) || ['EPERM','EACCES','EBUSY'].includes(error?.code);
const busy = detail => Object.assign(new Error(`a maintenance operation or a leftover lock already exists: ${detail}; nothing was modified concurrently. Confirm the original maintenance process has exited, and do not delete a live lock outright.`), {code:'MAINTENANCE_BUSY'});
const lost = () => Object.assign(new Error('the maintenance lock ownership could not be confirmed, so this operation stopped; the backup and recovery directories are kept and no further write or automatic restore was performed.'), {code:'LOCK_LOST'});

function processBirth(pid) {
  if (pid === process.pid) return born;
  try {
    if (process.platform === 'win32') {
      const command = `$p=Get-Process -Id ${pid} -ErrorAction Stop; ([DateTimeOffset]$p.StartTime.ToUniversalTime()).ToUnixTimeMilliseconds()`;
      return Number(execFileSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',command], {encoding:'utf8',timeout:5000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim());
    }
    const text = execFileSync('/bin/ps', ['-p',String(pid),'-o','lstart='], {encoding:'utf8',timeout:5000,env:{...process.env,LC_ALL:'C'},stdio:['ignore','pipe','ignore']}).trim();
    return Date.parse(text);
  } catch { return NaN; }
}

function ownerFrom(raw, createdAt) {
  try { const value=JSON.parse(raw); if (value && typeof value === 'object') return value; } catch {}
  const parts=raw.trim().split(':');
  return {host:parts.length >= 3 ? parts[0] : host, pid:Number(parts.length >= 3 ? parts[1] : parts[0]), createdAt};
}

function ownerDead(owner, io) {
  if (owner.host !== host || !Number.isSafeInteger(owner.pid) || owner.pid <= 0) return false;
  try { io.kill(owner.pid, 0); }
  catch (error) { return error?.code === 'ESRCH'; } // EPERM/unknown is not death.
  // A reused PID must belong to a process born after this lock was created.
  // Precision margin covers ps' second resolution and scheduling differences.
  const start=io.birth(owner.pid);
  return Number.isFinite(start) && Number.isFinite(owner.createdAt) && start > owner.createdAt + 2000;
}

function regular(io, file, links = 1) {
  const stat=io.fs.lstatSync(file);
  if (!stat.isFile() || stat.nlink !== links) throw busy('the lock file has an unexpected type; the state was left as-is');
  return stat;
}

export function acquireMaintenanceLock(base, options = {}) {
  const io={fs, kill:process.kill.bind(process), birth:processBirth, ...options};
  base=path.resolve(base);
  const pending=pendingReleases.get(base);
  if (pending) { const warning=pending(); if (warning) throw Object.assign(busy('the previous release failed and the original lock was kept'),{cause:warning}); }
  const gate=path.join(base, 'maintenance.guard');
  const legacy=path.join(base, 'maintenance.lock');
  const token=randomBytes(16).toString('hex');
  const name=token+'.json';
  const owner={schema:1,host,pid:process.pid,createdAt:Date.now(),token};
  const raw=JSON.stringify(owner);
  const stage=path.join(base, '.maintenance-'+token);
  io.fs.mkdirSync(stage, {mode:0o700});
  try { io.fs.writeFileSync(path.join(stage,name), raw, {flag:'wx',mode:0o600}); }
  catch (error) { try { io.fs.unlinkSync(path.join(stage,name)); io.fs.rmdirSync(stage); } catch {} throw error; }
  let held=false, compatibility=false, separate=null;
  function publish() {
    try {
      io.fs.linkSync(path.join(gate,name),legacy);
      compatibility=true;
    } catch (error) {
      if (!harmonyLinkDenied(base, error)) throw error;
      // Keep the legacy name occupied as well. Older writers only use this
      // path and must lose the same create-if-absent race as on other hosts.
      const fd=io.fs.openSync(legacy,'wx',0o600);
      try {
        separate=io.fs.fstatSync(fd);
        io.fs.writeFileSync(fd,raw);
        io.fs.fsyncSync(fd);
        compatibility=true;
      } catch (writeError) {
        // ENOSPC can leave an empty lock with no owner to reclaim after
        // restart. Remove only our still-open file, never a replacement.
        try {
          const entry=regular(io,legacy);
          if (!separate || entry.dev!==separate.dev || entry.ino!==separate.ino) throw lost();
          io.fs.unlinkSync(legacy);
        } catch (cleanupError) {
          if (!absent(cleanupError)) throw Object.assign(
            Error(writeError.message + "; could not remove the incomplete maintenance lock. " + cleanupError.message, {cause:writeError}),
            {code:writeError.code});
        }
        throw writeError;
      } finally { io.fs.closeSync(fd); }
    }
  }
  function pair() {
    const links=separate ? 1 : 2;
    const a=regular(io,path.join(gate,name),links), b=regular(io,legacy,links);
    const owner=separate || a;
    if(owner.ino!==b.ino || owner.dev!==b.dev) throw lost();
  }
  function check() {
    for(let attempt=0;attempt<3;attempt++) {
      try {
        if (!held || !compatibility) throw lost();
        pair();
        if (io.fs.readFileSync(path.join(gate,name),'utf8') !== raw ||
            io.fs.readFileSync(legacy,'utf8') !== raw) throw lost();
        return;
      } catch(error) {
        if(error.code==='LOCK_LOST' || absent(error)) throw Object.assign(lost(),{cause:error});
        if(attempt===2) throw Object.assign(new Error('reading the maintenance lock failed and its ownership is unknown; further writes stopped and the recovery directory is kept.'),{code:'LOCK_UNREADABLE',cause:error});
      }
    }
  }
  function release() {
    // Retain the gate on failure. A later acquisition in this process can retry
    // this exact owner closure; a live PID alone never permits reclamation.
    let failure;
    for(let attempt=0;attempt<3;attempt++) {
      try {
        if (compatibility) {
          check();
          io.fs.unlinkSync(legacy); compatibility=false;
        }
        if (held) {
          if(io.fs.readFileSync(path.join(gate,name),'utf8')!==raw) throw lost();
          io.fs.unlinkSync(path.join(gate,name)); held=false;
          try { io.fs.rmdirSync(gate); } catch(e) { if(!absent(e) && !['ENOTEMPTY','EEXIST'].includes(e.code)) throw e; }
        }
        pendingReleases.delete(base); return null;
      } catch(error) { failure=error; }
    }
    if(failure?.code === "LOCK_LOST") pendingReleases.delete(base);
    else pendingReleases.set(base,release);
    return {stage:'lock-release',code:failure?.code || 'LOCK_RELEASE_FAILED',cause:failure?.cause?.code};
  }
  try {
    for (let attempt=0; attempt<4; attempt++) {
      try {
        // Publish a NONEMPTY prepared directory atomically. Unlike renaming an
        // existing lock away, this never exposes an empty lock pathname.
        io.fs.renameSync(stage,gate);
        held=true;
        break;
      } catch (error) {
        let stat;
        try { stat=io.fs.lstatSync(gate); } catch (e) { if (transientIo(e)) { if (['EEXIST','ENOTEMPTY','EPERM','EACCES'].includes(error.code)) continue; throw error; } throw e; }
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw busy('the maintenance mutex directory has an unexpected type');
        let names;
        try { names=io.fs.readdirSync(gate); } catch(e) { if(transientIo(e)) continue; throw e; }
        if (names.length === 0) { try { io.fs.rmdirSync(gate); } catch (e) { if (!transientIo(e) && e.code !== 'ENOTEMPTY' && e.code !== 'EEXIST') throw e; } continue; }
        if (names.length !== 1 || !/^[a-f0-9]{32}\.json$/.test(names[0])) throw busy('the maintenance mutex directory has unknown contents');
        const file=path.join(gate,names[0]);
        try {
          const entry=io.fs.lstatSync(file);
          if(entry.nlink===2) {
            const peer=regular(io,legacy,2);
            if(peer.ino!==entry.ino || peer.dev!==entry.dev) throw busy('the lock hard link does not belong to the current maintenance record');
            regular(io,file,2);
          } else regular(io,file);
          const prior=ownerFrom(io.fs.readFileSync(file,'utf8'),NaN);
          if (!ownerDead(prior,io)) throw busy(`ownership of process ${prior.pid || 'unknown'} has not ended or could not be confirmed`);
          // Delete only the dead owner's UNIQUE filename. A racing acquirer
          // publishes another nonempty directory; rmdir then fails safely.
          io.fs.unlinkSync(file);
          try { io.fs.rmdirSync(gate); } catch (e) { if (!transientIo(e) && e.code !== 'ENOTEMPTY' && e.code !== 'EEXIST') throw e; }
        } catch (e) { if (!transientIo(e)) throw e; }
      }
    }
    if (!held) throw busy('another maintenance process is taking over');
    for (let attempt=0; attempt<2; attempt++) {
      try {
        publish();
      } catch(error) {
        if(error.code!=='EEXIST') throw error;
        try {
          const stat=regular(io,legacy);
          const previous=io.fs.readFileSync(legacy,'utf8');
          const prior=ownerFrom(previous,stat.mtimeMs);
          if(!ownerDead(prior,io)) throw busy(`old lock PID=${prior.pid || 'unknown'}, mtime=${stat.mtime.toISOString()}, alive or of unknown ownership`);
          if(io.fs.readFileSync(legacy,'utf8')!==previous) throw busy('the old lock changed during the check');
          const current=regular(io,legacy);
          if(current.ino!==stat.ino || current.dev!==stat.dev || current.mtimeMs!==stat.mtimeMs) throw busy('the old lock changed during the check');
          io.fs.unlinkSync(legacy);
        } catch(e) { if(!transientIo(e)) throw e; }
        continue;
      }
      check();
      return {check,release};
    }
    throw busy('the maintenance lock was not acquired');
  } catch (error) { release(); throw error; }
  finally {
    try { io.fs.unlinkSync(path.join(stage,name)); } catch {}
    try { io.fs.rmdirSync(stage); } catch {}
  }
}
