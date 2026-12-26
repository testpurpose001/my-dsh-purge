// Reading and writing the injection-layer configuration (through the official configEditor service).
//
// Why the profile file is not written directly:
//   configEditor is the proper entry the host provides and handles all three of validation, persistence and Loader coordination.
//   Bypassing it and editing the JSON would desync the Loader from the real configuration and lose validation.
//
// Reload safety: the host contract of systemPrompt.section(section) is to return () => void (a disposer),
// and addPromptSection in index.js already registers those disposers with ctx.effect,
// so on an entry reload the old sections are properly disposed and never registered twice.
import { createHash } from 'node:crypto';
import { presetScope, scopePatch } from './preset-scope.mjs';
import { excludedSessionIds, modelPatterns } from './preset-injection.js?scope=2';

/** Only these fields may be written; everything else is ignored, so the UI cannot accidentally overwrite the user's hand-written configuration. */
const EDITABLE_LAYER_FIELDS = ['main', 'boost', 'protocol'];

function cleanList(value, { lower = false } = {}) {
  if (!Array.isArray(value)) return null;
  const out = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    let s = item.trim();
    if (!s) continue;
    if (lower) s = s.toLowerCase();
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

function cleanLayers(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const out = {};
  for (const key of EDITABLE_LAYER_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      out[key] = value[key] !== false;
    }
  }
  return out;
}

/**
 * Merge the patch submitted by the UI into the current config, touching only whitelisted fields.
 * Return a new config; any invalid input keeps the old value as-is and never throws.
 */
export function mergeInjectConfig(current, patch) {
  const next = { ...(current && typeof current === 'object' ? current : {}) };
  if (!patch || typeof patch !== 'object') return next;

  if (Object.hasOwn(patch, 'enabled') && typeof patch.enabled === 'boolean') next.enabled = patch.enabled;
  const presets = cleanList(patch.excludePresets, { lower: true });
  if (presets) next.excludePresets = presets;

  const sessions = cleanList(patch.excludeSessions);
  if (sessions) next.excludeSessions = sessions;
  // includeModels is an allowlist; patterns are case-insensitive and support
  // `*` wildcards (see preset-injection.js). Exclusions remain exact IDs.
  if (Object.hasOwn(patch, 'includeModels')) {
    const patterns = modelPatterns(patch.includeModels);
    if (patterns !== null) next.includeModels = patterns;
  }
  for (const field of ['excludeProviders', 'excludeModels']) {
    const ids = cleanList(patch[field]);
    if (ids && patch[field].every(id => typeof id === 'string')) next[field] = ids;
  }

  const layers = cleanLayers(patch.layers);
  if (layers) next.layers = { ...(next.layers && typeof next.layers === 'object' ? next.layers : {}), ...layers };

  return next;
}

/** The current injection config returned by GET (normalized, irrelevant fields removed). */
export function describeInjectConfig(config, { preset } = {}) {
  const layers = config?.layers && typeof config.layers === 'object' ? config.layers : null;
  const form = {
    enabled: config?.enabled !== false,
    ...presetScope(config),
    excludeSessions: excludedSessionIds(config),
    excludeProviders: cleanList(config?.excludeProviders) || [],
    excludeModels: cleanList(config?.excludeModels) || [],
    includeModels: modelPatterns(config?.includeModels),
    // null means "no layered configuration", in which case all three layers follow enabled
    layers: layers
      ? {
          main: layers.main !== false,
          boost: layers.boost !== false,
          protocol: layers.protocol !== false,
        }
      : null,
    preset: typeof preset === 'string' ? preset : '',
    // the verdict actually used by the current session
    layersActive: {
      main: config?.enabled !== false && (!layers || layers.main !== false),
      boost: config?.enabled !== false && (!layers || layers.boost !== false),
      protocol: config?.enabled !== false && (!layers || layers.protocol !== false),
    },
  };
  // Optimistic concurrency for this form only. Never hash or expose private
  // profile fields, and never persist a UI revision into Cordis overrides.
  const revision = createHash('sha256').update(JSON.stringify([
    form.enabled, form.layers, form.excludeSessions, form.excludeProviders, form.excludeModels, form.includeModels,
  ])).digest('hex');
  return { ...form, revision };
}

/**
 * Locate this plugin's entry in the Loader.
 * Only the same root Include is searched (the same policy as profileOwnsPreset):
 * no crossing between profiles and no guessing from the display name.
 */
export function findPluginEntry(ctx, packageName = 'dsh-purge-community', addressable) {
  const loader = typeof ctx?.get === 'function' ? ctx.get('loader') : ctx?.loader;
  // New hosts expose the active profile via ConfigEditor. A loader may
  // enumerate other profiles, and need not be exposed by a future host.
  const entries = typeof loader?.entries === 'function' ? loader.entries() : addressable;
  if (!entries) return undefined;
  const names = new Set([packageName, 'dsh-purge']);
  const candidates = [...entries].filter(entry =>
    names.has(entry?.options?.name) && !entry.disabled);
  // Modern Cordis binds the route context to the exact loader entry.
  const owner = ctx?.fiber?.entry;
  if (owner) return candidates.includes(owner) ? owner : undefined;
  // A legacy host without an owner can only identify a unique active entry.
  return candidates.length === 1 ? candidates[0] : undefined;
}

/**
 * Write the configuration through the official API.
 * When configEditor or the entry is unavailable it returns { ok:false, error } and the caller decides how to present it;
 * it never falls back to hand-writing the file.
 */
export async function writeInjectConfig(ctx, patch, roster) {
  if (!roster && Object.hasOwn(patch || {}, 'includeModels') && modelPatterns(patch.includeModels) === null) {
    return { ok: false, error: 'invalid model allowlist format; the existing setting was not changed. Enter a list of model IDs or clear it explicitly.' };
  }
  const editor = typeof ctx?.get === 'function' ? ctx.get('configEditor') : ctx?.configEditor;
  const edit = typeof editor?.edit === 'function' ? editor.edit : editor?.editRow;
  if (typeof edit !== 'function') {
    return { ok: false, error: 'host configEditor service unavailable' };
  }
  const addressable = typeof editor.entries === 'function' ? new Set(editor.entries()) : undefined;
  const entry = findPluginEntry(ctx, undefined, addressable);
  if (!entry) {
    return { ok: false, error: 'the current plugin configuration could not be located uniquely, so nothing was saved' };
  }
  if (addressable && !addressable.has(entry)) {
    return { ok: false, error: 'loader entry is not addressable by configEditor' };
  }
  let result = null;
  await edit.call(editor, entry, (current) => {
    if (!roster && patch?.expectedRevision !== undefined &&
        patch.expectedRevision !== describeInjectConfig(current).revision) {
      throw Object.assign(Error('the configuration was changed from another entry point; reload it before saving again'), {code: 'PURGE_SETTINGS_CONFLICT'});
    }
    result = roster
      ? { ...current, ...scopePatch(current, patch, roster) }
      : mergeInjectConfig(current, patch);
    return result;
  });
  if (!result) return { ok: false, error: 'configEditor did not apply the edit' };
  return { ok: true, config: describeInjectConfig(result) };
}
