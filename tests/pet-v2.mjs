import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {moduleUrl} from './module-loader.mjs';
const {adoptPetV2,simulatePet,normalizePet,actPetV2,petSnapshotV2}=await import(moduleUrl('pet-v2'));
const {adoptPet}=await import(moduleUrl('pet-engine'));
let clock=Date.parse('2026-10-27T15:00:00Z');
for(const kind of ['cat','dog','rabbit','fox'])assert.equal(adoptPetV2({kind,name:'Amigo',color:'cream'},clock).kind,kind);
for(const name of ['A','a'.repeat(21),'<script>','x\u0000y'])assert.throws(()=>adoptPetV2({kind:'cat',name},clock));
assert.throws(()=>adoptPetV2({kind:'lion',name:'Leão'},clock));assert.throws(()=>adoptPetV2({kind:'cat',name:'Luna',color:'hacked'},clock));
let p=adoptPetV2({kind:'rabbit',name:'Nuvem'},clock);assert.equal(p.food,80);assert.equal(p.coins,50);
const twelve=simulatePet(p,clock+12*3600000),long=simulatePet(p,clock+100*86400000);for(const key of ['food','joy','energy','hygiene'])assert.equal(twelve[key],long[key],'12h absence cap: '+key);
const asleep=actPetV2(p,{action:'sleep'},clock).state,awake=actPetV2(asleep,{action:'wake'},clock).state;assert.equal(awake.energy,asleep.energy,'Instant wake cannot grant energy');assert.throws(()=>actPetV2(awake,{action:'wake'},clock));
const legacy={...adoptPet('cat','A',clock),carePoints:48,accessory:'bandana',theme:'clouds'};const upgraded=normalizePet(legacy);assert.equal(upgraded.name,'A');assert.equal(upgraded.carePoints,48);assert(upgraded.inventory.includes('clouds'));assert.equal(petSnapshotV2(upgraded,1,clock).pet.stage,'Adulto');assert.equal(actPetV2(upgraded,{action:'customize',name:'A',theme:'clouds',accessory:'bandana'},clock).state.name,'A');assert(!('rulesVersion' in legacy),'Conversion never mutates the old object');
const migrationDb=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&f<'0018').sort())migrationDb.exec(readFileSync('drizzle/'+file,'utf8'));
migrationDb.prepare('INSERT INTO cd_profiles VALUES(?,?)').run('existing','Existing');const originalJSON=JSON.stringify(legacy);migrationDb.prepare('INSERT INTO cd_virtual_pets VALUES(?,?,1,?,?)').run('existing',originalJSON,'old-event',clock);
migrationDb.exec(readFileSync('drizzle/0018_pet_economy.sql','utf8'));assert.equal(migrationDb.prepare('SELECT state FROM cd_virtual_pets').get().state,originalJSON);assert.equal(migrationDb.prepare('SELECT SUM(amount) n FROM cd_pet_wallet_ledger').get().n,50);migrationDb.close();
p=actPetV2(p,{action:'daily-bonus'},clock).state;assert.equal(p.coins,60);assert.throws(()=>actPetV2(p,{action:'daily-bonus'},clock));
const buy=actPetV2(p,{action:'purchase',itemId:'hat'},clock);p=buy.state;assert.equal(p.coins,25);assert.equal(buy.entries[0].amount,-35);assert.throws(()=>actPetV2(p,{action:'purchase',itemId:'hat'},clock));assert.throws(()=>actPetV2(p,{action:'purchase',itemId:'sunset'},clock));
assert.throws(()=>actPetV2(p,{action:'customize',name:p.name,theme:'garden',accessory:'bow'},clock));
p=actPetV2(p,{action:'customize',name:p.name,theme:'garden',accessory:'hat',color:'gray'},clock).state;assert.equal(p.color,'gray');
const recovered=actPetV2({...p,food:0,foodStock:0,coins:0},{action:'feed'},clock);assert.equal(recovered.state.food,20);assert.equal(recovered.state.coins,0);assert.equal(recovered.entries.length,0);
p=actPetV2(p,{action:'feed'},clock).state;p=actPetV2(p,{action:'play'},clock).state;assert.equal(p.xp,20);const repeat=actPetV2(p,{action:'play'},clock+61000);assert.equal(repeat.state.xp,20);p=repeat.state;
assert.throws(()=>actPetV2(p,{action:'claim-quest',questId:'care-three-days'},clock+61000));p=actPetV2(p,{action:'claim-quest',questId:'play-twice'},clock+61000).state;assert.equal(p.coins,33);assert.throws(()=>actPetV2(p,{action:'claim-quest',questId:'play-twice'},clock+61000));
const day2=simulatePet(p,clock+86400000);assert.equal(day2.bonusClaimed,false);assert.deepEqual(day2.dailyClaims,[]);assert(day2.foodStock>=3);assert.equal(day2.activeDays,1);assert.equal(petSnapshotV2({...p,xp:500,activeDays:2},1,clock).pet.stage,'Filhote','XP alone does not bypass active days');
assert.equal(petSnapshotV2({...p,xp:999,activeDays:10,careKinds:['feed']},1,clock).pet.stage,'Filhote','Growth requires diverse care');
assert.equal(petSnapshotV2({...p,xp:150,activeDays:3,careKinds:['feed','play','clean']},1,clock).pet.stage,'Jovem');assert.equal(petSnapshotV2({...p,xp:500,activeDays:10,careKinds:['feed','play','clean']},1,clock).pet.stage,'Adulto');

// Server holds the shuffled deck and checks every flip; no client score/finish path.
let memoryPet=adoptPetV2({kind:'fox',name:'Sol'},clock),rewarded=0;
for(let game=0;game<6;game++){
 clock+=1000;memoryPet=actPetV2(memoryPet,{action:'memory-start'},clock).state;
 const publicState=petSnapshotV2(memoryPet,1,clock);assert(publicState.memory.cards.every(x=>x===null));assert(!JSON.stringify(publicState).includes('deck'));
 const deck=[...memoryPet.memory.deck],gameId=memoryPet.memory.id;
 assert.throws(()=>actPetV2(memoryPet,{action:'memory-flip',gameId:'other',index:0},clock));
 for(let face=0;face<6;face++)for(const index of deck.map((v,i)=>v===face?i:-1).filter(i=>i>=0)){clock+=400;memoryPet=actPetV2(memoryPet,{action:'memory-flip',gameId,index},clock).state;}
 assert(memoryPet.memory.finishedAt);if(memoryPet.memory.rewarded)rewarded++;
 assert.throws(()=>actPetV2(memoryPet,{action:'memory-flip',gameId,index:0},clock+400));
}
assert.equal(rewarded,5);assert.equal(memoryPet.coins,75);assert.equal(memoryPet.xp,25);
let mismatch=actPetV2(memoryPet,{action:'memory-start'},clock+1000).state;const a=0,b=mismatch.memory.deck.findIndex(x=>x!==mismatch.memory.deck[0]);mismatch=actPetV2(mismatch,{action:'memory-flip',gameId:mismatch.memory.id,index:a},clock+1400).state;mismatch=actPetV2(mismatch,{action:'memory-flip',gameId:mismatch.memory.id,index:b},clock+1800).state;assert(petSnapshotV2(mismatch,1,clock+1800).memory.second!==null);assert.equal(petSnapshotV2(mismatch,1,clock+4000).memory.second,null);

const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
const wrap=(query,args=[])=>({bind(...v){return wrap(query,v);},async first(){return sql.prepare(query).get(...args)||null;},async all(){return{results:sql.prepare(query).all(...args)};},async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}};}});
const DB={prepare:q=>wrap(q),async batch(stmts){sql.exec('BEGIN');try{const r=[];for(const stmt of stmts)r.push(await stmt.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
globalThis.fetch=async(_url,init)=>{const id=init.headers.Authorization?.slice(7);return new Response(JSON.stringify({id,email:id+'@test.example',email_confirmed_at:'now'}));};
for(const id of ['a','b','legacy'])sql.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Fictício '+id);
const {handleApp}=await import(moduleUrl('couple-service')),env={DB,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'fixture'};
async function call(user='a',body){const r=await handleApp(new Request('https://app.test/api/pet',{method:body?'POST':'GET',headers:{Origin:'https://app.test',Cookie:'__Host-clima-access='+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,'pet');return{status:r.status,data:await r.json()};}
const cmd=(action,version,extra={})=>({action,version,eventId:crypto.randomUUID(),...extra});
async function action(type,extra={},user='a'){const current=(await call(user)).data;const request=cmd(type,current.version,extra),r=await call(user,request);assert.equal(r.status,200,JSON.stringify(r));return{...r,request};}
let adoption=await action('adopt',{kind:'fox',name:'Sol',color:'gray'});assert.equal(adoption.data.pet.coins,50);assert.deepEqual(await call('a',adoption.request),{status:200,data:adoption.data});assert.equal(sql.prepare('SELECT SUM(amount) n FROM cd_pet_wallet_ledger WHERE user_id=?').get('a').n,50);
const pair=await Promise.all([call('a',cmd('purchase',1,{itemId:'hat'})),call('a',cmd('purchase',1,{itemId:'clouds'}))]);assert.deepEqual(pair.map(x=>x.status).sort(),[200,409]);
const balance=(await call()).data.pet.coins;assert(balance>=0);assert.equal(sql.prepare('SELECT SUM(amount) n FROM cd_pet_wallet_ledger WHERE user_id=?').get('a').n,balance);
for(const extra of [{coins:999},{xp:999},{reward:999},{score:999}])assert.equal((await call('a',cmd('daily-bonus',(await call()).data.version,extra))).status,400);
const bonus=await action('daily-bonus');assert.deepEqual(await call('a',bonus.request),{status:200,data:bonus.data});assert.equal((await call('a',{...bonus.request,action:'purchase',itemId:'food'})).status,409);
assert.equal((await call('a',cmd('claim-quest',bonus.data.version,{questId:'play-twice'}))).status,409);
assert.equal((await call('b')).data.pet,null);assert.equal(sql.prepare('SELECT COUNT(*) n FROM cd_xp').get().n,0);
const legacyState={...legacy,name:'a'.repeat(24)};sql.prepare('INSERT INTO cd_virtual_pets(user_id,state,version,last_event,updated_at) VALUES(?,?,1,?,?)').run('legacy',JSON.stringify(legacyState),'old',clock);
const oldState=sql.prepare('SELECT state FROM cd_virtual_pets WHERE user_id=?').get('legacy').state;assert.equal((await call('legacy')).data.pet.stage,'Adulto');assert.equal(sql.prepare('SELECT state FROM cd_virtual_pets WHERE user_id=?').get('legacy').state,oldState,'GET does not rewrite legacy pets');
await action('customize',{name:legacyState.name,theme:'clouds',accessory:'bandana'},'legacy');assert.equal((await call('legacy')).data.pet.name,legacyState.name);assert.equal(sql.prepare('SELECT SUM(amount) n FROM cd_pet_wallet_ledger WHERE user_id=?').get('legacy').n,50);
sql.prepare('DELETE FROM cd_profiles WHERE user_id=?').run('a');assert.equal(sql.prepare('SELECT COUNT(*) n FROM cd_pet_wallet_ledger WHERE user_id=?').get('a').n,0);assert.equal(sql.prepare('SELECT COUNT(*) n FROM cd_pet_wallet_ledger WHERE user_id=?').get('legacy').n,1);
console.log('PASS: four species/colors, 12h cap, distinct sleep/wake, legacy preservation, daily stock/bonus/quests, wallet/shop ownership, server-secret Memory and 5 rewards/day, tampering/retries/CAS, ledger equality and account isolation/cascade.');
