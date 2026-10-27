import{readFileSync,readdirSync}from'node:fs';
import{DatabaseSync}from'node:sqlite';
import assert from'node:assert/strict';
import{moduleUrl}from'./module-loader.mjs';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){return{bind(...args){return{all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
const users=Object.fromEntries(['a','b','c'].map(id=>[id,{id,email:id+'@test.example',email_confirmed_at:'now',user_metadata:{name:'Teste '+id}}]));
globalThis.fetch=async(_url,init)=>{const u=users[init.headers.Authorization?.slice(7)];return new Response(JSON.stringify(u||{}),{status:u?200:401});};
const{handleApp}=await import(moduleUrl('couple-service')),{notification}=await import(moduleUrl('social-service'));
const env={universo_phase_a:'false',DB,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'public'};
async function call(route,user='a',body,origin='https://app.test'){const r=await handleApp(new Request('https://app.test/api/'+route,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',Cookie:'__Host-clima-access='+user},body:body?JSON.stringify(body):undefined}),env,route.split('?')[0]);return{status:r.status,data:await r.json()};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
for(const id of Object.keys(users)){db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Teste '+id);await ok('account',id);}
const initial=await ok('notifications');assert.deepEqual(initial.items,[]);assert.equal(initial.unreadCount,0);
const now=Date.now();for(let i=0;i<125;i++)db.prepare('INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES(?,?,?,?,?,?)').run('a-'+String(i).padStart(3,'0'),'a','c','proposal','PRIVATE_QUESTION_AND_ANSWER',now-10000-i);
db.prepare('INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES(?,?,?,?,?,?)').run('b-secret','b','c','system','OTHER_ACCOUNT_SECRET',now-1000);
assert.equal((await ok('notifications?action=count')).unreadCount,125);assert.equal((await ok('social')).unreadCount,125,'Badge count is not limited to the latest hundred');
let page=await ok('notifications');assert.equal(page.items.length,20);assert.equal(page.unreadCount,125);assert(!JSON.stringify(page).includes('PRIVATE_QUESTION'));assert(!JSON.stringify(page).includes('OTHER_ACCOUNT_SECRET'));
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_notifications WHERE user_id='a' AND read=1").get().n,0,'Opening the inbox never marks all as read');
const collected=[...page.items];while(page.nextCursor){page=await ok('notifications?cursor='+encodeURIComponent(page.nextCursor));collected.push(...page.items);}assert.equal(collected.length,125);assert.equal(new Set(collected.map(n=>n.id)).size,125);assert(collected.every(n=>n.id.startsWith('a-')));
assert.equal((await call('notifications?cursor=bad')).status,400);
assert.equal((await call('notifications','a',{action:'read',id:'b-secret'})).status,404);assert.equal((await ok('notifications','b')).items.length,1);
assert.equal((await call('notifications','a',{action:'read',id:'a-000'},'https://evil.test')).status,403);
await ok('notifications','a',{action:'read',id:'a-000'});await ok('notifications','a',{action:'read',id:'a-000'});assert.equal((await ok('notifications?action=count')).unreadCount,124);assert(!(await ok('notifications?filter=unread')).items.some(n=>n.id==='a-000'));
// History is independent from channel preferences.
db.prepare('INSERT INTO cd_game_preferences VALUES(?,?,0)').run('a',now);await notification(env,'channel-independent','a','c','proposal','PRIVATE_ACTIVITY');assert(db.prepare('SELECT 1 FROM cd_notifications WHERE id=?').get('channel-independent'));
await ok('notifications','a',{action:'read-all'});assert.equal((await ok('notifications?action=count')).unreadCount,0);await ok('notifications','a',{action:'read-all'});assert.equal((await ok('notifications','b')).unreadCount,1);
// A message belongs to its recipient, even in a shared couple, and resolves its exact conversation.
const couple=(await ok('account','a',{action:'create'})).couple.id;db.prepare("INSERT INTO cd_members VALUES(?,?,'partner')").run('b',couple);
await ok('chat','a',{id:crypto.randomUUID(),coupleId:couple,text:'PRIVATE_CHAT_TEXT'});
const message=(await ok('notifications','b')).items.find(n=>n.kind==='message');assert(message);assert(!JSON.stringify(message).includes('PRIVATE_CHAT_TEXT'));
let opened=await ok('notifications','b',{action:'open',id:message.id});assert.equal(opened.target.type,'couple-chat');assert.equal(opened.target.id,couple);assert.equal((await call('notifications','a',{action:'open',id:message.id})).status,404);
opened=await ok('notifications','b',{action:'open',id:message.id});assert.equal(opened.available,true,'Read notices remain navigable');
db.prepare("INSERT INTO cd_friends(low,high,requester,status,source,created_at) VALUES('a','c','a','accepted','test',?)").run(now);
const chat=await ok('community','a',{action:'chat-create',kind:'direct',target:'c'});await ok('community','a',{action:'chat-send',id:chat.id,messageId:crypto.randomUUID(),text:'PRIVATE_DIRECT_MESSAGE'});
const direct=(await ok('notifications','c')).items.find(n=>n.kind==='message');assert.equal((await ok('notifications','c',{action:'open',id:direct.id})).target.id,chat.id);
// Real feed events dedupe and recheck publication privacy before revealing post content.
await ok('social','a',{action:'post',text:'PRIVATE_POST_BODY'});const post=db.prepare("SELECT id FROM cd_posts WHERE user_id='a' ORDER BY created_at DESC LIMIT 1").get();
await ok('social','c',{action:'like',postId:post.id,liked:true});await ok('social','c',{action:'like',postId:post.id,liked:false});await ok('social','c',{action:'like',postId:post.id,liked:true});
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_notifications WHERE kind='feed-like' AND user_id='a'").get().n,1);
await ok('social','c',{action:'comment',postId:post.id,text:'PRIVATE_COMMENT_TEXT'});const feedNotice=(await ok('notifications','a')).items.find(n=>n.kind==='feed-comment');assert(feedNotice);assert(!JSON.stringify(feedNotice).includes('PRIVATE_COMMENT_TEXT'));
assert.equal((await ok('notifications','a',{action:'open',id:feedNotice.id})).target.id,post.id);assert.equal((await ok('notifications?action=post&id='+post.id,'a')).post.body,'PRIVATE_POST_BODY');
assert.equal((await call('notifications?action=post&id='+post.id,'b')).status,200,'An active partner can open the permitted post without a friendship');
db.prepare("UPDATE cd_social SET visibility='private' WHERE user_id='a'").run();
assert.equal((await call('notifications?action=post&id='+post.id,'b')).status,404);
db.prepare("UPDATE cd_social SET visibility='friends' WHERE user_id='a'").run();
db.prepare('DELETE FROM cd_posts WHERE id=?').run(post.id);const gone=await ok('notifications','a',{action:'open',id:feedNotice.id});assert.equal(gone.available,false);assert.equal(gone.message,'Esse conteúdo não está mais disponível');assert.equal('target'in gone,false);
db.prepare('INSERT INTO cd_blocks VALUES(?,?)').run('c','a');assert(!(await ok('notifications','c')).items.some(n=>n.id===direct.id));assert.equal((await call('notifications','c',{action:'open',id:direct.id})).status,404);db.prepare('DELETE FROM cd_blocks').run();
const catalogId=db.prepare("SELECT experience_id FROM cd_catalog_updates WHERE mode='partner' LIMIT 1").get().experience_id;
const activity=await ok('game','a',{action:'create',kind:'partner',catalogId,title:'PRIVATE_ACTIVITY_TITLE',description:'PRIVATE_DESCRIPTION',category:'Romântico',intensity:'Leve',visibility:'private'});
const activityNotice=db.prepare("SELECT id FROM cd_notifications WHERE user_id='b' AND context=?").get('activity:'+activity.id);assert(activityNotice);assert.equal((await ok('notifications','b',{action:'open',id:activityNotice.id})).target.id,activity.id);
// Room invitations and turns use the same authorization path as the game.
db.prepare('INSERT INTO cd_game_preferences VALUES(?,?,1)').run('b',now);db.prepare('UPDATE cd_game_preferences SET notifications=1 WHERE user_id=?').run('a');
const room='room-test';db.prepare("INSERT INTO cd_play_sessions(id,host,couple_id,game,mode,intensity,state,content,updated_at,expires_at) VALUES(?,?,?,'dice','couple','Leve','waiting','{}',?,?)").run(room,'a',couple,now,now+3600000);
for(const id of ['a','b'])db.prepare('INSERT INTO cd_play_people VALUES(?,?,?,1,?)').run(room,id,couple,now);
db.prepare("INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES(?,?,'a','play-invite','PRIVATE_GAME_TITLE',?)").run('play-invite:'+room+':b','b',now);
assert.equal((await ok('notifications','b',{action:'open',id:'play-invite:'+room+':b'})).target.id,room);
db.prepare("UPDATE cd_play_sessions SET state='expired' WHERE id=?").run(room);assert.equal((await ok('notifications','b',{action:'open',id:'play-invite:'+room+':b'})).available,false);
await ok('account','a',{action:'leave'});assert.equal((await ok('notifications','b',{action:'open',id:message.id})).available,false);
// Newer incoming events remain unread when read-all uses its server-time boundary.
db.prepare("INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES('new-arrival','a','','system','safe',?)").run(Date.now()+60000);
await ok('notifications','a',{action:'read-all'});assert.equal((await ok('notifications?action=count','a')).unreadCount,1);
db.prepare("INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES('earned:activity:old:a','a','','xp','safe',?),('xp:old:a','a','','xp','safe',?)").run(now,now);const deduped=await ok('notifications');assert(deduped.items.some(n=>n.id==='earned:activity:old:a'));assert(!deduped.items.some(n=>n.id==='xp:old:a'));assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_notifications WHERE id IN('earned:activity:old:a','xp:old:a')").get().n,2,'Legacy duplicate is hidden, not deleted');
console.log('PASS: individual notification inbox, safe summaries, count beyond 100, cursor pagination, CSRF, idempotent read/read-all, no read-on-visit, independent history/channel settings, exact chat/post/room targets, feed deduplication, blocked/expired/unlinked permissions and concurrent incoming events.');
