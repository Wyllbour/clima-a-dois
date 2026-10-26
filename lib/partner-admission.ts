import { SocialError, emailHash } from './social-service';
type Env = { DB?: D1Database };
type User = { id: string; email: string; user_metadata?: { name?: string } };
const query = (e: Env, sql: string, ...args: unknown[]) => e.DB!.prepare(sql).bind(...args);
async function first(e: Env, sql: string, ...args: unknown[]) { return (await query(e, sql, ...args).all<any>()).results[0]; }
async function digest(code: string) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))), n=>n.toString(16).padStart(2,'0')).join(''); }
function invalid(): never { throw new SocialError(400, 'Convite de vínculo inválido, expirado ou já utilizado. Peça um novo convite ao seu par.'); }
async function invitation(e: Env, hash: string) {
 const row = await first(e, `SELECT i.couple_id,i.expires_at,m.user_id,p.name FROM cd_invites i JOIN cd_members m ON m.couple_id=i.couple_id AND m.slot='owner' JOIN cd_profiles p ON p.user_id=m.user_id WHERE i.code_hash=? AND i.expires_at>? AND (SELECT COUNT(*) FROM cd_members x WHERE x.couple_id=i.couple_id)=1 AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=m.user_id)`,hash,Date.now());
 if(!row)invalid(); return row;
}
export function isPartnerCode(value: unknown): value is string { return typeof value==='string' && /^[A-Z2-9]{10}$/i.test(value.trim()); }
export async function partnerInviteInfo(e: Env, code: unknown) {
 if(!isPartnerCode(code))invalid(); const hash=await digest(code.trim().toUpperCase()),row=await invitation(e,hash);
 return { name: row.name, type: 'partner' as const, hash, coupleId: row.couple_id, ownerId: row.user_id };
}
export async function reservePartnerAdmission(e: Env, info: Awaited<ReturnType<typeof partnerInviteInfo>>, user: User) {
 const current=await invitation(e,info.hash);
 if(current.user_id!==info.ownerId||current.couple_id!==info.coupleId||user.id===info.ownerId)invalid();
 if(await first(e,'SELECT 1 FROM cd_members WHERE user_id=?',user.id))throw new SocialError(409,'Esta conta já possui um vínculo. Entre e confira seu casal no Cantinho.');
 const existing=await first(e,'SELECT user_id FROM cd_partner_admissions WHERE invite_hash=?',info.hash);
 if(existing&&existing.user_id!==user.id)throw new SocialError(409,'Este convite já está reservado para outra conta. Peça um novo ao seu par.');
 try { await query(e,`INSERT INTO cd_partner_admissions(user_id,email_hash,invite_hash,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET email_hash=excluded.email_hash,invite_hash=excluded.invite_hash,created_at=excluded.created_at`,user.id,await emailHash(user.email),info.hash,Date.now()).run(); }
 catch { throw new SocialError(409,'Não foi possível reservar este convite. Entre na conta existente ou peça um novo convite ao seu par.'); }
}
// Called only after the provider has authenticated the user and confirmed the email.
export async function admitPartner(e: Env, user: User) {
 if(await first(e,'SELECT 1 FROM cd_profiles WHERE user_id=?',user.id))return;
 const pending=await first(e,'SELECT * FROM cd_partner_admissions WHERE user_id=? AND email_hash=?',user.id,await emailHash(user.email));
 if(!pending)return;
 await invitation(e,pending.invite_hash);
 await query(e,'INSERT INTO cd_profiles(user_id,name) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING',user.id,user.user_metadata?.name?.trim().slice(0,60)||'Meu nome').run();
}
