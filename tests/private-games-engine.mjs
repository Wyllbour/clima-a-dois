import assert from 'node:assert/strict';
import {moduleUrl} from './module-loader.mjs';
const {createInitialState,applyAction,settleTimers,serializePublicState}=await import(moduleUrl('private-games/engine'));
let now=Date.now();
for(const count of [2,3,4]){
 const players=Array.from({length:count},(_,i)=>({id:'user-'+i,name:'Pessoa '+i,couple:i<2?'pair-a':count===4?'pair-b':null,accepted:false,live:false}));
 let s=createInitialState({id:'room-test-'+count,host:players[0].id,game:'truth',mode:count===2?'couple':count===3?'friend':'couples',intensity:'+18'},players,now);
 const online=players.map(p=>p.id),act=(id,type,payload={})=>{const r=applyAction(s,id,{eventId:crypto.randomUUID(),seq:s.seq,type,payload},online,now);s=r.state;return r;};
 assert.throws(()=>act(online[0],'room.start'),/todos/);
 for(const id of online)act(id,'room.accept',{consent:true});act(online[0],'room.start');
 for(let round=0;round<count*2;round++){
  const spinner=online[round%count];assert.equal(s.current.spinner,spinner);assert.throws(()=>act(online[(round+1)%count],'spin.requested'),/vez/);
  const oldRotation=s.rotation;act(spinner,'spin.requested');assert(s.current.endAngleDeg>oldRotation);assert.equal(s.current.endAngleDeg%360,s.current.targetSeat*360/count);assert.notEqual(s.current.target,spinner);
  assert.equal(serializePublicState(s,spinner,online,now).current.question,undefined,'Server does not expose the question while spinning');
  assert.throws(()=>act(s.current.target,'answer.submitted',{text:'cedo'}),/etapa/);now=s.current.startAt+s.current.durationMs+1;s=settleTimers(s,now).state;
  assert(serializePublicState(s,spinner,online,now).current.question);
  if(round%2){act(s.current.target,'answer.declined');act(spinner,'challenge.proposed',{text:'Uma proposta livre.'});const r=act(s.current.target,'challenge.declined');assert.equal(r.rewards.length,0);}
  else{const r=act(s.current.target,'answer.submitted',{text:'Uma resposta.'});assert.equal(r.rewards.find(r=>r.user===s.current.target&&r.amount===5).amount,5);}
  act(online[(round+1)%count],'round.next');
 }
 assert.throws(()=>applyAction(s,online[0],{eventId:crypto.randomUUID(),seq:s.seq,type:'spin.requested'},[online[0]],now),/todos/);
}
for(const game of ['dice','cards','never']){
 const players=['a','b'].map(id=>({id,name:id,couple:'pair-a',accepted:false,live:false}));let s=createInitialState({id:'room-'+game,host:'a',game,mode:'couple',intensity:'Leve'},players,now);const online=['a','b'];
 const act=(user,type,payload={})=>{const r=applyAction(s,user,{eventId:crypto.randomUUID(),seq:s.seq,type,payload},online,now);s=r.state;return r;};
 act('a','room.accept',{consent:true});act('b','room.accept',{consent:true});act('a','room.start');
 for(let i=0;i<5;i++){act(online[s.turn],'object.draw');if(game==='dice')assert(s.current.dice.every(n=>n>=1&&n<=6));act('a','response.submitted',game==='never'?{answer:'Nunca'}:{text:'Minha resposta'});assert.equal(serializePublicState(s,'b',online,now).current.answers.a,null);const r=act('b','response.submitted',game==='never'?{answer:'Já'}:{skip:true});assert.equal(s.stage,'done');assert.equal(r.rewards.length,0);if(i<4)act(online[(s.turn+1)%2],'round.next');}
 now+=180001;act('a','game.finish');assert.equal(s.status,'active');const end=act('b','game.confirm-finish',{consent:true});assert.equal(end.state.status,'completed');assert.equal(end.rewards.length,3);assert(end.rewards.every(r=>r.id.startsWith('play:')),'New engine shares the legacy daily reward idempotency keys');act('a','live.consent',{consent:false});assert.equal(s.players[0].live,false,'Live consent can be withdrawn after completion');assert.throws(()=>act('a','live.consent',{consent:true}),/terminou/);
}
console.log('PASS: four game plugins, 2/3/4 seats, clockwise target/turns, server-timed question secrecy, refusal without XP, hidden answers, all-present gate and confirmed completion rewards.');
