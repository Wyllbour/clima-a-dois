import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {moduleUrl} from './module-loader.mjs';
import vm from 'node:vm';

const sql=new DatabaseSync(':memory:');
for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+name,'utf8'));
const DB={prepare(query){const stmt=sql.prepare(query);return {bind(...values){return {all:async()=>({results:stmt.all(...values)}),run:async()=>({meta:{changes:Number(stmt.run(...values).changes)}})};}};},async batch(stmts){return Promise.all(stmts.map(s=>s.run()));}};
const {handleApp}=await import(moduleUrl('couple-service'));
globalThis.fetch=async(_url,init)=>new Response(JSON.stringify({id:init.headers.Authorization.slice(7),email:init.headers.Authorization.slice(7)+'@example.test',email_confirmed_at:'now'}));
const env={DB,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'fixture'};
const call=async(route,body,user='a',extra={})=>{
 const response=await handleApp(new Request('https://app.test/api/'+route,{method:body?(route==='entries'?'PATCH':'POST'):'GET',headers:{Origin:'https://app.test',Cookie:'__Host-clima-access='+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),{...env,...extra},route.split('?')[0]);
 return {status:response.status,data:await response.json()};
};
sql.prepare('INSERT INTO cd_couples VALUES(?,?)').run('pair',Date.now());
for(const id of ['a','b','solo']){sql.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Fixture '+id);sql.prepare('INSERT INTO cd_game_preferences VALUES(?,?,1)').run(id,Date.now());if(id!=='solo')sql.prepare('INSERT INTO cd_members VALUES(?,?,?)').run(id,'pair',id==='a'?'owner':'partner');}
sql.prepare("INSERT INTO cd_entries(owner_key,date,payload,updated_at,author_id,revision) VALUES(?,?,?,?,?,?)").run('intimacy:pair:a','2026-10-01',JSON.stringify({tags:['boa'],note:'SENSITIVE_FIXTURE'}),'now','a','r1');
sql.prepare("INSERT INTO cd_entries(owner_key,date,payload,updated_at,author_id,revision) VALUES(?,?,?,?,?,?)").run('perception:pair:a','2026-10-01',JSON.stringify({tags:['boa'],note:'calendar preserved'}),'now','a','r2');
sql.prepare('INSERT INTO cd_xp VALUES(?,?,?,?,?)').run('fixture-xp','a',35,'fixture',Date.now());
for(const user of ['a','solo']){
 const status=await call('universo',undefined,user);assert.equal(status.status,200,JSON.stringify(status));assert.equal(status.data.privateArea.enabled,false);assert.equal(status.data.privateArea.verificationState,'not_verified');
 for(const route of ['private-games','private-games?action=room&id=old-room','private-games?action=socket&id=old-room','game','community','community?action=play-room&id=old-room','community?action=catalog','community?action=moderation'])assert.equal((await call(route,undefined,user)).status,403,route);
 for(const [route,body] of [['private-games',{action:'create'}],['game',{action:'preferences',adult:true}],['community',{action:'play-heartbeat',id:'old-room'}],['community',{action:'truth-answer',text:'test'}],['community',{action:'suggest'}],['entries',{scope:'intimacy'}]])assert.equal((await call(route,body,user)).status,403,route);
 const data=await call('entries',undefined,user);assert.equal(data.status,200);assert(!JSON.stringify(data).includes('SENSITIVE_FIXTURE'));assert.deepEqual(data.data.intimacy,{});
 const summary=await call('game?action=summary',undefined,user);assert.equal(summary.status,200);assert(!('activities' in summary.data));
 assert.equal((await call('community?action=stories',undefined,user)).status,200);
}
assert.equal((await call('game?action=summary')).data.individual.xp,35);
assert.equal((await call('entries')).data.perception['2026-10-01'].note,'calendar preserved');
assert.equal((await call('entries',undefined,'b')).data.partnerPerception['2026-10-01'].note,'calendar preserved');
assert.equal(sql.prepare("SELECT COUNT(*) n FROM cd_entries WHERE owner_key LIKE 'intimacy:%'").get().n,1);
assert.equal((await call('game',undefined,'a',{universo_privada_18_enabled:'true'})).status,403,'A flag alone cannot enable unimplemented age verification');

// Existing discovery uses existing privacy and block checks; no new permission for solos.
await call('social');await call('social',undefined,'solo');
sql.prepare("UPDATE cd_social SET visibility='public',username='fixture-b' WHERE user_id='a'").run();
assert.equal((await call('social?action=search&q=fixture','x','solo')).status,400); // malformed write cannot bypass read ACL
assert.equal((await call('social?action=search&q=fixture',undefined,'solo')).status,200);
sql.prepare("INSERT INTO cd_posts(id,user_id,body,created_at) VALUES('private-live:fixture:1','a','SENSITIVE_LIVE',?),('activity-share:fixture','a','SENSITIVE_ACTIVITY',?),('normal-fixture','a','NORMAL_POST',?)").run(Date.now(),Date.now(),Date.now());
const feed=await call('social?action=feed');assert.equal(feed.status,200);assert(!JSON.stringify(feed).includes('SENSITIVE_'));assert(JSON.stringify(feed).includes('NORMAL_POST'));assert.equal(sql.prepare("SELECT COUNT(*) n FROM cd_posts").get().n,3,'Hide, never delete legacy posts');
const {notificationDestination}=await import(moduleUrl('notification-service'));
assert.deepEqual(await notificationDestination(env,'a',{context:'private-game:old-room',kind:'play-invite'}),{type:'private-area'});

// Browser route behaviour, including reload/login, notifications and legacy entry points.
const elements=new Map(),events={},navigation=[];
const el=id=>{if(!elements.has(id))elements.set(id,{hidden:true,addEventListener(){}});return elements.get(id);};
const location={pathname:'/universo',search:'',href:'https://app.test/universo'};
const context=vm.createContext({$:el,currentView:'feed',ready:false,URLSearchParams,location,history:{state:null,pushState(state,_title,path){this.state=state;location.pathname=path;location.search='';navigation.push(path);}},document:{body:{classList:{remove(){}}}},window:{addEventListener:(n,fn)=>events[n]=fn},view(name){context.currentView=name;},updateAccount(){},clearSocial(){},navigateNotificationTarget:async()=>{},openSocialSection(){}});
vm.runInContext(readFileSync('public/universe.js','utf8'),context);context.ready=true;context.updateAccount();assert.equal(context.currentView,'universe');
context.view('diversao');assert.equal(navigation.at(-1),'/diversao');context.view('game');assert.equal(context.currentView,'privateArea');assert.equal(navigation.at(-1),'/universo/privada-18');assert.equal(el('universeLegacy').hidden,false);
location.pathname='/universo';events.popstate();assert.equal(context.currentView,'universe');
await context.navigateNotificationTarget({type:'private-room',id:'old-room'});assert.equal(context.currentView,'privateArea');
context.clearSocial();location.pathname='/diversao';context.updateAccount();assert.equal(context.currentView,'diversao');

const html=readFileSync('public/index.html','utf8'),nav=html.match(/<nav class="bottom"[\s\S]*?<\/nav>/)[0];
assert.deepEqual([...nav.matchAll(/data-view="([^"]+)"/g)].map(m=>m[1]),['feed','diversao','calendar','universe','chat','settings']);
assert(!nav.includes('Privado'));assert(!html.includes('<script src="/intimacy.js'));assert(!html.includes('<script src="/private-games/hub.js'));
const config=JSON.parse(readFileSync('wrangler.staging.json','utf8'));assert.equal(config.vars.universo_phase_a,'true');assert.equal(config.vars.universo_privada_18_enabled,'false');
console.log('PASS: Universe six-item navigation, legacy/deep-link/notification transition, solo/couple access, closed adult APIs despite declaration/flag, withheld adult records, preserved calendar and XP, social ACL, hidden legacy Feed without deletion.');
