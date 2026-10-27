import {universePhaseA,privateAreaStatus,type UniverseEnv} from '../universe-policy';
import {activePair,rows,one} from '../social-service';
import {fail,type Player} from './engine';
export type GameRoomStub={initialize(id:string):Promise<any>;snapshot(auth:RoomAuth):Promise<any>;command(auth:RoomAuth,action:any):Promise<any>;revalidate():Promise<any>;fetch(req:Request):Promise<Response>};
export type GamesEnv=UniverseEnv & {DB?:D1Database;PRIVATE_ROOMS?:{getByName(name:string):GameRoomStub}};
export type RoomAuth={user:string;session:string;until:number};
export async function validateParticipants(e:GamesEnv,players:Player[],host:string,mode:string){
 const ids=players.map(p=>p.id),json=JSON.stringify(ids),hostPlayer=players.find(p=>p.id===host),pairs=[...new Set(players.map(p=>p.couple).filter(Boolean))];
 if(!hostPlayer?.couple)fail('O casal anfitrião precisa estar completo e vinculado.',403);
 const commands=[
  e.DB!.prepare('SELECT user_id,couple_id FROM cd_members WHERE user_id IN(SELECT value FROM json_each(?)) OR couple_id IN(SELECT couple_id FROM cd_members WHERE user_id IN(SELECT value FROM json_each(?)))').bind(json,json),
  e.DB!.prepare('SELECT p.user_id FROM cd_profiles p JOIN cd_game_preferences a ON a.user_id=p.user_id WHERE p.user_id IN(SELECT value FROM json_each(?)) AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=p.user_id)').bind(json),
  e.DB!.prepare('SELECT user_id,target FROM cd_blocks WHERE user_id IN(SELECT value FROM json_each(?)) AND target IN(SELECT value FROM json_each(?))').bind(json,json),
  e.DB!.prepare("SELECT low,high FROM cd_friends WHERE status='accepted' AND low IN(SELECT value FROM json_each(?)) AND high IN(SELECT value FROM json_each(?))").bind(json,json)
 ];
 if(mode==='couples')commands.push(e.DB!.prepare('SELECT id FROM cd_couple_friends r WHERE members=? AND ((pair_a=? AND pair_b=?) OR (pair_a=? AND pair_b=?)) AND (SELECT COUNT(*) FROM cd_couple_approvals WHERE request_id=r.id)=4').bind(JSON.stringify([...ids].sort()),pairs[0]||'',pairs[1]||'',pairs[1]||'',pairs[0]||''));
 const result=await e.DB!.batch(commands),members=result[0].results as any[],profiles=result[1].results,blocks=result[2].results,friends=result[3].results as any[];
 if(profiles.length!==ids.length||new Set(ids).size!==ids.length)fail('Todos precisam confirmar a maioridade antes do convite.',403);
 if(blocks.length)fail('Esta sala não está disponível.',403);
 for(const p of players){const own=members.find(m=>m.user_id===p.id),people=own?members.filter(m=>m.couple_id===own.couple_id):[];if((people.length===2?own.couple_id:null)!==p.couple)fail('O vínculo de um participante mudou.',403);
  for(const q of players)if(p.id<q.id&&p.couple!==q.couple&&!friends.some(f=>f.low===[p.id,q.id].sort()[0]&&f.high===[p.id,q.id].sort()[1]))fail('Todos os convidados precisam ser amigos autorizados do casal.',403);
 }
 const hostPair=members.filter(m=>m.couple_id===hostPlayer.couple);
 if(hostPair.length!==2||!hostPair.every(m=>players.some(p=>p.id===m.user_id&&p.couple===hostPlayer.couple)))fail('O casal anfitrião precisa estar completo e vinculado.',403);
 if(mode==='couple'&&(players.length!==2||players.some(p=>p.couple!==hostPlayer.couple))||mode==='friend'&&(players.length!==3||players.filter(p=>p.couple===null).length!==1)||mode==='couples'&&(players.length!==4||pairs.length!==2||players.some(p=>!p.couple)))fail('A composição desta sala não é permitida.',403);
 if(mode==='couples'&&!result[4].results.length)fail('Os dois integrantes de cada casal precisam confirmar a amizade.',403);
 return {id:hostPlayer.couple,people:hostPair.map(p=>p.user_id)};
}
export async function roomRecord(e:GamesEnv,id:string,user?:string){
 if(typeof id!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(id))fail('Sala indisponível.',404);
 const r=await one(e,'SELECT * FROM cd_pg_rooms WHERE id=?',id);if(!r)fail('Sala indisponível.',404);
 const list=await rows(e,'SELECT m.*,p.name FROM cd_pg_members m LEFT JOIN cd_profiles p ON p.user_id=m.user_id WHERE room_id=? ORDER BY seat',id);
 if(user&&!list.some(p=>p.user_id===user))fail('Este convite é destinado somente às pessoas selecionadas.',403);
 const players:Player[]=list.map(p=>({id:p.user_id,name:p.name||'Participante',couple:p.couple_id,accepted:!!p.accepted,live:!!p.live}));
 return {r,players};
}
export async function assertSession(e:GamesEnv,auth:RoomAuth){
 if(universePhaseA(e))fail(privateAreaStatus.message,403);
 if(auth.until<=Date.now())fail('Reconecte para renovar o acesso à sala.',401);
 const valid=await one(e,'SELECT 1 FROM cd_app_sessions s WHERE id=? AND user_id=? AND revoked_at IS NULL AND expires_at>? AND absolute_expires_at>? AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=s.user_id)',auth.session,auth.user,Date.now(),Date.now());
 if(!valid)fail('Sua sessão terminou. Entre novamente.',401);
}
export async function selectPlayers(e:GamesEnv,host:string,b:any){
 const pair=await activePair(e,host);if(!pair)fail('Somente um casal ativo e confirmado pode criar salas.',403);
 const ids=[host,...pair.people.filter(id=>id!==host)];
 if(b.mode==='friend')ids.push(String(b.target||''));
 else if(b.mode==='couples'){const target=await activePair(e,String(b.target||''));if(!target||target.id===pair.id)fail('Selecione outro casal autorizado.');ids.push(...target.people);}
 const profiles=await rows(e,'SELECT p.user_id,p.name,m.couple_id,(SELECT COUNT(*) FROM cd_members WHERE couple_id=m.couple_id) AS count FROM cd_profiles p LEFT JOIN cd_members m ON m.user_id=p.user_id WHERE p.user_id IN(SELECT value FROM json_each(?))',JSON.stringify(ids));
 const players:Player[]=ids.map(id=>{const p=profiles.find(p=>p.user_id===id);return {id,name:p?.name||'Participante',couple:p?.count===2?p.couple_id:null,accepted:false,live:false};});
 await validateParticipants(e,players,host,b.mode);return players;
}
