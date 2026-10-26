import { handleApp, type AppEnv } from '../lib/couple-service';

export type StagingEnv = AppEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };
const methods: Record<string, string[]> = {
  auth: ['POST'], account: ['GET', 'POST'], entries: ['GET', 'PATCH'],
  chat: ['GET', 'POST'], social: ['GET', 'POST'], game: ['GET', 'POST'],
};
function json(body: unknown, status: number, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra,
  } });
}
export default {
  async fetch(request: Request, env: StagingEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const route = url.pathname.slice(5);
      if (!Object.hasOwn(methods, route)) return json({ error: 'Rota não encontrada.' }, 404);
      if (!methods[route].includes(request.method)) return json({ error: 'Método não permitido.' }, 405, { Allow: methods[route].join(', ') });
      return handleApp(request, env, route as Parameters<typeof handleApp>[2]);
    }
    if (url.pathname === '/healthz') {
      if (!env.DB || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return json({ status: 'configuration_required' }, 503);
      try {
        await env.DB.prepare('SELECT 1 FROM cd_profiles LIMIT 1').all();
        return json({ status: 'ready' }, 200);
      } catch { return json({ status: 'schema_required' }, 503); }
    }
    if (!['GET', 'HEAD'].includes(request.method)) return json({ error: 'Método não permitido.' }, 405, { Allow: 'GET, HEAD' });
    const shell = ['/', '/cadastro', '/cadastro/', '/index.html'].includes(url.pathname);
    if (shell) url.pathname = '/index.html';
    const result = await env.ASSETS.fetch(new Request(url, request));
    const response = new Response(result.body, result);
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'same-origin');
    response.headers.set('X-Frame-Options', 'DENY');
    if (shell) response.headers.set('Cache-Control', 'no-store');
    return response;
  },
};
