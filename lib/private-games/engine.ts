import {gamePlugins,games} from './plugins';
export {games};

export class GameError extends Error {constructor(public status:number,message:string){super(message);}}
export const terminal=(s:any)=>['completed','cancelled','expired'].includes(s.status);
export function fail(text:string,status=400):never{throw new GameError(status,text);}
const levels=['Leve','Romântico','Ousado','+18'];
export function random(n:number){const limit=Math.floor(4294967296/n)*n;let v;do{v=crypto.getRandomValues(new Uint32Array(1))[0];}while(v>=limit);return v%n;}
export type Player={id:string;name:string;couple:string|null;accepted:boolean;live:boolean};
export type GameState={id:string;host:string;game:string;mode:string;intensity:string;players:Player[];status:string;seq:number;round:number;turn:number;rotation:number;stage:string;createdAt:number;expiresAt:number;startedAt:number;pausedAt:number;current:any;used:number[];history:any[];finishers:string[];rewards:{individual:number;couple:number}};
export type Reward={id:string;user:string;amount:number;couple?:boolean};
export function createInitialState(config:any,players:Player[],now=Date.now()):GameState{
 if(!games.some(g=>g.id===config.game)||!levels.includes(config.intensity)||!['couple','friend','couples'].includes(config.mode))fail('Escolha jogo, modalidade e intensidade.');
 if(players.length!==({couple:2,friend:3,couples:4} as any)[config.mode]||players[0].id!==config.host||new Set(players.map(p=>p.id)).size!==players.length)fail('Participantes inválidos.');
 return {id:config.id,host:config.host,game:config.game,mode:config.mode,intensity:config.intensity,players,status:'waiting',seq:0,round:0,turn:0,rotation:0,stage:'waiting',createdAt:now,expiresAt:now+4*3600000,startedAt:0,pausedAt:0,current:null,used:[],history:[],finishers:[],rewards:config.rewards||{individual:20,couple:20}};
}
export function getNextTurn(s:GameState){return (s.turn+1)%s.players.length;}
export function isRoundComplete(s:GameState){return s.stage==='done';}
function pick(s:GameState,deck:string[]){let available=deck.map((_,i)=>i).filter(i=>!s.used.includes(i));if(!available.length){available=deck.map((_,i)=>i);s.used=[];}const index=available[random(available.length)];s.used.push(index);return deck[index];}
export function serializePublicState(state:GameState,viewer:string,online:string[],now=Date.now()){
 if(!state.players.some(p=>p.id===viewer))fail('Sala privada.',403);
 const s=structuredClone(state) as any;delete s.used;
 s.players=s.players.map((p:Player)=>({...p,online:online.includes(p.id)}));
 if(s.stage==='spinning'&&s.current){delete s.current.question;delete s.current.questionId;}
 // Other games reveal answers together; a participant can always review their own answer.
 if(s.current?.answers&&s.stage!=='done')s.current.answers=Object.fromEntries(Object.entries(s.current.answers).map(([id,answer])=>[id,id===viewer?answer:null]));
 s.serverTime=now;return s;
}
export function settleTimers(state:GameState,now=Date.now()){
 const s=structuredClone(state);let type='';
 if(!terminal(s)&&now>=s.expiresAt){s.status='expired';type='game.finished';}
 else if(s.status==='paused'&&now-s.pausedAt>=120000){s.status='cancelled';type='game.finished';}
 else if(s.status==='active'&&s.stage==='spinning'&&now>=s.current.startAt+s.current.durationMs){s.stage='question';type='question.revealed';}
 if(type)s.seq++;return {state:s,type};
}
export function authorizeAction(s:GameState,user:string,action:any,online:string[]){
 if(!s.players.some(p=>p.id===user))fail('Sala privada.',403);
 if(typeof action.type!=='string'||typeof action.eventId!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(action.eventId)||!Number.isSafeInteger(action.seq))fail('Ação inválida.');
 if(terminal(s)&&!(action.type==='live.consent'&&action.payload?.consent===false))fail('Esta partida já terminou.',409);
 if(action.seq!==s.seq)fail('A sala mudou. A posição atual foi restaurada.',409);
 if(['room.start','game.resume','game.finish'].includes(action.type)&&user!==s.host)fail('Somente o anfitrião pode fazer isso.',403);
 if(!['room.accept','room.leave','game.pause','live.consent','room.start','game.resume'].includes(action.type)&&s.status!=='active')fail('A partida precisa estar ativa.',409);
 if(['room.start','game.resume'].includes(action.type)||s.status==='active'&&!['room.leave','game.pause','live.consent'].includes(action.type)){
  if(!s.players.every(p=>p.accepted&&online.includes(p.id)))fail('Precisamos de todos os participantes conectados e com as regras aceitas.',409);
 }
}
export function calculateEligibleRewards(s:GameState,outcome:string,now:number):Reward[]{
 if(s.game!=='truth'||!['answered','fulfilled'].includes(outcome))return [];
 return [{id:`pg:${s.id}:${s.round}:action:${s.current.target}`,user:s.current.target,amount:outcome==='answered'?5:8},...s.players.map(p=>({id:`pg:${s.id}:${s.round}:participation:${p.id}`,user:p.id,amount:2}))];
}
export function applyAction(state:GameState,user:string,action:any,online:string[],now=Date.now()){
 authorizeAction(state,user,action,online);const s=structuredClone(state),p=s.players.find(p=>p.id===user)!,c=action.payload||{};let type='',rewards:Reward[]=[];
 const phase=(stage:string,actor?:string)=>{if(s.stage!==stage)fail('Esta etapa já mudou.',409);if(actor&&actor!==user)fail('Aguarde a sua vez.',403);};
 const done=(outcome:string)=>{s.stage='done';s.current.outcome=outcome;s.current.completedAt=now;rewards=calculateEligibleRewards(s,outcome,now);s.history.unshift({...s.current,round:s.round});s.history=s.history.slice(0,20);type='round.completed';};
 const text=(max:number)=>{if(typeof c.text!=='string'||!c.text.trim()||c.text.length>max)fail('Confira o texto e tente novamente.');return c.text.trim();};
 switch(action.type){
  case 'room.accept':if(s.status!=='waiting'||c.consent!==true)fail('Aceite os combinados antes de começar.');p.accepted=true;type='room.ready';break;
  case 'room.leave':s.status='cancelled';type='game.finished';break;
  case 'live.consent':if(typeof c.consent!=='boolean')fail('Escolha se deseja compartilhar eventos genéricos.');p.live=c.consent;type='room.updated';break;
  case 'game.pause':if(s.status!=='active')fail('A partida não está ativa.',409);s.status='paused';s.pausedAt=now;type='game.paused';break;
  case 'room.start':if(s.status!=='waiting')fail('A sala já começou.',409);s.status='active';s.startedAt=now;s.round=1;s.stage='draw';s.current={spinner:s.players[0].id};type='room.started';break;
  case 'game.resume':if(s.status!=='paused')fail('Esta sala não está pausada.',409);s.status='active';s.pausedAt=0;type='game.resumed';break;
  case 'spin.requested':{
   phase('draw',s.players[s.turn].id);if(s.game!=='truth')fail('Este jogo usa outro objeto.');
   const eligible=s.players.filter(p=>p.id!==user),target=eligible[random(eligible.length)],seat=s.players.findIndex(p=>p.id===target.id);
   const startAngleDeg=s.rotation;s.rotation=(Math.floor(s.rotation/360)+4)*360+seat*360/s.players.length;
   s.current={spinner:user,target:target.id,targetSeat:seat,startAt:now+150,durationMs:2800,startAngleDeg,endAngleDeg:s.rotation,...gamePlugins[s.game].draw(s,deck=>pick(s,deck),random),intensity:s.intensity};s.stage='spinning';type='spin.committed';break;
  }
  case 'answer.submitted':phase('question',s.current.target);s.current.answer=text(1500);done('answered');break;
  case 'answer.declined':phase('question',s.current.target);s.stage='propose';type='challenge.requested';break;
  case 'challenge.proposed':phase('propose',s.current.spinner);s.current.challenge=text(500);s.stage='offer';type='challenge.proposed';break;
  case 'challenge.accepted':phase('offer',s.current.target);s.stage='challenge';type='challenge.accepted';break;
  case 'challenge.declined':if(s.stage==='offer')phase('offer',s.current.target);else phase('challenge',s.current.target);done('declined');break;
  case 'challenge.confirmed':phase('challenge',s.current.spinner);if(c.consent!==true)fail('Confirme que o desafio foi cumprido.');done('fulfilled');break;
  case 'object.draw':{
   phase('draw',s.players[s.turn].id);if(s.game==='truth')fail('Gire a garrafa.');
   s.current={spinner:user,...gamePlugins[s.game].draw(s,deck=>pick(s,deck),random),answers:{},startAt:now,durationMs:700};
   s.stage='answers';type=s.game==='dice'?'dice.committed':'question.revealed';break;
  }
  case 'response.submitted':{
   phase('answers');if(s.current.answers[user]!==undefined)fail('Sua resposta já foi registrada.',409);
   const answer=s.current.choices?c.answer:c.skip?'Prefiro não responder':text(1000);if(s.current.choices&&!s.current.choices.includes(answer))fail('Escolha uma resposta.');
   s.current.answers[user]=answer;type='answer.submitted';if(s.players.every(p=>s.current.answers[p.id]!==undefined))done('completed');break;
  }
  case 'round.next':phase('done',s.players[getNextTurn(s)].id);s.turn=getNextTurn(s);s.round++;s.stage='draw';s.current={spinner:user};type='turn.started';break;
  case 'game.finish':if(!isRoundComplete(s))fail('Termine ou recuse a rodada antes de encerrar.');
   if(s.game!=='truth'&&s.round>=5&&now-s.startedAt>=180000){s.stage='finish';s.finishers=[user];type='game.finishing';}else{s.status='completed';type='game.finished';}break;
  case 'game.confirm-finish':{
   phase('finish');if(c.consent!==true)fail('Confirme sua participação.');if(!s.finishers.includes(user))s.finishers.push(user);type='game.finishing';
   if(s.players.every(p=>s.finishers.includes(p.id))){s.status='completed';type='game.finished';const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Campo_Grande',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
    rewards=s.players.map(p=>({id:`play:${day}:${s.game}:${p.id}`,user:p.id,amount:s.rewards.individual}));
    for(const pair of new Set(s.players.map(p=>p.couple).filter(Boolean)))if(s.players.filter(p=>p.couple===pair).length===2)rewards.push({id:`play:${day}:${s.game}:${pair}`,user:pair!,amount:s.rewards.couple,couple:true});
   }break;
  }
  default:fail('Ação indisponível neste jogo.');
 }
 s.seq++;return {state:s,type,rewards};
}
