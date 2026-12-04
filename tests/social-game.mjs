import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';
import assert from 'node:assert/strict';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>{const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}};}};}};},async batch(stmts){db.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
const people={a:{id:'user-a',email:'wyllbour@gmail.com',email_confirmed_at:'2026-10-24',user_metadata:{name:'Wyllbour'}},b:{id:'user-b',email:'b@example.test',email_confirmed_at:'2026-10-24',user_metadata:{name:'Dani'}},c:{id:'user-c',email:'c@example.test',email_confirmed_at:'2026-10-24'},d:{id:'user-d',email:'d@example.test',email_confirmed_at:'2026-10-24'}};
const providerCalls=[];
globalThis.fetch=async(url,init)=>{providerCalls.push({url,init});const token=init.headers.Authorization?.split(' ')[1];if(url.endsWith('/user'))return new Response(JSON.stringify(people[token]||{}),{status:people[token]?200:401});if(url.includes('grant_type=password'))return new Response(JSON.stringify({access_token:'a',refresh_token:'refreshA',expires_in:3600}));if(url.includes('grant_type=refresh_token'))return new Response(JSON.stringify({access_token:'a',refresh_token:'refreshB',expires_in:3600}));return new Response('{}');};
const {moduleUrl}=await import('./module-loader.mjs');
const {handleApp}=await import(moduleUrl('couple-service'));
const env={universo_phase_a:'false',DB,SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'publishable'};
async function call(route='entries',method='GET',body,who='a',extra={}){const headers={'Content-Type':'application/json',Origin:'https://example.test',Cookie:who?'__Host-clima-access='+who+'; __Host-clima-refresh=refreshA':'',...extra};return handleApp(new Request('https://example.test/api/'+route,{method,headers,body:body?JSON.stringify(body):undefined}),env,route);}
async function json(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));return r.json();}
for(const p of Object.values(people))db.prepare('INSERT INTO cd_profiles(user_id,name) VALUES(?,?)').run(p.id,p.user_metadata?.name||'Pessoa');
const RealDate=Date;let clock='2026-11-01T16:00:00Z';globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[clock]));}static now(){return new RealDate(clock).getTime();}};
for(const who of Object.keys(people))await json('account','GET',undefined,who);
const social=async(who='a',body)=>json('social',body?'POST':'GET',body,who);
const game=async(who='a',body)=>{if(body?.action==='create'){const id='fixture:'+crypto.randomUUID(),config=db.prepare('SELECT individual,couple FROM cd_game_config WHERE kind=?').get(body.kind||'partner');db.prepare('INSERT INTO cd_experiences VALUES(?,NULL,?,?,?,?)').run(id,body.title,body.description,body.category,body.intensity||'Leve');db.prepare('INSERT INTO cd_catalog_updates VALUES(?,?,?,?,?)').run(id,0,body.kind||'partner',config.individual,config.couple);body={...body,catalogId:id};}return json('game',body?'POST':'GET',body,who);};
const profileBody=(name,username,visibility='public')=>({action:'profile',name,username,bio:'Bio',photo:'',visibility,showCouple:true});
for(const who of ['a','b','c','d']){await social(who,profileBody('Pessoa '+who,'usuario_'+who));await game(who,{action:'preferences',adult:true,notifications:true});}
// API routes with query strings use the same service routing discriminator.
async function query(route,query,who='a'){const req=new Request('https://example.test/api/'+route+'?'+query,{headers:{Cookie:'__Host-clima-access='+who}});const r=await handleApp(req,env,route);assert.equal(r.status,200,JSON.stringify(await r.clone().json()));return r.json();}
assert.equal((await query('social','action=search&q=%40usuario_b')).items[0].id,'user-b');
assert.equal((await query('social','action=search&q=Pessoa')).items.length,4);
assert.equal((await call('social','POST',profileBody('Duplicate','usuario_a'),'b')).status,409);
assert.equal((await call('social','POST',{...profileBody('A','usuario_a'),photo:'data:image/svg+xml;base64,PHN2Zz4='})).status,400);
await social('a',{...profileBody('A','usuario_a'),photo:'data:image/jpeg;base64,/9j/2Q=='});assert.match((await social()).me.photo,/jpeg/);
await json('account','POST',{action:'create'});const invite=await json('account','POST',{action:'invite'});await json('account','POST',{action:'join',code:invite.code},'b');
const code=(await social()).me.code;assert.equal((await json('auth','POST',{action:'referral-info',code},null)).name,'A');assert.equal((await call('auth','POST',{action:'referral-info',code:'bad'},null)).status,400);
assert.equal((await call('auth','POST',{action:'signup',email:'new@example.test',password:'abc123'},null)).status,400);
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,init)=>{if(url.includes('/signup')){const body=JSON.parse(init.body);people.e={id:'user-e',email:body.email,email_confirmed_at:'now',user_metadata:{name:'Novo'}};return new Response(JSON.stringify({user:people.e,access_token:'e',refresh_token:'refreshE'}));}return originalFetch(url,init)};
await json('auth','POST',{action:'signup',email:'new@example.test',password:'abc123',referralCode:code,adult:true},null);
assert.equal((await social()).me.xp,0,'A signup click alone does not award XP');
await json('account','GET',undefined,'e');await json('account','GET',undefined,'e');
assert.equal((await social()).me.xp,10);assert.equal((await social()).referralCount,1);assert.equal((await social()).friends.find(x=>x.id==='user-e').relationship,'friends');
assert.equal((await call('auth','POST',{action:'signup',email:'new@example.test',password:'abc123',referralCode:code,adult:true},null)).status,400);
await social('a',{action:'request',target:'user-c'});assert.equal((await social('c')).friends.find(x=>x.id==='user-a').relationship,'received');await social('c',{action:'accept',target:'user-a'});
await social('a',{action:'post',text:'Publicação de teste'});const post=(await query('social','action=feed','c')).items[0];assert.equal(post.author.photo,(await social()).me.photo);
await social('c',{action:'comment',postId:post.id,text:'Comentário'});await social('c',{action:'like',postId:post.id,liked:true});assert.equal((await query('social','action=feed','c')).items[0].comments[0].author.username,'usuario_c');assert.equal((await query('social','action=feed','b')).items.length,1,'The active partner does not need an individual friendship');
await social('a',{action:'block',target:'user-c'});assert.equal((await query('social','action=feed','c')).items.length,0);assert.equal((await call('social','POST',{action:'comment',postId:post.id,text:'bloqueado'},'c')).status,403);await social('a',{action:'unblock',target:'user-c'});await social('a',{action:'request',target:'user-c'});await social('c',{action:'accept',target:'user-a'});

await json('account','POST',{action:'create'},'c');const invite2=await json('account','POST',{action:'invite'},'c');await json('account','POST',{action:'join',code:invite2.code},'d');
await social('a',{action:'couple-request',target:'user-c'});const cf=(await social('b')).coupleRequests[0];for(const who of ['b','c','d'])await social(who,{action:'couple-approve',id:cf.id});assert.equal((await social('a')).coupleRequests[0].accepted,true);
await social('a',{action:'couple-photo',photo:'data:image/jpeg;base64,/9j/2Q=='});const cp=(await social('b')).couplePhoto;assert.equal(cp.photo,'');assert.equal((await call('social','POST',{action:'approve-photo',revision:cp.revision})).status,409);await social('b',{action:'approve-photo',revision:cp.revision});assert.match((await social('a')).couplePhoto.photo,/jpeg/);
const proposal={action:'create',kind:'partner',title:'Um encontro',description:'Planejar juntos',category:'Romântico',intensity:'Leve',visibility:'private'};
const a=await game('a',proposal);assert.equal((await game('b')).activities.find(x=>x.id===a.id).status,'proposed');assert.equal((await game('c')).activities.length,0);assert.equal((await call('game','POST',{action:'accept',id:a.id,consent:true},'c')).status,403);
await game('b',{action:'accept',id:a.id,consent:true});const next=await game('a',proposal);assert.equal((await call('game','POST',{action:'accept',id:next.id,consent:true},'b')).status,409);
assert.equal((await game('b')).individual.xp,0);await game('b',{action:'complete',id:a.id,consent:true});assert.equal((await game('b')).individual.xp,0);
await Promise.all([game('a',{action:'confirm',id:a.id,consent:true}),game('a',{action:'confirm',id:a.id,consent:true})]);assert.equal((await game('b')).individual.xp,40);assert.equal((await game('a')).couple.xp,20);
const x=(await game('a')).catalog[0];await game('a',{action:'mark',id:x.id,favorite:true,wish:true});assert.equal((await game('a')).catalog.find(v=>v.id===x.id).favorite,1);
const exp=await game('a',{action:'experience-done',id:x.id,consent:true});await game('b',{action:'complete',id:exp.id,consent:true});assert.equal((await game('b')).individual.xp,70);assert.equal((await game('a')).couple.xp,70);
const exp2=await game('a',{action:'experience-done',id:x.id,consent:true});await game('b',{action:'complete',id:exp2.id,consent:true});assert.equal((await game('b')).individual.xp,70,'Repeated experience awards no XP');
clock='2026-11-02T16:00:00Z';const friend=await game('a',{...proposal,kind:'friend',target:'user-c',visibility:'social'});await game('c',{action:'accept',id:friend.id,consent:true});await game('c',{action:'complete',id:friend.id,consent:true});await game('a',{action:'confirm',id:friend.id,consent:true});assert.equal((await game('c')).individual.xp,20);assert.equal((await game('c')).couple.xp,0);
clock='2026-11-03T16:00:00Z';const joint=await game('a',{...proposal,kind:'joint'});await game('a',{action:'accept',id:joint.id,consent:true});await game('b',{action:'accept',id:joint.id,consent:true});await game('a',{action:'complete',id:joint.id,consent:true});assert.equal((await game('a')).couple.xp,70);await game('b',{action:'complete',id:joint.id,consent:true});assert.equal((await game('a')).couple.xp,110);
clock='2026-11-04T16:00:00Z';const ca=await game('a',{...proposal,kind:'friend-couple',target:'user-c',visibility:'social'});for(const who of ['c','d'])await game(who,{action:'accept',id:ca.id,consent:true});for(const who of ['c','d'])await game(who,{action:'complete',id:ca.id,consent:true});await game('a',{action:'confirm',id:ca.id,consent:true});assert.equal((await game('c')).couple.xp,20);
assert.equal((await call('game','POST',{action:'config',kind:'partner',individual:200,couple:200},'b')).status,403);
db.prepare('INSERT INTO cd_game_admins VALUES(?)').run('user-a');await game('a',{action:'config',kind:'partner',individual:41,couple:21});await game('a',{action:'reverse',id:a.id});await game('a',{action:'reverse',id:a.id});assert.equal((await game('b')).individual.xp,55,'Estorno is exactly once');
await json('account','POST',{action:'leave'},'b');assert.equal((await game('b')).activities.length,0);assert.equal((await call('game','POST',{action:'complete',id:joint.id,consent:true},'b')).status,400);
assert.equal((await query('social','action=ranking')).items[0].xp>=0,true);
console.log('PASS: profiles/photos/search/privacy/referral +10 exactly once/friendships/blocking/feed photos/couple consent/two couples/challenges/daily lock/XP confirmations/concurrency/experience dedupe/ranking/admin reversal/unlink isolation');
