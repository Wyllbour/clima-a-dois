import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.resolve('wrangler/package.json'));
const {build}=require('esbuild'),{Miniflare}=require('miniflare');
// Test the actual edge fetch implementation, not Node's more permissive redirect enum.
const script=`import{dispatchPush,protectSubscription}from'./lib/push-service';
export default{async fetch(req,env){
 if(new URL(req.url).pathname==='/seed'){
  const now=Date.now(),id=crypto.randomUUID(),encode=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  const p=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const encrypted=await protectSubscription(env,{endpoint:'https://web.push.apple.com/synthetic',expirationTime:null,keys:{p256dh:encode(await crypto.subtle.exportKey('raw',p.publicKey)),auth:encode(crypto.getRandomValues(new Uint8Array(16)))}});
  await env.DB.batch([
   env.DB.prepare('INSERT OR IGNORE INTO cd_app_sessions VALUES(?,?,?,NULL,?,?)').bind('device','user','provider',now+86400000,now+86400000),
   env.DB.prepare('INSERT OR IGNORE INTO cd_push_subscriptions VALUES(?,?,?,?,?,?,?)').bind('sub','user','device','endpoint',encrypted,now-1000,now+86400000),
   env.DB.prepare("INSERT INTO cd_notifications VALUES(?,?,'','test','','',?,0)").bind(id,'user',now),
   env.DB.prepare('INSERT INTO cd_push_events VALUES(?,?,?)').bind(id,'user',now)
  ]);return Response.json({seeded:true});
 }
 await dispatchPush(env);return Response.json((await env.DB.prepare('SELECT status,attempts FROM cd_push_deliveries ORDER BY rowid').all()).results);
}};`;
const output=await build({stdin:{contents:script,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),jwk=await crypto.subtle.exportKey('jwk',vapid.privateKey);
const bindings={VAPID_PUBLIC_KEY:Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url'),VAPID_PRIVATE_KEY:jwk.d,VAPID_SUBJECT:'https://test.example',PUSH_ENCRYPTION_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')};
let providerStatus=201;const calls=[];
const mf=new Miniflare({modules:true,script:output.outputFiles[0].text,compatibilityDate:'2026-05-15',bindings,d1Databases:['DB'],outboundService:async req=>{
 calls.push({url:req.url,method:req.method,encoding:req.headers.get('content-encoding'),size:(await req.arrayBuffer()).byteLength});
 return new Response('',{status:providerStatus,headers:providerStatus===302?{Location:'https://not-allowed.example/'}:{}});
}});
try{
 const db=await mf.getD1Database('DB');for(const sql of [
 'CREATE TABLE cd_app_sessions(id TEXT PRIMARY KEY,user_id TEXT,provider_id TEXT,revoked_at INTEGER,expires_at INTEGER,absolute_expires_at INTEGER)',
 'CREATE TABLE cd_push_subscriptions(id TEXT PRIMARY KEY,user_id TEXT,session_id TEXT,endpoint_hash TEXT,encrypted TEXT,created_at INTEGER,expires_at INTEGER)',
 'CREATE TABLE cd_notifications(id TEXT PRIMARY KEY,user_id TEXT,actor TEXT,kind TEXT,context TEXT,entity_id TEXT,created_at INTEGER,read INTEGER)',
 'CREATE TABLE cd_push_events(id TEXT PRIMARY KEY,user_id TEXT,created_at INTEGER)',
 'CREATE TABLE cd_push_deliveries(id TEXT PRIMARY KEY,event_id TEXT,subscription_id TEXT,status TEXT,attempts INTEGER DEFAULT 0,next_at INTEGER,UNIQUE(event_id,subscription_id))',
 'CREATE TABLE cd_game_preferences(user_id TEXT,notifications INTEGER)',
 'CREATE TABLE cd_push_preferences(user_id TEXT,preferences TEXT)',
 'CREATE TABLE cd_push_presence(session_id TEXT,user_id TEXT,context TEXT,seen_at INTEGER)',
 'CREATE TABLE cd_push_mutes(user_id TEXT,context TEXT)',
 'CREATE TABLE cd_deleted_accounts(user_id TEXT)',
 'CREATE TABLE cd_blocks(user_id TEXT,target TEXT)'
 ])await db.prepare(sql).run();
 await mf.dispatchFetch('https://test.local/seed');let result=await(await mf.dispatchFetch('https://test.local/dispatch')).json();
 assert.equal(result[0].status,'accepted','Actual Worker fetch must reach the push provider');assert.equal(calls.length,1);assert.equal(calls[0].method,'POST');assert.equal(calls[0].encoding,'aes128gcm');assert.equal(calls[0].size,4096);
 await mf.dispatchFetch('https://test.local/dispatch');assert.equal(calls.length,1,'Accepted deliveries are not resent');
 providerStatus=302;await mf.dispatchFetch('https://test.local/seed');result=await(await mf.dispatchFetch('https://test.local/dispatch')).json();assert.equal(result[1].status,'failed');assert.equal(calls.length,2,'Provider redirects must not be followed to another host');assert(calls.every(c=>new URL(c.url).hostname==='web.push.apple.com'));
 console.log('PASS: actual Cloudflare runtime encrypts and sends push, records 201 acceptance, deduplicates and rejects redirects without following them.');
}finally{await mf.dispose();}
