import {SocialError,stmt,one} from './social-service';
import {truthDeck} from './truth-deck';
type Env={DB?:D1Database};
const levels=['Leve','Romântico','Ousado','+18'];
const fail=(text:string,status=400):never=>{throw new SocialError(status,text);};
function random(n:number){const limit=Math.floor(4294967296/n)*n;let x;do{x=crypto.getRandomValues(new Uint32Array(1))[0];}while(x>=limit);return x%n;}
export function truthConfig(host:string,people:string[],b:any){
 const intensities=b.intensities??[b.intensity];
 if(!Array.isArray(intensities)||!intensities.length||intensities.length>4||new Set(intensities).size!==intensities.length||!intensities.every(x=>levels.includes(x))||b.mixed!==undefined&&typeof b.mixed!=='boolean'||!b.mixed&&intensities.length!==1)fail('Escolha uma intensidade ou habilite a mistura de intensidades.');
 return {truthVersion:1,seats:[host,...people.filter(id=>id!==host)],intensities,mixed:!!b.mixed,used:{},rotation:0,stage:'waiting'};
}
export async function mutateTruth(e:Env,user:string,b:any,s:any,people:any[]){
 const c=JSON.parse(s.content),now=Date.now();let state=s.state,round=s.round,turn=s.turn,started=s.started_at,reward=0;
 const current=c.current;
 const host=()=>{if(user!==s.host)fail('Somente o anfitrião pode fazer isso.',403);};
 const phase=(stage:string,actor:string)=>{if(c.stage!==stage)fail('Esta etapa já mudou. Atualize a sala.',409);if(user!==actor)fail('Aguarde a sua vez.',403);};
 const complete=(outcome:string,points=0)=>{c.stage='done';current.outcome=outcome;current.completedAt=now;reward=points;};
 if(['play-exit','play-decline'].includes(b.action))state='cancelled';
 else if(b.action==='play-pause')state='paused';
 else if(['play-start','play-resume'].includes(b.action)){
  host();if(!people.every(p=>p.accepted&&p.last_seen>=now-20000))fail('Todos precisam aceitar as regras e estar conectados.');
  if(b.action==='play-start'&&state!=='waiting'||b.action==='play-resume'&&state!=='paused')fail('O estado da sala mudou.',409);
  state='active';if(!round){round=1;turn=0;started=now;c.stage='spin';c.current={number:round,spinner:c.seats[0]};}
 }else{
  if(state!=='active'||!people.every(p=>p.accepted&&p.last_seen>=now-20000))fail('A partida precisa estar ativa com todos conectados.',409);
  if(b.action==='truth-spin'){
   phase('spin',current.spinner);const intensity=b.intensity??c.intensities[0];if(!c.intensities.includes(intensity))fail('Esta intensidade não foi combinada para a sala.');
   const eligible=c.seats.filter((id:string)=>id!==user),target=eligible[random(eligible.length)],deck=truthDeck[intensity],used=c.used[intensity]||[];
   let available=deck.map((_,i)=>i).filter(i=>!used.includes(i));if(!available.length)available=deck.map((_,i)=>i);
   const index=available[random(available.length)];c.used[intensity]=available.length===deck.length?[index]:[...used,index];
   // CSS rotation is clockwise from twelve o'clock; seats use the same angles.
   const angle=c.seats.indexOf(target)*360/c.seats.length;c.rotation=(Math.floor(c.rotation/360)+4)*360+angle;
   Object.assign(current,{target,intensity,questionId:intensity+':'+(index+1),question:deck[index],rotation:c.rotation,spunAt:now});c.stage='question';
  }else if(b.action==='truth-answer'){
   phase('question',current.target);if(typeof b.text!=='string'||!b.text.trim()||b.text.length>1500)fail('Escreva uma resposta de até 1500 caracteres.');current.answer=b.text.trim();complete('answered',5);
  }else if(b.action==='truth-refuse'){phase('question',current.target);c.stage='propose';current.refusedAt=now;
  }else if(b.action==='truth-propose'){
   phase('propose',current.spinner);if(typeof b.text!=='string'||!b.text.trim()||b.text.length>500)fail('Proponha um desafio de até 500 caracteres.');current.challenge=b.text.trim();c.stage='offer';
  }else if(b.action==='truth-accept'){phase('offer',current.target);current.acceptedAt=now;c.stage='challenge';
  }else if(b.action==='truth-decline'){phase('offer',current.target);complete('declined');
  }else if(b.action==='truth-confirm'){phase('challenge',current.spinner);if(b.consent!==true)fail('Confirme que o desafio foi cumprido.');complete('fulfilled',8);
  }else if(b.action==='truth-next'){
   const next=(turn+1)%c.seats.length;phase('done',c.seats[next]);turn=next;round++;c.current={number:round,spinner:c.seats[turn]};c.stage='spin';
  }else if(b.action==='truth-finish'){host();if(c.stage!=='done')fail('Conclua ou recuse a proposta desta rodada antes de encerrar.');state='completed';
  }else fail('Ação indisponível neste jogo.');
 }
 const commands=[stmt(e,'INSERT INTO cd_play_events VALUES(?,?,?,?)',s.id,b.eventId,s.version+1,now),stmt(e,'UPDATE cd_play_sessions SET state=?,round=?,turn=?,content=?,started_at=?,updated_at=?,version=version+1 WHERE id=? AND version=?',state,round,turn,JSON.stringify(c),started,now,s.id,s.version)];
 if(state==='active'){
  const target=['question','offer'].includes(c.stage)?c.current?.target:c.stage==='done'?c.seats[(turn+1)%c.seats.length]:c.current?.spinner;
  if(target&&target!==user)commands.push(stmt(e,"INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at,context) VALUES(?,?,?,'play-turn','É sua vez na partida.',?,?) ON CONFLICT(id) DO NOTHING",'turn:'+s.id+':'+(s.version+1)+':'+target,target,user,now,'game:'+s.id));
 }
 if(c.current?.target)commands.push(stmt(e,'INSERT INTO cd_truth_rounds(session_id,round,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(session_id,round) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at',s.id,c.current.number,JSON.stringify({...c.current,stage:c.stage}),now));
 if(reward){const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Campo_Grande',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  // Points follow a completed action, never a refresh. All awards share the 60 XP/day multiplayer cap.
  const awards=[{user:current.target,amount:reward,kind:'action'},...c.seats.map((id:string)=>({user:id,amount:2,kind:'participation'}))];
  for(const a of awards)commands.push(stmt(e,`INSERT INTO cd_xp(id,user_id,amount,reason,created_at) SELECT ?,?,?,'multiplayer',? WHERE (SELECT COALESCE(SUM(amount),0) FROM cd_xp WHERE user_id=? AND reason='multiplayer' AND created_at>=?)+?<=60 ON CONFLICT(id) DO NOTHING`,'truth:'+s.id+':'+current.number+':'+a.kind+':'+a.user,a.user,a.amount,now,a.user,Date.parse(day+'T00:00:00-04:00'),a.amount));
 }
 try{await e.DB!.batch(commands);}catch{fail('A sala mudou. Atualize para conferir a ação.',409);}
}
