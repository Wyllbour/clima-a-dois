import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {moduleUrl} from './module-loader.mjs';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
const people=Object.fromEntries(['a','b','c'].map(id=>[id,{id,email:id+'@example.test',email_confirmed_at:'now',user_metadata:{name:'Pessoa '+id}}]));
globalThis.fetch=async(url,init)=>new Response(JSON.stringify(people[init.headers.Authorization?.split(' ')[1]]||{}));
const RealDate=Date;let now='2026-10-27T03:59:00Z';globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[now]));}static now(){return new RealDate(now).getTime();}};
const {handleApp}=await import(moduleUrl('couple-service')),env={DB,SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'test'};
async function call(route,who='a',body){const r=await handleApp(new Request('https://app.test/api/'+route,{method:body?(route==='entries'?'PATCH':'POST'):'GET',headers:{Origin:'https://app.test','Content-Type':'application/json',Cookie:'__Host-clima-access='+who},body:body?JSON.stringify(body):undefined}),env,route);return {status:r.status,...await r.json()};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r));return r;}
for(const id of Object.keys(people)){db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Pessoa '+id);await ok('account',id);}
const patch=(coupleId,stickers=['carinhosa','linda','trabalho'],date='2026-10-26',expectedUpdatedAt=null)=>({scope:'stickers',coupleId,changes:[{date,entry:{stickers},expectedUpdatedAt}]});
assert.equal((await call('entries','a',patch('none'))).status,403);
await ok('account','a',{action:'create'});const invite=await ok('account','a',{action:'invite'});const joined=await ok('account','b',{action:'join',code:invite.code}),pair=joined.couple.id;
assert.equal((await ok('entries')).calendarMeta.today,'2026-10-26','Calendar uses MS day even after UTC midnight');
await ok('entries','a',patch(pair));let a=await ok('entries'),v=a.versions.stickers['2026-10-26'];
assert.equal((await call('entries','a',patch(pair))).status,409,'A repeated first save cannot overwrite the existing day');
assert.deepEqual(a.stickers['2026-10-26'].stickers,['carinhosa','linda','trabalho']);
assert.equal((await ok('entries','b')).partnerStickers['2026-10-26'].version,v);
assert.deepEqual((await ok('entries','c')).stickers,{});assert.deepEqual((await ok('entries','c')).partnerStickers,{});
assert.equal((await call('entries','b',{...patch(pair),scope:'partnerStickers'})).status,403);
for(const stickers of [[],['boa','linda','carente','cansada'],['boa','boa'],['invalid']])assert.equal((await call('entries','a',patch(pair,stickers,'2026-10-26',v))).status,400);
for(const date of ['2026-10-25','2026-10-27'])assert.equal((await call('entries','a',patch(pair,['boa'],date,v))).status,400);
assert.equal((await call('entries','a',{...patch(pair),changes:[{date:'2026-10-26',entry:null,expectedUpdatedAt:v}]})).status,400);
const textPatch=patch(pair,['boa'],'2026-10-26',v);textPatch.changes[0].entry.note='Texto proibido';assert.equal((await call('entries','a',textPatch)).status,400);
const noVersion=patch(pair);delete noVersion.changes[0].expectedUpdatedAt;assert.equal((await call('entries','a',noVersion)).status,400);
assert.equal((await call('entries','a',patch('old-couple',['boa'],'2026-10-26',v))).status,403);
await ok('entries','b',patch(pair,['carente']));assert.deepEqual((await ok('entries')).partnerStickers['2026-10-26'].stickers,['carente']);
await ok('entries','a',patch(pair,['boa'],'2026-10-26',v));assert.equal((await call('entries','a',patch(pair,['linda'],'2026-10-26',v))).status,409);
v=(await ok('entries')).versions.stickers['2026-10-26'];
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_entries WHERE owner_key=?").get('stickers:'+pair+':a').n,1);
// MS midnight locks yesterday and opens a new independent daily row.
now='2026-10-27T04:00:01Z';assert.equal((await ok('entries')).calendarMeta.today,'2026-10-27');
assert.equal((await call('entries','a',patch(pair,['linda'],'2026-10-26',v))).status,400);
await ok('entries','a',patch(pair,['beijavel'],'2026-10-27'));assert.equal(Object.keys((await ok('entries')).stickers).length,2);
await ok('account','a',{action:'leave'});assert.deepEqual((await ok('entries','b')).partnerStickers,{});assert.equal((await call('entries','a',patch(pair,['boa'],'2026-10-27'))).status,403);
await ok('account','a',{action:'create'});const next=await ok('account','a',{action:'invite'});await ok('account','c',{action:'join',code:next.code});
assert.deepEqual((await ok('entries','c')).partnerStickers,{});assert.deepEqual((await ok('entries','a')).stickers,{});
// Existing diaries remain intact, and personal-data deletion includes archived sticker rows.
await ok('entries','a',{scope:'me',changes:[{date:'2026-10-20',entry:{tags:['boa'],note:'Preservado'}}]});
assert.equal((await ok('entries')).me['2026-10-20'].note,'Preservado');
await ok('account','a',{action:'delete-data'});assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_entries WHERE author_id='a' AND owner_key LIKE 'stickers:%'").get().n,0);
globalThis.Date=RealDate;
console.log('PASS: daily stickers, 3-item limit, no text, server timezone/midnight lock, independent authors, optimistic edits, couple isolation, unlink and deletion.');
