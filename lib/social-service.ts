import {universePhaseA,type UniverseEnv} from './universe-policy';
import {unreadNotificationCount} from './notification-store';
type Env={DB?:D1Database} & UniverseEnv;
type User={id:string;email:string;user_metadata?:{name?:string}};
export class SocialError extends Error {constructor(public status:number,message:string){super(message)}}
function fail(message:string,status=400):never {throw new SocialError(status,message)}
const stmt=(e:Env,q:string,...v:any[])=>e.DB!.prepare(q).bind(...v);
const rows=async(e:Env,q:string,...v:any[]):Promise<any[]> =>(await stmt(e,q,...v).all()).results;
const one=async(e:Env,q:string,...v:any[]) =>(await rows(e,q,...v))[0];
export async function emailHash(email:string){let [name,host]=email.trim().toLowerCase().split('@');if(host==='googlemail.com')host='gmail.com';if(host==='gmail.com')name=name.split('+')[0].replaceAll('.','');const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(name+'@'+host));return Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');}
const pair=(a:string,b:string)=>[a,b].sort();
const blocked=async(e:Env,a:string,b:string)=>!!await one(e,'SELECT 1 FROM cd_blocks WHERE (user_id=? AND target=?) OR (user_id=? AND target=?)',a,b,b,a);
const relation=async(e:Env,a:string,b:string)=>one(e,'SELECT * FROM cd_friends WHERE low=? AND high=?',...pair(a,b));
export async function activePair(e:Env,id:string){const m=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',id);if(!m)return null;const people=(await rows(e,'SELECT user_id FROM cd_members WHERE couple_id=? ORDER BY user_id',m.couple_id)).map(p=>p.user_id as string);return people.length===2?{id:m.couple_id as string,people}:null;}
async function requirePair(e:Env,id:string){const p=await activePair(e,id);if(!p)fail('Vincule e confirme seu par para convidar ou solicitar amizade.',403);return p;}
async function notification(e:Env,id:string,user:string,actor:string,kind:string,message:string,context='',entity=''){await stmt(e,'INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at,context,entity_id) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',id,user,actor,kind,message,Date.now(),context,entity).run();}
export async function personalInvitation(e:Env,id:string){
 const now=Date.now(),old=await one(e,'SELECT * FROM cd_personal_invites WHERE inviter=? AND revoked_at IS NULL',id);
 if(old&&old.expires_at>now)return old;
 const code='CLIMA-'+crypto.randomUUID().replaceAll('-','').toUpperCase(),key=crypto.randomUUID();
 await e.DB!.batch([stmt(e,'UPDATE cd_personal_invites SET revoked_at=? WHERE inviter=? AND revoked_at IS NULL AND expires_at<=?',now,id,now),stmt(e,'INSERT INTO cd_personal_invites VALUES(?,?,?,?,?,NULL) ON CONFLICT DO NOTHING',key,id,code,now,now+180*86400000)]);
 const current=await one(e,'SELECT * FROM cd_personal_invites WHERE inviter=? AND revoked_at IS NULL',id);
 await stmt(e,'UPDATE cd_social SET code=? WHERE user_id=? AND code<>?',current.code,id,current.code).run();return current;
}
export async function referralInfo(e:Env,code:unknown){
 if(typeof code!=='string'||!/^CLIMA-[A-Z0-9]{8,32}$/.test(code.toUpperCase()))fail('Código de indicação inválido.');
 const p=await one(e,'SELECT i.id AS invitation_id,i.inviter AS user_id,p.name FROM cd_personal_invites i JOIN cd_profiles p ON p.user_id=i.inviter WHERE i.code=? AND i.revoked_at IS NULL AND i.expires_at>? AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=i.inviter)',code.toUpperCase(),Date.now());
 if(!p)fail('Convite inválido, revogado ou expirado. Peça um novo código.');return p;
}
export async function prepareReferral(e:Env,email:string,code:unknown){const inviter=await referralInfo(e,code),hash=await emailHash(email);if(await one(e,'SELECT 1 FROM cd_social WHERE email_hash=? UNION ALL SELECT 1 FROM cd_referrals WHERE email_hash=?',hash,hash))fail('Esta conta já existe. Use Entrar.');return {inviter:inviter.user_id,hash,invitationId:inviter.invitation_id};}
export async function bindReferral(e:Env,ref:{inviter:string;hash:string;invitationId:string},id:string){
 if(!id||id===ref.inviter||await one(e,'SELECT 1 FROM cd_social WHERE user_id=?',id))fail('Indicação inválida.');
 await stmt(e,'INSERT INTO cd_referral_pending(email_hash,invitee,inviter,created_at,couple_id,invitation_id) SELECT ?,?,?,?,NULL,id FROM cd_personal_invites WHERE id=? AND inviter=? AND revoked_at IS NULL AND expires_at>? ON CONFLICT(email_hash) DO NOTHING',ref.hash,id,ref.inviter,Date.now(),ref.invitationId,ref.inviter,Date.now()).run();
 const pending=await one(e,'SELECT * FROM cd_referral_pending WHERE email_hash=?',ref.hash);if(!pending||pending.invitee!==id||pending.invitation_id!==ref.invitationId)fail('Convite encerrado ou cadastro já iniciado. Entre ou recupere sua conta.');
}
export async function admission(e:Env,u:User,partnerEntry?:()=>Promise<boolean>){
 if(await one(e,'SELECT 1 FROM cd_profiles WHERE user_id=?',u.id))return false;
 if(partnerEntry&&await partnerEntry())return true;
 const pending=await one(e,'SELECT 1 FROM cd_referral_pending r JOIN cd_personal_invites i ON i.id=r.invitation_id WHERE r.invitee=? AND r.email_hash=? AND i.revoked_at IS NULL AND i.expires_at>? AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=r.inviter)',u.id,await emailHash(u.email),Date.now());
 if(!pending)fail('Para acessar, cadastre-se com um convite de casal ou de amigos válido.',403);return false;
}
export async function ensureSocial(e:Env,u:User){
 const hash=await emailHash(u.email),now=Date.now(),id=crypto.randomUUID().replaceAll('-','');
 await stmt(e,'INSERT INTO cd_social(user_id,username,code,email_hash,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING',u.id,'pessoa_'+id.slice(0,12),'CLIMA-'+id.toUpperCase(),hash,now).run();
 await personalInvitation(e,u.id);
 const ref=await one(e,'SELECT * FROM cd_referral_pending WHERE invitee=? AND email_hash=?',u.id,hash);if(!ref||ref.inviter===u.id)return;
 const [low,high]=pair(u.id,ref.inviter);
 // A single atomic batch freezes the relationship and reward when admission completes.
 await e.DB!.batch([
 stmt(e,"INSERT INTO cd_referrals(invitee,inviter,email_hash,created_at,invitation_id,relationship_status,awarded_xp,inviter_couple_at_redemption) SELECT ?,i.inviter,?,?,i.id,CASE WHEN (SELECT COUNT(*) FROM cd_members WHERE couple_id=m.couple_id)=2 THEN 'couple' ELSE 'single' END,CASE WHEN (SELECT COUNT(*) FROM cd_members WHERE couple_id=m.couple_id)=2 THEN 10 ELSE 5 END,CASE WHEN (SELECT COUNT(*) FROM cd_members WHERE couple_id=m.couple_id)=2 THEN m.couple_id ELSE NULL END FROM cd_personal_invites i LEFT JOIN cd_members m ON m.user_id=i.inviter WHERE i.id=? AND i.inviter=? AND i.revoked_at IS NULL AND i.expires_at>? AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts WHERE user_id=i.inviter) AND NOT EXISTS(SELECT 1 FROM cd_referrals WHERE inviter=? AND invitee=i.inviter) ON CONFLICT DO NOTHING",u.id,hash,now,ref.invitation_id,ref.inviter,now,u.id),
 stmt(e,"INSERT INTO cd_xp(id,user_id,amount,reason,created_at) SELECT ?,inviter,awarded_xp,'invitation_verified',? FROM cd_referrals WHERE invitee=? AND relationship_status<>'legacy' ON CONFLICT(id) DO NOTHING",'referral:'+u.id,now,u.id),
 stmt(e,"INSERT INTO cd_friends(low,high,requester,status,source,created_at) SELECT ?,?,?,'accepted','referral',? WHERE EXISTS(SELECT 1 FROM cd_referrals WHERE invitee=? AND inviter=?) AND NOT EXISTS(SELECT 1 FROM cd_blocks WHERE (user_id=? AND target=?) OR (user_id=? AND target=?)) ON CONFLICT DO NOTHING",low,high,ref.inviter,now,u.id,ref.inviter,low,high,high,low),
 stmt(e,"INSERT INTO cd_friends(low,high,requester,status,source,created_at) SELECT min(?,m.user_id),max(?,m.user_id),r.inviter,'accepted','referral',? FROM cd_referrals r JOIN cd_members m ON m.couple_id=r.inviter_couple_at_redemption WHERE r.invitee=? AND m.user_id<>r.inviter AND m.user_id<>? AND NOT EXISTS(SELECT 1 FROM cd_blocks WHERE (user_id=? AND target=m.user_id) OR (target=? AND user_id=m.user_id)) ON CONFLICT DO NOTHING",u.id,u.id,now,u.id,u.id,u.id,u.id),
 stmt(e,"INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) SELECT ?,inviter,invitee,'referral','Uma nova conta entrou pelo seu convite.',? FROM cd_referrals WHERE invitee=? ON CONFLICT(id) DO NOTHING",'referral:'+u.id,now,u.id),
 stmt(e,"INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) SELECT ?,inviter,invitee,'xp','Você ganhou +'||awarded_xp||' XP por um cadastro confirmado.',? FROM cd_referrals WHERE invitee=? ON CONFLICT(id) DO NOTHING",'xp:'+u.id,now,u.id),
 stmt(e,'DELETE FROM cd_referral_pending WHERE invitee=? AND EXISTS(SELECT 1 FROM cd_referrals WHERE invitee=?)',u.id,u.id)
 ]);
}
async function profile(e:Env,viewer:string,id:string){
 if(await blocked(e,viewer,id))return null;
 const p=await one(e,'SELECT p.name,s.*,COALESCE((SELECT SUM(amount) FROM cd_xp WHERE user_id=s.user_id),0) AS xp FROM cd_social s JOIN cd_profiles p ON p.user_id=s.user_id WHERE s.user_id=?',id);
 if(!p)return null;const rel=viewer===id?null:await relation(e,viewer,id);
 const couple=await activePair(e,id),coupleName=couple?(await rows(e,'SELECT name FROM cd_profiles WHERE user_id IN (?,?) ORDER BY user_id',...couple.people)).map(p=>p.name).join(' e '):'';
 const relationship=viewer===id?'self':couple?.people.includes(viewer)?'partner':rel?.status==='accepted'?'friends':rel?rel.requester===viewer?'sent':'received':'none';
 const visible=viewer===id||p.visibility!=='private'&&(relationship==='partner'||rel?.status==='accepted');
 if(!visible)return {id,name:p.name,coupleName,bio:p.bio,limited:true,relationship};
 return {id,name:p.name,username:p.username,bio:p.bio,photo:p.photo,visibility:p.visibility,showCouple:!!p.show_couple,code:p.code,xp:p.xp,level:1+Math.floor(p.xp/100),achievements:p.xp>=10?['Primeiros passos']:[],relationship};
}
function photo(value:any){if(value==='')return '';if(typeof value!=='string'||value.length>180000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(value))fail('Use uma foto JPEG recortada de até 130 KB.');return value;}
// The timeline, single-post API, likes and comments share this audience predicate.
// A current two-person link grants partner access; it never creates a friendship.
const postAudience=`(t.user_id=? OR (s.visibility IN ('public','friends') AND (
 EXISTS(SELECT 1 FROM cd_members mine JOIN cd_members partner ON partner.couple_id=mine.couple_id WHERE mine.user_id=? AND partner.user_id=t.user_id AND (SELECT COUNT(*) FROM cd_members WHERE couple_id=mine.couple_id)=2)
 OR EXISTS(SELECT 1 FROM cd_friends f WHERE f.status='accepted' AND ((f.low=? AND f.high=t.user_id) OR (f.high=? AND f.low=t.user_id)))
 ))) AND NOT EXISTS(SELECT 1 FROM cd_blocks b WHERE (b.user_id=? AND b.target=t.user_id) OR (b.target=? AND b.user_id=t.user_id))
 AND NOT EXISTS(SELECT 1 FROM cd_pg_live live WHERE live.post_id=t.id AND (live.revoked_at<>0 OR EXISTS(SELECT 1 FROM cd_pg_members pm WHERE pm.room_id=live.room_id AND pm.live=0)))`;
const universeAudience=(e:UniverseEnv)=>universePhaseA(e)?" AND t.id NOT LIKE 'private-live:%' AND t.id NOT LIKE 'activity-share:%'":'';
const audienceArgs=(id:string)=>[id,id,id,id,id,id];
export async function canPost(e:Env,viewer:string,id:string){const post=await one(e,`SELECT t.* FROM cd_posts t JOIN cd_social s ON s.user_id=t.user_id WHERE t.id=? AND ${postAudience}${universeAudience(e)}`,id,...audienceArgs(viewer));if(!post)return null;const p=await profile(e,viewer,post.user_id);return p&&!p.limited?{...post,author:p}:null;}
function postCursor(value:string){try{if(value.length>1000)throw Error();const c=JSON.parse(atob(value));if(!Array.isArray(c)||c.length!==2||!Number.isSafeInteger(c[0])||c[0]<0||typeof c[1]!=='string'||!c[1]||c[1].length>200)throw Error();return c as [number,string];}catch{fail('Página inválida. Atualize o Feed.');}}
async function feed(e:Env,u:string,offset:number,author?:string,cursor?:string|null){
 const after=cursor?postCursor(cursor):null;
 const candidates=await rows(e,`SELECT t.id,t.created_at FROM cd_posts t JOIN cd_social s ON s.user_id=t.user_id WHERE (?='' OR t.user_id=?) AND ${postAudience}${universeAudience(e)}${after?' AND (t.created_at<? OR (t.created_at=? AND t.id<?))':''} ORDER BY t.created_at DESC,t.id DESC LIMIT 21 OFFSET ?`,author||'',author||'',...audienceArgs(u),...(after?[after[0],after[0],after[1]]:[]),after?0:offset);
 const result=[];for(const c of candidates.slice(0,20)){const post=await canPost(e,u,c.id);if(!post)continue;post.likes=(await one(e,'SELECT COUNT(*) AS n FROM cd_likes l WHERE post_id=? AND NOT EXISTS(SELECT 1 FROM cd_blocks b WHERE (b.user_id=? AND b.target=l.user_id) OR (b.target=? AND b.user_id=l.user_id))',c.id,u,u)).n;post.liked=!!await one(e,'SELECT 1 FROM cd_likes WHERE post_id=? AND user_id=?',c.id,u);post.comments=[];for(const comment of await rows(e,'SELECT * FROM cd_comments WHERE post_id=? ORDER BY created_at DESC LIMIT 30',c.id)){const p=await profile(e,u,comment.user_id);if(p&&!p.limited)post.comments.push({...comment,author:p});}result.push(post);}
 const last=candidates[19];return {items:result,more:candidates.length>20,nextCursor:candidates.length>20?btoa(JSON.stringify([last.created_at,last.id])):null};
}
async function pendingShares(e:Env,u:string){
 const pair=await activePair(e,u);if(!pair)return [];const partner=pair.people.find(id=>id!==u)!;if(await blocked(e,u,partner))return [];
 const list=await rows(e,`SELECT p.activity_id AS id,p.text,p.revision,'pending_approval' AS status,
 EXISTS(SELECT 1 FROM cd_share_approvals v WHERE v.activity_id=p.activity_id AND v.revision=p.revision AND v.user_id=?) AS approved,
 (SELECT name FROM cd_profiles WHERE user_id=?) AS partnerName
 FROM cd_share_proposals p JOIN cd_activities a ON a.id=p.activity_id
 WHERE p.couple_id=? AND p.published=0 AND a.status='confirmed' AND a.couple_id=p.couple_id
 AND NOT EXISTS(SELECT 1 FROM json_each(a.participants) WHERE value NOT IN (?,?))
 AND a.creator IN (?,?) ORDER BY a.updated_at DESC,a.id DESC LIMIT 100`,u,partner,pair.id,...pair.people,...pair.people);
 return list.map(p=>({...p,approved:!!p.approved}));
}
async function coupleRequests(e:Env,u:string){const member=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',u);if(!member)return [];const requests=await rows(e,'SELECT * FROM cd_couple_friends WHERE pair_a=? OR pair_b=?',member.couple_id,member.couple_id);const result=[];for(const r of requests){const current=(await rows(e,'SELECT user_id FROM cd_members WHERE couple_id IN (?,?) ORDER BY user_id',r.pair_a,r.pair_b)).map(x=>x.user_id);if(current.length!==4||JSON.stringify(current)!==r.members)continue;const members=[];let denied=false;for(const id of current){if(await blocked(e,u,id)){denied=true;break;}const p=await profile(e,u,id);members.push({id,name:p?.name||'Pessoa',photo:p?.photo||''});}if(denied)continue;const approvals=(await rows(e,'SELECT user_id FROM cd_couple_approvals WHERE request_id=?',r.id)).map(x=>x.user_id);result.push({id:r.id,members,approved:approvals.includes(u),count:approvals.length,accepted:approvals.length===4});}return result;}
export async function socialRoute(req:Request,e:Env,u:User){
 await ensureSocial(e,u);const url=new URL(req.url),action=url.searchParams.get('action')||'home';const offset=Math.min(10000,Math.max(0,parseInt(url.searchParams.get('offset')||'0')||0));
 if(req.method==='GET'){
  if(action==='couple-ranking'){
   const monthly=url.searchParams.get('period')==='month',start=monthly?Date.parse(gameMonthStart()):0;
   const m=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',u.id),ids=new Set<string>();if(m)ids.add(m.couple_id);
   for(const r of await coupleRequests(e,u.id))if(r.accepted){const item=await one(e,'SELECT pair_a,pair_b FROM cd_couple_friends WHERE id=?',r.id);ids.add(item.pair_a);ids.add(item.pair_b);}
   const items=[];for(const id of ids){const people=await rows(e,'SELECT user_id FROM cd_members WHERE couple_id=?',id);if(people.length!==2)continue;const profiles=await Promise.all(people.map(p=>profile(e,u.id,p.user_id)));if(profiles.some(p=>!p||p.limited))continue;const xp=(await one(e,'SELECT COALESCE(SUM(amount),0) AS n FROM cd_couple_xp WHERE couple_id=? AND created_at>=?',id,start)).n,total=(await one(e,'SELECT COALESCE(SUM(amount),0) AS n FROM cd_couple_xp WHERE couple_id=?',id)).n;items.push({id,name:profiles.map(p=>p!.name).join(' e '),members:profiles,xp,total,level:1+Math.floor(Math.max(0,total)/100)});}items.sort((a,b)=>b.xp-a.xp||a.name.localeCompare(b.name));return {items:items.slice(offset,offset+20),more:items.length>offset+20};
  }
  if(action==='search'||action==='ranking'||action==='discover'){
   const query=(url.searchParams.get('q')||'').trim().replace(/^@/,'').toLowerCase().slice(0,60);if(action==='search'&&query.length<2)return {items:[],more:false};
   const periodStart=action==='ranking'&&url.searchParams.get('period')==='month'?Date.parse(gameMonthStart()):0;
   const filter=url.searchParams.get('filter');
   const discoveryWhere=action==='discover'?` AND s.user_id<>? ${filter==='friends'?"AND EXISTS(SELECT 1 FROM cd_friends df WHERE df.status='accepted' AND ((df.low=? AND df.high=s.user_id) OR (df.high=? AND df.low=s.user_id)))":''}`:'';
   const discoveryArgs=action==='discover'?[u.id,...(filter==='friends'?[u.id,u.id]:[])]:[];
   const ranking=action==='ranking';
   const list=await rows(e,`SELECT s.user_id,COALESCE((SELECT SUM(amount) FROM cd_xp WHERE user_id=s.user_id AND created_at>=?),0) AS xp FROM cd_social s JOIN cd_profiles p ON p.user_id=s.user_id WHERE NOT EXISTS(SELECT 1 FROM cd_blocks b WHERE (b.user_id=? AND b.target=s.user_id) OR (b.target=? AND b.user_id=s.user_id)) AND (?=0 OR s.user_id=? OR (s.visibility<>'private' AND EXISTS(SELECT 1 FROM cd_friends f WHERE f.status='accepted' AND ((f.low=? AND f.high=s.user_id) OR (f.high=? AND f.low=s.user_id))))) AND (?='' OR instr(lower(p.name),?)>0 OR instr(lower(s.username),?)>0 OR lower(s.code)=? OR EXISTS(SELECT 1 FROM cd_members m JOIN cd_members partner ON partner.couple_id=m.couple_id JOIN cd_profiles pp ON pp.user_id=partner.user_id WHERE m.user_id=s.user_id AND instr(lower(pp.name),?)>0)) ${discoveryWhere} ORDER BY ${ranking?'xp DESC,':action==='discover'&&filter==='new'?'s.created_at DESC,':''}s.username LIMIT 21 OFFSET ?`,periodStart,u.id,u.id,ranking?1:0,u.id,u.id,u.id,query,query,query,query,query,...discoveryArgs,offset);
   const items=[];for(const item of list.slice(0,20)){const p=await profile(e,u.id,item.user_id);if(p)items.push(ranking&&!p.limited?{...p,rankingXp:item.xp}:p);}return {items,more:list.length>20};
  }
  if(action==='profile'){const id=url.searchParams.get('id')||u.id,p=await profile(e,u.id,id);if(!p)fail('Perfil indisponível.',404);let couple=null;if(!p.limited&&p.showCouple){const pair=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',id);if(pair){const partner=await one(e,'SELECT user_id FROM cd_members WHERE couple_id=? AND user_id<>?',pair.couple_id,id);if(partner){const pp=await profile(e,u.id,partner.user_id);if(pp&&!pp.limited&&pp.showCouple)couple={partner:pp,photo:(await one(e,'SELECT photo FROM cd_couple_social WHERE couple_id=?',pair.couple_id))?.photo||''};}}}return {profile:p,couple,posts:p.limited?{items:[],more:false}:await feed(e,u.id,offset,id)};}
  if(action==='feed')return {...await feed(e,u.id,offset,undefined,url.searchParams.get('cursor')),pending:await pendingShares(e,u.id)};
  if(action==='home'){
   const me=await profile(e,u.id,u.id),links=await rows(e,'SELECT * FROM cd_friends WHERE low=? OR high=? ORDER BY created_at DESC LIMIT 200',u.id,u.id),friends=[];
   for(const f of links){const p=await profile(e,u.id,f.low===u.id?f.high:f.low);if(p)friends.push({...p,source:f.source,favorite:p.relationship==='friends'&&(f.low===u.id?!!f.favorite_low:!!f.favorite_high)});}
   const rewards=await rows(e,'SELECT * FROM cd_xp WHERE user_id=? ORDER BY created_at DESC LIMIT 100',u.id),refs=await rows(e,'SELECT * FROM cd_referrals WHERE inviter=? ORDER BY created_at DESC LIMIT 100',u.id);
   const referrals=[];for(const r of refs){const p=await profile(e,u.id,r.invitee),friend=await relation(e,u.id,r.invitee);referrals.push({createdAt:r.created_at,name:friend?.status==='accepted'&&p&&!p.limited?p.name:'Cadastro válido',xp:r.awarded_xp,status:'completed'});}
   for(const r of await rows(e,'SELECT r.created_at,i.revoked_at,i.expires_at FROM cd_referral_pending r LEFT JOIN cd_personal_invites i ON i.id=r.invitation_id WHERE r.inviter=? ORDER BY r.created_at DESC LIMIT 100',u.id))referrals.push({createdAt:r.created_at,name:'Cadastro pendente',xp:0,status:r.revoked_at||r.expires_at<=Date.now()?'invalid':'pending'});
   const count=(await one(e,'SELECT COUNT(*) AS n FROM cd_referrals WHERE inviter=?',u.id)).n;
   const notices=await rows(e,'SELECT id,kind,message,read,created_at,context FROM cd_notifications n WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM cd_blocks b WHERE (b.user_id=? AND b.target=n.actor) OR (b.target=? AND b.user_id=n.actor)) ORDER BY created_at DESC LIMIT 100',u.id,u.id,u.id);
   const member=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',u.id);let couplePhoto=null;if(member)couplePhoto=await one(e,'SELECT * FROM cd_couple_social WHERE couple_id=?',member.couple_id);
   return {unreadCount:await unreadNotificationCount(e,u.id),invitationExpiresAt:(await personalInvitation(e,u.id)).expires_at,canInvite:true,invitationReward:await activePair(e,u.id)?10:5,canRequest:!!await activePair(e,u.id),me:{...me,sex:(await one(e,'SELECT sex FROM cd_social WHERE user_id=?',u.id))?.sex||'undisclosed'},friends,rewards,referrals,referralCount:count,referralXp:(await one(e,"SELECT COALESCE(SUM(amount),0) AS n FROM cd_xp WHERE user_id=? AND reason IN ('referral','invitation_verified')",u.id)).n,notifications:notices,notificationsEnabled:(await one(e,'SELECT notifications FROM cd_game_preferences WHERE user_id=?',u.id))?.notifications!==0,blocks:await rows(e,'SELECT b.target AS id,COALESCE(p.name,\'Perfil encerrado\') AS name FROM cd_blocks b LEFT JOIN cd_profiles p ON p.user_id=b.target WHERE b.user_id=?',u.id),coupleRequests:await coupleRequests(e,u.id),couplePhoto};
  }
  fail('Ação inválida.');
 }
 if(req.headers.get('origin')!==url.origin)fail('Reabra o aplicativo.',403);const raw=await req.text();if(raw.length>200000)fail('Arquivo muito grande.',413);let b:any;try{b=JSON.parse(raw)}catch{fail('Dados inválidos.')}
 const rate=await one(e,'INSERT INTO cd_rate_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits','social:'+u.id+':'+Math.floor(Date.now()/60000),Date.now()+120000);if(rate.hits>60)fail('Aguarde um minuto antes de continuar.',429);
 if(b.action==='profile'){
  const username=String(b.username||'').trim().toLowerCase().replace(/^@/,'');if(!/^[a-z0-9_]{3,24}$/.test(username))fail('Use de 3 a 24 letras, números ou _ no nome de usuário.');if(typeof b.name!=='string'||!b.name.trim()||b.name.length>60||typeof b.bio!=='string'||b.bio.length>180||!['public','friends','private'].includes(b.visibility))fail('Confira os campos do perfil.');
  const taken=await one(e,'SELECT user_id FROM cd_social WHERE username=?',username);if(taken&&taken.user_id!==u.id)fail('Este nome de usuário já está em uso.',409);
  if(b.sex!==undefined&&!['male','female','undisclosed'].includes(b.sex))fail('Escolha uma das opções de sexo ou prefira não informar.');
  try{await e.DB!.batch([stmt(e,'UPDATE cd_social SET username=?,bio=?,photo=?,visibility=?,show_couple=?,sex=COALESCE(?,sex) WHERE user_id=?',username,b.bio,photo(b.photo),b.visibility,b.showCouple?1:0,b.sex??null,u.id),stmt(e,'UPDATE cd_profiles SET name=? WHERE user_id=?',b.name.trim(),u.id)]);}catch(error){if(error instanceof SocialError)throw error;fail('Não foi possível salvar. O nome de usuário pode já estar em uso.',409);}return {ok:true};
 }
 if(b.action==='invitation-rotate'){await stmt(e,'UPDATE cd_personal_invites SET revoked_at=? WHERE inviter=? AND revoked_at IS NULL',Date.now(),u.id).run();return {invitation:await personalInvitation(e,u.id)};}
 if(b.action==='read'){await stmt(e,'UPDATE cd_notifications SET read=1 WHERE user_id=?',u.id).run();return {ok:true};}
 if(b.action==='friend-favorite'){
  if(typeof b.target!=='string'||typeof b.favorite!=='boolean'||await blocked(e,u.id,b.target))fail('Amizade indisponível.',403);
  const f=await relation(e,u.id,b.target);if(!f||f.status!=='accepted'||b.target===u.id)fail('Somente amigos aceitos podem ser favoritos.',403);
  const column=f.low===u.id?'favorite_low':'favorite_high';
  const result=await stmt(e,`UPDATE cd_friends SET ${column}=? WHERE low=? AND high=? AND status='accepted'`,b.favorite?1:0,f.low,f.high).run();
  if(!result.meta.changes)fail('A amizade mudou. Atualize a lista.',409);return {ok:true};
 }
 if(['request','accept'].includes(b.action)&&(await activePair(e,u.id))?.people.includes(String(b.target)))fail('Vocês já são um casal vinculado. Não é necessário adicionar seu par como amigo.',409);
 if(b.action==='request'){await requirePair(e,u.id);if(await activePair(e,String(b.target)))b.action='couple-request';}
 if(['request','accept','decline','remove','block','unblock'].includes(b.action)){
  const target=String(b.target||'');if(target===u.id||!await one(e,'SELECT 1 FROM cd_social WHERE user_id=?',target))fail('Perfil inválido.');const [low,high]=pair(u.id,target);
  if(b.action==='unblock'){await stmt(e,'DELETE FROM cd_blocks WHERE user_id=? AND target=?',u.id,target).run();return {ok:true};}
  if(b.action==='block'){await e.DB!.batch([stmt(e,'INSERT INTO cd_blocks(user_id,target) VALUES(?,?) ON CONFLICT DO NOTHING',u.id,target),stmt(e,'DELETE FROM cd_friends WHERE low=? AND high=?',low,high)]);for(const r of await rows(e,'SELECT id,members FROM cd_couple_friends'))if(JSON.parse(r.members).includes(u.id)&&JSON.parse(r.members).includes(target))await stmt(e,'DELETE FROM cd_couple_friends WHERE id=?',r.id).run();return {ok:true,permissionsChanged:true};}
  if(await blocked(e,u.id,target))fail('Perfil indisponível.',403);
  const f=await relation(e,u.id,target);
  if(b.action==='request'){const host=await requirePair(e,u.id);if(f)return {ok:true};await stmt(e,"INSERT INTO cd_friends(low,high,requester,status,source,created_at) VALUES(?,?,?,'pending','manual',?) ON CONFLICT DO NOTHING",low,high,u.id,Date.now()).run();await stmt(e,'UPDATE cd_friends SET couple_id=? WHERE low=? AND high=?',host.id,low,high).run();const names=(await rows(e,'SELECT name FROM cd_profiles WHERE user_id IN (?,?)',...host.people)).map(p=>p.name).join(' e ');await notification(e,crypto.randomUUID(),target,u.id,'friend-request',names+' querem adicionar você aos amigos.');}
  if(b.action==='accept'){if(!f||f.status!=='pending'||f.requester===u.id)fail('Solicitação indisponível.');const host=await activePair(e,f.requester);if(!host||host.id!==f.couple_id)fail('O vínculo desta solicitação terminou.',403);for(const p of host.people)if(await blocked(e,p,u.id))fail('Solicitação indisponível.',403);const result=(await e.DB!.batch([stmt(e,"UPDATE cd_friends SET status='accepted' WHERE low=? AND high=? AND status='pending' AND requester<>?",low,high,u.id),...host.people.filter(p=>p!==f.requester).map(p=>stmt(e,"INSERT INTO cd_friends(low,high,requester,status,source,created_at) VALUES(?,?,?,'accepted','couple',?) ON CONFLICT(low,high) DO UPDATE SET status='accepted'",...pair(p,u.id),f.requester,Date.now()))]))[0];if(result.meta.changes)await notification(e,crypto.randomUUID(),target,u.id,'friend-accepted','Sua solicitação de amizade foi aceita.');}
  if(b.action==='decline'||b.action==='remove'){await stmt(e,'DELETE FROM cd_friends WHERE low=? AND high=?',low,high).run();if(b.action==='remove')for(const r of await rows(e,'SELECT id,members FROM cd_couple_friends'))if(JSON.parse(r.members).includes(u.id)&&JSON.parse(r.members).includes(target))await e.DB!.batch([stmt(e,'DELETE FROM cd_couple_approvals WHERE request_id=?',r.id),stmt(e,'DELETE FROM cd_couple_friends WHERE id=?',r.id)]);}return {ok:true,permissionsChanged:b.action==='decline'||b.action==='remove'};
 }
 if(b.action==='post'){if(typeof b.text!=='string'||!b.text.trim()||b.text.length>1000)fail('Escreva até 1000 caracteres.');const id=crypto.randomUUID(),createdAt=Date.now();await stmt(e,'INSERT INTO cd_posts VALUES(?,?,?,?)',id,u.id,b.text.trim(),createdAt).run();return {ok:true,id,authorId:u.id,status:'published',createdAt};}
 if(['comment','like','delete-post'].includes(b.action)){
  const post=await canPost(e,u.id,String(b.postId));if(!post)fail('Publicação indisponível.',403);
  if(b.action==='delete-post'){if(post.user_id!==u.id)fail('Sem permissão.',403);await e.DB!.batch([stmt(e,'DELETE FROM cd_comments WHERE post_id=?',post.id),stmt(e,'DELETE FROM cd_likes WHERE post_id=?',post.id),stmt(e,'DELETE FROM cd_posts WHERE id=?',post.id)]);}
  if(b.action==='comment'){if(typeof b.text!=='string'||!b.text.trim()||b.text.length>500)fail('Escreva até 500 caracteres.');await stmt(e,'INSERT INTO cd_comments VALUES(?,?,?,?,?)',crypto.randomUUID(),post.id,u.id,b.text.trim(),Date.now()).run();}
  if(b.action==='like'){if(b.liked)await stmt(e,'INSERT INTO cd_likes VALUES(?,?) ON CONFLICT DO NOTHING',post.id,u.id).run();else await stmt(e,'DELETE FROM cd_likes WHERE post_id=? AND user_id=?',post.id,u.id).run();}return {ok:true};
 }
 if(b.action==='couple-photo'||b.action==='approve-photo'){
  const m=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',u.id);if(!m)fail('Vincule seu par primeiro.');const members=await rows(e,'SELECT user_id FROM cd_members WHERE couple_id=?',m.couple_id);if(members.length!==2)fail('Vincule seu par primeiro.');
  if(b.action==='couple-photo'){await stmt(e,"INSERT INTO cd_couple_social(couple_id,proposal,proposer,revision) VALUES(?,?,?,?) ON CONFLICT(couple_id) DO UPDATE SET proposal=excluded.proposal,proposer=excluded.proposer,revision=excluded.revision",m.couple_id,photo(b.photo),u.id,crypto.randomUUID()).run();await notification(e,crypto.randomUUID(),members.find(x=>x.user_id!==u.id).user_id,u.id,'couple-photo','Seu par propôs uma nova foto do casal. Confira no Cantinho.');}
  else{const result=await stmt(e,"UPDATE cd_couple_social SET photo=proposal,proposal='',proposer='',revision=? WHERE couple_id=? AND proposer<>? AND proposer<>'' AND revision=? AND EXISTS(SELECT 1 FROM cd_members WHERE user_id=proposer AND couple_id=?)",crypto.randomUUID(),m.couple_id,u.id,b.revision,m.couple_id).run();if(!result.meta.changes)fail('A proposta mudou. Atualize antes de aprovar.',409);}return {ok:true};
 }
 if(b.action==='couple-request'){
  await requirePair(e,u.id);if(await blocked(e,u.id,String(b.target)))fail('Perfil indisponível.',403);const mine=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',u.id),other=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',b.target);if(!mine||!other||mine.couple_id===other.couple_id)fail('É necessário ter dois casais vinculados.');const [a,c]=pair(mine.couple_id,other.couple_id);const members=(await rows(e,'SELECT user_id FROM cd_members WHERE couple_id IN (?,?) ORDER BY user_id',a,c)).map(x=>x.user_id);if(members.length!==4)fail('Os dois casais precisam estar completos.');for(const x of members)for(const y of members)if(await blocked(e,x,y))fail('Não é possível criar esta amizade.');
  const id=crypto.randomUUID();await stmt(e,'INSERT INTO cd_couple_friends VALUES(?,?,?,?,?) ON CONFLICT(pair_a,pair_b) DO NOTHING',id,a,c,JSON.stringify(members),Date.now()).run();const r=await one(e,'SELECT id FROM cd_couple_friends WHERE pair_a=? AND pair_b=?',a,c);await stmt(e,'INSERT INTO cd_couple_approvals VALUES(?,?) ON CONFLICT DO NOTHING',r.id,u.id).run();for(const x of members.filter(x=>x!==u.id))await notification(e,'couple:'+r.id+':'+x,x,u.id,'couple-request','Você recebeu um convite de amizade entre casais. Todos precisam autorizar.');return {ok:true};
 }
 if(b.action==='couple-approve'||b.action==='couple-decline'){const r=(await coupleRequests(e,u.id)).find(x=>x.id===b.id);if(!r)fail('Convite indisponível.',403);if(b.action==='couple-approve'){const commands=[stmt(e,'INSERT INTO cd_couple_approvals VALUES(?,?) ON CONFLICT DO NOTHING',r.id,u.id)];for(const a of r.members)for(const c of r.members)if(a.id<c.id)commands.push(stmt(e,"INSERT INTO cd_friends(low,high,requester,status,source,created_at) SELECT ?,?,?,'accepted','couple',? WHERE (SELECT COUNT(*) FROM cd_couple_approvals WHERE request_id=?)=4 ON CONFLICT(low,high) DO UPDATE SET status='accepted'",a.id,c.id,u.id,Date.now(),r.id));await e.DB!.batch(commands);}else await e.DB!.batch([stmt(e,'DELETE FROM cd_couple_approvals WHERE request_id=?',r.id),stmt(e,'DELETE FROM cd_couple_friends WHERE id=?',r.id)]);return {ok:true,permissionsChanged:b.action==='couple-decline'};}
 fail('Ação inválida.');
}
export async function deleteSocial(e:Env,id:string){await e.DB!.batch([
stmt(e,'DELETE FROM cd_push_preferences WHERE user_id=?',id),stmt(e,'DELETE FROM cd_push_mutes WHERE user_id=?',id),stmt(e,'DELETE FROM cd_push_presence WHERE user_id=?',id),stmt(e,'UPDATE cd_personal_invites SET revoked_at=? WHERE inviter=? AND revoked_at IS NULL',Date.now(),id),
stmt(e,'DELETE FROM cd_partner_signups WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_stories WHERE author=? OR partner=?',id,id),
stmt(e,'DELETE FROM cd_story_views WHERE user_id=? OR story_id NOT IN(SELECT id FROM cd_stories)',id),
stmt(e,'DELETE FROM cd_play_answers WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_truth_rounds WHERE session_id IN(SELECT session_id FROM cd_play_people WHERE user_id=?)',id),
stmt(e,"UPDATE cd_play_sessions SET content='{}',state='cancelled',version=version+1 WHERE game='truth' AND id IN(SELECT session_id FROM cd_play_people WHERE user_id=?)",id),
stmt(e,'DELETE FROM cd_play_favorites WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_private_messages WHERE author=?',id),
stmt(e,'DELETE FROM cd_catalog_seen WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_share_approvals WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_share_proposals WHERE proposer=? AND published=0',id),
stmt(e,"DELETE FROM cd_activity_approvals WHERE activity_id IN (SELECT id FROM cd_activities WHERE creator=? OR EXISTS(SELECT 1 FROM json_each(participants) WHERE value=?))",id,id),
stmt(e,"DELETE FROM cd_experience_marks WHERE user_id=?",id),
stmt(e,"UPDATE cd_experiences SET title='Experiência removida',description='' WHERE id IN (SELECT experience_id FROM cd_activities WHERE creator=? OR EXISTS(SELECT 1 FROM json_each(participants) WHERE value=?)) AND couple_id IS NOT NULL",id,id),
stmt(e,"DELETE FROM cd_activities WHERE creator=? OR EXISTS(SELECT 1 FROM json_each(participants) WHERE value=?)",id,id),
stmt(e,'DELETE FROM cd_game_preferences WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_xp WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_couple_approvals WHERE user_id=?',id),
stmt(e,'DELETE FROM cd_couple_friends WHERE EXISTS(SELECT 1 FROM json_each(members) WHERE value=?)',id),stmt(e,'DELETE FROM cd_comments WHERE user_id=? OR post_id IN(SELECT id FROM cd_posts WHERE user_id=?)',id,id),stmt(e,'DELETE FROM cd_likes WHERE user_id=? OR post_id IN(SELECT id FROM cd_posts WHERE user_id=?)',id,id),stmt(e,'DELETE FROM cd_posts WHERE user_id=?',id),stmt(e,'DELETE FROM cd_friends WHERE low=? OR high=?',id,id),stmt(e,'DELETE FROM cd_blocks WHERE user_id=? OR target=?',id,id),stmt(e,'DELETE FROM cd_notifications WHERE user_id=?',id),stmt(e,'DELETE FROM cd_social WHERE user_id=?',id),stmt(e,'DELETE FROM cd_referral_pending WHERE invitee=? OR inviter=?',id,id)]);}
export {stmt,rows,one,blocked,relation,notification,coupleRequests,profile};

function gameMonthStart(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Campo_Grande',year:'numeric',month:'2-digit'}).formatToParts(new Date());return parts.find(x=>x.type==='year')!.value+'-'+parts.find(x=>x.type==='month')!.value+'-01T00:00:00-04:00';}
