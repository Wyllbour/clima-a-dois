import {DurableObject} from 'cloudflare:workers';
import {createInitialState,applyAction,serializePublicState,settleTimers,terminal,GameError,fail,type GameState,type Reward} from '../lib/private-games/engine';
import {roomRecord,validateParticipants,assertSession,type GamesEnv,type RoomAuth} from '../lib/private-games/access';

type Pending={eventId:string;actor:string;type:string;time:number;rewards:Reward[]};
export class PrivateGameRoom extends DurableObject<GamesEnv>{
 private serial:Promise<any>=Promise.resolve();
 constructor(ctx:DurableObjectState,env:GamesEnv){
  super(ctx,env);
  ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS state(id integer PRIMARY KEY CHECK(id=1),data text NOT NULL,pending text)');
  ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS receipts(event_id text PRIMARY KEY,actor text NOT NULL,digest text NOT NULL,seq integer NOT NULL)');
  ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS presence(id integer PRIMARY KEY,data text NOT NULL)');
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
 }
 private queue<T>(fn:()=>Promise<T>):Promise<T>{const next=this.serial.catch(()=>{}).then(fn);this.serial=next;return next;}
 private read(){const rows=this.ctx.storage.sql.exec<{data:string;pending:string|null}>('SELECT data,pending FROM state WHERE id=1').toArray();return rows[0]?{state:JSON.parse(rows[0].data) as GameState,pending:rows[0].pending?JSON.parse(rows[0].pending) as Pending:null}:null;}
 private write(s:GameState,pending:Pending|null){this.ctx.storage.sql.exec('INSERT INTO state VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,pending=excluded.pending',JSON.stringify(s),pending?JSON.stringify(pending):null);}
 async initialize(id:string){return this.queue(async()=>{if(!this.read()){const {r,players}=await roomRecord(this.env,id);await validateParticipants(this.env,players,r.host,r.mode);const config=await this.env.DB!.prepare("SELECT individual,couple FROM cd_game_config WHERE kind='multiplayer'").first<{individual:number;couple:number}>();this.write(createInitialState({...r,host:r.host,rewards:config||{individual:20,couple:20}},players,r.created_at),null);}await this.flush();await this.schedule();return {id};});}
 private async flush(){
  const saved=this.read();if(!saved?.pending)return;const {state:s,pending:p}=saved,db=this.env.DB!;
  const statements=[db.prepare('INSERT INTO cd_pg_events VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(s.id,p.eventId,s.seq,p.type,p.actor,p.time),db.prepare("UPDATE cd_pg_rooms SET state=CASE WHEN state='cancelled' THEN state ELSE ? END,seq=max(seq,?) WHERE id=?").bind(s.status,s.seq,s.id)];
  for(const player of s.players)statements.push(db.prepare('UPDATE cd_pg_members SET accepted=?,live=? WHERE room_id=? AND user_id=?').bind(player.accepted?1:0,player.live?1:0,s.id,player.id));
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Campo_Grande',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(p.time)),start=Date.parse(day+'T00:00:00-04:00');
  for(const reward of p.rewards){const table=reward.couple?'cd_couple_xp':'cd_xp',owner=reward.couple?'couple_id':'user_id';statements.push(db.prepare(`INSERT INTO ${table}(id,${owner},amount,reason,created_at) SELECT ?,?,?,'multiplayer',? WHERE EXISTS(SELECT 1 FROM cd_pg_rooms WHERE id=? AND state<>'cancelled') AND (SELECT COALESCE(SUM(amount),0) FROM ${table} WHERE ${owner}=? AND reason='multiplayer' AND created_at>=?)+?<=60 ON CONFLICT(id) DO NOTHING`).bind(reward.id,reward.user,reward.amount,p.time,s.id,reward.user,start,reward.amount));}
  if(s.stage==='done'&&s.current?.completedAt)statements.push(db.prepare('INSERT INTO cd_pg_rounds VALUES(?,?,?,?) ON CONFLICT DO NOTHING').bind(s.id,s.round,s.current.outcome,s.current.completedAt));
  if(!s.players.every(p=>p.live)||s.status==='cancelled')statements.push(db.prepare('UPDATE cd_pg_live SET revoked_at=? WHERE room_id=? AND revoked_at=0').bind(p.time,s.id));
  else if(['room.started','round.completed','game.finished'].includes(p.type)){
   const id='private-live:'+s.id+':'+s.seq,text=p.type==='room.started'?'Uma partida começou com a autorização de todos.':p.type==='round.completed'?'Uma rodada foi concluída entre amigos.':'Uma partida foi encerrada.';
   statements.push(db.prepare("INSERT INTO cd_pg_live(room_id,post_id) SELECT ?,? WHERE EXISTS(SELECT 1 FROM cd_pg_rooms WHERE id=? AND state<>'cancelled') ON CONFLICT DO NOTHING").bind(s.id,id,s.id));
   statements.push(db.prepare('INSERT INTO cd_posts(id,user_id,body,created_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM cd_pg_live WHERE post_id=? AND revoked_at=0) ON CONFLICT DO NOTHING').bind(id,s.host,text,p.time,id));
  }
  await db.batch(statements);this.write(s,null);
 }
 private async persist(s:GameState,type:string,actor='',eventId='server-'+crypto.randomUUID(),rewards:Reward[]=[],hash=''){
  this.ctx.storage.transactionSync(()=>{this.write(s,{eventId,actor,type,time:Date.now(),rewards});if(hash)this.ctx.storage.sql.exec('INSERT INTO receipts VALUES(?,?,?,?)',eventId,actor,hash,s.seq);});
  await this.flush();await this.schedule();
 }
 private async authorized(s:GameState,auth:RoomAuth){await assertSession(this.env,auth);const {r,players}=await roomRecord(this.env,s.id,auth.user);await validateParticipants(this.env,players,r.host,r.mode);if(r.state==='cancelled'&&!terminal(s))fail('O vínculo desta sala foi alterado.',403);}
 private async onlineUsers(){
  const users=new Set<string>(),now=Date.now();
  const sockets=this.ctx.getWebSockets();if(!sockets.length)return [];
  const ids=sockets.map(ws=>(ws.deserializeAttachment() as RoomAuth)?.session).filter(Boolean);
  const valid=await this.env.DB!.prepare('SELECT id,user_id FROM cd_app_sessions s WHERE id IN(SELECT value FROM json_each(?)) AND revoked_at IS NULL AND expires_at>? AND absolute_expires_at>? AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=s.user_id)').bind(JSON.stringify(ids),now,now).all<{id:string;user_id:string}>();
  for(const ws of sockets){
   const a=ws.deserializeAttachment() as RoomAuth&{connectedAt:number};if(!a||ws.readyState!==1)continue;
   const seen=this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime()||a.connectedAt;
   if(now-seen>45000||a.until<=now||!valid.results.some(s=>s.id===a.session&&s.user_id===a.user))ws.close(4001,'Reconecte para continuar.');else users.add(a.user);
  }return [...users];
 }
 private async settle(){
  await this.flush();let saved=this.read();if(!saved)return;
  const {state:s}=saved;
  try{const {r,players}=await roomRecord(this.env,s.id);await validateParticipants(this.env,players,r.host,r.mode);if(r.state==='cancelled'&&!terminal(s))fail('O vínculo desta sala mudou.',403);}
  catch(error){if(!(error instanceof GameError))throw error;if(!terminal(s)){s.status='cancelled';s.seq++;await this.persist(s,'game.finished');}for(const ws of this.ctx.getWebSockets())ws.close(4003,'O acesso à sala mudou.');return;}
  const timer=settleTimers(s);if(timer.type)await this.persist(timer.state,timer.type);
  const current=this.read()!.state,online=await this.onlineUsers();
  if(current.status==='active'&&!current.players.every(p=>online.includes(p.id))){current.status='paused';current.pausedAt=Date.now();current.seq++;await this.persist(current,'game.paused');}
 }
 private envelope(s:GameState,auth:RoomAuth,online:string[],type='room.snapshot',eventId='snapshot-'+crypto.randomUUID(),actor=''){
  return {version:1,roomId:s.id,eventId,seq:s.seq,type,serverTime:Date.now(),actorId:actor,payload:{snapshot:serializePublicState(s,auth.user,online)}};
 }
 private async recordPresence(type:string,actor=''){
  const online=JSON.stringify((await this.onlineUsers()).sort()),previous=this.ctx.storage.sql.exec<{data:string}>('SELECT data FROM presence WHERE id=1').toArray()[0]?.data;
  if(online===previous)return false;const s=this.read()!.state;s.seq++;await this.persist(s,type,actor);return true;
 }
 private async broadcast(type:string,eventId?:string,actor=''){
  const s=this.read()!.state,online=await this.onlineUsers();
  const {r,players}=await roomRecord(this.env,s.id);try{await validateParticipants(this.env,players,r.host,r.mode);}catch(error){if(!(error instanceof GameError))throw error;for(const ws of this.ctx.getWebSockets())ws.close(4003,'O acesso à sala mudou.');return;}
  this.ctx.storage.sql.exec('INSERT INTO presence VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',JSON.stringify([...online].sort()));
  for(const ws of this.ctx.getWebSockets())try{if(ws.readyState!==1)continue;const auth=ws.deserializeAttachment() as RoomAuth;await assertSession(this.env,auth);if(!s.players.some(p=>p.id===auth.user))fail('Sala privada.',403);ws.send(JSON.stringify(this.envelope(s,auth,online,type,eventId,actor)));}catch{ws.close(4003,'O acesso à sala mudou.');}
 }
 async snapshot(auth:RoomAuth){try{return await this.queue(async()=>{await this.settle();const s=this.read()?.state;if(!s)fail('Sala indisponível.',404);await this.authorized(s,auth);return this.envelope(s,auth,await this.onlineUsers());});}catch(error){if(error instanceof GameError)return {error:error.message,status:error.status};throw error;}}
 async revalidate(){return this.queue(async()=>{await this.settle();if(this.read()){const changed=await this.recordPresence('player.disconnected');await this.broadcast(changed?'player.disconnected':'room.snapshot');}});}
 async command(auth:RoomAuth,action:any){try{return await this.queue(()=>this.apply(auth,action));}catch(error){if(error instanceof GameError)return {error:error.message,status:error.status};throw error;}}
 private async apply(auth:RoomAuth,action:any){
  await this.settle();const s=this.read()?.state;if(!s)fail('Sala indisponível.',404);await this.authorized(s,auth);
  if(!action||action.version!==1||action.roomId!==s.id||typeof action.eventId!=='string'||action.eventId.length>80)fail('Protocolo inválido.');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({type:action.type,payload:action.payload||{}})))),b=>b.toString(16).padStart(2,'0')).join('');
  const receipt=this.ctx.storage.sql.exec<{actor:string;digest:string}>('SELECT actor,digest FROM receipts WHERE event_id=?',action.eventId).toArray()[0];
  if(receipt){if(receipt.actor!==auth.user||receipt.digest!==digest)fail('Identificador já utilizado.',409);return this.envelope(s,auth,await this.onlineUsers(),'room.snapshot',action.eventId,auth.user);}
  if(s.seq>=3000&&!['room.leave','game.finish','live.consent'].includes(action.type)||s.round>=100&&action.type==='round.next')fail('Esta sala atingiu o limite. Encerre e abra outra.',429);
  const result=applyAction(s,auth.user,action,await this.onlineUsers());
  await this.persist(result.state,result.type,auth.user,action.eventId,result.rewards,digest);
  await this.broadcast(result.type,action.eventId,auth.user);
  return this.envelope(result.state,auth,await this.onlineUsers(),result.type,action.eventId,auth.user);
 }
 async fetch(req:Request){
  if(req.headers.get('upgrade')?.toLowerCase()!=='websocket')return new Response('Upgrade required',{status:426});
  let auth:RoomAuth;try{auth=JSON.parse(req.headers.get('x-game-auth')||'');}catch{return new Response('Forbidden',{status:403});}
  const id=new URL(req.url).searchParams.get('id')||'';await this.initialize(id);
  return this.queue(async()=>{
   await this.settle();const s=this.read()!.state;await this.authorized(s,auth);
   if(this.ctx.getWebSockets().length>=12)fail('Muitas conexões nesta sala.',429);
   const pair=new WebSocketPair(),[client,server]=Object.values(pair);
   this.ctx.acceptWebSocket(server);server.serializeAttachment({...auth,connectedAt:Date.now(),window:Math.floor(Date.now()/60000),hits:0});
   const changed=await this.recordPresence('player.connected',auth.user);await this.broadcast(changed?'player.connected':'room.snapshot',undefined,auth.user);await this.schedule();return new Response(null,{status:101,webSocket:client});
  });
 }
 async webSocketMessage(ws:WebSocket,message:string|ArrayBuffer){
  return this.queue(async()=>{
   const auth=ws.deserializeAttachment() as RoomAuth&{window:number;hits:number};let action:any;
   try{
    if(typeof message!=='string'||message.length>8000)fail('Mensagem inválida.',413);
    const window=Math.floor(Date.now()/60000);auth.hits=auth.window===window?auth.hits+1:1;auth.window=window;ws.serializeAttachment(auth);if(auth.hits>80)fail('Aguarde um minuto.',429);
    action=JSON.parse(message);
    if(action.type==='snapshot.requested'){await this.settle();const s=this.read()!.state;await this.authorized(s,auth);ws.send(JSON.stringify(this.envelope(s,auth,await this.onlineUsers())));return;}
    ws.send(JSON.stringify(await this.apply(auth,action)));
   }catch(error){const known=error instanceof GameError;if(ws.readyState!==1)return;ws.send(JSON.stringify({version:1,roomId:this.read()?.state.id,eventId:typeof action?.eventId==='string'?action.eventId:'',seq:this.read()?.state.seq||0,type:'command.rejected',serverTime:Date.now(),actorId:auth.user,payload:{status:known?error.status:503,error:known?error.message:'Não foi possível concluir. Reconecte para conferir a sala.'}}));if(known&&[401,403].includes(error.status))ws.close(error.status===401?4001:4003,'Acesso encerrado.');}
  });
 }
 async webSocketClose(_ws:WebSocket){return this.revalidate();}
 async webSocketError(ws:WebSocket){ws.close(1011,'Reconecte para continuar.');return this.revalidate();}
 private async schedule(){const s=this.read()?.state;if(!s)return;if(terminal(s)){await this.ctx.storage.deleteAlarm();return;}let at=Math.min(s.expiresAt,Date.now()+30000);if(s.stage==='spinning'&&s.status==='active')at=Math.min(at,s.current.startAt+s.current.durationMs);if(s.status==='paused')at=Math.min(at,s.pausedAt+120000);await this.ctx.storage.setAlarm(Math.max(Date.now()+50,at));}
 async alarm(){return this.queue(async()=>{const before=this.read()?.state;await this.settle();const current=this.read()?.state;if(current){const changed=await this.recordPresence('player.disconnected');if(changed||current.seq!==before?.seq)await this.broadcast(changed?'player.disconnected':current.stage==='question'&&before?.stage==='spinning'?'question.revealed':current.status==='paused'?'game.paused':terminal(current)?'game.finished':'room.snapshot');await this.schedule();}});}
}
