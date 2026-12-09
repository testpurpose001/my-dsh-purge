/** At official desktop startup Fiber._reload is still mounting desktop-office, so settle must not unpack or kill processes. */

export const DESKTOP_SETTLE_DELAY_MS = 4000;

export function isInactiveContextError(error) {
  if (!error) return false;
  if (error.code === "INACTIVE_EFFECT") return true;
  return /inactive context/i.test(String(error.message || error));
}

export function watchContextLife(ctx) {
  const life = { alive: true };
  if (!ctx || typeof ctx.effect !== "function") return life;
  try {
    ctx.effect(() => () => {
      life.alive = false;
    });
  } catch (error) {
    if (isInactiveContextError(error)) {
      life.alive = false;
      return life;
    }
    throw error;
  }
  return life;
}

export function settleDelayMs(surface) {
  return surface === "desktop" ? DESKTOP_SETTLE_DELAY_MS : 0;
}

/** Desktop boot self-heal must not requestRestart / taskkill, otherwise Cordis reports INACTIVE_EFFECT. */
export function settleMayRestart({ surface, sealed = false } = {}) {
  if (surface === "desktop") return false;
  if (sealed) return false;
  return true;
}

/** An in-place extract/swap on a sealed asar races the official Host's Fiber._reload for the lock. */
export function settleMayReapply({ surface, sealed = false } = {}) {
  if (surface === "desktop" && sealed) return false;
  return true;
}

/**
 * Whether to restart after an Apply click. Web and desktop share one rule:
 * if the prompt was written, or patches were written this time, restart. Code patches that do not match the current version do not cancel the restart.
 * A sealed package adds only the package swap and needs no separate rule set.
 * The cooldown is not placed here — otherwise, when the first restart failed to swap the asar, the second apply would be taken as a cancellation.
 */
export function applyShouldRestart({
  complete = false,
  sealed = false,
  appliedCount = 0,
  promptReady = false,
} = {}) {
  // Sealed desktop: after an Apply click the process must quit completely before the asar can be swapped / resources/app loaded, regardless of whether the patches are marked applied.
  if (sealed) return true;
  if (complete || promptReady) return true;
  return Number(appliedCount) > 0;
}
