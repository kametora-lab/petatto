'use strict';
const CACHE_NAME = 'petatto-shell-278237162bdd211e';
const ASSETS = ["./","style.css","core.js","holidays.js","app.js","pwa.js","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png"];
const root = new URL('./', self.location.href);
const indexUrl = root.href;
const assetUrls = new Set(ASSETS.map(path => new URL(path, root).href));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Validate every response before making a complete offline app available.
    // Authentication redirects must never replace the calendar in the cache.
    const responses = await Promise.all(ASSETS.map(async path => {
      const url = new URL(path, root).href;
      const response = await fetch(url, { credentials: 'same-origin', cache: 'reload', signal: AbortSignal.timeout(20000) });
      if (!response.ok || response.redirected || response.type === 'opaque') throw new Error('App asset unavailable');
      if (url === indexUrl && !(await response.clone().text()).includes('name="petatto-app"')) throw new Error('Not the calendar page');
      if (path.endsWith('.js') && !/javascript/.test(response.headers.get('content-type') || '')) throw new Error('Not an application script');
      return [url, response];
    }));
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
  })().catch(async error => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) client.postMessage({ type: 'OFFLINE_PREP_FAILED', reason: error.message });
    throw error;
  }));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('petatto-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== root.origin) return;
  const isCalendar = request.mode === 'navigate' && [root.pathname, new URL('index.html', root).pathname, new URL('install.html', root).pathname, new URL('install', root).pathname].includes(url.pathname);
  const assetKey = url.origin + url.pathname;
  if (!isCalendar && !assetUrls.has(assetKey)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(isCalendar ? indexUrl : assetKey);
    if (cached) return cached;
    // A missing cache is a real failure, not an empty calendar or fake data.
    try { return await fetch(request); }
    catch (error) {
      return new Response(isCalendar ? 'オフライン用データがありません。インターネットに接続してカレンダーを開き直してください。' : 'Offline asset unavailable', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
