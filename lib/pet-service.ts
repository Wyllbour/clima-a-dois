import {PetError,petFail} from './pet-engine';
import {adoptPetV2,actPetV2,petSnapshotV2,type PetV2,type WalletEntry} from './pet-v2';
import {petShop,petColors,species,petRules} from './pet-catalog';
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
 if(Object.keys(body).some(k=>!['action','eventId','version','kind','name','theme','accessory','color','itemId','questId','gameId','index','restart'].includes(k)))petFail('Envie apenas as opções do seu bichinho.');
 if(typeof body.eventId!=='string'||!/^[-a-zA-Z0-9]{16,80}$/.test(body.eventId))petFail('Atualize a página antes de continuar.');return body;
}
export async function petRoute(req:Request,env:Env,user:{id:string}){
 const db=env.DB!,now=Date.now(),get=()=>db.prepare('SELECT state,version FROM cd_virtual_pets WHERE user_id=?').bind(user.id).first<PetRow>();
 const history=async()=>(await db.prepare('SELECT reason,amount,balance_after AS balance,created_at AS createdAt FROM cd_pet_wallet_ledger WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT 20').bind(user.id).all()).results;
 if(req.method==='GET'){if(new URL(req.url).search)petFail('A consulta do bichinho não aceita identificadores de outra conta.');const row=await get();return row?{...petSnapshotV2(JSON.parse(row.state),row.version,now),walletHistory:await history()}:{pet:null,version:0,serverTime:now,catalog:{version:petRules.version,species,colors:petColors,items:petShop.filter(i=>i.active)}};}
 const body=await boundedBody(req),eventId=body.eventId as string;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(Object.fromEntries(Object.entries(body).sort(([a],[b])=>a.localeCompare(b))))))),n=>n.toString(16).padStart(2,'0')).join('');
 const receipt=()=>db.prepare('SELECT request_hash,response FROM cd_pet_commands WHERE user_id=? AND event_id=?').bind(user.id,eventId).first<{request_hash:string;response:string}>();
 const old=await receipt();if(old){if(old.request_hash!==hash)petFail('Essa ação já foi usada com outras opções.',409);return JSON.parse(old.response);}
 const rate=await db.prepare('INSERT INTO cd_rate_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind('pet:'+user.id+':'+Math.floor(now/3600000),now+7200000).first<{hits:number}>();if((rate?.hits||0)>600)petFail('Vamos com calma. Tente novamente mais tarde.',429);
 const ip=req.headers.get('cf-connecting-ip');if(ip){const ipHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip))),n=>n.toString(16).padStart(2,'0')).join('');const hits=await db.prepare('INSERT INTO cd_rate_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind('pet-ip:'+ipHash+':'+Math.floor(now/60000),now+120000).first<{hits:number}>();if((hits?.hits||0)>1000)petFail('Muitos cuidados ao mesmo tempo. Tente novamente em um instante.',429);}
 const row=await get();let state:PetV2,message:string,version:number,entries:WalletEntry[]=[];
 // A duplicate can have committed between the receipt lookup and this read.
 if(body.action==='adopt'&&row||body.action!=='adopt'&&row&&body.version!==row.version){const concurrent=await receipt();if(concurrent){if(concurrent.request_hash!==hash)petFail('Essa ação já foi usada com outras opções.',409);return JSON.parse(concurrent.response);}petFail('O bichinho mudou em outra tela. Atualize e tente novamente.',409);}
 if(body.action==='adopt'){state=adoptPetV2(body,now);message='Seu companheiro chegou, com 50 moedas de boas-vindas!';version=1;entries=[{reason:'adoption',amount:50,balance:50}];}
 else{if(!row)petFail('Escolha seu bichinho primeiro.',409);if(!Number.isSafeInteger(body.version))petFail('Atualize seu bichinho antes de continuar.',409);({state,message,entries}=actPetV2(JSON.parse(row.state),body,now));version=row.version+1;}
 const legacy=row&&JSON.parse(row.state).rulesVersion!==2;
 const welcome=legacy&&!await db.prepare("SELECT 1 FROM cd_pet_wallet_ledger WHERE user_id=? AND event_id='upgrade-v2'").bind(user.id).first();
 const ledger=[...(welcome?[{reason:'welcome',amount:50,balance:50,ledgerEvent:'upgrade-v2'}]:[]),...entries.map(e=>({...e,ledgerEvent:eventId}))];
 const result={...petSnapshotV2(state,version,now),message,walletHistory:[...ledger].reverse().map(({reason,amount,balance})=>({reason,amount,balance,createdAt:now})).concat(await history() as any[]).slice(0,20)};
 const save=body.action==='adopt'?db.prepare('INSERT INTO cd_virtual_pets(user_id,state,version,last_event,updated_at,last_hash) VALUES(?,?,1,?,?,?) ON CONFLICT(user_id) DO NOTHING').bind(user.id,JSON.stringify(state),eventId,now,hash):db.prepare('UPDATE cd_virtual_pets SET state=?,version=?,last_event=?,updated_at=?,last_hash=? WHERE user_id=? AND version=? AND NOT EXISTS(SELECT 1 FROM cd_pet_commands WHERE user_id=? AND event_id=?)').bind(JSON.stringify(state),version,eventId,now,hash,user.id,row!.version,user.id,eventId);
 const guard='FROM cd_virtual_pets WHERE user_id=? AND last_event=? AND version=? AND last_hash=?';
 await db.batch([save,...ledger.map(e=>db.prepare('INSERT INTO cd_pet_wallet_ledger(user_id,event_id,reason,amount,balance_after,created_at) SELECT user_id,?,?,?,?,? '+guard+' ON CONFLICT(user_id,event_id,reason) DO NOTHING').bind(e.ledgerEvent,e.reason,e.amount,e.balance,now,user.id,eventId,version,hash)),db.prepare('INSERT INTO cd_pet_commands(user_id,event_id,request_hash,response,created_at) SELECT user_id,?,?,?,? '+guard+' ON CONFLICT(user_id,event_id) DO NOTHING').bind(eventId,hash,JSON.stringify(result),now,user.id,eventId,version,hash)]);
 const saved=await receipt();if(!saved)petFail('O bichinho mudou em outra tela. Atualize e tente novamente.',409);if(saved.request_hash!==hash)petFail('Essa ação já foi usada com outras opções.',409);return JSON.parse(saved.response);
}
