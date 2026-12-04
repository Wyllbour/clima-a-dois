import {privateAreaDenied,universePhaseA} from '../lib/universe-policy';
import {dispatchPush} from '../lib/push-service';
export {PrivateGameRoom} from './private-game-room';
import { handleApp, type AppEnv } from '../lib/couple-service';

export type StagingEnv = AppEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };
const methods: Record<string, string[]> = {
  pet:['GET','POST'], universo:['GET'], auth: ['POST'], account: ['GET', 'POST'], entries: ['GET', 'PATCH'],
  chat: ['GET', 'POST'], social: ['GET', 'POST'], game: ['GET', 'POST'], community: ['GET', 'POST'], push: ['GET','POST'], notifications:['GET','POST'], 'private-games':['GET','POST'],
};
function json(body: unknown, status: number, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra,
  } });
}
export default {
  async scheduled(controller: ScheduledController, env: StagingEnv): Promise<void> {
    await dispatchPush(env);
    if(controller.cron!=='17 * * * *')return;
    if (!env.DB) return;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM cd_partner_signups WHERE NOT EXISTS(SELECT 1 FROM cd_invites i WHERE i.code_hash=cd_partner_signups.invite_hash AND i.expires_at>?)').bind(Date.now()),
      env.DB.prepare('DELETE FROM cd_stories WHERE expires_at<=?').bind(Date.now()),
      env.DB.prepare('DELETE FROM cd_story_views WHERE story_id NOT IN(SELECT id FROM cd_stories)'),
      env.DB.prepare("UPDATE cd_play_sessions SET state='expired',version=version+1 WHERE expires_at<=? AND state NOT IN('completed','cancelled','expired')").bind(Date.now()),
    ]);
  },
  async fetch(request: Request, env: StagingEnv, ctx?:ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    try { url.pathname = decodeURIComponent(url.pathname); } catch { return json({error:'Endereço inválido.'},400); }
    if (url.pathname.startsWith('/api/')) {
      if(url.pathname==='/api/universo/privada-18'||url.pathname.startsWith('/api/universo/privada-18/'))return privateAreaDenied();
      const route = url.pathname.slice(5);
      if (!Object.hasOwn(methods, route)) return json({ error: 'Rota não encontrada.' }, 404);
      if (!methods[route].includes(request.method)) return json({ error: 'Método não permitido.' }, 405, { Allow: methods[route].join(', ') });
      const response=await handleApp(request, env, route as Parameters<typeof handleApp>[2]);
      if(response.ok&&request.method!=='GET'&&ctx)ctx.waitUntil(dispatchPush(env,2200));
      return response;
    }
    if (url.pathname === '/healthz') {
      if (!env.DB || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return json({ status: 'configuration_required' }, 503);
      try {
        await env.DB.prepare('SELECT EXISTS(SELECT 1 FROM cd_referral_pending LIMIT 1) AS referrals, EXISTS(SELECT 1 FROM cd_play_sessions LIMIT 1) AS games, EXISTS(SELECT 1 FROM cd_stories LIMIT 1) AS stories, EXISTS(SELECT 1 FROM cd_app_sessions LIMIT 1) AS sessions, EXISTS(SELECT 1 FROM cd_push_subscriptions LIMIT 1) AS push, EXISTS(SELECT 1 FROM cd_pg_rooms LIMIT 1) AS private_games').all();
        return json({ status: 'ready',privateGames:env.PRIVATE_ROOMS?'configured':'configuration_required',push:env.VAPID_PUBLIC_KEY&&env.VAPID_PRIVATE_KEY&&env.PUSH_ENCRYPTION_KEY&&env.VAPID_SUBJECT?'configured':'configuration_required' }, 200);
      } catch { return json({ status: 'schema_required' }, 503); }
    }
    if (!['GET', 'HEAD'].includes(request.method)) return json({ error: 'Método não permitido.' }, 405, { Allow: 'GET, HEAD' });
    if(universePhaseA(env) && ['/intimacy.js','/adult.js','/private-games/hub.js','/truth-game.js'].includes(url.pathname))return privateAreaDenied();
    if(['/+18','/+18/','/nos','/nos/','/jogos','/jogos/','/privado','/privado/'].includes(url.pathname))return Response.redirect(url.origin+'/universo/privada-18'+url.search,308);
    const shell = ['/', '/cadastro', '/cadastro/', '/index.html', '/login', '/feed', '/notificacoes', '/notificacoes/', '/universo','/universo/','/universo/privada-18','/universo/privada-18/','/diversao','/diversao/','/diversao/bichinho','/diversao/bichinho/','/calendario','/calendario/','/chat','/chat/','/cantinho','/cantinho/'].includes(url.pathname);
    if (shell) url.pathname = '/index.html';
    const result = await env.ASSETS.fetch(new Request(url, request));
    const response = new Response(result.body, result);
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'same-origin');
    response.headers.set('X-Frame-Options', 'DENY');
    if (shell) response.headers.set('Cache-Control', 'no-store');
    if (['/sw.js', '/manifest.webmanifest'].includes(url.pathname)) response.headers.set('Cache-Control', 'no-cache');
    if (url.pathname === '/sw.js') response.headers.set('Service-Worker-Allowed', '/');
    return response;
  },
};
