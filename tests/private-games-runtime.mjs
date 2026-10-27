import assert from'node:assert/strict';
import{makeRuntime}from'./private-games-fixture.mjs';
const{mf,db}=await makeRuntime({faults:true});const sockets=[],timings=[];const base='https://app.test';
const cookie=id=>'__Host-clima-access='+id+'; __Host-clima-device=device-'+id;
async function call(path,id='a',body){const r=await mf.dispatchFetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{Origin:base,Cookie:cookie(id),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
async function open(id,user){const r=await mf.dispatchFetch(base+'/api/private-games?action=socket&id='+id,{headers:{Upgrade:'websocket',Origin:base,Cookie:cookie(user)}});if(r.status!==101)assert.fail('Socket HTTP '+r.status+' '+await r.text());const ws=r.webSocket;ws.accept();sockets.push(ws);const received=[];ws.addEventListener('message',e=>{if(e.data!=='pong')received.push(JSON.parse(e.data));});return {ws,received,user,async until(fn){for(let i=0;i<400;i++){const found=received.findLast(fn);if(found)return found;await new Promise(r=>setTimeout(r,30));}throw Error('Socket timeout '+user+' '+JSON.stringify(received.slice(-2).map(m=>({type:m.type,seq:m.seq,error:m.payload.error}))));}};}
async function snapshot(id,user='a'){return ok('private-games?action=room&id='+id,user);}
async function command(id,user,type,payload={},eventId=crypto.randomUUID(),seq){const latest=await snapshot(id,user),start=performance.now();const response=await call('private-games',user,{action:'command',id,command:{version:1,roomId:id,eventId,seq:seq??latest.seq,type,actorId:'forged-x',serverTime:0,payload}});timings.push(performance.now()-start);return response;}
async function good(...args){const r=await command(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
try{
 const hub=await ok('private-games');assert.equal(hub.canCreate,true);assert.equal((await ok('private-games','e')).canCreate,false);
 assert.equal((await call('private-games','e',{action:'create',game:'truth',mode:'couple',intensity:'Leve',requestKey:crypto.randomUUID()})).status,403);
 for(const count of [2,3,4]){console.log('ROOM TEST '+count+' players');
  const key=crypto.randomUUID(),input={action:'create',requestKey:key,game:'truth',mode:count===2?'couple':count===3?'friend':'couples',target:count===3?'e':'c',intensity:'+18'};
  const room=await ok('private-games','a',input);assert.equal((await ok('private-games','a',input)).id,room.id);const users=count===2?['a','b']:count===3?['a','b','e']:['a','b','c','d'];
  assert.equal((await call('private-games?action=room&id='+room.id,'x')).status,403);
  const badOrigin=await mf.dispatchFetch(base+'/api/private-games?action=socket&id='+room.id,{headers:{Upgrade:'websocket',Origin:'https://evil.test',Cookie:cookie('a')}});assert.equal(badOrigin.status,403);
  const clients=[];for(const user of users)clients.push(await open(room.id,user));
  for(const user of users)await good(room.id,user,'room.accept',{consent:true});await good(room.id,'a','room.start');
  assert.equal((await command(room.id,'b','spin.requested')).status,403);
  const eventId=crypto.randomUUID(),s=await snapshot(room.id),spin=await good(room.id,'a','spin.requested',{},eventId,s.seq);
  assert.equal(spin.actorId,'a');assert.equal(spin.payload.snapshot.current.question,undefined);assert.equal(spin.payload.snapshot.stage,'spinning');
  assert.equal((await command(room.id,'a','spin.requested',{},eventId,s.seq)).status,200,'A retried committed action returns the current snapshot');
  assert.equal((await command(room.id,'a','spin.requested',{different:true},eventId,s.seq)).status,409);
  for(const client of clients){const m=await client.until(m=>m.type==='spin.committed');assert.equal(m.payload.snapshot.current.targetSeat,spin.payload.snapshot.current.targetSeat);assert.equal(m.payload.snapshot.current.endAngleDeg,spin.payload.snapshot.current.endAngleDeg);assert.equal(m.payload.snapshot.current.question,undefined);}
  const target=spin.payload.snapshot.current.target;assert.equal((await command(room.id,target,'answer.submitted',{text:'Muito cedo.'})).status,409);
  console.log('WAITING FOR SERVER TIMER '+count);const reveal=await clients[0].until(m=>m.payload.snapshot.stage==='question');assert(reveal.payload.snapshot.current.question);
  console.log('TIMER REVEALED '+count);const answerId=crypto.randomUUID(),before=await snapshot(room.id,target);await good(room.id,target,'answer.submitted',{text:'Uma resposta privada.'},answerId,before.seq);await command(room.id,target,'answer.submitted',{text:'Uma resposta privada.'},answerId,before.seq);
  const xp=await db.prepare("SELECT SUM(amount) n FROM cd_xp WHERE id LIKE ?").bind('pg:'+room.id+':1:%').first();assert.equal(xp.n,5+2*count);
  const feed=await ok('social?action=feed','x');assert(!JSON.stringify(feed).includes('Uma resposta privada'));assert.equal(feed.items.length,0);
  const next=users[1];await good(room.id,next,'round.next');const after=await snapshot(room.id,next);assert.equal(after.payload.snapshot.current.spinner,next);
  console.log('TESTING RECONNECT '+count);clients[0].ws.close(1000,'Simulated network loss');await clients[1].until(m=>m.payload.snapshot.status==='paused');assert.equal((await command(room.id,next,'spin.requested')).status,409);
  const reconnect=await open(room.id,'a');await reconnect.until(m=>m.payload.snapshot.status==='paused');await good(room.id,'a','game.resume');assert.equal((await snapshot(room.id)).payload.snapshot.round,2);
  console.log('FINISHING ROOM '+count);await good(room.id,'a','room.leave');for(const client of clients)try{client.ws.close();}catch{}reconnect.ws.close();
 }
 // Revocation and live consent operate on a fresh room and soft-archive public events.
 const r=await ok('private-games','a',{action:'create',game:'cards',mode:'couple',intensity:'Leve',requestKey:crypto.randomUUID()});const a=await open(r.id,'a'),b=await open(r.id,'b');
 for(const u of ['a','b']){await good(r.id,u,'room.accept',{consent:true});await good(r.id,u,'live.consent',{consent:true});}await good(r.id,'a','room.start');
 const live=await db.prepare('SELECT post_id FROM cd_pg_live WHERE room_id=? AND revoked_at=0').bind(r.id).first();assert(live);assert.equal((await ok('notifications?action=post&id='+live.post_id,'a')).post.body.includes('autorização'),true);
 await good(r.id,'b','live.consent',{consent:false});assert.equal((await call('notifications?action=post&id='+live.post_id,'a')).status,404);assert(await db.prepare('SELECT 1 FROM cd_posts WHERE id=?').bind(live.post_id).first(),'Revoking live sharing archives visibility without deleting the record');
 const old=await snapshot(r.id,'a'),retryId=crypto.randomUUID();await mf.dispatchFetch(base+'/__synthetic_fault?room='+r.id);const uncertain=await command(r.id,'a','live.consent',{consent:true},retryId,old.seq);assert.equal(uncertain.status,500);assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_pg_events WHERE room_id=? AND event_id=?').bind(r.id,retryId).first()).n,0);const recovered=await good(r.id,'a','live.consent',{consent:true},retryId,old.seq);assert.equal(recovered.seq,old.seq+1);assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_pg_events WHERE room_id=? AND event_id=?').bind(r.id,retryId).first()).n,1,'A persisted pending commit recovers after D1 failure without replaying the action');
 await good(r.id,'a','object.draw');await good(r.id,'a','response.submitted',{text:'Só a mesa lê.'});assert.equal((await snapshot(r.id,'b')).payload.snapshot.current.answers.a,null);await good(r.id,'b','response.submitted',{skip:true});assert.equal((await snapshot(r.id,'b')).payload.snapshot.current.answers.a,'Só a mesa lê.');
 await ok('account','b',{action:'leave'});assert.equal((await call('private-games?action=room&id='+r.id,'a')).status,403);assert.equal((await db.prepare('SELECT state FROM cd_pg_rooms WHERE id=?').bind(r.id).first()).state,'cancelled');
 assert.equal((await call('private-games?action=room&id='+r.id,'b')).status,403);
 timings.sort((a,b)=>a-b);console.log('LOCAL synthetic command latency: '+JSON.stringify({samples:timings.length,p50Ms:Math.round(timings[Math.floor(timings.length*.5)]),p95Ms:Math.round(timings[Math.floor(timings.length*.95)])}));
 console.log('PASS: actual Durable Object SQLite/WebSockets; 2/3/4 authenticated seats; secure origin and actor; broadcast agreement; timer secrecy; idempotent actions/XP; loss/reconnect; card answer privacy; opt-in/revocation archives; durable outbox recovers from D1 failure; unlink closes room.');
}finally{for(const ws of sockets)try{ws.close();}catch{}await mf.dispose();}
