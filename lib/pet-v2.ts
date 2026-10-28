import {petFail,petDay,type PetState as LegacyPet} from './pet-engine';
import {petRules as rules,petColors,petQuests,petShop,species} from './pet-catalog';
export type WalletEntry={reason:string;amount:number;balance:number};
type Memory={id:string;deck:number[];matched:number[];first:number|null;second:number|null;hideAt:number;lastFlipAt:number;startedAt:number;finishedAt:number|null;rewarded:boolean};
export type PetV2=Omit<LegacyPet,'kind'|'accessory'> & {kind:typeof species[number]['id'];accessory:string;rulesVersion:2;color:string;coins:number;xp:number;activeDays:number;lastActiveDay:string;stageFloor:number;careKinds:('feed'|'play'|'clean')[];inventory:string[];foodStock:number;counts:{feed:number;play:number;clean:number};dailyClaims:string[];lifetimeClaims:string[];bonusClaimed:boolean;memoryRewards:number;memory:Memory|null;};
const clamp=(n:number)=>Math.max(0,Math.min(100,n));
export function validPetName(value:unknown,previous?:string){if(typeof value!=='string')petFail('Escolha um nome para o bichinho.');const name=value.trim().normalize('NFC');if(name===previous)return name;const length=Array.from(name).length;if(length<2||length>20||/[\p{Cc}\p{Cf}<>]/u.test(name))petFail('Use um nome de 2 a 20 caracteres, sem símbolos de marcação.');return name;}
export function normalizePet(raw:LegacyPet|PetV2):PetV2{
 if('rulesVersion' in raw&&raw.rulesVersion===2){const copy=structuredClone(raw);copy.careKinds??=[...copy.daily];return copy;}
 const old=structuredClone(raw) as LegacyPet;
 return {...old,rulesVersion:2,color:'original',coins:rules.welcome,xp:old.carePoints*rules.careXp,activeDays:old.carePoints?1:0,lastActiveDay:old.carePoints?old.day:'',stageFloor:old.carePoints>=48?2:old.carePoints>=12?1:0,careKinds:[...old.daily],inventory:['garden','bow','bandana','clouds','sunset'],foodStock:rules.freeFood,counts:{feed:old.daily.includes('feed')?1:0,play:old.daily.includes('play')?1:0,clean:old.daily.includes('clean')?1:0},dailyClaims:[],lifetimeClaims:[],bonusClaimed:false,memoryRewards:0,memory:null};
}
export function simulatePet(raw:LegacyPet|PetV2,now:number):PetV2{
 const p=normalizePet(raw),hours=Math.min(rules.maxAbsentHours,Math.max(0,now-p.updatedAt)/3600000),factor=p.sleeping?.5:1;
 p.food=clamp(p.food-hours*rules.decay.food*factor);p.hygiene=clamp(p.hygiene-hours*rules.decay.hygiene*factor);p.joy=clamp(p.joy-hours*rules.decay.joy*factor);p.energy=clamp(p.energy+hours*(p.sleeping?rules.sleepRecovery:-rules.decay.energy));p.updatedAt=Math.max(p.updatedAt,now);
 const day=petDay(now);if(day!==p.day){p.day=day;p.daily=[];p.counts={feed:0,play:0,clean:0};p.dailyClaims=[];p.bonusClaimed=false;p.memoryRewards=0;p.foodStock=Math.max(p.foodStock,rules.freeFood);}
 if(p.memory?.second!==null&&p.memory?.second!==undefined&&now>=p.memory.hideAt){p.memory.first=null;p.memory.second=null;}return p;
}
export function adoptPetV2(body:Record<string,unknown>,now:number):PetV2{
 if(!species.some(s=>s.id===body.kind))petFail('Escolha uma das quatro espécies.');if(!petColors.some(c=>c.id===(body.color||'original')))petFail('Escolha uma cor disponível.');
 return {kind:body.kind as PetV2['kind'],name:validPetName(body.name),color:String(body.color||'original'),rulesVersion:2,theme:'garden',accessory:'none',createdAt:now,updatedAt:now,sleeping:false,asleepAt:null,food:rules.initial,joy:rules.initial,hygiene:rules.initial,energy:rules.initial,carePoints:0,day:petDay(now),daily:[],cooldowns:{},coins:rules.welcome,xp:0,activeDays:0,lastActiveDay:'',stageFloor:0,careKinds:[],inventory:['garden'],foodStock:rules.freeFood,counts:{feed:0,play:0,clean:0},dailyClaims:[],lifetimeClaims:[],bonusClaimed:false,memoryRewards:0,memory:null};
}
function random(n:number){const limit=Math.floor(4294967296/n)*n;let v;do{v=crypto.getRandomValues(new Uint32Array(1))[0];}while(v>=limit);return v%n;}
export function petQuestState(p:PetV2){return petQuests.map(q=>({...q,progress:Math.min(q.target,q.kind==='activeDays'?p.activeDays:p.counts[q.kind]),claimed:(q.period==='daily'?p.dailyClaims:p.lifetimeClaims).includes(q.id)}));}
export function actPetV2(raw:LegacyPet|PetV2,b:Record<string,unknown>,now:number){
 const p=simulatePet(raw,now),entries:WalletEntry[]=[];let message='';
 const money=(amount:number,reason:string)=>{if(p.coins+amount<0)petFail('Você ainda não tem moedas suficientes.',409);p.coins+=amount;entries.push({amount,reason,balance:p.coins});};
 const active=()=>{if(p.lastActiveDay!==p.day){p.activeDays++;p.lastActiveDay=p.day;}};
 if(b.action==='customize'){
  if(!['garden','clouds','sunset'].includes(String(b.theme))||!['none','bow','bandana','hat'].includes(String(b.accessory)))petFail('Escolha itens do inventário.');
  if(!p.inventory.includes(String(b.theme))||b.accessory!=='none'&&!p.inventory.includes(String(b.accessory)))petFail('Adquira esse item na loja antes de equipar.',403);
  if(!petColors.some(c=>c.id===(b.color||p.color)))petFail('Escolha uma cor disponível.');p.name=validPetName(b.name,p.name);p.theme=b.theme as PetV2['theme'];p.accessory=String(b.accessory);p.color=String(b.color||p.color);message='Cantinho personalizado!';
 }else if(b.action==='sleep'||b.action==='wake'){
  // Explicit sleep/wake cannot manufacture energy by toggling a client clock.
  if(b.action==='sleep'&&p.sleeping)petFail('Seu bichinho já está descansando.',409);if(b.action==='wake'&&!p.sleeping)petFail('Seu bichinho já está acordado.',409);
  p.sleeping=b.action==='sleep';p.asleepAt=p.sleeping?now:null;message=p.sleeping?'Um soninho gostoso. A energia se recupera com o tempo.':'Bom dia! Hora de aproveitar o cantinho.';
 }else if(['feed','play','clean'].includes(String(b.action))){
  const action=b.action as 'feed'|'play'|'clean';if(p.sleeping)petFail('Acorde seu bichinho antes deste cuidado.',409);if((p.cooldowns[action]||0)>now)petFail('Aguarde um minutinho para repetir esse cuidado.',429);
  if(action==='feed'){if(p.food>=100)petFail('A barriguinha já está cheia.',409);if(p.foodStock>0)p.foodStock--;else if(p.food<40){/* Recovery is always free. */}else petFail('Use as porções gratuitas de amanhã ou compre uma porção na loja.',409);p.food=clamp(p.food+20);message='Uma refeição e um carinho!';}
  if(action==='play'){if(p.energy<10)petFail('Um descanso vai ajudar antes de brincar.',409);p.joy=clamp(p.joy+18);p.energy=clamp(p.energy-8);p.food=clamp(p.food-5);message='Patinhas felizes depois da brincadeira!';}
  if(action==='clean'){if(p.hygiene>=100)petFail('Seu bichinho já está limpinho.',409);p.hygiene=clamp(p.hygiene+25);message='Banho tomado, pronto para um abraço!';}
  active();if(!p.careKinds.includes(action))p.careKinds.push(action);p.counts[action]++;p.cooldowns[action]=now+rules.careCooldown;if(!p.daily.includes(action)){p.daily.push(action);p.carePoints++;p.xp+=rules.careXp;}
 }else if(b.action==='daily-bonus'){
  if(p.bonusClaimed)petFail('O mimo de hoje já foi recebido.',409);p.bonusClaimed=true;money(rules.dailyBonus,'daily-bonus');message='Seu mimo diário chegou!';
 }else if(b.action==='purchase'){
  const item=petShop.find(i=>i.id===b.itemId&&i.active);if(!item)petFail('Esse item não está disponível.');if(item.type!=='food'&&p.inventory.includes(item.id))petFail('Esse item já é seu.',409);if(item.type==='food'&&p.foodStock>=20)petFail('Você já tem alimento guardado para muitos cuidados.',409);
  money(-item.price,'purchase:'+item.id);if(item.type==='food')p.foodStock++;else p.inventory.push(item.id);message=item.name+' entrou no seu inventário!';
 }else if(b.action==='claim-quest'){
  const q=petQuestState(p).find(q=>q.id===b.questId);if(!q)petFail('Missão indisponível.');if(q.claimed)petFail('Essa recompensa já foi recebida.',409);if(q.progress<q.target)petFail('Continue os cuidados para completar esta missão.',409);
  (q.period==='daily'?p.dailyClaims:p.lifetimeClaims).push(q.id);p.xp+=q.xp;money(q.coins,'quest:'+q.id);message='Missão concluída. Um mimo para vocês!';
 }else if(b.action==='memory-start'){
  if(p.memory&&!p.memory.finishedAt&&now-p.memory.startedAt<30*60000&&b.restart!==true)petFail('Você já tem uma partida. Continue ou escolha Nova partida.',409);
  const deck=[0,0,1,1,2,2,3,3,4,4,5,5];for(let i=deck.length-1;i>0;i--){const j=random(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  p.memory={id:crypto.randomUUID(),deck,matched:[],first:null,second:null,hideAt:0,lastFlipAt:0,startedAt:now,finishedAt:null,rewarded:false};message='Encontre os seis pares. Sem pressa!';
 }else if(b.action==='memory-flip'){
  const m=p.memory;if(!m||m.id!==b.gameId||now-m.startedAt>30*60000)petFail('Essa partida terminou ou expirou. Comece uma nova.',409);if(m.finishedAt)petFail('Partida concluída. Você pode começar outra.',409);
  if(!Number.isInteger(b.index)||Number(b.index)<0||Number(b.index)>=12)petFail('Escolha uma carta válida.');const index=Number(b.index);
  if(m.second!==null||m.matched.includes(index)||m.first===index)petFail('Escolha outra carta quando o par fechar.',409);if(now-m.lastFlipAt<300)petFail('Uma carta de cada vez.',429);m.lastFlipAt=now;
  if(m.first===null)m.first=index;else if(m.deck[m.first]===m.deck[index]){m.matched.push(m.first,index);m.first=null;}else{m.second=index;m.hideAt=now+1200;}
  message='Continue encontrando os pares.';
  if(m.matched.length===12){m.finishedAt=now;message='Todos os pares encontrados!';if(p.memoryRewards<rules.memoryReward.limit){p.memoryRewards++;p.xp+=rules.memoryReward.xp;money(rules.memoryReward.coins,'memory');m.rewarded=true;message+=' Você ganhou um mimo.';}else message+=' As cinco partidas premiadas de hoje já foram usadas; continue por diversão.';}
 }else petFail('Essa ação não está disponível.');
 p.stageFloor=stageFor(p);
 return {state:p,message,entries};
}
function stageFor(p:PetV2){return Math.max(p.stageFloor,p.careKinds.length<3?0:p.xp>=rules.growth.adult.xp&&p.activeDays>=rules.growth.adult.days?2:p.xp>=rules.growth.young.xp&&p.activeDays>=rules.growth.young.days?1:0);}
export function petSnapshotV2(raw:LegacyPet|PetV2,version:number,now:number){
 const p=simulatePet(raw,now),stageIndex=stageFor(p),m=p.memory;
 const memory=m?{id:m.id,matched:m.matched,first:m.first,second:m.second,hideAt:m.hideAt,finished:!!m.finishedAt,rewarded:m.rewarded,expiresAt:m.startedAt+30*60000,cards:m.deck.map((face,i)=>m.matched.includes(i)||m.first===i||m.second===i?face:null)}:null;
 const {memory:privateMemory,...publicPet}=p;const target=stageIndex===0?rules.growth.young:stageIndex===1?rules.growth.adult:null;
 return {pet:{...publicPet,food:Math.round(p.food),energy:Math.round(p.energy),hygiene:Math.round(p.hygiene),joy:Math.round(p.joy),stage:['Filhote','Jovem','Adulto'][stageIndex],level:Math.floor(p.xp/50)+1,progress:target?Math.min(p.xp,target.xp):p.xp,nextLevel:target?.xp||p.xp,growthTarget:target,mood:p.sleeping?'sleeping':Math.min(p.food,p.energy,p.hygiene,p.joy)<40?'needs-care':'happy'},version,serverTime:now,quests:petQuestState(p),memory,catalog:{version:rules.version,species,colors:petColors,items:petShop.filter(i=>i.active)},memoryRewardLimit:rules.memoryReward.limit};
}
