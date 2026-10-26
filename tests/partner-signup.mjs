import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {moduleUrl} from './module-loader.mjs';
const db=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
const DB={prepare(sql){return {bind(...args){return {all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},async batch(stmts){db.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}};
const users={},providerCalls=[];let afterSignup=null,unconfirmed=false,sequence=0;
globalThis.fetch=async(url,init)=>{providerCalls.push(url);if(url.includes('/signup?')){const b=JSON.parse(init.body),id=b.email.split('@')[0];users[id]={id,email:b.email,user_metadata:b.data,...(!unconfirmed?{email_confirmed_at:'now'}:{})};if(afterSignup){afterSignup();afterSignup=null;}return new Response(JSON.stringify(unconfirmed?users[id]:{user:users[id],access_token:id,refresh_token:'refresh_'+id,expires_in:3600}));}const user=users[init.headers.Authorization?.split(' ')[1]];return new Response(JSON.stringify(user||{}),{status:user?200:401});};
const {handleApp}=await import(moduleUrl('couple-service')),env={DB,SUPABASE_URL:'https://auth.example.test',SUPABASE_PUBLISHABLE_KEY:'test'};
async function call(route,who,body){const r=await handleApp(new Request('https://app.test/api/'+route,{method:body?'POST':'GET',headers:{Origin:'https://app.test','Content-Type':'application/json','cf-connecting-ip':'case-'+sequence++,Cookie:who?'__Host-clima-access='+who:''},body:body?JSON.stringify(body):undefined}),env,route.split('?')[0]);return {status:r.status,data:await r.json(),cookies:r.headers.get('set-cookie')};}
async function ok(route,who,body){const r=await call(route,who,body);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
async function host(id){users[id]={id,email:id+'@example.test',email_confirmed_at:'now',user_metadata:{name:'Anfitrião de teste'}};db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id,'Anfitrião de teste');await ok('account',id);await ok('account',id,{action:'create'});return ok('account',id,{action:'invite'});}
const signup=(id,code)=>call('auth',null,{action:'signup',name:'Pessoa de teste',email:id+'@example.test',password:'synthetic-password',referralCode:code,adult:true});
const invite=await host('owner');
const socialCode=(await ok('social','owner')).me.code;
assert.equal((await call('auth',null,{action:'referral-info',code:socialCode})).status,403);
const info=await ok('auth',null,{action:'referral-info',code:invite.code});assert.equal(info.kind,'partner');
const count=providerCalls.length;assert.equal((await signup('bad','INVALID')).status,400);assert.equal(providerCalls.length,count);
unconfirmed=true;const registered=await signup('partner',invite.code);assert.equal(registered.status,200);assert.equal(registered.data.confirmation,true);assert.equal(registered.cookies,null);
assert.equal((await call('account','partner')).status,401); // Confirmation remains controlled by Auth.
users.partner.email_confirmed_at='now';unconfirmed=false;
const own=await ok('account','partner');assert.equal(own.couple,null);
assert.deepEqual((await ok('entries','partner')).partner,{});assert.equal((await call('chat','partner')).status,403);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_referrals').get().n,0);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_xp WHERE reason='referral'").get().n,0);
const joined=await ok('account','partner',{action:'join',code:invite.code});assert.equal(joined.couple.partner.id,'owner');
assert.equal((await signup('extra',invite.code)).status,400);
users.stranger={id:'stranger',email:'stranger@example.test',email_confirmed_at:'now',user_metadata:{partner_invitation:invite.code}};
assert.equal((await call('account','stranger')).status,403);
for(const scenario of ['revoked','expired','consumed','left']){
  const invitation=await host('host_'+scenario),who='new_'+scenario;assert.equal((await signup(who,invitation.code)).status,200);
  if(scenario==='revoked')await ok('account','host_'+scenario,{action:'revoke-invite'});
  if(scenario==='expired')db.prepare('UPDATE cd_invites SET expires_at=0 WHERE couple_id=(SELECT couple_id FROM cd_members WHERE user_id=?)').run('host_'+scenario);
  if(scenario==='left')await ok('account','host_'+scenario,{action:'leave'});
  if(scenario==='consumed'){users.already={id:'already',email:'already@example.test',email_confirmed_at:'now'};db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run('already','Pessoa já cadastrada');await ok('account','already',{action:'join',code:invitation.code});}
  assert.equal((await call('account',who)).status,403,scenario+' must revoke admission before first entry');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_profiles WHERE user_id=?').get(who).n,0);
}
const race=await host('host_race');afterSignup=()=>db.prepare('DELETE FROM cd_invites WHERE couple_id=(SELECT couple_id FROM cd_members WHERE user_id=?)').run('host_race');
assert.equal((await signup('racing',race.code)).status,409);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_partner_signups WHERE user_id=?').get('racing').n,0);
assert.equal((await call('account','racing')).status,403);
const previousFetch=globalThis.fetch;globalThis.fetch=async(url,init)=>{if(url.includes('grant_type=password')){const data=JSON.parse(init.body),id=data.email.split('@')[0];return new Response(JSON.stringify({access_token:id,refresh_token:'refresh_'+id,expires_in:3600}));}return previousFetch(url,init);};
const replacement=await ok('account','host_expired',{action:'invite'});
await ok('auth',null,{action:'login',email:'new_expired@example.test',password:'synthetic-password',referralCode:replacement.code});
assert.equal((await ok('account','new_expired')).couple,null); // A fresh invite recovers an existing Auth-only account.
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_referrals').get().n,0);
console.log('PASS: solo owner can admit partner signup without social referral; explicit linking, no referral XP, verified identity, revocation/expiry/capacity and signup race remain enforced.');
