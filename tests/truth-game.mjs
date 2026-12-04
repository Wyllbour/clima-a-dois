import {readFileSync,readdirSync} from 'node:fs';import {DatabaseSync} from 'node:sqlite';import assert from 'node:assert/strict';import {moduleUrl} from './module-loader.mjs';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
const users=Object.fromEntries(['a','b','c','d','e','f'].map(id=>[id,{id,email:id+'@example.test',email_confirmed_at:'now',user_metadata:{name:id}}]));globalThis.fetch=async(url,init)=>new Response(JSON.stringify(users[init.headers.Authorization?.split(' ')[1]]||{}));
const {handleApp}=await import(moduleUrl('couple-service')),env={universo_phase_a:'false',DB,SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'test'};
async function call(route,who='a',body){const res=await handleApp(new Request('https://app.test/api/'+route,{method:body?'POST':'GET',headers:{Origin:'https://app.test','Content-Type':'application/json',Cookie:'__Host-clima-access='+who},body:body?JSON.stringify(body):undefined}),env,route.split('?')[0]);return {status:res.status,...await res.json()};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r));return r;}
for(const id of Object.keys(users)){db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,id);await ok('account',id);await ok('game',id,{action:'preferences',adult:true});}
for(const [a,b]of [['a','b'],['c','d']]){await ok('account',a,{action:'create'});const inv=await ok('account',a,{action:'invite'});await ok('account',b,{action:'join',code:inv.code});}
await ok('social','a',{action:'request',target:'e'});await ok('social','e',{action:'accept',target:'a'});
await ok('social','a',{action:'request',target:'c'});const cf=(await ok('social','a')).coupleRequests[0];for(const id of ['b','c','d'])await ok('social',id,{action:'couple-approve',id:cf.id});
const create=(who='a',extra={})=>ok('community',who,{action:'play-create',game:'truth',mode:'couple',intensity:'Leve',...extra});
assert.equal((await call('community','e',{action:'play-create',game:'truth',mode:'couple',intensity:'Leve'})).status,403);
assert.equal((await call('community','a',{action:'play-create',game:'truth',mode:'friend',target:'c',intensity:'Leve'})).status,400);
assert.equal((await call('community','a',{action:'play-create',game:'truth',mode:'couple',intensity:'Leve',intensities:['Leve','Ousado'],mixed:false})).status,400);
const created=await create('b',{mode:'friend',target:'e',intensities:['Leve','Romântico'],mixed:true});let r=await ok('community','b',{action:'play-heartbeat',id:created.id});
assert.deepEqual(r.content.seats,['b','a','e']);assert.equal(r.people.length,3);
const event=(action,extra={})=>({action,id:r.id,version:r.version,eventId:crypto.randomUUID(),...extra});
const go=async(who,action,extra={})=>r=await ok('community',who,event(action,extra));
assert.equal((await call('community','b',event('play-start'))).status,400);
for(const id of ['b','a','e'])r=await ok('community',id,{action:'play-accept',id:r.id,consent:true});
assert.equal((await call('community','e',event('play-start'))).status,403);
await go('b','play-start');assert.equal(r.content.current.spinner,'b');assert.equal(r.content.stage,'spin');
assert.equal((await call('community','e',event('truth-spin'))).status,403);
assert.equal((await call('community','b',event('truth-spin',{intensity:'+18'}))).status,400);
const spin=event('truth-spin',{intensity:'Romântico'});r=await ok('community','b',spin);
const target=r.content.current.target;assert.notEqual(target,'b');assert.equal(r.content.current.intensity,'Romântico');
assert.equal(r.content.rotation%360,r.content.seats.indexOf(target)*360/3);assert(r.content.rotation>=1440);
const same=await ok('community',target,spin);assert.deepEqual(same.content,r.content);assert.equal(same.round,1);
assert.equal((await call('community','f',event('truth-answer',{text:'invasão'}))).status,403);
assert.equal((await call('community','b',event('truth-answer',{text:'errado'}))).status,403);
assert.equal((await call('community','b',event('truth-spin'))).status,409);
const answer=event('truth-answer',{text:'Resposta privada da mesa'});r=await ok('community',target,answer);assert.equal(r.content.stage,'done');
assert.equal(db.prepare("SELECT SUM(amount) AS n FROM cd_xp WHERE user_id=? AND id LIKE 'truth:%'").get(target).n,7);
const xp=()=>db.prepare("SELECT SUM(amount) AS n FROM cd_xp WHERE id LIKE 'truth:%'").get().n;
const total=xp();r=await ok('community',target,answer);r=await ok('community',target,{action:'play-heartbeat',id:r.id});assert.equal(xp(),total);
await go('a','truth-next');assert.equal(r.content.current.spinner,'a');assert.equal(r.round,2);
const races=await Promise.all([call('community','a',event('truth-spin',{intensity:'Leve'})),call('community','a',event('truth-spin',{intensity:'Leve'}))]);assert.deepEqual(races.map(x=>x.status).sort(),[200,409]);r=races.find(x=>x.status===200);
let current=r.content.current;assert.notEqual(current.target,'a');assert.equal(current.questionId.split(':')[0],'Leve');assert(r.content.rotation>same.content.rotation);
await go(current.target,'truth-refuse');assert.equal(r.content.stage,'propose');assert.equal(xp(),total);
assert.equal((await call('community',current.target,event('truth-propose',{text:'Proposta errada'}))).status,403);
await go('a','truth-propose',{text:'Conte uma lembrança engraçada, se quiser.'});await go(current.target,'truth-accept');assert.equal(r.content.stage,'challenge');
assert.equal((await call('community',current.target,event('truth-confirm',{consent:true}))).status,403);
const confirmation=event('truth-confirm',{consent:true});r=await ok('community','a',confirmation);assert.equal(r.content.current.outcome,'fulfilled');assert.equal(xp()-total,14);
await ok('community','a',confirmation);assert.equal(xp()-total,14);
await go('e','truth-next');assert.equal(r.content.current.spinner,'e');assert.deepEqual(r.content.seats,['b','a','e']);
await go('e','truth-spin');current=r.content.current;await go(current.target,'truth-refuse');await go('e','truth-propose',{text:'Uma proposta opcional'});const beforeDecline=xp();await go(current.target,'truth-decline');assert.equal(xp(),beforeDecline);assert.equal(r.content.current.outcome,'declined');
assert.equal(r.history.length,3);assert.equal(r.history.find(x=>x.number===1).answer,'Resposta privada da mesa');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_posts').get().n,0);
assert.equal((await call('community?action=play-room&id='+r.id,'f')).status,403);
// Presence pauses the game and preserves the current rotation/round on reconnect.
await go('b','truth-next');const position=r.content.rotation;db.prepare('UPDATE cd_play_people SET last_seen=0 WHERE session_id=? AND user_id=?').run(r.id,'e');
r=await ok('community','b',{action:'play-heartbeat',id:r.id});assert.equal(r.state,'paused');
r=await ok('community','e',{action:'play-heartbeat',id:r.id});await go('b','play-resume');assert.equal(r.round,4);assert.equal(r.content.rotation,position);
// The daily cap is checked inside the same atomic batch as completion.
for(const id of r.content.seats){const total=db.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM cd_xp WHERE user_id=? AND reason='multiplayer'").get(id).n;db.prepare("INSERT INTO cd_xp VALUES(?,?,?,'multiplayer',?)").run('cap-fixture:'+id,id,60-total,Date.now());}
await go('b','truth-spin');await go(r.content.current.target,'truth-answer',{text:'Uma rodada no limite diário'});
for(const id of r.content.seats)assert.equal(db.prepare("SELECT SUM(amount) AS n FROM cd_xp WHERE user_id=? AND reason='multiplayer'").get(id).n,60);
await go('b','play-exit');
// Other modes preserve full couples; unlinking cancels a live room.
const two=await create();assert.equal((await ok('community','a',{action:'play-heartbeat',id:two.id})).people.length,2);
const four=await create('a',{mode:'couples',target:'c'});assert.equal((await ok('community','a',{action:'play-heartbeat',id:four.id})).people.length,4);
r=await ok('community','a',{action:'play-heartbeat',id:four.id});for(const id of ['a','b','c','d'])r=await ok('community',id,{action:'play-accept',id:r.id,consent:true});await go('a','play-start');await go('a','truth-spin');assert.notEqual(r.content.current.target,'a');assert.equal(r.content.rotation%360,r.content.seats.indexOf(r.content.current.target)*90);
await ok('account','a',{action:'leave'});assert.equal((await ok('community','b',{action:'play-heartbeat',id:four.id})).state,'cancelled');
await ok('account','b',{action:'delete-data'});assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_truth_rounds WHERE session_id=?').get(created.id).n,0);
const {truthDeck}=await import(moduleUrl('truth-deck'));for(const deck of Object.values(truthDeck))assert(deck.length>=100);
console.log('PASS: truth bottle seats/clockwise target, host and rotating turns, intensity deck, refusal/proposal/consent, per-action XP dedupe, concurrent spins, presence/reconnect, couples ACL, private history and deletion.');
