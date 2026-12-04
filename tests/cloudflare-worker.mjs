import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { moduleUrl } from './module-loader.mjs';
const source = readFileSync('cloudflare/worker.ts','utf8').replace("export {PrivateGameRoom} from './private-game-room';",'').replace("'../lib/couple-service'", JSON.stringify(moduleUrl('couple-service'))).replace("'../lib/push-service'", JSON.stringify(moduleUrl('push-service'))).replace("'../lib/universe-policy'",JSON.stringify(moduleUrl('universe-policy')));
const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {default: worker} = await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const seen=[];
const env={ASSETS:{async fetch(req){seen.push(new URL(req.url));return new Response('<html>app</html>',{headers:{'Content-Type':'text/html'}});}}};
const call=(path,method='GET',extra={})=>worker.fetch(new Request('https://staging.example.test'+path,{method}),{...env,...extra});
assert.equal((await call('/')).headers.get('Cache-Control'),'no-store');
await call('/cadastro?convite=CLIMA-TEST1234');
assert.equal(seen.at(-1).pathname,'/index.html');assert.equal(seen.at(-1).searchParams.get('convite'),'CLIMA-TEST1234');
await call('/notificacoes');assert.equal(seen.at(-1).pathname,'/index.html');await call('/notificacoes/');assert.equal(seen.at(-1).pathname,'/index.html');assert.equal((await call('/api/notifications','GET',{DB:{}})).status,401);
await call('/social.js');assert.equal(seen.at(-1).pathname,'/social.js');
assert.equal((await call('/api/not-real')).status,404);
assert.equal((await call('/api/auth')).status,405);
assert.equal((await call('/api/entries','DELETE')).status,405);
assert.equal((await call('/api/social')).status,503);
assert.equal((await call('/api/social','GET',{DB:{}})).status,401);
assert.equal((await call('/api/community','GET',{DB:{}})).status,401);
assert.equal((await call('/sw.js')).headers.get('Cache-Control'),'no-cache');
assert.equal((await call('/sw.js')).headers.get('Service-Worker-Allowed'),'/');
await call('/feed?convite=CLIMA-TEST1234');assert.equal(seen.at(-1).pathname,'/index.html');assert.equal(seen.at(-1).searchParams.get('convite'),'CLIMA-TEST1234');
assert.equal((await call('/healthz')).status,503);
const configured={SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'test',DB:{prepare(){return {async all(){return {results:[]}}}}}};
assert.equal((await call('/healthz','GET',configured)).status,200);
assert.equal((await call('/healthz','GET',{...configured,DB:{prepare(){throw new Error('sql hidden')}}})).status,503);
assert.equal((await call('/cadastro','POST')).status,405);
for(const route of ['/universo','/universo/','/universo/privada-18','/diversao','/calendario','/chat','/cantinho']){
 const r=await call(route);assert.equal(r.status,200,route);assert.equal(seen.at(-1).pathname,'/index.html');assert.equal(r.headers.get('Cache-Control'),'no-store');
}
for(const route of ['/privado','/privado/','/+18','/nos','/jogos']){
 const r=await call(route+'?sala=fixture-room');assert.equal(r.status,308);assert.equal(r.headers.get('Location'),'https://staging.example.test/universo/privada-18?sala=fixture-room');
}
for(const route of ['/api/universo/privada-18','/api/universo/privada-18/profiles','/intimacy.js?v=3','/%69ntimacy.js','/adult.js','/private-games/hub.js','/truth-game.js']){
 const count=seen.length,r=await call(route);assert.equal(r.status,403,route);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(seen.length,count,'Closed resources never reach assets');
}
assert.equal((await call('/api/universo/privada-18/profiles','POST')).status,403);
assert.equal((await call('/api/universo/privada-18/profiles','GET',{universo_privada_18_enabled:'true'})).status,403);
assert.equal((await call('/api/universo','GET',{DB:{}})).status,401);
await call('/diversao/bichinho');assert.equal(seen.at(-1).pathname,'/index.html');
assert.equal((await call('/api/pet','GET',{DB:{}})).status,401);
assert.equal((await call('/api/pet','PUT')).status,405);
console.log('PASS: standalone Worker routes, invitation URL, methods, missing configuration, authenticated APIs, assets and health checks');
