import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const events = {}, requests = [], stored = [], deleted = [];
const scope = { location: { origin: 'https://app.test' }, addEventListener: (name, fn) => events[name] = fn, skipWaiting: async () => { }, clients: { claim: async () => { } } };
const caches = { keys: async () => ['clima-public-icons-old', 'unrelated-cache'], delete: async (name) => deleted.push(name), open: async () => ({ match: async () => null, put: async (req) => stored.push(req.url) }) };
runInNewContext(readFileSync('public/sw.js', 'utf8'), { self: scope, caches, URL, Request, fetch: async (req) => { requests.push(req); return { ok: true, type: 'basic', headers: new Headers(), clone() { return this; } }; } });
let activation;
events.activate({ waitUntil: p => activation = p });
await activation;
assert.deepEqual(deleted, ['clima-public-icons-old']);
for (const path of ['/', '/api/chat', '/api/entries', '/api/social?action=feed', '/api/community?action=stories', '/?convite=CLIMA-12345678', '/icon-192.png?convite=secret', '/app.js?v=1']) {
    let intercepted = false;
    events.fetch({ request: new Request('https://app.test' + path), respondWith() { intercepted = true; } });
    assert.equal(intercepted, false, path);
}
let pending;
events.fetch({ request: new Request('https://app.test/icon-192.png?v=1'), respondWith: p => pending = p });
await pending;
assert.equal(stored.length, 1);
assert.equal(requests[0].credentials, 'omit');
let intercepted = false;
events.fetch({ request: new Request('https://app.test/icon-192.png?v=1', { headers: { Authorization: 'Bearer test' } }), respondWith() { intercepted = true; } });
assert.equal(intercepted, false);
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
assert.equal(manifest.name, 'Clima a Dois');
for (const icon of manifest.icons) {
    const bytes = readFileSync('public' + icon.src.split('?')[0]);
    assert.equal(bytes.readUInt32BE(0), 0x89504e47);
    const size = Number(icon.sizes.split('x')[0]);
    assert.equal(bytes.readUInt32BE(16), size);
    assert.equal(bytes.readUInt32BE(20), size);
}
assert(readFileSync('public/index.html', 'utf8').includes('/pwa.js'));
assert(!readFileSync('public/pwa.js', 'utf8').includes('Notification.requestPermission'));
console.log('PASS: PWA manifest and PNG dimensions, cache limited to versioned public icons, credentials omitted, private APIs/HTML/invitation URLs never intercepted.');
