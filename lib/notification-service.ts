import {universePhaseA,type UniverseEnv} from './universe-policy';
import {SocialError,rows,one,stmt,activePair,canPost,profile,coupleRequests} from './social-service';
import {roomRecord,validateParticipants} from './private-games/access';
import {privateChat,room} from './community-service';
import {activityAccess} from './game-service';
import {notificationScope,notificationSummary,unreadNotificationCount} from './notification-store';
type Env={DB?:D1Database} & UniverseEnv;
const fail=(s:string,status=400):never=>{throw new SocialError(status,s);};
const validId=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=500;
const unavailable='Esse conteúdo não está mais disponível';
async function notice(e:Env,u:string,id:string){return one(e,`SELECT n.* FROM cd_notifications n WHERE ${notificationScope} AND n.id=?`,u,u,u,id);}
type Target={type:string;id?:string;pending?:boolean;title?:string;body?:string};
export async function notificationDestination(e:Env,u:string,n:any):Promise<Target|null>{
 try{
  if(universePhaseA(e) && (n.context.startsWith('private-game:') || n.context.startsWith('activity:') || n.context.startsWith('play:') || ['play-invite','play-turn','catalog'].includes(n.kind)))return {type:'private-area'};
  if(n.context.startsWith('private-game:')){const id=n.context.slice(13),{r,players}=await roomRecord(e,id,u);await validateParticipants(e,players,r.host,r.mode);return {type:'private-room',id};}
  if(n.kind==='message'){
   if(n.context.startsWith('private:')){const id=n.context.slice(8);await privateChat(e,id,u);if(!await one(e,'SELECT 1 FROM cd_private_messages WHERE chat_id=? AND id=? AND author=?',id,n.entity_id,n.actor))return null;return {type:'private-chat',id};}
   if(n.context.startsWith('couple:')){const id=n.context.slice(7),pair=await activePair(e,u);if(!pair||pair.id!==id||!pair.people.includes(n.actor)||!await one(e,'SELECT 1 FROM cd_messages WHERE couple_id=? AND id=? AND author_id=?',id,n.entity_id,n.actor))return null;return {type:'couple-chat',id};}return null;
  }
  if(n.context.startsWith('game:')||n.kind==='play-invite'){
   const id=n.context.startsWith('game:')?n.context.slice(5):n.id.startsWith('play-invite:')&&n.id.endsWith(':'+u)?n.id.slice(12,-u.length-1):'';
   if(!id)return null;const r=await room(e,id,u);return ['completed','expired','cancelled'].includes(r.s.state)?null:{type:'room',id};
  }
  if(n.context.startsWith('post:')){const id=n.context.slice(5);return await canPost(e,u,id)?{type:'post',id}:null;}
  if(n.context.startsWith('activity:')||['proposal','accepted','completed','confirmed','cancel','reject','defer'].includes(n.kind)){
   const suffix=':'+n.kind+':'+u,id=n.context.startsWith('activity:')?n.context.slice(9):n.id.endsWith(suffix)?n.id.slice(0,-suffix.length):'';if(!id)return null;await activityAccess(e,u,id);return {type:'activity',id};
  }
  if(n.kind==='referral')return {type:'invite'};
  if(n.kind==='xp')return {type:'xp'};
  if(n.kind==='friend-request'||n.kind==='friend-accepted'){
   const f=await one(e,'SELECT status,requester,couple_id FROM cd_friends WHERE low=min(?,?) AND high=max(?,?)',u,n.actor,u,n.actor);if(!f)return null;
   if(n.kind==='friend-request'&&f.status==='pending'&&(await activePair(e,f.requester))?.id!==f.couple_id)return null;
   return {type:'friends',pending:f.status==='pending'};
  }
  if(n.kind==='couple-request'){const match=(await coupleRequests(e,u)).find(r=>n.id==='couple:'+r.id+':'+u);return match?{type:'friends',pending:!match.accepted}:null;}
  if(n.kind==='couple-photo'){const pair=await activePair(e,u);return pair?.people.includes(n.actor)?{type:'couple-photo'}:null;}
  if(n.kind==='catalog')return {type:'activities'};
  if(n.kind==='live')return (await activePair(e,u))?.people.includes(n.actor)?{type:'calendar'}:null;
  const summary=notificationSummary(n);return {type:'system',title:summary.title,body:summary.body};
 }catch(error){if(error instanceof SocialError)return null;throw error;}
}
export async function openNotification(e:Env,u:string,id:string){
 const n=await notice(e,u,id);if(!n)fail('Notificação indisponível.',404);
 const target=await notificationDestination(e,u,n);if(!target)return {available:false,message:unavailable,unreadCount:await unreadNotificationCount(e,u)};
 await stmt(e,'UPDATE cd_notifications SET read=1 WHERE user_id=? AND id=?',u,id).run();return {available:true,target,unreadCount:await unreadNotificationCount(e,u)};
}
function decodeCursor(value:string){try{const c=JSON.parse(atob(value.replaceAll('-','+').replaceAll('_','/')));if(!Array.isArray(c)||c.length!==2||!Number.isSafeInteger(c[0])||c[0]<0||!validId(c[1]))throw Error();return c as [number,string];}catch{return fail('Página inválida. Reabra a central.');}}
const encodeCursor=(n:any)=>btoa(JSON.stringify([n.created_at,n.id])).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
export async function notificationsRoute(req:Request,e:Env,u:{id:string}){
 const url=new URL(req.url),id=u.id;
 if(req.method==='GET'){
  const action=url.searchParams.get('action');if(action==='count')return {unreadCount:await unreadNotificationCount(e,id)};
  if(action==='post'){
   const postId=url.searchParams.get('id')||'',post=await canPost(e,id,postId);if(!post)fail(unavailable,404);
   post.likes=(await one(e,'SELECT COUNT(*) AS n FROM cd_likes l WHERE post_id=? AND NOT EXISTS(SELECT 1 FROM cd_blocks b WHERE (b.user_id=? AND b.target=l.user_id) OR (b.target=? AND b.user_id=l.user_id))',postId,id,id)).n;
   post.liked=!!await one(e,'SELECT 1 FROM cd_likes WHERE post_id=? AND user_id=?',postId,id);post.comments=[];
   for(const c of await rows(e,'SELECT * FROM cd_comments WHERE post_id=? ORDER BY created_at DESC LIMIT 30',postId)){const p=await profile(e,id,c.user_id);if(p&&!p.limited)post.comments.push({...c,author:p});}return {post};
  }
  const filter=url.searchParams.get('filter')||'all';if(!['all','unread'].includes(filter))fail('Filtro inválido.');const cursorValue=url.searchParams.get('cursor');if(cursorValue&&cursorValue.length>1500)fail('Página inválida.');const cursor=cursorValue?decodeCursor(cursorValue):null;
  const limit=20,extra=cursor?' AND (n.created_at<? OR (n.created_at=? AND n.id<?))':'';
  const list=await rows(e,`SELECT n.id,n.kind,n.read,n.created_at FROM cd_notifications n WHERE ${notificationScope}${filter==='unread'?' AND n.read=0':''}${extra} ORDER BY n.created_at DESC,n.id DESC LIMIT ?`,id,id,id,...(cursor?[cursor[0],cursor[0],cursor[1]]:[]),limit+1);
  const items=list.slice(0,limit).map(n=>({id:n.id,kind:n.kind,...notificationSummary(n),read:!!n.read,createdAt:n.created_at}));
  return {items,nextCursor:list.length>limit?encodeCursor(list[limit-1]):null,unreadCount:await unreadNotificationCount(e,id)};
 }
 if(req.headers.get('origin')!==url.origin)fail('Reabra o aplicativo.',403);if(!req.headers.get('content-type')?.includes('application/json'))fail('Formato inválido.',415);
 const raw=await req.text();if(raw.length>4000)fail('Dados muito grandes.',413);let b:any;try{b=JSON.parse(raw);}catch{fail('Dados inválidos.');}
 if(!['read','read-all','open'].includes(b?.action))fail('Ação inválida.');
 const rate=await one(e,'INSERT INTO cd_rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits','notices:'+id+':'+Math.floor(Date.now()/60000),Date.now()+120000);if(rate.hits>120)fail('Aguarde um minuto.',429);
 if(b.action==='read-all'){const readThrough=Date.now();await stmt(e,`UPDATE cd_notifications AS n SET read=1 WHERE ${notificationScope} AND n.read=0 AND n.created_at<=?`,id,id,id,readThrough).run();return {ok:true,readThrough,unreadCount:await unreadNotificationCount(e,id)};}
 if(!validId(b.id))fail('Notificação inválida.');if(b.action==='open')return openNotification(e,id,b.id);
 if(!await notice(e,id,b.id))fail('Notificação indisponível.',404);await stmt(e,'UPDATE cd_notifications SET read=1 WHERE user_id=? AND id=?',id,b.id).run();return {ok:true,unreadCount:await unreadNotificationCount(e,id)};
}
