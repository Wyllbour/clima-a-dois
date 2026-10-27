export type PetKind='cat'|'dog';
export type Care='feed'|'play'|'clean';
export const petThemes=['garden','clouds','sunset'] as const;
export const petAccessories=['none','bow','bandana'] as const;
export class PetError extends Error {constructor(public status:number,message:string){super(message);}}
export function petFail(message:string,status=400):never{throw new PetError(status,message);}
export type PetState={name:string;kind:PetKind;theme:typeof petThemes[number];accessory:typeof petAccessories[number];createdAt:number;updatedAt:number;sleeping:boolean;asleepAt:number|null;food:number;joy:number;hygiene:number;energy:number;carePoints:number;day:string;daily:Care[];cooldowns:Partial<Record<Care,number>>};
export const petDay=(now:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export function petName(value:unknown){if(typeof value!=='string')petFail('Escolha um nome para seu bichinho.');const name=value.trim().normalize('NFC');if(name.length<1||Array.from(name).length>24||/[\p{Cc}\p{Cf}<>]/u.test(name))petFail('Use um nome de até 24 caracteres, sem símbolos de marcação.');return name;}
const clamp=(value:number)=>Math.min(100,Math.max(20,value));
export function evolvePet(state:PetState,now:number):PetState{
 const next=structuredClone(state),hours=Math.max(0,now-state.updatedAt)/3600000;
 next.food=clamp(state.food-hours*3);next.joy=clamp(state.joy-hours*(state.sleeping?1:2));next.hygiene=clamp(state.hygiene-hours*2);next.energy=clamp(state.energy+hours*(state.sleeping?18:-3));next.updatedAt=Math.max(now,state.updatedAt);
 const day=petDay(now);if(next.day!==day){next.day=day;next.daily=[];}return next;
}
export function adoptPet(kind:unknown,name:unknown,now:number):PetState{
 if(kind!=='cat'&&kind!=='dog')petFail('Escolha gatinho ou cachorrinho.');
 return {kind,name:petName(name),theme:'garden',accessory:'none',createdAt:now,updatedAt:now,sleeping:false,asleepAt:null,food:75,joy:75,hygiene:75,energy:75,carePoints:0,day:petDay(now),daily:[],cooldowns:{}};
}
export function actOnPet(state:PetState,body:Record<string,unknown>,now:number){
 const next=evolvePet(state,now);let message='';
 if(body.action==='customize'){
  if(!petThemes.includes(body.theme as typeof petThemes[number])||!petAccessories.includes(body.accessory as typeof petAccessories[number]))petFail('Escolha um cantinho e um acessório do inventário.');
  next.name=petName(body.name);next.theme=body.theme as PetState['theme'];next.accessory=body.accessory as PetState['accessory'];message='Seu cantinho ficou do seu jeito!';
 }else if(body.action==='sleep'){
  next.sleeping=!next.sleeping;next.asleepAt=next.sleeping?now:null;message=next.sleeping?'Hora de descansar. A energia se recupera mesmo com o app fechado.':'Bom dia! Que tal um carinho?';
 }else if(['feed','play','clean'].includes(String(body.action))){
  const action=body.action as Care;if(next.sleeping)petFail('Acorde seu bichinho antes deste cuidado.',409);
  const until=next.cooldowns[action]||0;if(until>now)petFail('Este cuidado acabou de acontecer. Aguarde um minutinho.',429);
  if(action==='feed'){if(next.food>=95)petFail('Seu bichinho já está de barriguinha cheia.',409);next.food=clamp(next.food+28);message='Que delícia! Barriguinha feliz.';}
  if(action==='clean'){if(next.hygiene>=95)petFail('Seu bichinho já está limpinho.',409);next.hygiene=clamp(next.hygiene+32);next.joy=clamp(next.joy+5);message='Banho tomado, pronto para um abraço!';}
  if(action==='play'){if(next.energy<35)petFail('Seu bichinho precisa descansar um pouco antes de brincar.',409);next.joy=clamp(next.joy+24);next.energy=clamp(next.energy-12);next.food=clamp(next.food-6);message='Uma brincadeira e muitas patinhas felizes!';}
  next.cooldowns[action]=now+60000;
  if(!next.daily.includes(action)){next.daily.push(action);next.carePoints++;}
 }else petFail('Esse cuidado não está disponível.');
 return {state:next,message};
}
export function petSnapshot(state:PetState,version:number,now:number){
 const pet=evolvePet(state,now),lowest=Math.min(pet.food,pet.joy,pet.hygiene,pet.energy),level=Math.floor(pet.carePoints/12)+1;
 return {pet:{...pet,food:Math.round(pet.food),joy:Math.round(pet.joy),hygiene:Math.round(pet.hygiene),energy:Math.round(pet.energy),level,stage:pet.carePoints<12?'Filhote':pet.carePoints<48?'Jovem':'Adulto',progress:pet.carePoints%12,nextLevel:12,mood:pet.sleeping?'sleeping':lowest<40?'needs-care':'happy'},version,serverTime:now};
}
