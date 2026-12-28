/**
 * Installing TakeChat on the home screen
 *
 * Chrome hands the page an event that opens its install dialog. Safari has no
 * such thing, so on an iPhone the app can only explain where the option is.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export type InstallOption = "prompt" | "ios" | null;

let promptEvent: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setPrompt(event: InstallPromptEvent | null) {
  promptEvent = event;
  listeners.forEach((listener) => listener());
}

// Listening starts with the module: Chrome fires the event only once, and that
// can happen before any component asks for it.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setPrompt(event as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => setPrompt(null));
}

export function subscribeToInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** How this device can install the app, or null when it cannot or already did. */
export function installOption(): InstallOption {
  const installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  if (installed) return null;
  if (promptEvent) return "prompt";
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // An iPad introduces itself as a Mac, but no Mac has a touch screen.
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return ios ? "ios" : null;
}

export async function promptInstall() {
  const event = promptEvent;
  // The browser accepts each event only once.
  setPrompt(null);
  await event?.prompt();
}

/** iPhone screens in points, with their pixel ratio, for the launch images. */
const IPHONES = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
] as const;

/** iOS shows a launch image only when it matches the screen exactly. */
export const STARTUP_IMAGES = IPHONES.map(([width, height, ratio]) => ({
  url: `/splash/${width * ratio}x${height * ratio}.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));
