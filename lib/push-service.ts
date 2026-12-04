import {openNotification} from './notification-service';
import {canPost} from './social-service';
import {activityAccess} from './game-service';
import {buildPushPayload,type PushSubscription} from '@block65/webcrypto-web-push';
import {digest,deviceToken,establishSession,checkSession,SessionError} from './app-sessions';
import {privateChat,room} from './community-service';
export type PushEnv={DB?:D1Database;VAPID_PUBLIC_KEY?:string;VAPID_PRIVATE_KEY?:string;VAPID_SUBJECT?:string;PUSH_ENCRYPTION_KEY?:string};
type Env=PushEnv;type Notice={id:string;user_id:string;actor:string;kind:string;context:string;entity_id:string;created_at:number;read:number};
const q=(e:Env,s:string,...v:any[])=>e.DB!.prepare(s).bind(...v);
const rows=async(e:Env,s:string,...v:any[])=>(await q(e,s,...v).all<any>()).results;
const one=async(e:Env,s:string,...v:any[])=>(await rows(e,s,...v))[0];
const fail=(s:string,n=400):never=>{throw new SessionError(n,s);};
export const pushDefaults={enabled:true,conversations:true,feed:true,invites:true,games:true,xp:true,live:false,preview:false,sound:true,vibrate:false,quiet:false,quietStart:'22:00',quietEnd:'07:00',timeZone:'America/Cuiaba'};
async function preferences(e:Env,u:string){const r=await one(e,'SELECT preferences FROM cd_push_preferences WHERE user_id=?',u);const p={...pushDefaults,...(r?JSON.parse(r.preferences):{})} as typeof pushDefaults;if((await one(e,'SELECT notifications FROM cd_game_preferences WHERE user_id=?',u))?.notifications===0)p.games=false;return p;}
function category(n:Notice){if(n.kind.startsWith('feed-')||n.kind==='post-published')return 'feed';if(['proposal','accepted','completed','confirmed','cancel','reject','defer'].includes(n.kind))return 'games';return n.kind==='message'?'conversations':n.kind==='xp'?'xp':n.kind==='live'?'live':/play|activity|catalog|challenge/.test(n.kind)?'games':'invites';}
export function quietNow(p:typeof pushDefaults,now=Date.now()){if(!p.quiet||p.quietStart===p.quietEnd)return false;const time=new Intl.DateTimeFormat('en-GB',{timeZone:p.timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now));return p.quietStart<p.quietEnd?time>=p.quietStart&&time<p.quietEnd:time>=p.quietStart||time<p.quietEnd;}
const decode=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
const encode=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
async function key(e:Env){if(!e.PUSH_ENCRYPTION_KEY)fail('Notificações em preparação.',503);return crypto.subtle.importKey('raw',decode(e.PUSH_ENCRYPTION_KEY!),{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function protectSubscription(e:Env,s:PushSubscription){const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(e),new TextEncoder().encode(JSON.stringify(s)));return encode(iv)+'.'+encode(new Uint8Array(encrypted));}
async function unprotect(e:Env,s:string):Promise<PushSubscription>{const [iv,data]=s.split('.');return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await key(e),decode(data))));}
export async function validateSubscription(value:any):Promise<PushSubscription>{
 try{const u=new URL(value.endpoint),host=u.hostname;if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||value.endpoint.length>2048||!(host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host==='web.push.apple.com'||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com')))throw Error();
  if(!/^[A-Za-z0-9_-]+={0,2}$/.test(value.keys?.p256dh)||!/^[A-Za-z0-9_-]+={0,2}$/.test(value.keys?.auth)||decode(value.keys.auth).length!==16||decode(value.keys.p256dh).length!==65)throw Error();
  await crypto.subtle.importKey('raw',decode(value.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]);
  if(value.expirationTime!=null&&(!Number.isFinite(value.expirationTime)||value.expirationTime<=Date.now()))throw Error();
  return {endpoint:value.endpoint,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth},expirationTime:value.expirationTime??null};
 }catch{return fail('Assinatura inválida. Ative novamente neste aparelho.');}
}
async function contextAllowed(e:Env,u:string,context:string){
 if(context.startsWith('couple:'))return !!await one(e,'SELECT 1 FROM cd_members WHERE user_id=? AND couple_id=? AND (SELECT COUNT(*) FROM cd_members WHERE couple_id=?)=2',u,context.slice(7),context.slice(7));
 if(context.startsWith('private:')){try{await privateChat(e,context.slice(8),u);return true;}catch{return false;}}
 if(context.startsWith('game:')){try{const s=await room(e,context.slice(5),u);return !['expired','cancelled','completed'].includes(s.s.state);}catch{return false;}}
 if(context.startsWith('post:'))return !!await canPost(e,u,context.slice(5));
 if(context.startsWith('activity:')){try{await activityAccess(e,u,context.slice(9));return true;}catch{return false;}}
 return context==='';
}
async function authorized(e:Env,n:Notice){
 if(!n||n.read||n.actor===n.user_id||n.created_at<Date.now()-300000)return false;
 if(await one(e,'SELECT 1 FROM cd_deleted_accounts WHERE user_id=?',n.user_id))return false;
 if(n.actor&&await one(e,'SELECT 1 FROM cd_blocks WHERE (user_id=? AND target=?) OR (user_id=? AND target=?)',n.user_id,n.actor,n.actor,n.user_id))return false;
 if(!await contextAllowed(e,n.user_id,n.context))return false;
 if(n.kind==='play-invite'){
  const id=n.id.slice('play-invite:'.length,-n.user_id.length-1);if(!await contextAllowed(e,n.user_id,'game:'+id))return false;
 }
 return true;
}
async function visible(e:Env,n:Notice){return !!(n.context&&await one(e,'SELECT 1 FROM cd_push_presence WHERE user_id=? AND context=? AND seen_at>?',n.user_id,n.context,Date.now()-25000));}
async function allowed(e:Env,n:Notice){const p=await preferences(e,n.user_id);if(category(n)==='games'&&(await one(e,'SELECT notifications FROM cd_game_preferences WHERE user_id=?',n.user_id))?.notifications===0)return false;return p.enabled&&p[category(n)]&&!quietNow(p)&&await authorized(e,n)&&!await visible(e,n)&&!await one(e,'SELECT 1 FROM cd_push_mutes WHERE user_id=? AND context=?',n.user_id,n.context);}
async function safePayload(e:Env,n:Notice){
 const categoryName=category(n),p=await preferences(e,n.user_id);let body=n.kind==='test'?'As notificações estão prontas neste aparelho.':categoryName==='conversations'?'Você recebeu uma nova mensagem.':categoryName==='xp'?'Você recebeu uma atualização de XP.':categoryName==='games'?'Há uma atualização para você no app.':'Você recebeu uma nova notificação.';
 if(n.kind==='message'&&p.preview){const m=n.context.startsWith('couple:')?await one(e,'SELECT body FROM cd_messages WHERE id=? AND couple_id=?',n.entity_id,n.context.slice(7)):await one(e,'SELECT body FROM cd_private_messages WHERE id=? AND chat_id=?',n.entity_id,n.context.slice(8));if(m)body=String(m.body).replace(/(?:https?:\/\/|data:|www\.)\S+/gi,'[link]').replace(/[\u0000-\u001f]/g,' ').slice(0,140);}
 return {title:'Clima a Dois',body,context:n.context,section:categoryName==='conversations'?'chat':categoryName==='games'?'intimacy':'settings',userId:n.user_id,eventId:n.id,kind:n.kind,systemTest:n.kind==='test'};
}
async function deviceSession(req:Request,e:Env,user:string){const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-clima-access='))?.slice('__Host-clima-access='.length)||'';const session=await checkSession(req,e,user,token);if(session)return {id:session,cookies:[]};const c=await establishSession(req,e,user,token);return {id:await digest(c.split(';')[0].slice('__Host-clima-device='.length)),cookies:[c]};}
export async function pushRoute(req:Request,e:Env,u:{id:string}){
 const configured=!!(e.VAPID_PUBLIC_KEY&&e.VAPID_PRIVATE_KEY&&e.PUSH_ENCRYPTION_KEY&&e.VAPID_SUBJECT);
 if(req.method==='GET'){const id=deviceToken(req)?await digest(deviceToken(req)):'';
  const url=new URL(req.url);if(url.searchParams.get('action')==='test-status'){
   const event=url.searchParams.get('id')||'',d=await one(e,"SELECT d.status FROM cd_push_deliveries d JOIN cd_notifications n ON n.id=d.event_id JOIN cd_push_subscriptions s ON s.id=d.subscription_id WHERE n.id=? AND n.kind='test' AND n.user_id=? AND s.session_id=?",event,u.id,id);
   return {body:{status:d?.status||'expired'}};
  }
  return {body:{configured,publicKey:configured?e.VAPID_PUBLIC_KEY:null,preferences:await preferences(e,u.id),active:!!await one(e,'SELECT 1 FROM cd_push_subscriptions WHERE user_id=? AND session_id=? AND expires_at>?',u.id,id,Date.now()),mutes:(await rows(e,'SELECT context FROM cd_push_mutes WHERE user_id=?',u.id)).map(r=>r.context)}};}
 if(req.headers.get('origin')!==new URL(req.url).origin)fail('Reabra o aplicativo.',403);
 if(!req.headers.get('content-type')?.includes('application/json'))fail('Formato inválido.',415);const raw=await req.text();if(raw.length>16000)fail('Dados muito grandes.',413);let b:any;try{b=JSON.parse(raw);}catch{fail('Dados inválidos.');}
 const {id,cookies}=await deviceSession(req,e,u.id),now=Date.now();
 const rate=await one(e,'INSERT INTO cd_rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits','push:'+u.id+':'+Math.floor(now/60000),now+120000);if(rate.hits>120)fail('Aguarde um minuto antes de tentar novamente.',429);
 if(b.action==='preferences'){
  const p={...await preferences(e,u.id)};for(const k of ['enabled','conversations','feed','invites','games','xp','live','preview','sound','vibrate','quiet'] as const){if(b.preferences?.[k]!==undefined){if(typeof b.preferences[k]!=='boolean')fail('Preferência inválida.');p[k]=b.preferences[k];}}
  for(const k of ['quietStart','quietEnd'] as const)if(b.preferences?.[k]!==undefined){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.preferences[k]))fail('Horário inválido.');p[k]=b.preferences[k];}
  if(b.preferences?.timeZone){try{new Intl.DateTimeFormat('en',{timeZone:b.preferences.timeZone});}catch{fail('Fuso horário inválido.');}p.timeZone=b.preferences.timeZone;}
  const writes=[q(e,'INSERT INTO cd_push_preferences VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET preferences=excluded.preferences',u.id,JSON.stringify(p))];if(typeof b.preferences?.games==='boolean')writes.push(q(e,'UPDATE cd_game_preferences SET notifications=? WHERE user_id=?',p.games?1:0,u.id));await e.DB!.batch(writes);return {body:{ok:true,preferences:p},cookies};
 }
 if(b.action==='subscribe'){
  if(!configured)fail('Notificações em preparação.',503);const s=await validateSubscription(b.subscription),hash=await digest(s.endpoint),old=await one(e,'SELECT * FROM cd_push_subscriptions WHERE endpoint_hash=?',hash);
  if(old&&(old.user_id!==u.id||old.session_id!==id))fail('Desative as notificações deste aparelho antes de trocar de conta.',409);
  const count=await one(e,'SELECT COUNT(*) AS n FROM cd_push_subscriptions WHERE user_id=?',u.id);if(!old&&count.n>=10)fail('Limite de aparelhos atingido. Desative um aparelho antigo.');
  await q(e,'INSERT INTO cd_push_subscriptions VALUES(?,?,?,?,?,?,?) ON CONFLICT(endpoint_hash) DO UPDATE SET encrypted=excluded.encrypted,expires_at=excluded.expires_at',old?.id||crypto.randomUUID(),u.id,id,hash,await protectSubscription(e,s),now,Math.min(s.expirationTime||now+90*86400000,now+90*86400000)).run();return {body:{ok:true},cookies};
 }
 if(b.action==='unsubscribe'){await q(e,'DELETE FROM cd_push_subscriptions WHERE user_id=? AND session_id=?',u.id,id).run();return {body:{ok:true},cookies};}
 if(b.action==='presence'){
  const context=typeof b.context==='string'&&b.context.length<=200?b.context:'';if(!await contextAllowed(e,u.id,context))fail('Conversa indisponível.',403);
  await q(e,'INSERT INTO cd_push_presence VALUES(?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET context=excluded.context,seen_at=excluded.seen_at',id,u.id,context,b.visible===true?now:0).run();
  if(context&&b.visible===true)await q(e,'UPDATE cd_notifications SET read=1 WHERE user_id=? AND context=? AND kind=\'message\'',u.id,context).run();return {body:{ok:true},cookies};
 }
 if(b.action==='mute'){
  if(typeof b.context!=='string'||!b.context||!await contextAllowed(e,u.id,b.context)||typeof b.muted!=='boolean')fail('Conversa indisponível.',403);
  await q(e,b.muted?'INSERT OR IGNORE INTO cd_push_mutes VALUES(?,?)':'DELETE FROM cd_push_mutes WHERE user_id=? AND context=?',u.id,b.context).run();return {body:{ok:true},cookies};
 }
 if(b.action==='test'){
  if(!await one(e,'SELECT 1 FROM cd_push_subscriptions WHERE user_id=? AND session_id=? AND expires_at>?',u.id,id,now))fail('Ative as notificações neste aparelho primeiro.');
  const rate=await one(e,'INSERT INTO cd_rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits','push-test:'+id+':'+Math.floor(now/60000),now+120000);if(rate.hits>3)fail('Aguarde um minuto para testar novamente.',429);
  const event=crypto.randomUUID();await e.DB!.batch([q(e,"INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES(?,?,'','test','Teste de notificação solicitado.',?)",event,u.id,now),q(e,"INSERT INTO cd_push_deliveries(id,event_id,subscription_id,status,next_at) SELECT ?,?,id,'pending',? FROM cd_push_subscriptions WHERE user_id=? AND session_id=?",crypto.randomUUID(),event,now,u.id,id),q(e,'DELETE FROM cd_push_events WHERE id=?',event)]);return {body:{ok:true,eventId:event,message:'Teste agendado. Aguarde o aviso; o recebimento depende do aparelho.'},cookies};
 }
 if(b.action==='open-event'){
  const d=await one(e,'SELECT n.id FROM cd_push_deliveries d JOIN cd_notifications n ON n.id=d.event_id JOIN cd_push_subscriptions s ON s.id=d.subscription_id WHERE d.id=? AND s.user_id=? AND s.session_id=?',String(b.deliveryId||''),u.id,id);
  return {body:d?await openNotification(e,u.id,d.id):{available:false,message:'Esse conteúdo não está mais disponível'},cookies};
 }
 if(b.action==='authorize-event'){
  const d=await one(e,'SELECT n.* FROM cd_push_deliveries d JOIN cd_notifications n ON n.id=d.event_id JOIN cd_push_subscriptions s ON s.id=d.subscription_id WHERE d.id=? AND s.user_id=? AND s.session_id=?',String(b.deliveryId||''),u.id,id);
  if(!d||!await allowed(e,d))fail('Notificação indisponível.',404);return {body:{...await safePayload(e,d),deliveryId:b.deliveryId,tag:await digest(d.context||d.id)},cookies};
 }
 return fail('Ação inválida.');
}
export async function dispatchPush(e:Env,delay=0){
 if(!e.DB||!e.VAPID_PRIVATE_KEY||!e.VAPID_PUBLIC_KEY||!e.PUSH_ENCRYPTION_KEY||!e.VAPID_SUBJECT)return;
 if(delay)await new Promise(r=>setTimeout(r,delay));const now=Date.now();
 // Fan-out is transactional and unique per event/device. No historical fan-out to new subscribers.
 const events=await rows(e,'SELECT n.* FROM cd_push_events o JOIN cd_notifications n ON n.id=o.id ORDER BY o.created_at LIMIT 100');
 for(const n of events){const subscriptions=await rows(e,'SELECT id FROM cd_push_subscriptions WHERE user_id=? AND created_at<=? AND expires_at>?',n.user_id,n.created_at,now);await e.DB.batch([...subscriptions.map(s=>q(e,"INSERT INTO cd_push_deliveries(id,event_id,subscription_id,status,next_at) VALUES(?,?,?,'pending',?) ON CONFLICT(event_id,subscription_id) DO NOTHING",crypto.randomUUID(),n.id,s.id,n.created_at+(n.kind==='message'?2000:0))),q(e,'DELETE FROM cd_push_events WHERE id=?',n.id)]);}
 const pending=await rows(e,"SELECT d.*,s.encrypted,s.user_id,s.session_id,s.expires_at FROM cd_push_deliveries d JOIN cd_push_subscriptions s ON s.id=d.subscription_id WHERE d.status IN('pending','sending') AND d.next_at<=? ORDER BY d.next_at LIMIT 40",now);
 for(const d of pending){
  const lease=await q(e,"UPDATE cd_push_deliveries SET status='sending',attempts=attempts+1,next_at=? WHERE id=? AND status IN('pending','sending') AND next_at<=? RETURNING id",now+30000,d.id,now).all();if(!lease.results.length)continue;
  const n=await one(e,'SELECT * FROM cd_notifications WHERE id=?',d.event_id),session=await one(e,'SELECT 1 FROM cd_app_sessions WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>? AND absolute_expires_at>?',d.session_id,d.user_id,now,now);
  let status='skipped';
  if(session&&d.expires_at>now&&n&&await allowed(e,n)){
   const newer=n.kind==='message'&&await one(e,'SELECT 1 FROM cd_notifications WHERE user_id=? AND context=? AND kind=\'message\' AND (created_at>? OR (created_at=? AND id>?))',n.user_id,n.context,n.created_at,n.created_at,n.id);
   if(!newer){try{const s=await unprotect(e,d.encrypted),payload=await buildPushPayload({data:JSON.stringify({deliveryId:d.id}),options:{ttl:300,urgency:'normal',topic:(await digest(n.context||n.id)).slice(0,32)}},s,{subject:e.VAPID_SUBJECT,publicKey:e.VAPID_PUBLIC_KEY,privateKey:e.VAPID_PRIVATE_KEY});const result=await fetch(s.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(10000)});
    if(result.status===404||result.status===410)await q(e,'DELETE FROM cd_push_subscriptions WHERE id=?',d.subscription_id).run();
    if(!result.ok)console.warn(JSON.stringify({event:'push.delivery_rejected',status:result.status}));
    status=result.status===201||result.status===202?'accepted':result.status===429||result.status>=500?'pending':'failed';
   }catch(error){console.warn(JSON.stringify({event:'push.delivery_exception',type:error instanceof Error?error.name:'UnknownError'}));status='pending';}}
  }
  if(status==='pending'&&d.attempts>=2)status='failed';await q(e,'UPDATE cd_push_deliveries SET status=?,next_at=? WHERE id=?',status,now+Math.min(60000*2**d.attempts,240000),d.id).run();
 }
 await e.DB.batch([q(e,'DELETE FROM cd_push_subscriptions WHERE expires_at<=? OR NOT EXISTS(SELECT 1 FROM cd_app_sessions a WHERE a.id=cd_push_subscriptions.session_id AND a.revoked_at IS NULL AND a.expires_at>? AND a.absolute_expires_at>?)',now,now,now),q(e,'DELETE FROM cd_push_deliveries WHERE event_id IN(SELECT id FROM cd_notifications WHERE created_at<?) OR subscription_id NOT IN(SELECT id FROM cd_push_subscriptions)',now-86400000),q(e,'DELETE FROM cd_push_events WHERE created_at<?',now-300000),q(e,'DELETE FROM cd_push_presence WHERE seen_at<?',now-60000)]);
}
