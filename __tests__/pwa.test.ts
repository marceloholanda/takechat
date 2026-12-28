import { existsSync, readFileSync } from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";

const publicFile = (url: string) => path.join(__dirname, "../public", url);

/** Loads the module as a page on that device would. */
async function onDevice(device: { userAgent: string; maxTouchPoints?: number; installed?: boolean }) {
  vi.resetModules();
  const events: Record<string, (event: unknown) => void> = {};
  vi.stubGlobal("window", {
    addEventListener: (name: string, run: (event: unknown) => void) => (events[name] = run),
    matchMedia: () => ({ matches: device.installed ?? false }),
  });
  vi.stubGlobal("navigator", { maxTouchPoints: 0, ...device });
  return { events, pwa: await import("@/lib/pwa") };
}

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/143.0";

afterEach(() => vi.unstubAllGlobals());

describe("installing the app", () => {
  it("explains the steps on an iPhone and on an iPad", async () => {
    expect((await onDevice({ userAgent: IPHONE })).pwa.installOption()).toBe("ios");
    expect((await onDevice({ userAgent: MAC, maxTouchPoints: 5 })).pwa.installOption()).toBe("ios");
    expect((await onDevice({ userAgent: MAC })).pwa.installOption()).toBeNull();
  });

  it("offers nothing inside the installed app", async () => {
    const { pwa } = await onDevice({ userAgent: IPHONE, installed: true });
    expect(pwa.installOption()).toBeNull();
  });

  it("uses the browser's own dialog once", async () => {
    const { pwa, events } = await onDevice({ userAgent: ANDROID });
    expect(pwa.installOption()).toBeNull();
    const changed = vi.fn();
    pwa.subscribeToInstall(changed);
    const prompt = vi.fn(async () => {});
    events.beforeinstallprompt({ preventDefault: vi.fn(), prompt });
    expect(changed).toHaveBeenCalledOnce();
    expect(pwa.installOption()).toBe("prompt");
    await pwa.promptInstall();
    await pwa.promptInstall();
    expect(prompt).toHaveBeenCalledOnce();
    expect(pwa.installOption()).toBeNull();
  });

  it("has a launch image with the exact size of each iPhone", async () => {
    const { STARTUP_IMAGES } = await import("@/lib/pwa");
    for (const { url } of STARTUP_IMAGES) {
      expect(existsSync(publicFile(url)), url).toBe(true);
      const png = readFileSync(publicFile(url));
      expect(url).toBe(`/splash/${png.readUInt32BE(16)}x${png.readUInt32BE(20)}.png`);
    }
  });
});
