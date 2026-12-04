import {games,createInitialState,fail,terminal} from './private-games/engine';
import {selectPlayers,roomRecord,validateParticipants,assertSession,type GamesEnv,type RoomAuth} from './private-games/access';
import {activePair,one,rows,stmt,notification} from './social-service';
export type {GamesEnv};
const room=(e:GamesEnv,id:string)=>e.PRIVATE_ROOMS!.getByName(id);
async function result(value:Promise<any>){const r=await value;if(r?.error)fail(r.error,r.status||500);return r;}
export async function invalidatePrivateRooms(e:GamesEnv,user:string){
 if(!e.PRIVATE_ROOMS)return;
 for(const r of await rows(e,"SELECT r.id FROM cd_pg_rooms r JOIN cd_pg_members m ON m.room_id=r.id WHERE m.user_id=? AND r.state NOT IN('completed','expired') ORDER BY r.created_at DESC LIMIT 12",user))try{await room(e,r.id).revalidate();}catch{/* Every action and broadcast independently denies revoked access. */}
}
export async function privateGamesRoute(req:Request,e:GamesEnv,auth:RoomAuth):Promise<Response|object>{
 if(!e.PRIVATE_ROOMS)fail('As salas em tempo real estão sendo preparadas.',503);
 const url=new URL(req.url),action=url.searchParams.get('action')||'hub';await assertSession(e,auth);
 if(req.method==='GET'&&action==='socket'){
  if(req.headers.get('upgrade')?.toLowerCase()!=='websocket')fail('Conexão inválida.',426);
  if(req.headers.get('origin')!==url.origin)fail('Origem não autorizada.',403);
  const id=url.searchParams.get('id')||'',{r,players}=await roomRecord(e,id,auth.user);await validateParticipants(e,players,r.host,r.mode);
  return room(e,id).fetch(new Request('https://private-room.internal/socket?id='+encodeURIComponent(id),{headers:{Upgrade:'websocket','x-game-auth':JSON.stringify(auth)}}));
 }
 if(req.method==='GET'&&action==='room'){const id=(await roomRecord(e,url.searchParams.get('id')||'',auth.user)).r.id;await room(e,id).initialize(id);return result(room(e,id).snapshot(auth));}
 if(req.method==='GET'){
  if(action!=='hub')fail('Ação inválida.');
  const pair=await activePair(e,auth.user),current=await rows(e,'SELECT r.id,r.game,r.mode,r.state,r.created_at,r.expires_at,r.host FROM cd_pg_rooms r JOIN cd_pg_members m ON m.room_id=r.id WHERE m.user_id=? ORDER BY r.created_at DESC LIMIT 80',auth.user);
  const legacy=await rows(e,'SELECT s.id,s.game,s.state,s.updated_at FROM cd_play_sessions s JOIN cd_play_people p ON p.session_id=s.id WHERE p.user_id=? ORDER BY s.updated_at DESC LIMIT 40',auth.user);
  const adult=!!await one(e,'SELECT 1 FROM cd_game_preferences WHERE user_id=?',auth.user);
  return {games,canCreate:!!pair&&adult,adult,rooms:current.map(r=>({...r,state:r.expires_at<=Date.now()&&!terminal({status:r.state})?'expired':r.state})),legacy,inviteRule:'O convite só permite a entrada das pessoas selecionadas. O casal completo precisa participar.'};
 }
 if(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.includes('application/json'))fail('Reabra o app.',403);
 const reader=req.body?.getReader();let size=0,raw='';const decoder=new TextDecoder();if(!reader)fail('Dados inválidos.');
 while(true){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>8000){await reader.cancel();fail('Solicitação muito grande.',413);}raw+=decoder.decode(p.value,{stream:true});}raw+=decoder.decode();
 let b:any;try{b=JSON.parse(raw);}catch{fail('Dados inválidos.');}if(!b||typeof b!=='object')fail('Dados inválidos.');
 const rate=await one(e,'INSERT INTO cd_rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits','pg-http:'+auth.user+':'+Math.floor(Date.now()/60000),Date.now()+120000);if(rate.hits>80)fail('Aguarde um minuto.',429);
 if(b.action==='create'){
  if(typeof b.requestKey!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(b.requestKey))fail('Atualize para criar a sala.');
  const old=await one(e,'SELECT id,game,mode,intensity FROM cd_pg_rooms WHERE host=? AND request_key=?',auth.user,b.requestKey);
  if(old){if(old.game!==b.game||old.mode!==b.mode||old.intensity!==b.intensity)fail('Esta criação já foi usada para outra sala.',409);await room(e,old.id).initialize(old.id);return {id:old.id};}
  const attempts=await one(e,'INSERT INTO cd_rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits','pg-create:'+auth.user+':'+Math.floor(Date.now()/3600000),Date.now()+7200000);if(attempts.hits>10)fail('Limite de novas salas atingido. Tente mais tarde.',429);
  const players=await selectPlayers(e,auth.user,b),id=crypto.randomUUID(),initial=createInitialState({...b,id,host:auth.user},players);
  await e.DB!.batch([
   stmt(e,"INSERT INTO cd_pg_rooms(id,host,couple_id,game,mode,intensity,request_key,created_at,expires_at) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM cd_pg_rooms r JOIN cd_pg_members m ON m.room_id=r.id WHERE m.user_id=? AND r.expires_at>? AND r.state NOT IN('completed','cancelled','expired'))<3",id,auth.user,players[0].couple,b.game,b.mode,b.intensity,b.requestKey,initial.createdAt,initial.expiresAt,auth.user,Date.now()),
   ...players.map((p,i)=>stmt(e,'INSERT INTO cd_pg_members(room_id,user_id,couple_id,seat) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM cd_pg_rooms WHERE id=?)',id,p.id,p.couple,i,id))
  ]);
  if(!await one(e,'SELECT 1 FROM cd_pg_rooms WHERE id=?',id))fail('Encerre uma das suas salas antes de abrir outra.',429);
  await validateParticipants(e,players,auth.user,b.mode);await room(e,id).initialize(id);
  for(const p of players.filter(p=>p.id!==auth.user))await notification(e,'private-game:'+id+':'+p.id,p.id,auth.user,'play-invite','Você recebeu um convite para uma partida privada.','private-game:'+id,id);
  return {id};
 }
 if(b.action==='command'){const {r}=await roomRecord(e,b.id,auth.user);return result(room(e,r.id).command(auth,b.command));}
 fail('Ação inválida.');
}
