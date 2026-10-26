import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {moduleUrl} from './module-loader.mjs';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
const {handleApp}=await import(moduleUrl('couple-service'));
const {prepareReferral,bindReferral,emailHash}=await import(moduleUrl('social-service'));
const {dispatchPush,quietNow,pushDefaults,validateSubscription}=await import(moduleUrl('push-service'));
const {digest}=await import(moduleUrl('app-sessions'));
const enc=b=>Buffer.from(b).toString('base64url');
const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),vapidJwk=await crypto.subtle.exportKey('jwk',vapid.privateKey);
const env={DB,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'public-test',VAPID_SUBJECT:'https://app.test',VAPID_PUBLIC_KEY:enc(await crypto.subtle.exportKey('raw',vapid.publicKey)),VAPID_PRIVATE_KEY:vapidJwk.d,PUSH_ENCRYPTION_KEY:enc(crypto.getRandomValues(new Uint8Array(32)))};
const users={},tokens=new Map(),refreshes=new Map(),pushes=[];let sequence=0,pushStatus=201,providerDown=false;
function session(id){const sid=crypto.randomUUID(),access='eyJ0eXAiOiJKV1QifQ.'+enc(JSON.stringify({session_id:sid,sub:id}))+'.signature',refresh=crypto.randomUUID();tokens.set(access,id);refreshes.set(refresh,access);return {access_token:access,refresh_token:refresh,expires_in:3600};}
globalThis.fetch=async(url,init={})=>{
 if(String(url).startsWith('https://fcm.googleapis.com/')){pushes.push({url,init});return new Response('',{status:pushStatus});}
 if(providerDown)return new Response('{}',{status:503});
 if(String(url).includes('grant_type=password')){const b=JSON.parse(init.body),id=b.email.split('@')[0];return new Response(JSON.stringify(session(id)));}
 if(String(url).includes('grant_type=refresh_token')){const b=JSON.parse(init.body),access=refreshes.get(b.refresh_token);return new Response(JSON.stringify(access?{access_token:access,refresh_token:b.refresh_token,expires_in:3600}:{}),{status:access?200:400});}
 if(String(url).endsWith('/user')){const id=tokens.get(init.headers.Authorization?.slice(7));return new Response(JSON.stringify(users[id]||{}),{status:users[id]?200:401});}
 return new Response('{}');
};
for(const id of ['a','b','c','d','e','f','g','h']){users[id]={id,email:id+'@example.test',email_confirmed_at:'now',user_metadata:{name:id.toUpperCase()}};tokens.set(id,id);if(['a','b','c'].includes(id))db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,id.toUpperCase());}
const legacy=id=>'__Host-clima-access='+id;
async function call(route,who,body,cookie){const r=await handleApp(new Request('https://app.test/api/'+route,{method:body?'POST':'GET',headers:{Origin:'https://app.test','Content-Type':'application/json','cf-connecting-ip':'test-'+sequence++,Cookie:cookie??(who?legacy(who):'')},body:body?JSON.stringify(body):undefined}),env,route.split('?')[0]);const data=await r.clone().json();return {r,data};}
async function ok(route,who,body,cookie){const result=await call(route,who,body,cookie);assert.equal(result.r.status,200,JSON.stringify(result.data));return result;}
function cookies(r){return r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
const social=async id=>(await ok('social',id)).data;
for(const id of ['a','b','c'])await social(id);
const initial=await social('a');assert.equal(initial.canInvite,true);assert.equal(initial.canRequest,false);assert.equal(initial.invitationReward,5);
const code=initial.me.code,ref=await prepareReferral(env,users.d.email,code);await bindReferral(env,ref,'d');await ok('account','d');await ok('account','d');
assert.equal((await social('a')).referralXp,5);assert.equal(db.prepare('SELECT reason FROM cd_xp WHERE user_id=?').get('a').reason,'invitation_verified');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_friends WHERE low=? AND high=?').get('a','d').n,1);
await ok('account','a',{action:'create'});const couple=(await ok('account','a')).data.couple.id;
db.prepare("INSERT INTO cd_members VALUES(?,?,'partner')").run('b',couple);
assert.equal((await social('a')).me.code,code);assert.equal((await social('a')).invitationReward,10);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_friends WHERE low='b' AND high='d'").get().n,0,'No propagation of old single friendships');
await bindReferral(env,await prepareReferral(env,users.e.email,code),'e');await ok('account','e');await ok('account','e');
assert.equal((await social('a')).referralXp,15);assert.equal((await social('b')).referralXp,0);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_friends WHERE low='b' AND high='e'").get().n,1);
assert.equal(db.prepare('SELECT awarded_xp FROM cd_referrals WHERE invitee=?').get('e').awarded_xp,10);
await bindReferral(env,await prepareReferral(env,users.f.email,code),'f');await ok('account','a',{action:'leave'});await ok('account','f');
assert.equal(db.prepare('SELECT awarded_xp FROM cd_referrals WHERE invitee=?').get('f').awarded_xp,5,'Reward uses redemption relationship');assert.equal((await social('a')).me.code,code);
assert.equal(await emailHash('First.Last+tag@googlemail.com'),await emailHash('firstlast@gmail.com'));
await bindReferral(env,await prepareReferral(env,users.g.email,code),'g');await ok('social','a',{action:'invitation-rotate'});assert.equal((await call('account','g')).r.status,403);await assert.rejects(()=>prepareReferral(env,users.h.email,code));
// Two independent devices, rotating access, revocation and transient provider outage.
const login=async id=>ok('auth',null,{action:'login',email:id+'@example.test',password:'synthetic-password'});
const a1=cookies((await login('a')).r),a2=cookies((await login('a')).r),b1=cookies((await login('b')).r);
for(const c of [a1,a2,b1])assert.match(c,/__Host-clima-device=/);
const loginResponse=(await login('c')).r;for(const cookie of loginResponse.headers.getSetCookie()){assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Lax/);assert.match(cookie,/Max-Age=[1-9]/);}
await ok('account','a',null,a1);await ok('account','a',null,a2);
providerDown=true;assert.equal((await call('account','a',null,a1)).r.status,503);providerDown=false;
const refreshed=await ok('auth','a',{action:'refresh'},a1);assert.equal(cookies(refreshed.r).match(/__Host-clima-device=([^;]+)/)[1],a1.match(/__Host-clima-device=([^;]+)/)[1]);
await ok('auth','a',{action:'logout'},a1);assert.equal((await call('account','a',null,a1)).r.status,401);await ok('account','a',null,a2);
assert.equal((await call('auth','a',{action:'refresh'},a1.replace(/; __Host-clima-device=[^;]+/,''))).r.status,401,'Removing device cookie cannot renew revoked session');
assert.equal((await call('account','a',null,a1.replace(/; __Host-clima-device=[^;]+/,''))).r.status,401,'Dropping device cookie cannot bypass revocation');
assert.equal((await call('auth',null,{action:'refresh'},'__Host-clima-refresh=invalid')).r.status,401);
db.prepare('INSERT INTO cd_game_preferences VALUES(?,?,0)').run('b',Date.now());assert.equal((await ok('push','b',null,b1)).data.preferences.games,false,'Legacy silence remains effective in the consolidated preferences');await ok('push','b',{action:'preferences',preferences:{games:true}},b1);assert.equal(db.prepare('SELECT notifications FROM cd_game_preferences WHERE user_id=?').get('b').notifications,1);
// Real WebCrypto encryption, mocked push-service boundary, protected subscription storage.
const receiver=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),clientPublic=new Uint8Array(await crypto.subtle.exportKey('raw',receiver.publicKey)),auth=crypto.getRandomValues(new Uint8Array(16));
const subscription={endpoint:'https://fcm.googleapis.com/test-subscription',expirationTime:null,keys:{p256dh:enc(clientPublic),auth:enc(auth)}};
await assert.rejects(()=>validateSubscription({...subscription,endpoint:'https://127.0.0.1/'}));
await assert.rejects(()=>validateSubscription({...subscription,keys:{...subscription.keys,auth:'bad'}}));
await ok('push','b',{action:'subscribe',subscription},b1);const stored=db.prepare('SELECT * FROM cd_push_subscriptions WHERE user_id=?').get('b');assert(!stored.encrypted.includes('fcm.googleapis.com'));assert(!stored.encrypted.includes(subscription.keys.auth));
await ok('push','b',{action:'test'},b1);await dispatchPush(env);assert.equal(pushes.length,1);assert.equal(pushes[0].init.headers['Content-Encoding']||pushes[0].init.headers['content-encoding'],'aes128gcm');
const delivery=db.prepare("SELECT * FROM cd_push_deliveries WHERE status='accepted'").get();assert(delivery);await dispatchPush(env);assert.equal(pushes.length,1,'Delivery deduplicates');
const payload=(await ok('push','b',{action:'authorize-event',deliveryId:delivery.id},b1)).data;assert.match(payload.body,/prontas/);assert.equal((await call('push','a',{action:'authorize-event',deliveryId:delivery.id},a2)).r.status,404);
const click=await ok('push','b',{action:'open-event',deliveryId:delivery.id},b1);assert.equal(click.data.available,true);assert.equal(click.data.target.type,'system');assert.equal((await ok('push','b',{action:'open-event',deliveryId:delivery.id},b1)).data.available,true,'Read notification can still open its authorized destination');assert.equal((await ok('push','a',{action:'open-event',deliveryId:delivery.id},a2)).data.available,false);
// Decrypt independently using RFC8291 to verify that the transport contains only an opaque handle.
const body=new Uint8Array(pushes[0].init.body),salt=body.slice(0,16),serverPublic=body.slice(21,21+body[20]),cipher=body.slice(21+body[20]);
const shared=await crypto.subtle.deriveBits({name:'ECDH',public:await crypto.subtle.importKey('raw',serverPublic,{name:'ECDH',namedCurve:'P-256'},false,[])},receiver.privateKey,256);
const hkdf=async(ikm,salt,info,size)=>crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']),size*8);
const te=new TextEncoder(),info=new Uint8Array([...te.encode('WebPush: info\0'),...clientPublic,...serverPublic]),ikm=await hkdf(shared,auth,info,32),cek=await hkdf(ikm,salt,te.encode('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(ikm,salt,te.encode('Content-Encoding: nonce\0'),12);
const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['decrypt']),cipher));let end=plain.length-1;while(plain[end]===0)end--;assert.equal(plain[end],2);assert.deepEqual(JSON.parse(new TextDecoder().decode(plain.slice(0,end))),{deliveryId:delivery.id});
// Message coalescing, quiet, muting, active chat, block, invalid subscription and logout.
await ok('account','a',{action:'create'},a2);const linked=(await ok('account','a',null,a2)).data.couple.id;db.prepare("INSERT INTO cd_members VALUES(?,?,'partner')").run('b',linked);
db.prepare('UPDATE cd_push_subscriptions SET created_at=0').run();
const message=(text='texto privado')=>db.prepare('INSERT INTO cd_messages VALUES(?,?,?,?,?)').run(crypto.randomUUID(),linked,'a',text,Date.now()-3000);
message('segredo confidencial');message('outra mensagem');await dispatchPush(env);assert.equal(pushes.length,2,'Only latest message in conversation is sent');
const lastDelivery=db.prepare("SELECT d.* FROM cd_push_deliveries d JOIN cd_notifications n ON n.id=d.event_id WHERE n.kind='message' AND d.status='accepted'").get();const generic=(await ok('push','b',{action:'authorize-event',deliveryId:lastDelivery.id},b1)).data;assert.equal(generic.body,'Você recebeu uma nova mensagem.');
await ok('push','b',{action:'preferences',preferences:{preview:true}},b1);assert.match((await ok('push','b',{action:'authorize-event',deliveryId:lastDelivery.id},b1)).data.body,/mensagem|confidencial/);
assert(quietNow({...pushDefaults,quiet:true,quietStart:'22:00',quietEnd:'07:00',timeZone:'UTC'},Date.parse('2026-01-01T23:00:00Z')));assert(!quietNow({...pushDefaults,quiet:true,quietStart:'22:00',quietEnd:'07:00',timeZone:'UTC'},Date.parse('2026-01-01T12:00:00Z')));
await ok('push','b',{action:'mute',context:'couple:'+linked,muted:true},b1);message();await dispatchPush(env);assert.equal(pushes.length,2);
await ok('push','b',{action:'mute',context:'couple:'+linked,muted:false},b1);await ok('push','b',{action:'presence',context:'couple:'+linked,visible:true},b1);message();await dispatchPush(env);assert.equal(pushes.length,2);
await ok('push','b',{action:'presence',context:'',visible:false},b1);db.prepare('INSERT INTO cd_blocks VALUES(?,?)').run('b','a');message();await dispatchPush(env);assert.equal(pushes.length,2);db.prepare('DELETE FROM cd_blocks').run();
await ok('push','b',{action:'preferences',preferences:{conversations:false}},b1);message();await dispatchPush(env);assert.equal(pushes.length,2);await ok('push','b',{action:'preferences',preferences:{conversations:true}},b1);
pushStatus=410;message();await dispatchPush(env);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_push_subscriptions').get().n,0);
pushStatus=201;await ok('push','b',{action:'subscribe',subscription},b1);await ok('push','b',{action:'test'},b1);await ok('auth','b',{action:'logout'},b1);const before=pushes.length;await dispatchPush(env);assert.equal(pushes.length,before);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_push_subscriptions').get().n,0);
const a2id=await digest(a2.match(/__Host-clima-device=([^;]+)/)[1]);db.prepare('UPDATE cd_app_sessions SET absolute_expires_at=0 WHERE id=?').run(a2id);assert.equal((await call('account','a',null,a2)).r.status,401);
console.log('PASS: personal invitations 5/10 XP exactly once, snapshots, single friendships, expiry/revocation; independent HttpOnly sessions, refresh/revocation/outage; encrypted RFC8291 push, per-device ACL, deduplication, message coalescing, preview opt-in, mute/presence/blocks/categories, 410 cleanup and logout suppress queued delivery.');
