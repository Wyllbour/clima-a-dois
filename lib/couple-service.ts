import {petRoute,PetError} from './pet-service';
import {universePhaseA,privateAreaStatus,privateAreaDenied,type UniverseEnv} from './universe-policy';
import {notificationsRoute} from './notification-service';
import {privateGamesRoute,invalidatePrivateRooms,type GamesEnv} from './private-games-service';
import {GameError} from './private-games/engine';
import {deviceToken,digest} from './app-sessions';
import {checkSession,establishSession,revokeSession,SessionError,clearDeviceCookie} from './app-sessions';
import {pushRoute,type PushEnv} from './push-service';
import { gameRoute, dailyStatement, gameDay } from './game-service';
import { communityRoute } from './community-service';
import {isPartnerCode,partnerSignupInfo,preparePartnerSignup,bindPartnerSignup,partnerAdmission} from './partner-signup';
import { SocialError, socialRoute, referralInfo, prepareReferral, bindReferral, admission, ensureSocial, deleteSocial } from './social-service';
// The browser talks only to this origin. Supabase owns credentials and sessions;
// D1 owns application data and authorizes every calendar operation.
export type AppEnv = { DB?: D1Database; SUPABASE_URL?: string; SUPABASE_PUBLISHABLE_KEY?: string } & PushEnv & GamesEnv & UniverseEnv;
type Person = { id: string; email: string; email_confirmed_at?: string; user_metadata?: { name?: string } };
const cookieAccess = '__Host-clima-access';
const cookieRefresh = '__Host-clima-refresh';
const moods = ['boa', 'brava', 'doente', 'cabeca', 'cansada', 'semclima', 'outro', 'triste', 'brigou'];
const calendarStickers = ['boa','carinhosa','cansada','irritada','linda','cabeca','carente','trabalho','doente','beijavel','apaixonante','sensivel','sapeca','pensativa','engracada','estressada'];
class Problem extends Error { constructor(public status: number, message: string) { super(message); } }
function response(body: unknown, status = 200, cookies: string[] = []) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(JSON.stringify(body), { status, headers });
}
function cookie(req: Request, name: string) {
  return (req.headers.get('cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='))?.slice(name.length + 1) || '';
}
function sessionCookies(session?: { access_token: string; refresh_token: string; expires_in?: number }) {
  return [
    `${cookieAccess}=${session?.access_token || ''}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${session ? Math.min(session.expires_in || 3600, 3600) : 0}`,
    `${cookieRefresh}=${session?.refresh_token || ''}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${session ? 2592000 : 0}`,
  ];
}
async function json(req: Request, max = 1000000) {
  const origin = req.headers.get('origin');
  if (origin !== new URL(req.url).origin) throw new Problem(403, 'Reabra o app para continuar.');
  if (!req.headers.get('content-type')?.includes('application/json')) throw new Problem(415, 'Formato inválido.');
  if (Number(req.headers.get('content-length') || 0) > max) throw new Problem(413, 'Arquivo muito grande.');
  const raw = await req.text();
  if (raw.length > max) throw new Problem(413, 'Arquivo muito grande.');
  try { return JSON.parse(raw); } catch { throw new Problem(400, 'Dados inválidos.'); }
}
async function sha(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), n => n.toString(16).padStart(2, '0')).join('');
}
async function authFetch(env: AppEnv, path: string, method = 'GET', body?: unknown, token?: string) {
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) throw new Problem(503, 'O acesso está sendo preparado. Tente novamente em alguns minutos.');
  let result: Response;
  try {
    result = await fetch(`${env.SUPABASE_URL}/auth/v1/${path}`, {
      method, headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000),
    });
  } catch { throw new Problem(503, 'O serviço de acesso não respondeu. Tente novamente.'); }
  const data: any = await result.json().catch(() => ({}));
  if (!result.ok) {
    const code = data.error_code || data.code;
    if (code === 'over_email_send_rate_limit') throw new Problem(429, 'O limite de reenvio de e-mail foi atingido. Se já confirmou seu e-mail, toque em Já tenho uma conta e entre com sua senha. Não refaça o cadastro.');
    if (result.status === 429) throw new Problem(429, 'Muitas tentativas de acesso. Aguarde alguns minutos antes de tentar novamente.');
    if (code === 'email_not_confirmed') throw new Problem(400, 'Confirme seu e-mail antes de entrar.');
    if (code === 'email_address_not_authorized') throw new Problem(503, 'O envio de e-mails ainda precisa ser liberado pelo responsável pelo app.');
    if (result.status>=500) throw new Problem(503,'O acesso está temporariamente indisponível. Tente novamente.');
    if(path.includes('grant_type=refresh_token')){console.info(JSON.stringify({event:'auth.refresh',outcome:'rejected',status:result.status}));throw new Problem(401,'Sua sessão terminou. Entre novamente.');}
    if (path === 'user') throw new Problem(401, 'Sua sessão expirou. Entre novamente.');
    throw new Problem(400, code === 'weak_password' ? 'Escolha uma senha mais forte, com pelo menos 6 caracteres.' : 'Não foi possível concluir. Confira os dados e tente novamente.');
  }
  return data;
}
async function person(req: Request, env: AppEnv): Promise<Person> {
  const token = cookie(req, cookieAccess);
  if (!token) throw new Problem(401, 'Entre na sua conta para continuar.');
  const user = await authFetch(env, 'user', 'GET', undefined, token);
  if (!user.id || !user.email || !user.email_confirmed_at) throw new Problem(401, 'Confirme seu e-mail e entre novamente.');
  const deleted = await env.DB!.prepare('SELECT user_id FROM cd_deleted_accounts WHERE user_id = ?').bind(user.id).all();
  if (deleted.results.length) throw new Problem(403, 'Esta conta foi encerrada no Clima a Dois.');
  await checkSession(req,env,user.id,token);
  const partnerEntry=await admission(env,user,()=>partnerAdmission(env,user));
  await profile(env,user);
  if(partnerEntry)await env.DB!.prepare('DELETE FROM cd_partner_signups WHERE user_id=?').bind(user.id).run();
  await ensureSocial(env,user);
  return user;
}
async function profile(env: AppEnv, user: Person) {
  const name = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim().slice(0, 60) : 'Meu nome';
  await env.DB!.prepare('INSERT INTO cd_profiles (user_id,name) VALUES (?,?) ON CONFLICT(user_id) DO NOTHING').bind(user.id, name || 'Meu nome').run();
}
async function membership(env: AppEnv, userId: string) {
  const { results } = await env.DB!.prepare('SELECT m.couple_id,m.slot,p.user_id,p.name FROM cd_members m JOIN cd_members other ON other.couple_id=m.couple_id JOIN cd_profiles p ON p.user_id=other.user_id WHERE m.user_id=?').bind(userId).all<{ couple_id: string; slot: string; user_id: string; name: string }>();
  const mine = results.find(r => r.user_id === userId);
  return mine ? { id: mine.couple_id, slot: mine.slot, partner: results.find(r => r.user_id !== userId) || null } : null;
}
function validDate(value: unknown) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T12:00:00Z')) && new Date(value + 'T12:00:00Z').toISOString().slice(0, 10) === value;
}
function validEntry(e: any) { return e && Array.isArray(e.tags) && e.tags.length > 0 && e.tags.length <= moods.length && e.tags.every((t: unknown) => moods.includes(t as string)) && typeof e.note === 'string' && e.note.length <= 1500; }
async function migrateLegacy(req: Request, env: AppEnv, user: Person) {
  // Only the verified original owner can claim old records. Email is obtained
  // from the provider, never from a form, request parameter, or editable metadata.
  if (user.email.toLowerCase() !== 'wyllbour@gmail.com') return;
  let oldOwner: string | undefined = (await env.DB!.prepare('SELECT owner_id FROM shared_calendar WHERE id=?').bind('couple').all<{ owner_id: string }>()).results[0]?.owner_id;
  if (!oldOwner && req.headers.get('oai-authenticated-user-email')?.toLowerCase() === 'wyllbour@gmail.com') oldOwner = req.headers.get('oai-authenticated-user-id') || undefined;
  if (!oldOwner) {
    // Before sharing was enabled this Site admitted only the original owner.
    // A unique legacy partition can therefore be recovered even if the owner
    // never opened the intermediate sharing release. Ambiguous partitions are
    // deliberately left untouched.
    const candidates = await env.DB!.prepare('SELECT DISTINCT user_id FROM entries LIMIT 2').bind().all<{ user_id: string }>();
    if (candidates.results.length === 1) oldOwner = candidates.results[0].user_id;
  }
  if (!oldOwner) return;
  const seen = await env.DB!.prepare('SELECT user_id FROM cd_legacy_claims WHERE legacy_owner=?').bind(oldOwner).all();
  if (seen.results.length) return;
  await env.DB!.batch([
    env.DB!.prepare("INSERT INTO cd_entries (owner_key,date,payload,updated_at,author_id) SELECT ?,date,payload,updated_at,? FROM entries WHERE user_id=? ON CONFLICT(owner_key,date) DO NOTHING").bind('legacy:' + user.id, user.id, oldOwner),
    env.DB!.prepare('INSERT INTO cd_legacy_claims (legacy_owner,user_id) VALUES (?,?) ON CONFLICT(legacy_owner) DO NOTHING').bind(oldOwner, user.id),
  ]);
}
async function accountState(req: Request, env: AppEnv, user: Person) {
  await profile(env, user);
  await ensureSocial(env,user);
  await migrateLegacy(req, env, user);
  const mine = (await env.DB!.prepare('SELECT name FROM cd_profiles WHERE user_id=?').bind(user.id).all<{ name: string }>()).results[0];
  const couple = await membership(env, user.id);
  return { user: { id: user.id, name: mine.name, email: user.email }, couple: couple ? { id: couple.id, partner: couple.partner ? { id: couple.partner.user_id, name: couple.partner.name } : null } : null };
}
async function authRoute(req: Request, env: AppEnv) {
  const body = await json(req, 12000);
  const action = body.action;
  if (!['login', 'signup', 'refresh', 'logout', 'recover', 'set-password', 'session', 'referral-info'].includes(action)) throw new Problem(400, 'Ação inválida.');
  if (['login', 'signup', 'recover', 'referral-info'].includes(action)) {
    const ip = req.headers.get('cf-connecting-ip') || 'unknown';
    const bucket = Math.floor(Date.now() / 900000);
    const key = await sha(action + ':' + ip + ':' + bucket);
    const count = await env.DB!.prepare('INSERT INTO cd_rate_limits (key,hits,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind(key, Date.now() + 1800000).all<{ hits: number }>();
    if (count.results[0].hits > (action === 'signup' ? 10 : 30)) throw new Problem(429, 'Muitas tentativas. Aguarde 15 minutos.');
    await env.DB!.prepare('DELETE FROM cd_rate_limits WHERE expires_at < ?').bind(Date.now()).run();
  }
  if (action === 'referral-info') { const partner=isPartnerCode(body.code),inviter=partner?await partnerSignupInfo(env,body.code):await referralInfo(env,body.code);return response({name:inviter.name,kind:partner?'partner':'friend'}); }
  if (action === 'logout') {
    await revokeSession(req,env);
    const token = cookie(req, cookieAccess);
    if (token) { try { await authFetch(env, 'logout?scope=local', 'POST', {}, token); } catch { /* clear local cookies even for expired sessions */ } }
    return response({ ok: true }, 200, [...sessionCookies(),clearDeviceCookie()]);
  }
  if (action === 'refresh') {
    const refresh = cookie(req, cookieRefresh);
    if (!refresh) throw new Problem(401, 'Entre novamente para continuar.');
    const oldAccess=cookie(req,cookieAccess);
    const device=(req.headers.get('cookie')||'').includes('__Host-clima-device=');
    if(device){const saved=(await env.DB!.prepare('SELECT user_id FROM cd_app_sessions WHERE id=?').bind(await sha(cookie(req,'__Host-clima-device'))).all<any>()).results[0];if(!saved)throw new Problem(401,'Entre novamente.');await checkSession(req,env,saved.user_id,oldAccess);}
    const session = await authFetch(env, 'token?grant_type=refresh_token', 'POST', { refresh_token: refresh });
    const verified=await authFetch(env,'user','GET',undefined,session.access_token);
    const deviceCookie=await establishSession(req,env,verified.id,session.access_token);
    console.info(JSON.stringify({event:'auth.refresh',outcome:'ok'}));
    return response({ ok: true }, 200, [...sessionCookies(session),deviceCookie]);
  }
  if (action === 'session') {
    if (typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(body.access_token) || !/^[A-Za-z0-9_-]+$/.test(body.refresh_token)) throw new Problem(400, 'Link inválido.');
    const verified=await authFetch(env, 'user', 'GET', undefined, body.access_token);
    return response({ ok: true }, 200, [...sessionCookies(body),await establishSession(req,env,verified.id,body.access_token,true)]);
  }
  if (action === 'set-password') {
    const current=await person(req, env);
    if (typeof body.password !== 'string' || body.password.length < 6 || body.password.length > 128) throw new Problem(400, 'Use uma senha entre 6 e 128 caracteres.');
    await authFetch(env, 'user', 'PUT', { password: body.password }, cookie(req, cookieAccess));
    await revokeSession(req,env,current.id);
    try{await authFetch(env,'logout?scope=global','POST',{},cookie(req,cookieAccess));}catch{}
    return response({ok:true},200,[...sessionCookies(),clearDeviceCookie()]);
  }
  if (typeof body.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length > 254) throw new Problem(400, 'Digite um e-mail válido.');
  const email = body.email.trim().toLowerCase();
  const redirect = encodeURIComponent(new URL(req.url).origin + '/');
  if (action === 'recover') {
    await authFetch(env, 'recover?redirect_to=' + redirect, 'POST', { email });
    return response({ message: 'Se houver uma conta com esse e-mail, você receberá as instruções de recuperação.' });
  }
  if (typeof body.password !== 'string' || body.password.length > 128 || body.password.length < (action === 'signup' ? 6 : 1)) throw new Problem(400, 'Use uma senha entre 6 e 128 caracteres.');
  if(action==='signup'&&body.adult!==true)throw new Problem(400,'Confirme que tem 18 anos ou mais.');
  const partnerGrant=action==='signup'&&isPartnerCode(body.referralCode)?await preparePartnerSignup(env,email,body.referralCode):null;
  const referral=action==='signup'&&!partnerGrant?await prepareReferral(env,email,body.referralCode):null;
  const session = await authFetch(env, action === 'signup' ? 'signup?redirect_to=' + redirect : 'token?grant_type=password', 'POST', { email, password: body.password, ...(action === 'signup' ? { data: { name: String(body.name || '').trim().slice(0, 60) } } : {}) });
  if(referral){const id=session.user?.id||session.id;if(!id)throw new Problem(400,'Não foi possível concluir o cadastro. Tente entrar ou recuperar sua conta.');await bindReferral(env,referral,id);}
  if(partnerGrant){const user=session.user||session;await bindPartnerSignup(env,partnerGrant,{id:user.id,email:user.email||email});}
  if(action==='login'&&session.access_token&&isPartnerCode(body.referralCode)){
    const user=await authFetch(env,'user','GET',undefined,session.access_token);
    const existing=await env.DB!.prepare('SELECT 1 FROM cd_profiles WHERE user_id=?').bind(user.id).all();
    if(!existing.results.length)await bindPartnerSignup(env,await preparePartnerSignup(env,user.email,body.referralCode),user);
  }
  return session.access_token ? response({ ok: true }, 200, [...sessionCookies(session),await establishSession(req,env,(await authFetch(env,'user','GET',undefined,session.access_token)).id,session.access_token,true)]) : response({ confirmation: true, message: 'Confira seu e-mail para confirmar o cadastro. Depois volte aqui e entre.' });
}
async function accountRoute(req: Request, env: AppEnv, user: Person) {
  if (req.method === 'GET') return response(await accountState(req, env, user));
  const body = await json(req, 12000);
  await profile(env, user);
  if (body.action === 'name') {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 60) throw new Problem(400, 'Informe seu nome (até 60 caracteres).');
    await env.DB!.prepare('UPDATE cd_profiles SET name=? WHERE user_id=?').bind(body.name.trim(), user.id).run();
  } else if (body.action === 'create') {
    if (await membership(env, user.id)) throw new Problem(409, 'Você já tem um espaço de casal.');
    const id = crypto.randomUUID();
    await env.DB!.batch([
      env.DB!.prepare('INSERT INTO cd_couples (id,created_at) VALUES (?,?)').bind(id, Date.now()),
      env.DB!.prepare("INSERT INTO cd_members (user_id,couple_id,slot) VALUES (?,?,'owner')").bind(user.id, id),
    ]);
  } else if (body.action === 'invite') {
    const couple = await membership(env, user.id);
    if (!couple || couple.partner) throw new Problem(409, 'O espaço já está completo ou ainda não foi criado.');
    const bytes = crypto.getRandomValues(new Uint8Array(10));
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = Array.from(bytes, n => alphabet[n % 32]).join('');
    const expiresAt = Date.now() + 7 * 86400000;
    await env.DB!.batch([
      env.DB!.prepare('DELETE FROM cd_invites WHERE couple_id=?').bind(couple.id),
      env.DB!.prepare('INSERT INTO cd_invites (code_hash,couple_id,expires_at) VALUES (?,?,?)').bind(await sha(code), couple.id, expiresAt),
    ]);
    return response({ code, expiresAt, url: new URL(req.url).origin + '/?convite=' + code });
  } else if (body.action === 'join') {
    if (await membership(env, user.id)) throw new Problem(409, 'Desvincule seu espaço atual antes de aceitar outro convite.');
    const code = String(body.code || '').replace(/[\s-]/g, '').toUpperCase();
    if (!/^[A-Z2-9]{10}$/.test(code)) throw new Problem(400, 'Confira o código do convite.');
    const hash = await sha(code);
    const invitation = (await env.DB!.prepare('SELECT couple_id FROM cd_invites WHERE code_hash=? AND expires_at>?').bind(hash, Date.now()).all<{ couple_id: string }>()).results[0];
    if (!invitation) throw new Problem(400, 'Convite inválido ou expirado. Peça um novo código.');
    try {
      const result = await env.DB!.batch([
        env.DB!.prepare("INSERT INTO cd_members (user_id,couple_id,slot) SELECT ?,couple_id,'partner' FROM cd_invites WHERE code_hash=? AND expires_at>? AND EXISTS(SELECT 1 FROM cd_members m WHERE m.couple_id=cd_invites.couple_id AND m.slot='owner')").bind(user.id, hash, Date.now()),
        env.DB!.prepare('DELETE FROM cd_invites WHERE couple_id=? AND EXISTS(SELECT 1 FROM cd_members WHERE user_id=? AND couple_id=?)').bind(invitation.couple_id, user.id, invitation.couple_id),
      ]);
      if (!result[0].meta.changes) throw new Error('Consumed invite');
    } catch { throw new Problem(409, 'Esse convite já foi usado ou o casal está completo.'); }
  } else if (body.action === 'revoke-invite') {
    const couple = await membership(env, user.id);
    if (couple) await env.DB!.prepare('DELETE FROM cd_invites WHERE couple_id=?').bind(couple.id).run();
  } else if (body.action === 'leave' || body.action === 'delete-data') {
    const couple = await membership(env, user.id);
    if (couple) await env.DB!.batch([
      env.DB!.prepare('DELETE FROM cd_invites WHERE couple_id=?').bind(couple.id),
      env.DB!.prepare('DELETE FROM cd_members WHERE couple_id=?').bind(couple.id),
    ]);
    if (body.action === 'delete-data') {
      await revokeSession(req,env,user.id);
      await deleteSocial(env,user.id);
      // Personal data is removed; shared notes remain with the former couple.
      await env.DB!.batch([
        env.DB!.prepare('DELETE FROM cd_entries WHERE owner_key IN (?,?)').bind('user:' + user.id, 'legacy:' + user.id),
        env.DB!.prepare("DELETE FROM cd_entries WHERE author_id=? AND (owner_key LIKE 'perception:%' OR owner_key LIKE 'intimacy:%' OR owner_key LIKE 'stickers:%')").bind(user.id),
        env.DB!.prepare('DELETE FROM cd_messages WHERE author_id=?').bind(user.id),
        env.DB!.prepare('DELETE FROM cd_profiles WHERE user_id=?').bind(user.id),
        env.DB!.prepare('DELETE FROM entries WHERE user_id IN (SELECT legacy_owner FROM cd_legacy_claims WHERE user_id=?)').bind(user.id),
        env.DB!.prepare('INSERT INTO cd_deleted_accounts (user_id) VALUES (?) ON CONFLICT(user_id) DO NOTHING').bind(user.id),
      ]);
      try { await authFetch(env, 'logout?scope=global', 'POST', {}, cookie(req, cookieAccess)); } catch { /* tombstone denies access even if provider is unavailable */ }
      return response({ ok: true }, 200, sessionCookies());
    }
  } else throw new Problem(400, 'Ação inválida.');
  return response(await accountState(req, env, user));
}
async function entriesRoute(req: Request, env: AppEnv, user: Person) {
  const couple = await membership(env, user.id);
  const owners: Record<string, string> = { me: 'user:' + user.id, legacy: 'legacy:' + user.id };
  if (couple) {
    owners.us = 'couple:' + couple.id;
    if (couple.partner) { owners.stickers = 'stickers:' + couple.id + ':' + user.id; owners.partnerStickers = 'stickers:' + couple.id + ':' + couple.partner.user_id; }
    if (couple.partner) {
      owners.perception = 'perception:' + couple.id + ':' + user.id; owners.partnerPerception = 'perception:' + couple.id + ':' + couple.partner.user_id;
      owners.partner = 'user:' + couple.partner.user_id; owners.partnerLegacy = 'legacy:' + couple.partner.user_id;
      if(!universePhaseA(env)){owners.intimacy='intimacy:'+couple.id+':'+user.id;owners.partnerIntimacy='intimacy:'+couple.id+':'+couple.partner.user_id;}
    }
  }
  if (req.method === 'GET') {
    const output: Record<string, Record<string, any>> = { me: {}, partner: {}, us: {}, legacy: {}, partnerLegacy: {}, perception: {}, partnerPerception: {}, intimacy: {}, partnerIntimacy: {}, stickers: {}, partnerStickers: {}, calendarMeta: {today:gameDay(),timeZone:'America/Campo_Grande'}, versions: {} };
    const statements = Object.entries(owners).map(async ([scope, owner]) => {
      const { results } = await env.DB!.prepare('SELECT date,payload,updated_at,revision FROM cd_entries WHERE owner_key=?').bind(owner).all<{ date: string; payload: string | null; updated_at: string; revision: string }>();
      output.versions[scope] = {};
      for (const row of results) { output.versions[scope][row.date] = row.revision; if (row.payload) output[scope][row.date] = { ...JSON.parse(row.payload), updatedAt: row.updated_at, version: row.revision }; }
    });
    await Promise.all(statements);
    return response(output);
  }
  const body = await json(req);
  if(body.scope==='intimacy' && universePhaseA(env))return privateAreaDenied();
  if (body.scope === 'stickers') {
    if (!couple?.partner || body.coupleId !== couple.id) throw new Problem(403, 'O vínculo do casal mudou. Atualize o calendário antes de registrar.');
    const c = body.changes?.[0];
    if (!Array.isArray(body.changes) || body.changes.length !== 1 || !c || c.date !== gameDay() || !validDate(c.date) || !c.entry || Object.keys(c.entry).some(k=>k!=='stickers') || !Array.isArray(c.entry.stickers) || c.entry.stickers.length<1 || c.entry.stickers.length>3 || new Set(c.entry.stickers).size!==c.entry.stickers.length || !c.entry.stickers.every((s:unknown)=>typeof s==='string'&&calendarStickers.includes(s)) || !Object.hasOwn(c,'expectedUpdatedAt') || !(c.expectedUpdatedAt===null||typeof c.expectedUpdatedAt==='string')) throw new Problem(400, 'Escolha de 1 a 3 figurinhas para hoje. Dias anteriores ficam fixos no histórico.');
    // One row per author, couple and day; compare versions and membership at write time.
    const result = await env.DB!.prepare(`INSERT INTO cd_entries(owner_key,date,payload,updated_at,author_id,revision)
      SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cd_members a JOIN cd_members b ON a.couple_id=b.couple_id WHERE a.user_id=? AND b.user_id=? AND a.couple_id=?)
      ON CONFLICT(owner_key,date) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at,revision=excluded.revision WHERE cd_entries.revision=?`)
      .bind(owners.stickers,c.date,JSON.stringify({stickers:c.entry.stickers}),new Date().toISOString(),user.id,crypto.randomUUID(),user.id,couple.partner.user_id,couple.id,c.expectedUpdatedAt??'__absent__').run();
    if (!result.meta.changes) throw new Problem(409, 'O registro ou vínculo mudou. Recarregue o registro antes de salvar novamente.');
    return response({saved:true});
  }
  if (!['me', 'us', 'legacy', 'perception', 'intimacy'].includes(body.scope) || !owners[body.scope]) throw new Problem(403, 'Você só pode editar seu dia e os registros do casal vinculado.');
  const changes = body.changes;
  if (!Array.isArray(changes) || changes.length > 1000 || !changes.every(c => c && validDate(c.date) && (c.entry === null || validEntry(c.entry)) && (!Object.hasOwn(c, 'expectedUpdatedAt') || c.expectedUpdatedAt === null || typeof c.expectedUpdatedAt === 'string'))) throw new Problem(400, 'Há registros inválidos no formulário ou no backup.');
  let daily: D1PreparedStatement | null = null;
  if (body.scope === 'intimacy') {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (changes.length !== 1 || changes[0].date !== day || !changes[0].entry || !Object.hasOwn(changes[0], 'expectedUpdatedAt')) throw new Problem(400, 'Atualize a área +18 e envie apenas o desafio de hoje.');
    const c = changes[0];
    let next: any;
    try { next = JSON.parse(c.entry.note); } catch { throw new Problem(400, 'Registro inválido.'); }
    if (!Number.isInteger(next.c) || next.c < 0 || next.c >= 64) throw new Problem(400, 'Desafio inválido.');
    const row = (await env.DB!.prepare('SELECT payload,revision FROM cd_entries WHERE owner_key=? AND date=?').bind(owners.intimacy,c.date).all<{payload:string|null;revision:string}>()).results[0];
    const old = row?.payload ? JSON.parse(JSON.parse(row.payload).note) : {};
    if ((row?.revision ?? null) !== c.expectedUpdatedAt) throw new Problem(409, 'O registro mudou. Atualize a área +18.');
    if (old.sent || old.done) {
      if (next.c !== old.c || !(next.sent || next.done)) throw new Problem(409, 'Você já enviou seu desafio de hoje. Escolha outro amanhã.');
      next.sent = true;
    }
    if (!(old.sent || old.done) && (next.sent || next.done)) daily = await dailyStatement(env,couple!.id,'legacy:'+user.id+':'+c.date);
    c.entry.note = JSON.stringify(next);
  }
  // A single batch is atomic. Each update checks the version seen by the editor.
  // The client always supplies expectedUpdatedAt for individual edits.
  const now = new Date().toISOString();
  const revision = crypto.randomUUID();
  const statements = changes.map(c => {
    const payload = c.entry === null ? null : JSON.stringify({ tags: [...new Set(c.entry.tags)], note: c.entry.note, ...(body.scope==='perception'&&['','💗','😘','🥰','😊','😴','🥺','🔥','😈'].includes(c.entry.sticker)?{sticker:c.entry.sticker}:{}) });
    if (Object.hasOwn(c, 'expectedUpdatedAt')) {
      return env.DB!.prepare('INSERT INTO cd_entries (owner_key,date,payload,updated_at,author_id,revision) VALUES (?,?,?,?,?,?) ON CONFLICT(owner_key,date) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at,author_id=excluded.author_id,revision=excluded.revision WHERE cd_entries.revision=?').bind(owners[body.scope], c.date, payload, now, user.id, revision, c.expectedUpdatedAt === null ? '__absent__' : c.expectedUpdatedAt);
    }
    return env.DB!.prepare('INSERT INTO cd_entries (owner_key,date,payload,updated_at,author_id,revision) VALUES (?,?,?,?,?,?) ON CONFLICT(owner_key,date) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at,author_id=excluded.author_id,revision=excluded.revision').bind(owners[body.scope], c.date, payload, now, user.id, revision);
  });
  if(daily)statements.unshift(daily);
  const results: D1Result[] = [];
  for (let i = 0; i < statements.length; i += 50) results.push(...await env.DB!.batch(statements.slice(i, i + 50)));
  if (results.some(r => r.meta.changes === 0)) throw new Problem(409, 'Este dia foi alterado em outro aparelho. Atualize o calendário antes de salvar.');
  return response({ saved: true });
}
async function chatRoute(req: Request, env: AppEnv, user: Person) {
  const couple = await membership(env, user.id);
  if (!couple?.partner) throw new Problem(403, 'Vincule seu par para abrir a conversa.');
  if (req.method === 'GET') {
    const { results } = await env.DB!.prepare('SELECT m.id,m.author_id,m.body,m.created_at,p.name FROM cd_messages m LEFT JOIN cd_profiles p ON p.user_id=m.author_id WHERE m.couple_id=? AND EXISTS(SELECT 1 FROM cd_members WHERE couple_id=m.couple_id AND user_id=?) ORDER BY m.created_at DESC,m.id DESC LIMIT 100').bind(couple.id,user.id).all<{id:string;author_id:string;body:string;created_at:number;name:string}>();
    return response({coupleId:couple.id,messages:results.reverse().map(m=>({id:m.id,mine:m.author_id===user.id,name:m.name||'Pessoa',body:m.body,createdAt:m.created_at}))});
  }
  const body = await json(req,12000);
  if (typeof body.text !== 'string' || !body.text.trim() || body.text.length>1500 || typeof body.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.id)) throw new Problem(400,'Escreva uma mensagem de até 1500 caracteres.');
  if(body.coupleId!==couple.id) throw new Problem(409,'O vínculo do casal mudou. Reabra a conversa antes de enviar.');
  const id=couple.id+':'+user.id+':'+body.id;
  const existing=await env.DB!.prepare('SELECT id FROM cd_messages WHERE id=?').bind(id).all();
  if(existing.results.length)return response({sent:true});
  const key='chat:'+user.id+':'+Math.floor(Date.now()/60000);
  const limit=await env.DB!.prepare('INSERT INTO cd_rate_limits (key,hits,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind(key,Date.now()+120000).all<{hits:number}>();
  if(limit.results[0].hits>30)throw new Problem(429,'Aguarde um minuto antes de enviar mais mensagens.');
  const saved=await env.DB!.prepare('INSERT INTO cd_messages (id,couple_id,author_id,body,created_at) SELECT ?,couple_id,user_id,?,? FROM cd_members WHERE user_id=? AND couple_id=? AND (SELECT COUNT(*) FROM cd_members WHERE couple_id=?)=2 ON CONFLICT(id) DO NOTHING').bind(id,body.text.trim(),Date.now(),user.id,couple.id,couple.id).run();
  if(!saved.meta.changes)throw new Problem(409,'O vínculo mudou. Sua mensagem não foi enviada.');
  return response({sent:true});
}
export async function handleApp(req: Request, env: AppEnv, route: 'auth' | 'account' | 'entries' | 'chat' | 'social' | 'game' | 'community' | 'push' | 'notifications' | 'private-games' | 'universo' | 'pet') {
  try {
    if (!env.DB) throw new Problem(503, 'Armazenamento indisponível.');
    if (route === 'auth') return await authRoute(req, env);
    const user = await person(req, env);
    if(route==='pet')return response(await petRoute(req,env,user));
    if(route==='universo')return response({privateArea:privateAreaStatus});
    if(route==='private-games' && universePhaseA(env))return privateAreaDenied();
    if(route==='game' && universePhaseA(env) && !(req.method==='GET' && new URL(req.url).searchParams.get('action')==='summary'))return privateAreaDenied();
    if(route==='private-games'){
      const url=new URL(req.url);if((req.method==='POST'||req.headers.get('upgrade'))&&req.headers.get('origin')!==url.origin)throw new Problem(403,'Reabra o app.');
      const cookies:string[]=[];let device=deviceToken(req);
      if(!device){const value=await establishSession(req,env,user.id,cookie(req,cookieAccess));cookies.push(value);device=value.split(';')[0].slice('__Host-clima-device='.length);}
      const result=await privateGamesRoute(req,env,{user:user.id,session:await digest(device),until:Date.now()+5*60000});
      if(result instanceof Response)return result;return response(result,200,cookies);
    }
    if (route === 'notifications')return response(await notificationsRoute(req,env,user));
    if (route === 'push') {const result=await pushRoute(req,env,user);return response(result.body,200,result.cookies||[]);}
    if (route === 'game') return response(await gameRoute(req,env,user));
    if (route === 'community') return response(await communityRoute(req,env,user));
    if (route === 'social') {const result=await socialRoute(req,env,user);if('permissionsChanged' in result&&result.permissionsChanged)await invalidatePrivateRooms(env,user.id);return response(result);}
    if (route === 'chat') return await chatRoute(req,env,user);
    if(route==='account'){const result=await accountRoute(req,env,user);if(req.method==='POST'&&result.ok)await invalidatePrivateRooms(env,user.id);return result;}
    return await entriesRoute(req, env, user);
  } catch (e) {
    if (e instanceof Problem || e instanceof SocialError || e instanceof SessionError || e instanceof GameError || e instanceof PetError) return response({ error: e.message }, e.status);
    // Do not leak SQL, provider responses, tokens, or request bodies.
    return response({ error: 'Não foi possível concluir agora. Tente novamente.' }, 500);
  }
}
