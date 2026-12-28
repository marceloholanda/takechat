/*
 * TakeChat service worker.
 *
 * Opens the app without a connection with a page of its own and keeps the site's
 * scripts, styles and fonts on the device. Pages and account data are never
 * stored: they always come from the network.
 */

// Change it together with offline.html: phones keep the stored copy until then.
const VERSION = "v1";
const SHELL = `takechat-shell-${VERSION}`;
const ASSETS = `takechat-assets-${VERSION}`;
const OFFLINE_PAGE = "/offline.html";
const FONT = "/fonts/jetbrains-mono-latin-wght-normal.woff2";
// Each deploy brings new file names, so the oldest ones have to leave.
const MAX_ASSETS = 160;

async function storeShell() {
  const cache = await caches.open(SHELL);
  await Promise.all(
    [OFFLINE_PAGE, FONT].map(async (path) => {
      const response = await fetch(path, { cache: "reload" });
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      // Rebuilt because a page that came through a redirect cannot answer a
      // navigation, and the host may drop the ".html" with one.
      await cache.put(
        path,
        new Response(await response.blob(), {
          headers: { "Content-Type": response.headers.get("Content-Type") ?? "" },
        })
      );
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(storeShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("takechat-") && name !== SHELL && name !== ASSETS) {
          await caches.delete(name);
        }
      }
      // Lets the page request start before this worker is awake.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })()
  );
});

async function openPage(event) {
  try {
    return (await event.preloadResponse) ?? (await fetch(event.request));
  } catch (error) {
    const page = await caches.match(OFFLINE_PAGE);
    if (page) return page;
    throw error;
  }
}

async function openAsset(event) {
  const cached = await caches.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(
      (async () => {
        const cache = await caches.open(ASSETS);
        await cache.put(event.request, copy);
        const keys = await cache.keys();
        await Promise.all(
          keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key))
        );
        // A full or blocked storage must not break the page.
      })().catch(() => {})
    );
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(openPage(event));
  // These names change with their content, so a stored copy is never old.
  else if (url.pathname.startsWith("/_next/static/") || url.pathname === FONT) {
    event.respondWith(openAsset(event));
  }
});
