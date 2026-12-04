import{DatabaseSync}from'node:sqlite';
import{readFileSync,readdirSync}from'node:fs';
import{createRequire}from'node:module';
const require=createRequire(import.meta.resolve('wrangler/package.json'));
export const {build}=require('esbuild'),{Miniflare}=require('miniflare');
export async function seedDatabase(db){
 const source=new DatabaseSync(':memory:');for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())source.exec(readFileSync('drizzle/'+file,'utf8'));
 const schema=source.prepare("SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END,rowid").all();
 for(const item of schema.filter(s=>s.type!=='trigger'))await db.prepare(item.sql).run();
 const inserts=[];for(const table of schema.filter(s=>s.type==='table'))for(const row of source.prepare('SELECT * FROM '+table.name).all())inserts.push(db.prepare('INSERT INTO '+table.name+' VALUES('+Object.keys(row).map(()=>'?').join(',')+')').bind(...Object.values(row)));
 for(let i=0;i<inserts.length;i+=50)await db.batch(inserts.slice(i,i+50));
 for(const item of schema.filter(s=>s.type==='trigger'))await db.prepare(item.sql).run();source.close();
 const now=Date.now();for(const id of ['a','b','c','d','e','x']){
  await db.prepare('INSERT INTO cd_profiles VALUES(?,?)').bind(id,'Conta fictícia '+id.toUpperCase()).run();
  await db.prepare('INSERT INTO cd_game_preferences VALUES(?,?,1)').bind(id,now).run();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('device-'+id))),v=>v.toString(16).padStart(2,'0')).join('');
  await db.prepare('INSERT INTO cd_app_sessions VALUES(?,?,?,?,?,?,?,NULL,?)').bind(hash,id,'fake-provider-'+id,now,now,now+86400000,now+86400000,'Fixture').run();
 }
 for(const [pair,ids]of [['pair-a',['a','b']],['pair-c',['c','d']]]){await db.prepare('INSERT INTO cd_couples VALUES(?,?)').bind(pair,now).run();for(const [i,id] of ids.entries())await db.prepare('INSERT INTO cd_members VALUES(?,?,?)').bind(id,pair,i===0?'owner':'partner').run();}
 for(const a of ['a','b'])for(const b of ['c','d','e'])await db.prepare("INSERT INTO cd_friends(low,high,requester,status,source,created_at) VALUES(?,?,?,'accepted','fixture',?)").bind(a,b,a,now).run();
 await db.prepare('INSERT INTO cd_couple_friends VALUES(?,?,?,?,?)').bind('fixture-friends','pair-a','pair-c',JSON.stringify(['a','b','c','d']),now).run();
 for(const id of ['a','b','c','d'])await db.prepare('INSERT INTO cd_couple_approvals VALUES(?,?)').bind('fixture-friends',id).run();
}
export async function makeRuntime({preview=false,faults=false,phaseA=false}={}){
 let script=preview?`import worker from './cloudflare/worker';export{PrivateGameRoom}from'./cloudflare/private-game-room';export default{...worker,async fetch(req,env,ctx){const u=new URL(req.url);if(u.pathname.startsWith('/__preview/')){const who=u.pathname.split('/').at(-1);return new Response(null,{status:302,headers:{Location:'/privado','Set-Cookie':'preview_user='+(['a','b','c','d','e'].includes(who)?who:'a')+'; Path=/; SameSite=Lax'}});}const who=(req.headers.get('cookie')||'').match(/preview_user=([abcde])/)?.[1]||'a';const headers=new Headers(req.headers);headers.set('cookie','__Host-clima-access='+who+'; __Host-clima-device=device-'+who);return worker.fetch(new Request(req,{headers}),env,ctx);}};`:`export{default,PrivateGameRoom}from'./cloudflare/worker';`;
 if(faults)script=`import worker from './cloudflare/worker';import {PrivateGameRoom as BaseRoom} from './cloudflare/private-game-room';
export class PrivateGameRoom extends BaseRoom{constructor(ctx,env){const original=env.DB,commits=new WeakSet();super(ctx,{...env,DB:{prepare:q=>{const statement=original.prepare(q),bind=statement.bind.bind(statement);statement.bind=(...values)=>{const bound=bind(...values);if(q.startsWith('INSERT INTO cd_pg_events'))commits.add(bound);return bound;};return statement;},batch:async statements=>{if(statements.some(s=>commits.has(s))&&ctx.storage.sql.exec('SELECT armed FROM synthetic_fault WHERE id=1').toArray()[0]?.armed){ctx.storage.sql.exec('UPDATE synthetic_fault SET armed=0 WHERE id=1');throw Error('Synthetic D1 outage');}return original.batch(statements);}}});ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS synthetic_fault(id integer PRIMARY KEY,armed integer)');}armFailure(){this.ctx.storage.sql.exec('INSERT INTO synthetic_fault VALUES(1,1) ON CONFLICT(id) DO UPDATE SET armed=1');return true;}}
export default{...worker,async fetch(req,env,ctx){const url=new URL(req.url);if(url.pathname==='/__synthetic_fault'){await env.PRIVATE_ROOMS.getByName(url.searchParams.get('room')).armFailure();return Response.json({armed:true});}return worker.fetch(req,env,ctx);}};`;
 const out=await build({stdin:{contents:script,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',external:['cloudflare:workers']});
 const mf=new Miniflare({modules:true,script:out.outputFiles[0].text,compatibilityDate:'2026-05-15',durableObjects:{PRIVATE_ROOMS:{className:'PrivateGameRoom',useSQLite:true}},d1Databases:['DB'],bindings:{universo_phase_a:phaseA?'true':'false',SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'public-fixture'},serviceBindings:preview?{ASSETS:async req=>{const url=new URL(req.url),path=url.pathname==='/index.html'?'index.html':url.pathname.slice(1);if(path.includes('..'))return new Response('',{status:404});try{return new Response(readFileSync('public/'+path),{headers:{'Content-Type':path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':path.endsWith('.png')?'image/png':'text/html'}});}catch{return new Response('',{status:404});}}}:undefined,outboundService:async req=>{const id=req.headers.get('authorization')?.slice(7);return new Response(JSON.stringify(id&&['a','b','c','d','e','x'].includes(id)?{id,email:id+'@example.test',email_confirmed_at:'now',user_metadata:{name:'Conta fictícia '+id.toUpperCase()}}:{}),{status:id?200:401});}});
 const db=await mf.getD1Database('DB');await seedDatabase(db);if(preview)for(const id of ['a','b','c','d','e'])await mf.dispatchFetch('http://preview.test/api/account',{headers:{Cookie:'__Host-clima-access='+id+'; __Host-clima-device=device-'+id}});return {mf,db};
}
