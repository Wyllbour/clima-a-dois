import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';
import assert from 'node:assert/strict';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+file,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>{const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}};}};}};},async batch(stmts){db.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}};
const people={a:{id:'user-a',email:'wyllbour@gmail.com',email_confirmed_at:'2026-10-24',user_metadata:{name:'Wyllbour'}},b:{id:'user-b',email:'b@example.test',email_confirmed_at:'2026-10-24',user_metadata:{name:'Dani'}},c:{id:'user-c',email:'c@example.test',email_confirmed_at:'2026-10-24'},d:{id:'user-d',email:'d@example.test',email_confirmed_at:'2026-10-24'}};

const sessions=new Map(Object.entries(people).map(([key,user])=>[key,user]));
globalThis.fetch=async(url,init)=>{
 const token=init.headers.Authorization?.split(' ')[1];
 if(url.endsWith('/user'))return new Response(JSON.stringify(sessions.get(token)||{}),{status:sessions.has(token)?200:401});
 const body=JSON.parse(init.body||'{}');const entry=Object.entries(people).find(([,p])=>p.email===body.email);
 if(!entry)return new Response('{}',{status:400});
 const [key,user]=entry;
 if(key==='d')return new Response(JSON.stringify({user}));
 return new Response(JSON.stringify({access_token:key,refresh_token:'refresh'+key,expires_in:3600,user}));
};
const {moduleUrl}=await import('./module-loader.mjs');const {handleApp}=await import(moduleUrl('couple-service'));
const env={DB,SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'publishable'};
async function call(route,method='GET',body,who='a',origin='https://example.test'){
 return handleApp(new Request('https://example.test/api/'+route,{method,headers:{'Content-Type':'application/json',Origin:origin,...(who?{Cookie:'__Host-clima-access='+who}:{})},body:body?JSON.stringify(body):undefined}),env,route);
}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,await r.clone().text());return r.json();}
db.prepare('INSERT INTO cd_profiles(user_id,name) VALUES(?,?)').run(people.a.id,'Owner');
await ok('account');await ok('account','POST',{action:'create'});const invite=await ok('account','POST',{action:'invite'});
const friendCode=db.prepare('SELECT code FROM cd_social WHERE user_id=?').get(people.a.id).code;
const refused=await call('auth','POST',{action:'referral-info',code:friendCode},null);assert.equal(refused.status,403);assert.match((await refused.json()).error,/primeiro par/);
assert.equal((await ok('auth','POST',{action:'referral-info',code:invite.code},null)).type,'partner');
const signup=(who,code)=>({action:'signup',email:people[who].email,password:'secret-test',adult:true,name:'New partner',referralCode:code});
assert.equal((await call('auth','POST',signup('b',invite.code),null,'https://evil.example')).status,403);
const result=await ok('auth','POST',signup('b',invite.code),null);assert.equal(result.created,true);assert.equal(result.inviteType,'partner');
assert.equal(db.prepare('SELECT COUNT(*) n FROM cd_profiles WHERE user_id=?').get(people.b.id).n,0,'No admission before authenticated provider identity');
assert.equal((await call('auth','POST',signup('c',invite.code),null)).status,409,'One account reserves the pair invitation');
assert.equal((await call('account','GET',undefined,'c')).status,403,'Another account cannot reuse the reservation');
await ok('auth','POST',{action:'login',email:people.b.email,password:'secret-test',partnerInvite:invite.code},null);
const admitted=await ok('account','GET',undefined,'b');assert.equal(admitted.couple,null,'Pairing still requires explicit acceptance');
assert.equal(db.prepare('SELECT COUNT(*) n FROM cd_xp').get().n,0,'Pair admission grants no referral XP');
assert.equal(db.prepare('SELECT COUNT(*) n FROM cd_referrals').get().n,0);
const joined=await ok('account','POST',{action:'join',code:invite.code},'b');assert.equal(joined.couple.partner.name,'Owner');
assert.equal(db.prepare('SELECT COUNT(*) n FROM cd_partner_admissions').get().n,0);
assert.equal((await call('auth','POST',{action:'referral-info',code:invite.code},null)).status,400,'Consumed pair invitation rejected');
assert.equal((await ok('auth','POST',{action:'referral-info',code:friendCode},null)).type,'friend','Friend invitations still require a completed pair');
db.prepare('INSERT INTO cd_profiles(user_id,name) VALUES(?,?)').run(people.c.id,'Other owner');
await ok('account','POST',{action:'create'},'c');const revoked=await ok('account','POST',{action:'invite'},'c');
const unconfirmed=await ok('auth','POST',signup('d',revoked.code),null);assert.equal(unconfirmed.confirmation,true);
await ok('account','POST',{action:'revoke-invite'},'c');assert.equal((await call('account','GET',undefined,'d')).status,400);
assert.equal(db.prepare('SELECT COUNT(*) n FROM cd_profiles WHERE user_id=?').get(people.d.id).n,0,'Revoked invitation does not admit an account');
console.log('PASS: first partner signup/login, verified admission, explicit linking, one-use reservation, revoked invitations, no referral XP, and friend-pair restriction');
