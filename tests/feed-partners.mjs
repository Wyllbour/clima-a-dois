import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {moduleUrl} from './module-loader.mjs';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
const users=Object.fromEntries(['a','b','c','d'].map(id=>[id,{id,email:id+'@test.example',email_confirmed_at:'now',user_metadata:{name:'Teste '+id}}]));
globalThis.fetch=async(_url,init)=>{const u=users[init.headers.Authorization?.slice(7)];return new Response(JSON.stringify(u||{}),{status:u?200:401});};
const {handleApp}=await import(moduleUrl('couple-service'));
const env={universo_phase_a:'false',DB,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'public'};
async function call(route,who='a',body){const r=await handleApp(new Request('https://app.test/api/'+route,{method:body?'POST':'GET',headers:{Origin:'https://app.test','Content-Type':'application/json',Cookie:'__Host-clima-access='+who},body:body?JSON.stringify(body):undefined}),env,route.split('?')[0]);return {status:r.status,data:await r.json()};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
for(const id of Object.keys(users)){db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Teste '+id);await ok('account',id);await ok('game',id,{action:'preferences',adult:true});}
const couple=(await ok('account','a',{action:'create'})).couple.id;
const invite=await ok('account','a',{action:'invite'});await ok('account','b',{action:'join',code:invite.code});
assert.equal((await ok('account','b')).couple.id,couple);
assert.equal(db.prepare('SELECT COUNT(*) n FROM cd_friends').get().n,0);
const sent=await ok('social','a',{action:'post',text:'Registro individual permitido.'});
const own=(await ok('social?action=feed','a')).items[0];
assert.equal((await ok('social?action=feed','b')).items[0]?.id,own.id,'An active partner sees an individual post without friendship');
assert.equal(sent.id,own.id);assert.equal(sent.status,'published');
assert.equal((await ok('social?action=profile&id=a','b')).posts.items[0].id,own.id);
assert.equal((await ok('notifications?action=post&id='+own.id,'b')).post.id,own.id);
await ok('social','b',{action:'like',postId:own.id,liked:true});await ok('social','b',{action:'comment',postId:own.id,text:'Comentário do par.'});
assert.equal((await ok('social?action=feed','a')).items[0].comments[0].author.id,'b');
for(const stranger of ['c','d']){assert.equal((await ok('social?action=feed',stranger)).items.length,0);assert.equal((await call('notifications?action=post&id='+own.id,stranger)).status,404);assert.equal((await call('social',stranger,{action:'like',postId:own.id,liked:true})).status,403);}
await ok('social','a',{action:'request',target:'c'});await ok('social','c',{action:'accept',target:'a'});
assert.equal((await ok('social?action=feed','c')).items[0].id,own.id);
db.prepare("UPDATE cd_social SET visibility='private' WHERE user_id='a'").run();
for(const other of ['b','c']){assert.equal((await ok('social?action=feed',other)).items.length,0);assert.equal((await call('notifications?action=post&id='+own.id,other)).status,404);}
assert.equal((await ok('social?action=feed','a')).items.length,1);
db.prepare("UPDATE cd_social SET visibility='friends' WHERE user_id='a'").run();
await ok('social','b',{action:'block',target:'a'});assert.equal((await ok('social?action=feed','b')).items.length,0);assert.equal((await call('notifications?action=post&id='+own.id,'b')).status,404);await ok('social','b',{action:'unblock',target:'a'});
// Real routes with two independent simulated auth cookies; the external provider is mocked.
const experience=(await ok('game','a')).catalog[0];const activity=await ok('game','a',{action:'experience-done',id:experience.id,consent:true});await ok('game','b',{action:'complete',id:activity.id,consent:true});
const proposal=await ok('game','a',{action:'share',id:activity.id,text:'Uma lembrança boa.'});assert.equal(proposal.status,'pending_approval');
assert(!db.prepare('SELECT 1 FROM cd_posts WHERE id=?').get('activity-share:'+activity.id));
const pending=(await ok('social?action=feed','b')).pending.find(p=>p.id===activity.id);assert(pending);assert.equal(pending.approved,false);assert.equal(pending.status,'pending_approval');
assert.equal((await ok('social?action=feed','c')).pending.length,0);assert.equal((await ok('social?action=feed','d')).pending.length,0);
const notice=db.prepare("SELECT id FROM cd_notifications WHERE user_id='b' AND context=? AND kind='proposal' ORDER BY created_at DESC").get('activity:'+activity.id);assert(notice);
assert.equal((await ok('notifications','b',{action:'open',id:notice.id})).target.type,'activity');
assert.equal((await call('game','b',{action:'share',id:activity.id,text:pending.text,revision:'stale-revision'})).status,409);
const published=await ok('game','b',{action:'share',id:activity.id,text:pending.text,revision:pending.revision});assert.equal(published.status,'published');
for(const who of ['a','b']){const feed=await ok('social?action=feed',who);assert(feed.items.some(p=>p.id==='activity-share:'+activity.id));assert.equal(feed.pending.length,0);}
assert(!(await ok('social?action=feed','d')).items.some(p=>p.id==='activity-share:'+activity.id));
// A has no friendship with B: the active link is the only additional grant.
await ok('account','b',{action:'leave'});
assert.equal((await ok('social?action=feed','b')).items.some(p=>p.id===own.id),false);
assert.equal((await call('notifications?action=post&id='+own.id,'b')).status,404);
assert((await ok('social?action=feed','c')).items.some(p=>p.id===own.id),'Existing individual friendship keeps its existing visibility');
// Keyset pagination survives a new post inserted above the first page, including timestamp ties.
const time=Date.now()-10000;for(let i=0;i<45;i++)db.prepare('INSERT INTO cd_posts VALUES(?,?,?,?)').run('page-'+String(i).padStart(2,'0'),'a','Página '+i,time);
let page=await ok('social?action=feed','a'),ids=page.items.map(p=>p.id);assert(page.nextCursor);
await ok('social','a',{action:'post',text:'Nova publicação durante a paginação.'});
while(page.nextCursor){page=await ok('social?action=feed&cursor='+encodeURIComponent(page.nextCursor),'a');ids.push(...page.items.map(p=>p.id));}
assert.equal(ids.length,new Set(ids).size);assert.equal(ids.filter(id=>id.startsWith('page-')).length,45);
assert.equal((await call('social?action=feed&cursor=bad','a')).status,400);
assert.equal((await call('social?action=feed','')).status,401);
console.log('PASS: partner feed/profile/direct API without friendship; private/block/unlink ACL; consent pending and publishing; strangers; keyset pagination. Auth provider mocked, physical two-account check still required.');
