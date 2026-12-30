// Read/write logic for the injection-layer config: only whitelisted fields are touched, and invalid input does not corrupt the existing config.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeInjectConfig, describeInjectConfig, findPluginEntry, writeInjectConfig } from '../lib/inject-config.js';

test('mergeInjectConfig: only whitelisted fields are written, other config is preserved as-is', () => {
  const current = {
    enabled: true,
    postPrompt: 'custom',
    autoRetry: false,
    excludePresets: ['a'],
  };
  const next = mergeInjectConfig(current, { excludeSessions: ['s1'], layers: { boost: false } });
  assert.equal(next.enabled, true, 'a field that was not submitted stays unchanged');
  assert.equal(next.postPrompt, 'custom');
  assert.equal(next.autoRetry, false);
  assert.deepEqual(next.excludePresets, ['a'], 'an unsubmitted value keeps the original');
  assert.deepEqual(next.excludeSessions, ['s1']);
  assert.deepEqual(next.layers, { boost: false });
});

test('mergeInjectConfig: hostile fields outside the whitelist are ignored', () => {
  const current = { enabled: true };
  const next = mergeInjectConfig(current, { enabled: false, postPrompt: 'hacked', evil: 1 });
  assert.equal(next.enabled, false);
  assert.equal(mergeInjectConfig(next, {enabled:'true'}).enabled, false);
  assert.equal(mergeInjectConfig(next, {enabled:true}).enabled, true);
  assert.deepEqual(describeInjectConfig(next).layersActive, {main:false,boost:false,protocol:false});
  assert.equal(next.postPrompt, undefined, 'postPrompt is not on the allowlist');
  assert.equal(next.evil, undefined);
});

test('mergeInjectConfig: lists are trimmed, deduplicated, and presets lowercased', () => {
  const next = mergeInjectConfig({}, {
    excludePresets: [' Minimal ', 'minimal', '', 'PT C', 123],
    excludeSessions: [' s1 ', 's1', ''],
  });
  assert.deepEqual(next.excludePresets, ['minimal', 'pt c']);
  assert.deepEqual(next.excludeSessions, ['s1']);
});

test('mergeInjectConfig: an invalid type does not overwrite the existing value', () => {
  const current = { excludePresets: ['keep'], excludeSessions: ['keep-s'] };
  const next = mergeInjectConfig(current, {
    excludePresets: 'not-array',
    excludeSessions: { oops: true },
    layers: 'not-object',
  });
  assert.deepEqual(next.excludePresets, ['keep']);
  assert.deepEqual(next.excludeSessions, ['keep-s']);
  assert.equal(next.layers, undefined);
});

test('mergeInjectConfig: layers are merged rather than replaced, and absent fields keep their value', () => {
  const current = { layers: { main: false, boost: true } };
  const next = mergeInjectConfig(current, { layers: { boost: false } });
  assert.deepEqual(next.layers, { main: false, boost: false }, 'main was not submitted, so it stays false');
});

test('mergeInjectConfig: invalid keys in layers are dropped', () => {
  const next = mergeInjectConfig({}, { layers: { main: false, bogus: false, __proto__: false } });
  assert.deepEqual(next.layers, { main: false });
});

test('mergeInjectConfig: the includeModels allowlist trims whitespace, deduplicates, can be cleared, and invalid types do not overwrite', () => {
  const current = { enabled: true, includeModels: ['old-*'] };
  const next = mergeInjectConfig(current, {
    includeModels: [
      ' deepseek-v4.1-flash* ',
      'deepseek-v4-pro*',
      'deepseek-v4.1-flash*',
      '',
    ],
  });
  assert.deepEqual(next.includeModels, ['deepseek-v4.1-flash*', 'deepseek-v4-pro*']);
  assert.deepEqual(mergeInjectConfig(next, { includeModels: [] }).includeModels, []);
  assert.deepEqual(
    mergeInjectConfig(next, { includeModels: 'not-array' }).includeModels,
    ['deepseek-v4.1-flash*', 'deepseek-v4-pro*'],
  );
  assert.deepEqual(
    mergeInjectConfig(next, { includeModels: [123] }).includeModels,
    ['deepseek-v4.1-flash*', 'deepseek-v4-pro*'],
  );
  assert.deepEqual(
    mergeInjectConfig(next, { enabled: false }).includeModels,
    ['deepseek-v4.1-flash*', 'deepseek-v4-pro*'],
    'saving other fields does not drop the allowlist',
  );
});

test('describeInjectConfig: presents includeModels and includes it in the revision', () => {
  const described = describeInjectConfig({ enabled: true, includeModels: ['deepseek-v4.1-flash*'] });
  assert.deepEqual(described.includeModels, ['deepseek-v4.1-flash*']);
  assert.deepEqual(describeInjectConfig(undefined).includeModels, []);
  const revA = describeInjectConfig({ enabled: true, includeModels: ['deepseek-v4.1-flash*'] }).revision;
  const revB = describeInjectConfig({ enabled: true, includeModels: ['deepseek-v4-pro*'] }).revision;
  assert.notEqual(revA, revB, 'changing the allowlist invalidates the old revision');
});

test('writeInjectConfig: the allowlist is saved through configEditor and a stale revision is rejected', async () => {
  const entry = { options: { name: 'dsh-purge-community' } };
  let stored = { enabled: true, includeModels: [] };
  const editor = {
    entries: () => [entry],
    async edit(_entry, change) {
      stored = change(stored);
    },
  };
  const ctx = {
    fiber: { entry },
    get: (name) =>
      name === 'loader' ? { entries: () => [entry] } : name === 'configEditor' ? editor : undefined,
  };
  const saved = await writeInjectConfig(ctx, {
    includeModels: ['deepseek-v4.1-flash*', 'deepseek-v4-pro*'],
  });
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.config.includeModels, ['deepseek-v4.1-flash*', 'deepseek-v4-pro*']);
  assert.deepEqual(stored.includeModels, ['deepseek-v4.1-flash*', 'deepseek-v4-pro*']);
  const stale = await writeInjectConfig(ctx, {
    includeModels: [],
    expectedRevision: 'stale-revision',
  }).catch((error) => error);
  assert.equal(stale.code, 'PURGE_SETTINGS_CONFLICT');
  assert.deepEqual(stored.includeModels, ['deepseek-v4.1-flash*', 'deepseek-v4-pro*']);
});

test('mergeInjectConfig: an empty or invalid cur yields a clean object', () => {
  assert.deepEqual(mergeInjectConfig(null, { excludeSessions: ['a'] }), { excludeSessions: ['a'] });
  assert.deepEqual(mergeInjectConfig('bad', {}), {});
  assert.deepEqual(mergeInjectConfig({}, null), {});
});

test('describeInjectConfig: without layers, layers is null and all three layers follow enabled', () => {
  const d = describeInjectConfig({ enabled: true, excludePresets: ['X'] });
  assert.equal(d.enabled, true);
  assert.equal(d.layers, null);
  assert.deepEqual(d.excludePresets, ['x']);
  assert.deepEqual(d.layersActive, { main: true, boost: true, protocol: true });
});

test('describeInjectConfig: per-layer state after layering', () => {
  const d = describeInjectConfig({ enabled: true, layers: { boost: false } });
  assert.deepEqual(d.layers, { main: true, boost: false, protocol: true });
  assert.deepEqual(d.layersActive, { main: true, boost: false, protocol: true });
});

test('describeInjectConfig: the default presentation of an empty config', () => {
  const d = describeInjectConfig(undefined);
  assert.equal(d.enabled, true, 'enabled defaults to true, matching the old behaviour');
  assert.deepEqual(d.excludePresets, []);
  assert.deepEqual(d.excludeSessions, []);
  assert.equal(d.layers, null);
  assert.equal(d.preset, '');
});

test('findPluginEntry: returns undefined safely when there is no loader', () => {
  assert.equal(findPluginEntry(undefined), undefined);
  assert.equal(findPluginEntry({}), undefined);
  assert.equal(findPluginEntry({ get: () => undefined }), undefined);
  assert.equal(findPluginEntry({ get: () => ({ entries: () => [] }) }), undefined);
});

test('findPluginEntry: matches by package name and skips disabled entries', () => {
  const live = { options: { name: 'dsh-purge-community' }, disabled: false };
  const dead = { options: { name: 'dsh-purge-community' }, disabled: true };
  const other = { options: { name: 'some-other-plugin' }, disabled: false };

  const ctxDeadFirst = { get: () => ({ entries: () => [dead, other, live] }) };
  assert.equal(findPluginEntry(ctxDeadFirst), live, 'skip the disabled entry');

  const ctxNone = { get: () => ({ entries: () => [dead, other] }) };
  assert.equal(findPluginEntry(ctxNone), undefined);
});

test('writes only the owner entry; ambiguous, stale and unaddressable entries never write', async () => {
  const old = { options: { name: 'dsh-purge' } };
  const own = { options: { name: 'dsh-purge-community' } };
  for (const entries of [[old, own], [own, old]]) {
    const edits = [];
    const editor = {
      entries: () => entries,
      async edit(entry, change) {
        edits.push([entry, change({}, { unrelated: 'inherited-only' })]);
      },
    };
    const ctx = { fiber: { entry: own }, get: k => k === 'loader' ? { entries: () => entries } : editor };
    const patch = { excludeSessions: ['example'] };
    assert.equal((await writeInjectConfig(ctx, patch)).ok, true);
    assert.deepEqual(edits, [[own, patch]]);
    ctx.fiber.entry = old;
    assert.equal((await writeInjectConfig(ctx, patch)).ok, true);
    assert.equal(edits[1][0], old);
    for (const owner of [null, { options: own.options }]) {
      ctx.fiber.entry = owner;
      assert.equal((await writeInjectConfig(ctx, patch)).ok, false);
    }
    ctx.fiber.entry = own;
    editor.entries = () => [];
    assert.equal((await writeInjectConfig(ctx, patch)).ok, false);
    assert.equal(edits.length, 2);
  }
});

// Chinese on purpose: the zh-CN preset name table and localized preset-name fixtures exercise ID preservation across renames.
test('DSH registry metadata only, preserving IDs across display name changes and new presets',async()=>{
  const {listPresets,scopeRevision,scopePatch}=await import('../lib/preset-scope.mjs');
  let data=[{id:'A',name:{'zh-CN':'本地'},description:'secret',isDefault:true},{id:'B',name:'本地',broken:{message:'invalid'}}];
  const ctx={get:name=>name==='agentPresets'?{remoteExportList:()=>({presets:data})}:undefined};
  const rows=await listPresets(ctx);
  assert.deepEqual(rows[0],{id:'A',name:'本地',isDefault:true,broken:''});
  assert.equal(rows[1].broken,'invalid');
  const entry={options:{name:'dsh-purge-community'}};
  const current={enabled:false,excludePresets:['old'],postPrompt:'preserved',layers:{boost:false}};
  let live=current;
  const editor={loader:{entries:()=>[entry]},configEditor:{edit:(_,update)=>{live=update(live)}}};
  const body={base:scopeRevision(current),presetMode:'allowlist',includePresets:['A'],enabled:true,postPrompt:'ignore'};
  const result=await writeInjectConfig(editor,body,rows);
  assert.equal(result.ok,true);
  assert.deepEqual(live,{...current,presetMode:'allowlist',includePresets:['A']});
  await assert.rejects(writeInjectConfig(editor,{...body,presetMode:'all'},rows),/Another page changed the preset scope/);
  data=[{id:'A',name:'改名'},{id:'C',name:'本地'}];
  assert.equal((await listPresets(ctx))[0].name,'改名');
  assert.deepEqual(describeInjectConfig(live).includePresets,['A']);
  for(const includePresets of [['B'],['unknown'],['A','A'],[''],null])
    assert.throws(()=>scopePatch(live,{...body,base:scopeRevision(live),includePresets},rows));
  const empty=scopePatch(live,{...body,base:scopeRevision(live),includePresets:[]},[]);
  assert.deepEqual(empty,{presetMode:'allowlist',includePresets:[]});
  assert.deepEqual(await listPresets({agentPresets:{list:()=>[],defaultId:'A'}}),[]);
  const remote={presets:[{id:'ptc',isDefault:true},{id:'chat'}],legacyIds:['standard','cordis'],legacyEnabled:false,
    unavailable:{standard:{id:'standard'},minimal:{id:'minimal'},cordis:{id:'standard'}}};
  const modern={agentPresets:{remoteExportList:()=>remote}};
  const roster=await listPresets(modern);
  assert.deepEqual(roster.map(r=>[r.id,r.mode,r.hidden===true,r.isDefault]),[
    ['ptc','agent',false,true],['chat','chat',false,false],['standard','legacy',true,false],
    ['minimal','minimal',true,false],['cordis','creator',true,false],
  ]);
  const picked={...body,base:scopeRevision(live),includePresets:['cordis','minimal']};
  assert.deepEqual(scopePatch(live,picked,roster).includePresets,picked.includePresets);
  remote.presets.push({...remote.unavailable.standard,isDefault:false});
  delete remote.unavailable.standard;
  remote.legacyEnabled=true;
  assert.equal((await listPresets(modern)).find(r=>r.id==='standard').hidden,undefined);
  delete remote.unavailable.cordis;
  remote.presets.push({id:'cordis',name:'自定义'},{id:'other',name:'智能体模式'});
  const custom=await listPresets(modern);
  assert.equal(custom.find(r=>r.id==='cordis').name,'自定义');
  assert.equal(custom.find(r=>r.id==='cordis').mode,undefined);
  assert.equal(custom.find(r=>r.id==='other').mode,undefined);
  assert.deepEqual(await listPresets(ctx),[{id:'A',name:'改名',isDefault:false,broken:''},{id:'C',name:'本地',isDefault:false,broken:''}]);
  for(const unavailable of [[],{bad:{id:'ptc'}},{chat:{id:'chat'}},{old:null}])
    await assert.rejects(listPresets({agentPresets:{remoteExportList:()=>({...remote,unavailable})}}));
  for(const bad of [null,{},[{}],[{id:'A'},{id:'A'}]]) {
    data=bad;
    await assert.rejects(listPresets(ctx));
  }
  await assert.rejects(listPresets({}),/preset service is not ready yet/);
});
