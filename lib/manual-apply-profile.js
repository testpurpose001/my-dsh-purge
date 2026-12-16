import { desktopResourcesForHost, resolveProfile } from "./instance.js";
import { detectSurface } from "./surface.js";

// A bundled CLI may run a Web session in an Electron process. Resolve the
// same profile as Maintenance before desktop cleanup, extraction or backup.
export function manualApplyProfileError(state, options = {}) {
  const caller = detectSurface(options);
  const desktop = state.surface === "desktop" || desktopResourcesForHost(state.ai_base);
  if (!desktop && caller !== "desktop") return "";
  if (state.surface === "web" && caller === "desktop")
    return "The desktop process and the Web target disagree; apply stopped. Check the host entry point.";
  if (caller !== "desktop")
    return "This process is not the desktop host, so writing to the desktop installation was blocked. Work inside the matching desktop instance.";
  let profile;
  try {
    profile = resolveProfile(state.dsh_home, options);
  } catch (error) {
    return "The desktop application target was not confirmed, so the desktop installation was not written. " + error.message;
  }
  if (/^(web|tui|headless)$/i.test(profile.name))
  return "The current profile is " + profile.name + ", so writing to the desktop installation was blocked. Check the launch entry point and DSH_PROFILE.";
  return "";
}
