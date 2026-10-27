import {PetError,petFail,adoptPet,actOnPet,petSnapshot,type PetState} from './pet-engine';
export {PetError};
type Env={DB?:D1Database};
type PetRow={state:string;version:number};
async function boundedBody(req:Request){
 if(req.headers.get('origin')!==new URL(req.url).origin)petFail('Reabra o app para continuar.',403);
 if(!req.headers.get('content-type')?.includes('application/json'))petFail('Formato inválido.',415);
 const reader=req.body?.getReader();if(!reader)petFail('Envie um cuidado válido.');let bytes=0,raw='';const decoder=new TextDecoder();
 while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2048){await reader.cancel();petFail('Solicitação muito grande.',413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{petFail('Solicitação inválida.');}
 if(!body||Array.isArray(body)||typeof body!=='object')petFail('Solicitação inválida.');
 if(Object.keys(body).some(k=>!['action','eventId','version','kind','name','theme','accessory'].includes(k)))petFail('Envie apenas as opções do seu bichinho.');
 if(typeof body.eventId!=='string'||!/^[-a-zA-Z0-9]{16,80}$/.test(body.eventId))petFail('Atualize a página antes de continuar.');return body;
}
export async function petRoute(req:Request,env:Env,user:{id:string}){
 const db=env.DB!,now=Date.now(),get=()=>db.prepare('SELECT state,version FROM cd_virtual_pets WHERE user_id=?').bind(user.id).first<PetRow>();
 if(req.method==='GET'){if(new URL(req.url).search)petFail('A consulta do bichinho não aceita identificadores de outra conta.');const row=await get();return row?petSnapshot(JSON.parse(row.state),row.version,now):{pet:null,version:0,serverTime:now};}
 const body=await boundedBody(req),eventId=body.eventId as string;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(Object.fromEntries(Object.entries(body).sort(([a],[b])=>a.localeCompare(b))))))),n=>n.toString(16).padStart(2,'0')).join('');
 const receipt=()=>db.prepare('SELECT request_hash,response FROM cd_pet_commands WHERE user_id=? AND event_id=?').bind(user.id,eventId).first<{request_hash:string;response:string}>();
 const old=await receipt();if(old){if(old.request_hash!==hash)petFail('Essa ação já foi usada com outras opções.',409);return JSON.parse(old.response);}
 const rate=await db.prepare('INSERT INTO cd_rate_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind('pet:'+user.id+':'+Math.floor(now/3600000),now+7200000).first<{hits:number}>();if((rate?.hits||0)>120)petFail('Vamos com calma. Tente novamente mais tarde.',429);
 const row=await get();let state:PetState,message:string,version:number;
 if(body.action==='adopt'){if(row)petFail('Você já tem um bichinho. Abra seu cantinho para cuidar dele.',409);state=adoptPet(body.kind,body.name,now);message='Um novo companheiro chegou ao seu cantinho!';version=1;}
 else{if(!row)petFail('Escolha seu bichinho primeiro.',409);if(!Number.isSafeInteger(body.version)||body.version!==row.version)petFail('Seu bichinho foi atualizado em outra tela. Atualize e tente novamente.',409);({state,message}=actOnPet(JSON.parse(row.state),body,now));version=row.version+1;}
 const result={...petSnapshot(state,version,now),message};
 const save=body.action==='adopt'?db.prepare('INSERT INTO cd_virtual_pets(user_id,state,version,last_event,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(user_id) DO NOTHING').bind(user.id,JSON.stringify(state),eventId,now):db.prepare('UPDATE cd_virtual_pets SET state=?,version=?,last_event=?,updated_at=? WHERE user_id=? AND version=?').bind(JSON.stringify(state),version,eventId,now,user.id,row!.version);
 await db.batch([save,db.prepare('INSERT INTO cd_pet_commands(user_id,event_id,request_hash,response,created_at) SELECT user_id,?,?,?,? FROM cd_virtual_pets WHERE user_id=? AND last_event=? AND version=? ON CONFLICT(user_id,event_id) DO NOTHING').bind(eventId,hash,JSON.stringify(result),now,user.id,eventId,version)]);
 const saved=await receipt();if(!saved)petFail('O bichinho mudou em outra tela. Atualize e tente novamente.',409);if(saved.request_hash!==hash)petFail('Essa ação já foi usada com outras opções.',409);return JSON.parse(saved.response);
}
