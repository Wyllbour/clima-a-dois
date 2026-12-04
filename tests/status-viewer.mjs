import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';import {moduleUrl} from './module-loader.mjs';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
const users=Object.fromEntries(['a','b','e','f'].map(id=>[id,{id,email:id+'@example.test',email_confirmed_at:'now',user_metadata:{name:'Pessoa '+id}}]));users['e-phone']=users.e;
globalThis.fetch=async(url,init)=>new Response(JSON.stringify(users[init.headers.Authorization?.split(' ')[1]]||{}));const {handleApp}=await import(moduleUrl('couple-service')),env={DB,SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'test'};
async function call(route,who='a',body){const res=await handleApp(new Request('https://app.test/api/'+route,{method:body?'POST':'GET',headers:{Origin:'https://app.test','Content-Type':'application/json',...(who?{Cookie:'__Host-clima-access='+who}:{})},body:body?JSON.stringify(body):undefined}),env,route.split('?')[0]);assert.equal(res.headers.get('cache-control'),'no-store');return {status:res.status,...await res.json()};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r));return r;}
const act=(who,body)=>ok('community',who,body),image='data:image/jpeg;base64,/9j/2Q==';
for(const id of ['a','b','e','f']){db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Pessoa '+id);await ok('account',id);}
await ok('account','a',{action:'create'});const inv=await ok('account','a',{action:'invite'});await ok('account','b',{action:'join',code:inv.code});await ok('social','a',{action:'request',target:'e'});await ok('social','e',{action:'accept',target:'a'});
async function publish(joint=false){await act('a',{action:'story-publish',image,joint});return db.prepare('SELECT id FROM cd_stories ORDER BY rowid DESC LIMIT 1').get().id;}
const id=await publish();const list=(await ok('community?action=stories','e')).items;
assert.equal(list.find(s=>s.id===id).seen,false);assert.equal(list[0].authors[0].name,'Pessoa a');assert(!('image' in list[0]));
assert.equal((await call('community?action=story-view-state&id='+id,'e')).status,403);
assert.equal((await call('community?action=story-view-state&id='+id,null)).status,401);
assert.equal((await call('community','f',{action:'story-consume',id})).status,403);
const concurrent=await Promise.all([call('community','e',{action:'story-consume',id}),call('community','e-phone',{action:'story-consume',id})]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);
assert.equal(concurrent.filter(x=>x.image).length,1);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_story_views WHERE story_id=? AND user_id=?').get(id,'e').n,1);
const metadata=await ok('community?action=story-view-state&id='+id,'e-phone');assert.equal(metadata.seen,true);assert(!('image' in metadata));
assert.equal((await call('community','e-phone',{action:'story-consume',id})).status,409,'New session/device still belongs to the same account');
const seen=(await ok('community?action=stories&includeSeen=1','e')).items.find(s=>s.id===id);assert.equal(seen.seen,true);assert(!('image' in seen));
assert.equal((await ok('community?action=stories','e')).items.some(s=>s.id===id),false,'Older clients continue receiving only unseen stories');
await act('a',{action:'story-consume',id});assert.equal((await call('community','e',{action:'story-consume',id})).status,409,'Author preview cannot reset a recipient view');
const joint=await publish(true);assert.equal((await call('community','e',{action:'story-consume',id:joint})).status,403);
const preview=await act('b',{action:'story-consume',id:joint});assert.equal(preview.canApprove,true);assert.deepEqual(preview.authors.map(a=>a.id),['a','b']);
assert.equal((await ok('community?action=stories&includeSeen=1','b')).items.find(s=>s.id===joint).canApprove,true);
await act('b',{action:'story-approve',id:joint,consent:true});await act('e',{action:'story-consume',id:joint});
const expired=await publish();await act('e',{action:'story-consume',id:expired});db.prepare('UPDATE cd_stories SET expires_at=0 WHERE id=?').run(expired);
assert.equal((await call('community?action=story-view-state&id='+expired,'e')).status,404);assert.equal((await call('community','e',{action:'story-consume',id:expired})).status,404);
const deleted=await publish();await act('e',{action:'story-consume',id:deleted});await act('a',{action:'story-delete',id:deleted});assert.equal((await call('community?action=story-view-state&id='+deleted,'e')).status,404);
const revoked=await publish();await act('e',{action:'story-consume',id:revoked});await ok('social','a',{action:'block',target:'e'});
assert.equal((await call('community?action=story-view-state&id='+revoked,'e')).status,403);assert.equal((await call('community','e',{action:'story-consume',id:revoked})).status,403);assert.equal((await ok('community?action=stories','e')).items.length,0);
console.log('PASS: single-view across sessions/devices, atomic competing opens, no-store metadata without media, joint authors/approval, expiry/deletion/block revocation and no replay endpoint.');
