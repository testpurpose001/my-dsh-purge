// [dsh-purge] Patch aggregator entry; exports match the original core.js text verbatim.
import { PATCHES } from './prompt.mjs';
import { CODE_PATCHES } from './code.mjs';
import { ENGINE_PATCHES } from './engine.mjs';
import { NEW_TOOL_PATCHES } from './new-tools.mjs';
import { OPT_IN_PATCHES } from './opt-in.mjs';
import { STABILITY_PATCHES } from './stability.mjs';

export const ALL_PATCHES = [...PATCHES, ...CODE_PATCHES, ...ENGINE_PATCHES, ...NEW_TOOL_PATCHES, ...OPT_IN_PATCHES, ...STABILITY_PATCHES];

/** Upgrade chain of one purge. Apply still writes every entry in ALL_PATCHES; only the purge page / counters merge it into a single row. */
export const PATCH_DISPLAY_GROUPS = {
  disclaimer: [1, 2, 3],
  approval_sentence: [5, 11, 12],
  desktop_update: [45, 46],
  // #84 was folded into #83 by upstream 1.8.11, so only the surviving id stays here.
  desktop_close: [83],
  // #85/#86 were superseded by #90 (RESTORE_NATIVE_STEERING) and removed from ALL_PATCHES,
  // so keeping the group here would only leave dead ids that can never match; it was removed.
  hang: [87, 88],
  hooks_deny: [30, 31],
  hooks_steer: [64, 65],
};
