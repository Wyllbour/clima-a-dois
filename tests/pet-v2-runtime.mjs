import assert from 'node:assert/strict';
import {makeRuntime} from './private-games-fixture.mjs';
const{mf,db}=await makeRuntime({phaseA:true}),base='https://app.test';
const cmd=(action,version,extra={})=>({action,version,eventId:crypto.randomUUID(),...extra});
async function call(body,user='e'){const r=await mf.dispatchFetch(base+'/api/pet',{method:body?'POST':'GET',headers:{Origin:base,Cookie:'__Host-clima-access='+user+'; __Host-clima-device=device-'+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json()};}
const state=async()=>{const r=await call();assert.equal(r.status,200);return r.data;};
const act=async(action,extra={})=>{const s=await state(),body=cmd(action,s.version,extra),r=await call(body);assert.equal(r.status,200,JSON.stringify(r));return{...r,request:body};};
async function ledgerMatches(){const p=await state(),n=await db.prepare('SELECT COALESCE(SUM(amount),0) n FROM cd_pet_wallet_ledger WHERE user_id=?').bind('e').first();assert.equal(p.pet.coins,n.n);assert(p.pet.coins>=0);}
try{
 const adoption=await act('adopt',{kind:'rabbit',name:'Pipoca',color:'cream'});assert.equal(adoption.data.pet.coins,50);
 const purchases=await Promise.all([call(cmd('purchase',1,{itemId:'hat'})),call(cmd('purchase',1,{itemId:'clouds'}))]);assert.deepEqual(purchases.map(r=>r.status).sort(),[200,409]);await ledgerMatches();
 // Same event with distinct hashes must not append extra ledger entries after a lost CAS.
 const current=await state(),eventId=crypto.randomUUID();const conflict=await Promise.all([call({action:'daily-bonus',version:current.version,eventId}),call({action:'purchase',version:current.version,eventId,itemId:'food'})]);assert.deepEqual(conflict.map(r=>r.status).sort(),[200,409]);await ledgerMatches();
 const first=conflict.find(r=>r.status===200),replay=first.data.message.includes('diário')?{action:'daily-bonus',version:current.version,eventId}:{action:'purchase',version:current.version,eventId,itemId:'food'};assert.deepEqual(await call(replay),first);
 // A synthetic ledger outage must roll back the balance, stock and receipt together.
 const before=await state(),failed=cmd('purchase',before.version,{itemId:'food'});
 await db.prepare("CREATE TRIGGER pet_test_failure BEFORE INSERT ON cd_pet_wallet_ledger WHEN NEW.reason='purchase:food' BEGIN SELECT RAISE(ABORT,'synthetic ledger failure'); END").run();
 assert.equal((await call(failed)).status,500);let after=await state();assert.equal(after.version,before.version);assert.equal(after.pet.coins,before.pet.coins);assert.equal(after.pet.foodStock,before.pet.foodStock);assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_pet_commands WHERE user_id=? AND event_id=?').bind('e',failed.eventId).first()).n,0);
 await db.prepare('DROP TRIGGER pet_test_failure').run();const committed=await call(failed);assert.equal(committed.status,200);assert.deepEqual(await call(failed),committed);await ledgerMatches();
 const started=await act('memory-start');assert(started.data.memory.cards.every(v=>v===null));assert(!JSON.stringify(started.data).includes('deck'));assert.equal((await call()).data.memory.id,started.data.memory.id);
 const privateState=JSON.parse((await db.prepare('SELECT state FROM cd_virtual_pets WHERE user_id=?').bind('e').first()).state),deck=privateState.memory.deck,id=privateState.memory.id;
 const beforeWin=(await state()).pet.coins;
 let last;
 for(let face=0;face<6;face++)for(const index of deck.map((v,i)=>v===face?i:-1).filter(i=>i>=0)){await new Promise(r=>setTimeout(r,310));last=await act('memory-flip',{gameId:id,index});assert(!JSON.stringify(last.data).includes('deck'));}
 const winner=await state();assert.equal(winner.memory.finished,true);assert.equal(winner.pet.coins,beforeWin+5);assert.equal(winner.pet.memoryRewards,1);assert.deepEqual(await call(last.request),{status:200,data:last.data});await ledgerMatches();
 assert.equal((await call(undefined,'a')).data.pet,null);assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_xp').first()).n,0);assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_posts').first()).n,0);
 console.log('PASS: actual D1 atomic ledger/balance/inventory/receipt, racing overspends and same-ID distinct payloads, outage rollback and retry, private server-owned Memory through completion and reward dedupe, independent ownership/no global XP/feed.');
}finally{await mf.dispose();}
