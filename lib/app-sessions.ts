// The provider owns refresh tokens. This registry stores only hashed device identifiers.
type Env={DB?:D1Database};
export class SessionError extends Error {constructor(public status:number,message:string){super(message)}}
const name='__Host-clima-device',day=86400000;
export const deviceToken=(r:Request)=>(r.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';
export async function digest(s:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');}
async function row(e:Env,q:string,...v:any[]){return (await e.DB!.prepare(q).bind(...v).all<any>()).results[0];}
function providerId(token:string){try{return JSON.parse(atob(token.split('.')[1].replaceAll('-','+').replaceAll('_','/'))).session_id||'';}catch{return '';}}
const valid=(s:any,u:string)=>s&&s.user_id===u&&!s.revoked_at&&s.expires_at>Date.now()&&s.absolute_expires_at>Date.now();
export async function checkSession(r:Request,e:Env,u:string,access:string){
 const token=deviceToken(r),pid=providerId(access);
 if(token){const s=await row(e,'SELECT * FROM cd_app_sessions WHERE id=?',await digest(token));if(!valid(s,u)||pid&&s.provider_id!==pid)throw new SessionError(401,'Sua sessão terminou. Entre novamente.');if(s.last_seen<Date.now()-60000)await e.DB!.prepare('UPDATE cd_app_sessions SET last_seen=?,expires_at=min(absolute_expires_at,?) WHERE id=? AND revoked_at IS NULL').bind(Date.now(),Date.now()+30*day,s.id).run();return s.id;}
 // Old cookies are upgraded on their next refresh. A tracked provider session cannot bypass revocation by dropping the device cookie.
 if(pid&&await row(e,'SELECT 1 FROM cd_app_sessions WHERE user_id=? AND provider_id=?',u,pid))throw new SessionError(401,'Entre novamente para continuar.');
 return null;
}
export async function establishSession(r:Request,e:Env,u:string,access:string,explicit=false){
 const old=deviceToken(r),now=Date.now(),pid=providerId(access)||await digest(access);
 let s=old?await row(e,'SELECT * FROM cd_app_sessions WHERE id=?',await digest(old)):null;
 if(!explicit&&!old&&providerId(access)&&await row(e,'SELECT 1 FROM cd_app_sessions WHERE user_id=? AND provider_id=?',u,pid))throw new SessionError(401,'Entre novamente para continuar.');
 if(!explicit&&old&&!valid(s,u))throw new SessionError(401,'Sua sessão terminou. Entre novamente.');
 if(explicit&&s){await revokeSession(r,e);s=null;}
 const token=s?old:crypto.randomUUID()+crypto.randomUUID(),id=await digest(token);
 const ua=r.headers.get('user-agent')||'',label=/iPhone|iPad/.test(ua)?'iPhone / iPad':/Android/.test(ua)?'Android':'Navegador';
 await e.DB!.prepare('INSERT INTO cd_app_sessions VALUES(?,?,?,?,?,?,?,NULL,?) ON CONFLICT(id) DO UPDATE SET provider_id=excluded.provider_id,last_seen=excluded.last_seen,expires_at=min(cd_app_sessions.absolute_expires_at,excluded.expires_at) WHERE cd_app_sessions.revoked_at IS NULL').bind(id,u,pid,now,now,now+30*day,now+90*day,label).run();
 if(explicit)await e.DB!.prepare("INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) SELECT ?,?,'','security','Um novo acesso à sua conta foi registrado.',? WHERE EXISTS(SELECT 1 FROM cd_app_sessions WHERE user_id=? AND id<>? AND revoked_at IS NULL AND expires_at>?)").bind('login:'+id,u,now,u,id,now).run();
 return `${name}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0,Math.floor((Math.min(s?.absolute_expires_at||now+90*day,now+30*day)-now)/1000))}`;
}
export async function revokeSession(r:Request,e:Env,user?:string){
 const id=await digest(deviceToken(r));
 await e.DB!.batch([e.DB!.prepare(`UPDATE cd_app_sessions SET revoked_at=? WHERE ${user?'user_id':'id'}=?`).bind(Date.now(),user||id),e.DB!.prepare(`DELETE FROM cd_push_subscriptions WHERE ${user?'user_id':'session_id'}=?`).bind(user||id)]);
}
export const clearDeviceCookie=()=>`${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
