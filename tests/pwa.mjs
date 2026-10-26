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
for (const path of ['/', '/notificacoes', '/api/notifications', '/api/chat', '/api/entries', '/api/social?action=feed', '/api/community?action=stories', '/?convite=CLIMA-12345678', '/icon-192.png?convite=secret', '/app.js?v=1']) {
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

// A requested device test must show a system notification even while the app is visible.
const pushEvents={},shown=[],forwarded=[];let visible=true,systemTest=true,allowedDelivery=true;
const pushScope={location:{origin:'https://app.test'},navigator:{},addEventListener:(name,fn)=>pushEvents[name]=fn,clients:{matchAll:async()=>visible?[{visibilityState:'visible',focused:true,postMessage:n=>forwarded.push(n)}]:[]},registration:{showNotification:async(title,options)=>shown.push({title,options})}};
runInNewContext(readFileSync('public/sw.js','utf8'),{self:pushScope,caches,URL,Request,fetch:async()=>new Response(JSON.stringify({title:'Clima a Dois',body:'Teste solicitado.',systemTest,deliveryId:'synthetic-delivery',eventId:'synthetic-event',tag:'synthetic-tag'}),{status:allowedDelivery?200:404})});
async function receive(){let pending;pushEvents.push({data:{json:()=>({deliveryId:'synthetic-delivery'})},waitUntil:p=>pending=p});await pending;}
await receive();assert.equal(shown.length,1);assert.equal(forwarded.length,0,'System test is not replaced with an in-app toast');
systemTest=false;await receive();assert.equal(shown.length,1);assert.equal(forwarded.length,1);
visible=false;await receive();assert.equal(shown.length,2,'Background delivery uses system notification');
allowedDelivery=false;await receive();assert.equal(shown.length,2,'Revoked or unauthorized deliveries are not displayed');
console.log('PASS: system-test notification appears with app visible; normal foreground, background and revoked delivery paths remain separate.');
