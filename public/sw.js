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

// Push carries only an opaque delivery ID. Account and authorization are checked again here.
let pendingOpen=null;
async function authorizeDelivery(deliveryId){
 if(typeof deliveryId!=='string'||deliveryId.length>100)return null;
 const send=()=>fetch('/api/push',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'authorize-event',deliveryId})});
 let r=await send();if(r.status===401){const renew=()=>fetch('/api/auth',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'refresh'})});const refresh=self.navigator.locks?await self.navigator.locks.request('clima-session-refresh',async()=>{const current=await send();if(current.ok)return current;if(current.status!==401)return current;return renew();}):await renew();if(refresh.ok)r=await send();}
 return r.ok?r.json():null;
}
self.addEventListener('push',event=>event.waitUntil((async()=>{
 try{const input=event.data?.json(),n=await authorizeDelivery(input?.deliveryId);if(!n)return;
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true}),visible=clients.filter(c=>c.visibilityState==='visible'&&c.focused);
 if(visible.length&&!n.systemTest){visible[0].postMessage({type:'clima-push',...n});return;}
 await self.registration.showNotification(n.title,{body:n.body,icon:'/icon-192.png?v=1',badge:'/icon-192.png?v=1',tag:n.tag,data:{deliveryId:n.deliveryId},renotify:false});
 }catch{/* No private fallback content or credentials are persisted. */}
})()));
self.addEventListener('notificationclick',event=>{
 event.notification.close();event.waitUntil((async()=>{
 const id=event.notification.data?.deliveryId;if(!id)return;pendingOpen=id;
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});const client=clients.find(c=>new URL(c.url).origin===self.location.origin);
 if(client){await client.focus();client.postMessage({type:'clima-push-open',deliveryId:id});}else await self.clients.openWindow('/');
 })());
});
self.addEventListener('message',event=>{
 if(event.data?.type==='clima-ready'&&pendingOpen){event.source?.postMessage({type:'clima-push-open',deliveryId:pendingOpen});pendingOpen=null;}
 if(event.data?.type==='clima-logout'){pendingOpen=null;event.waitUntil(self.registration.getNotifications().then(items=>Promise.all(items.map(n=>n.close()))));}
});
self.addEventListener('pushsubscriptionchange',event=>event.waitUntil((async()=>{
 // Renew only from the explicit activation control; never ask permission in the background.
 for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))client.postMessage({type:'clima-subscription-expired'});
})()));
