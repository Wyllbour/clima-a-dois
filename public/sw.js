// Only explicitly versioned public icons. No HTML, API, photos or invitation URLs.
const CACHE = 'clima-public-icons-v1';
const allowed = new Set(['/icon-192.png?v=1', '/icon-512.png?v=1', '/icon-180.png?v=1']);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => { for (const name of await caches.keys())
    if (name.startsWith('clima-public-icons-') && name !== CACHE)
        await caches.delete(name); await self.clients.claim(); })()));
self.addEventListener('fetch', event => {
    const r = event.request, u = new URL(r.url);
    if (r.method !== 'GET' || u.origin !== self.location.origin || r.headers.has('authorization') || !allowed.has(u.pathname + u.search))
        return;
    event.respondWith((async () => { const cache = await caches.open(CACHE), cached = await cache.match(r); if (cached)
        return cached; const response = await fetch(new Request(r, { credentials: 'omit' })); if (response.ok && response.type === 'basic' && !response.headers.has('set-cookie'))
        await cache.put(r, response.clone()); return response; })());
});
