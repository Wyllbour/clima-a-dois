import {universePhaseA,privateAreaStatus,type UniverseEnv} from './universe-policy';
import { SocialError, stmt, rows, one, blocked, relation, activePair, coupleRequests, profile } from './social-service';
import {truthConfig,mutateTruth} from './truth-game';
type Env = {
    DB?: D1Database; PRIVATE_ROOMS?:unknown;
} & UniverseEnv;
type User = {
    id: string;
};
function fail(message: string, status = 400): never { throw new SocialError(status, message); }
async function bodyJson(req: Request) {
    if (!req.headers.get('content-type')?.includes('application/json'))
        fail('Formato inválido.', 415);
    const reader = req.body?.getReader();
    if (!reader)
        fail('Dados inválidos.');
    const decoder = new TextDecoder();
    let size = 0, raw = '';
    while (true) {
        const part = await reader.read();
        if (part.done)
            break;
        size += part.value.byteLength;
        if (size > 190000) {
            await reader.cancel();
            fail('Solicitação muito grande.', 413);
        }
        raw += decoder.decode(part.value, { stream: true });
    }
    raw += decoder.decode();
    let value: any;
    try {
        value = JSON.parse(raw);
    }
    catch {
        fail('Dados inválidos.');
    }
    if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.action !== 'string')
        fail('Dados inválidos.');
    return value;
}
const games = [{ id: 'truth', name: 'Verdade ou Desafio', icon: '♡', type: 'Perguntas', description: 'Escolham uma pergunta ou proposta e alternem os turnos.' }, { id: 'dice', name: 'Dados do Clima', icon: '⚄', type: 'Dados', description: 'Gestos, temas e tempos sorteados para vocês.' }, { id: 'cards', name: 'Cartas do Clima', icon: '♧', type: 'Cartas', description: 'Perguntas e pequenas propostas para se conectar.' }, { id: 'never', name: 'Eu Nunca', icon: '☾', type: 'Perguntas', description: 'Respondam em particular e revelem apenas se todos consentirem.' }];
const questions = ['Qual lembrança de vocês traz um sorriso?', 'Que cuidado faz você se sentir amado(a)?', 'Como seria um encontro ideal?', 'Que música combina com esta fase?', 'Que sonho gostaria de dividir?', 'Qual qualidade você admira no seu par?', 'Que lugar gostariam de conhecer?', 'Que pequeno gesto tornou seu dia melhor?'];
const tasks = ['Proponha um elogio sincero, se quiser.', 'Conte uma lembrança feliz de vocês.', 'Escolham uma música para ouvir juntos.', 'Proponha um abraço, somente se ambos quiserem.', 'Inventem um apelido carinhoso juntos.', 'Planejem um momento sem telas.', 'Conte uma coisa pela qual sente gratidão.', 'Pergunte ao seu par como ele(a) gostaria de ser cuidado(a).'];
const never = ['Eu nunca preparei uma surpresa para alguém.', 'Eu nunca esqueci a letra de uma música favorita.', 'Eu nunca me emocionei com um filme romântico.', 'Eu nunca planejei uma viagem de última hora.', 'Eu nunca escrevi uma carta de amor.', 'Eu nunca cozinhei uma receita nova a dois.', 'Eu nunca ri em um momento inesperado.', 'Eu nunca fiz uma playlist para alguém.'];
function random(n: number) { const limit = Math.floor(4294967296 / n) * n; let x; do {
    x = crypto.getRandomValues(new Uint32Array(1))[0];
} while (x >= limit); return x % n; }
function content(game: string, round: number, choice = 'truth', previous: any = {}) {
    if (game === 'dice')
        return { text: ['Um elogio', 'Uma pergunta carinhosa', 'Uma lembrança feliz', 'Uma proposta de encontro'][random(4)] + ' · ' + ['olhando nos olhos', 'por mensagem', 'com uma música', 'com um sorriso'][random(4)] + ' · ' + [1, 2, 3][random(3)] + ' minuto(s)', kind: 'dice' };
    const kind = game === 'never' ? 'never' : game === 'truth' && choice === 'dare' || game === 'cards' && round % 2 === 0 ? 'task' : 'question', deck = kind === 'never' ? never : kind === 'task' ? tasks : questions;
    const history = { ...(previous.used || {}) }, used: number[] = history[kind] || [];
    let available = deck.map((_, i) => i).filter(i => !used.includes(i));
    if (!available.length)
        available = deck.map((_, i) => i);
    const index = available[random(available.length)];
    history[kind] = available.length === deck.length ? [index] : [...used, index];
    return { text: deck[index], kind: game === 'truth' ? choice : game, used: history };
}
async function friend(e: Env, a: string, b: string) { return a !== b && (await relation(e, a, b))?.status === 'accepted' && !await blocked(e, a, b); }
async function adult(e: Env, id: string) { if (!await one(e, 'SELECT 1 FROM cd_game_preferences WHERE user_id=?', id))
    fail('Confirme sua maioridade no Espaço +18.', 403); }
export async function room(e: Env, id: string, user: string) {
    const s = await one(e, 'SELECT * FROM cd_play_sessions WHERE id=?', id);
    if (!s)
        fail('Sala indisponível.', 404);
    const people = await rows(e, 'SELECT p.*,n.name FROM cd_play_people p JOIN cd_profiles n ON n.user_id=p.user_id WHERE session_id=? ORDER BY p.user_id', id);
    if (!people.some(p => p.user_id === user))
        fail('Sala privada.', 403);
    if (!['cancelled', 'completed', 'expired'].includes(s.state)) {
        let valid = people.length === (s.mode === 'couple' ? 2 : s.mode === 'friend' ? 3 : 4);
        const ids = JSON.stringify(people.map(p => p.user_id));
        const memberships = await rows(e, 'SELECT user_id,couple_id FROM cd_members WHERE couple_id IN(SELECT couple_id FROM cd_play_people WHERE session_id=? AND couple_id IS NOT NULL) OR user_id IN(SELECT value FROM json_each(?))', id, ids);
        const host = memberships.filter(m => m.couple_id === s.couple_id);
        if (host.length !== 2 || !host.some(m => m.user_id === s.host) || !host.every(m => people.some(p => p.user_id === m.user_id)))
            valid = false;
        const adultCount = (await one(e, 'SELECT COUNT(*) AS n FROM cd_game_preferences WHERE user_id IN(SELECT value FROM json_each(?))', ids)).n;
        if (adultCount !== people.length)
            valid = false;
        const blocks = await rows(e, 'SELECT user_id,target FROM cd_blocks WHERE user_id IN(SELECT value FROM json_each(?)) AND target IN(SELECT value FROM json_each(?))', ids, ids);
        if (blocks.length)
            valid = false;
        const friendships = await rows(e, "SELECT low,high FROM cd_friends WHERE status='accepted' AND low IN(SELECT value FROM json_each(?)) AND high IN(SELECT value FROM json_each(?))", ids, ids);
        for (const p of people) {
            const own = memberships.filter(m => m.couple_id === p.couple_id);
            if (p.couple_id && (own.length !== 2 || !own.some(m => m.user_id === p.user_id)))
                valid = false;
            if (!p.couple_id && memberships.some(m => m.user_id === p.user_id))
                valid = false;
            for (const q of people)
                if (p.couple_id !== q.couple_id && !friendships.some(f => f.low === [p.user_id, q.user_id].sort()[0] && f.high === [p.user_id, q.user_id].sort()[1]))
                    valid = false;
        }
        if (s.mode === 'couples' && !(await coupleRequests(e, user)).some(r => r.accepted && r.members.every(m => people.some(p => p.user_id === m.id))))
            valid = false;
        if (!valid || Date.now() > s.expires_at) {
            s.state = valid ? 'expired' : 'cancelled';
            await stmt(e, 'UPDATE cd_play_sessions SET state=?,version=version+1 WHERE id=? AND version=?', s.state, id, s.version).run();
            s.version++;
        }
        else if (s.state === 'active' && people.some(p => p.last_seen < Date.now() - 20000)) {
            await stmt(e, "UPDATE cd_play_sessions SET state='paused',version=version+1,updated_at=? WHERE id=? AND version=?", Date.now(), id, s.version).run();
            s.state = 'paused';
            s.version++;
        }
        else if (s.state === 'paused' && Date.now() - s.updated_at > 120000) {
            await stmt(e, "UPDATE cd_play_sessions SET state='expired',version=version+1 WHERE id=? AND version=?", id, s.version).run();
            s.state = 'expired';
            s.version++;
        }
    }
    return { s, people };
}
async function viewRoom(e: Env, id: string, user: string) {
    const { s, people } = await room(e, id, user), answers = await rows(e, 'SELECT user_id,answer FROM cd_play_answers WHERE session_id=? AND round=?', id, s.round), all = answers.length === people.length;
    const config = await one(e, "SELECT individual,couple FROM cd_game_config WHERE kind='multiplayer'");
    if(s.game==='truth'&&JSON.parse(s.content).truthVersion===1){const c=JSON.parse(s.content);return {...s,content:c,people:c.seats.map((id:string)=>{const p=people.find(p=>p.user_id===id);return {id,name:p?.name||'Participante',accepted:!!p?.accepted,online:p?.last_seen>Date.now()-20000};}),history:(await rows(e,'SELECT payload FROM cd_truth_rounds WHERE session_id=? ORDER BY round DESC LIMIT 5',s.id)).map(r=>JSON.parse(r.payload)),rewardRules:'Resposta: +5 XP; desafio cumprido: +8 XP; participação na rodada concluída: +2 XP. Limite de 60 XP por pessoa/dia em jogos. Respostas e desafios ficam privados nesta sala.'};}
    return { ...s, content: JSON.parse(s.content), people: people.map(p => ({ id: p.user_id, name: p.name, accepted: !!p.accepted, online: p.last_seen > Date.now() - 20000 })), answers: answers.map(a => ({ userId: a.user_id, answer: a.user_id === user || s.reveal && all ? a.answer : undefined })), allAnswered: all, reward: config, rewardRules: 'Mínimo de 5 rodadas, 3 minutos e conclusão por todos. Uma recompensa por jogo/dia; até 60 XP por dia.' };
}
async function mutateRoom(e: Env, u: User, b: any) {
    const { s, people } = await room(e, String(b.id || ''), u.id), now = Date.now();
    if (b.action === 'play-heartbeat') {
        if (['waiting', 'ready', 'active', 'paused'].includes(s.state))
            await stmt(e, 'UPDATE cd_play_people SET last_seen=? WHERE session_id=? AND user_id=?', now, s.id, u.id).run();
        return viewRoom(e, s.id, u.id);
    }
    if (['completed', 'cancelled', 'expired'].includes(s.state))
        return viewRoom(e, s.id, u.id);
    if (b.action === 'play-accept') {
        if (b.consent !== true)
            fail('Aceite as regras e a política de respostas.');
        await stmt(e, 'UPDATE cd_play_people SET accepted=1,last_seen=? WHERE session_id=? AND user_id=?', now, s.id, u.id).run();
        return viewRoom(e, s.id, u.id);
    }
    if (typeof b.eventId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(b.eventId))
        fail('Identificador de ação inválido.');
    if (await one(e, 'SELECT 1 FROM cd_play_events WHERE session_id=? AND event_id=?', s.id, b.eventId))
        return viewRoom(e, s.id, u.id);
    if (!Number.isInteger(b.version) || b.version !== s.version)
        fail('A sala mudou. Atualize antes de continuar.', 409);
    if(s.game==='truth'&&JSON.parse(s.content).truthVersion===1){await mutateTruth(e,u.id,b,s,people);return viewRoom(e,s.id,u.id);}
    let state = s.state, round = s.round, turn = s.turn, c = s.content, started = s.started_at;
    if (['play-exit', 'play-decline'].includes(b.action))
        state = 'cancelled';
    else if (b.action === 'play-pause')
        state = 'paused';
    else if (b.action === 'play-start' || b.action === 'play-resume') {
        if (!people.every(p => p.accepted && p.last_seen >= now - 20000))
            fail('Todos precisam confirmar e estar conectados.');
        if (b.action === 'play-start' && s.state !== 'waiting' || b.action === 'play-resume' && s.state !== 'paused')
            fail('Estado da sala mudou.', 409);
        state = 'active';
        if (!round) {
            round = 1;
            c = JSON.stringify(content(s.game, round));
            started = now;
        }
    }
    else if (b.action === 'play-answer') {
        if (s.state !== 'active' || !people.every(p => p.accepted && p.last_seen >= now - 20000))
            fail('A partida precisa estar ativa com todos conectados.', 409);
        const allowed = s.game === 'never' ? ['Já', 'Nunca', 'Prefiro não responder'] : ['Respondido', 'Cumprido', 'Pulado', 'Recusado'];
        if (!allowed.includes(b.answer))
            fail('Resposta inválida.');
        if (s.game !== 'never' && people[s.turn % people.length].user_id !== u.id)
            fail('Aguarde seu turno.', 403);
    }
    else if (b.action === 'play-next') {
        if (s.state !== 'active' || people[s.turn % people.length].user_id !== u.id)
            fail('Aguarde seu turno.', 403);
        const count = (await one(e, 'SELECT COUNT(*) AS n FROM cd_play_answers WHERE session_id=? AND round=?', s.id, s.round)).n;
        if (count < (s.game === 'never' ? people.length : 1))
            fail('Aguarde as respostas desta rodada.');
        round++;
        turn = (turn + 1) % people.length;
        c = JSON.stringify(content(s.game, round, b.choice === 'dare' ? 'dare' : 'truth', JSON.parse(s.content)));
    }
    else if (b.action === 'play-complete') {
        if (s.state !== 'active' || s.round < 5 || now - s.started_at < 180000)
            fail('Concluam ao menos 5 rodadas e 3 minutos de participação.');
        const count = (await one(e, 'SELECT COUNT(*) AS n FROM cd_play_answers WHERE session_id=? AND round=?', s.id, s.round)).n;
        if (count < (s.game === 'never' ? people.length : 1))
            fail('Concluam a rodada atual.');
        const done = (await one(e, "SELECT COUNT(*) AS n FROM cd_play_events WHERE session_id=? AND event_id LIKE 'finish:%'", s.id)).n;
        const mine = await one(e, 'SELECT 1 FROM cd_play_events WHERE session_id=? AND event_id=?', s.id, 'finish:' + u.id);
        if (mine)
            return viewRoom(e, s.id, u.id);
        b.eventId = 'finish:' + u.id;
        if (done + 1 === people.length)
            state = 'completed';
    }
    else
        fail('Ação inválida.');
    const commands = [stmt(e, 'INSERT INTO cd_play_events VALUES(?,?,?,?)', s.id, b.eventId, s.version + 1, now), stmt(e, 'UPDATE cd_play_sessions SET state=?,round=?,turn=?,content=?,started_at=?,updated_at=?,version=version+1 WHERE id=? AND version=?', state, round, turn, c, started, now, s.id, s.version)];
    if (b.action === 'play-answer')
        commands.push(stmt(e, 'INSERT INTO cd_play_answers VALUES(?,?,?,?) ON CONFLICT DO NOTHING', s.id, s.round, u.id, b.answer));
    if (state === 'completed') {
        const config = await one(e, "SELECT individual,couple FROM cd_game_config WHERE kind='multiplayer'"), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cuiaba', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        for (const p of people)
            commands.push(stmt(e, "INSERT INTO cd_xp(id,user_id,amount,reason,created_at) SELECT ?,?,?,'multiplayer',? WHERE NOT EXISTS(SELECT 1 FROM cd_xp WHERE id=?) AND (SELECT COALESCE(SUM(amount),0) FROM cd_xp WHERE user_id=? AND reason='multiplayer' AND created_at>=?) + ? <=60 ON CONFLICT(id) DO NOTHING", 'play:' + day + ':' + s.game + ':' + p.user_id, p.user_id, config.individual, now, 'play:' + day + ':' + s.game + ':' + p.user_id, p.user_id, Date.parse(day + 'T00:00:00-04:00'), config.individual));
        for (const pair of new Set(people.map(p => p.couple_id).filter(Boolean)))
            commands.push(stmt(e, "INSERT INTO cd_couple_xp(id,couple_id,amount,reason,created_at) SELECT ?,?,?,'multiplayer',? WHERE (SELECT COALESCE(SUM(amount),0) FROM cd_couple_xp WHERE couple_id=? AND reason='multiplayer' AND created_at>=?)+?<=60 ON CONFLICT(id) DO NOTHING", 'play:' + day + ':' + s.game + ':' + pair, pair, config.couple, now, pair, Date.parse(day + 'T00:00:00-04:00'), config.couple));
    }
    try {
        await e.DB!.batch(commands);
    }
    catch {
        fail('A sala mudou. Atualize para conferir a ação.', 409);
    }
    return viewRoom(e, s.id, u.id);
}
async function storyAccess(e: Env, u: string, s: any) { if (!s || s.expires_at <= Date.now())
    fail('Status expirado ou indisponível.', 404); if (s.couple_id && (await activePair(e, s.author))?.id !== s.couple_id)
    fail('Status indisponível.', 403); const owner = s.author === u || s.partner === u; if (!owner && (!s.approved || !await friend(e, u, s.author) || s.partner && !await friend(e, u, s.partner)))
    fail('Status privado.', 403); return owner; }
async function storyMetadata(e:Env,user:string,s:any,own:boolean){
    const authors=[];
    for(const id of [s.author,s.partner].filter(Boolean)){
        const p=await profile(e,user,id);
        authors.push({id,name:p?.name||'Pessoa',photo:p&&!p.limited?p.photo:''});
    }
    return {id:s.id,author:s.author,partner:s.partner,approved:!!s.approved,created_at:s.created_at,expires_at:s.expires_at,own,canApprove:!s.approved&&s.partner===user,seen:!!s.seen,authors};
}
export async function privateChat(e: Env, id: string, u: string) { const c = await one(e, 'SELECT * FROM cd_private_chats WHERE id=?', id); if (!c)
    fail('Conversa indisponível.', 404); const people: string[] = JSON.parse(c.members); if (!people.includes(u))
    fail('Conversa privada.', 403); for (const p of people)
    for (const q of people)
        if (p !== q && await blocked(e, p, q))
            fail('Conversa indisponível.', 403); if (c.kind === 'direct' && !await friend(e, people[0], people[1]))
    fail('A amizade foi encerrada.', 403); if (c.kind === 'couples' && !(await coupleRequests(e, u)).some(r => r.accepted && JSON.stringify(r.members.map(p => p.id).sort()) === c.members))
    fail('A amizade entre casais foi encerrada.', 403); return c; }
export async function communityRoute(req: Request, e: Env, u: User) {
    const url = new URL(req.url), action = url.searchParams.get('action') || 'home';
    if(universePhaseA(e) && req.method==='GET' && ['home','play-room','catalog','moderation'].includes(action))fail(privateAreaStatus.message,403);
    if (req.method === 'GET') {
        if (action === 'play-room') {
            await adult(e, u.id);
            return viewRoom(e, url.searchParams.get('id') || '', u.id);
        }
        if (action === 'home') {
            const pair = await activePair(e, u.id), sessions = [];
            for (const s of await rows(e, 'SELECT s.id FROM cd_play_sessions s JOIN cd_play_people p ON p.session_id=s.id WHERE p.user_id=? ORDER BY s.updated_at DESC LIMIT 30', u.id))
                sessions.push(await viewRoom(e, s.id, u.id));
            return { games, sessions, canCreate: !!pair, favorites: (await rows(e, 'SELECT game FROM cd_play_favorites WHERE user_id=?', u.id)).map(x => x.game) };
        }
        if (action === 'stories') {
            await stmt(e, 'DELETE FROM cd_stories WHERE expires_at<=?', Date.now()).run();
            await stmt(e, 'DELETE FROM cd_story_views WHERE story_id NOT IN(SELECT id FROM cd_stories)').run();
            const items = [];
            for (const s of await rows(e, 'SELECT id,author,couple_id,partner,approved,created_at,expires_at,EXISTS(SELECT 1 FROM cd_story_views v WHERE v.story_id=cd_stories.id AND v.user_id=?) AS seen FROM cd_stories WHERE expires_at>? ORDER BY created_at', u.id, Date.now())) {
                try {
                    if(s.seen&&url.searchParams.get('includeSeen')!=='1')continue;
                    const owner = await storyAccess(e, u.id, s);
                    items.push(await storyMetadata(e,u.id,s,owner));
                }
                catch { }
            }
            return { items };
        }
        if(action==='story-view-state'){
            const s=await one(e,'SELECT id,author,couple_id,partner,approved,created_at,expires_at FROM cd_stories WHERE id=?',url.searchParams.get('id')||'');
            const own=await storyAccess(e,u.id,s),view=await one(e,'SELECT 1 FROM cd_story_views WHERE story_id=? AND user_id=?',s.id,u.id);
            if(!view)fail('Abra este status pela lista.',403);
            return storyMetadata(e,u.id,{...s,seen:true},own);
        }
        if (action === 'moderation') {
            if (!await one(e, 'SELECT 1 FROM cd_game_admins WHERE user_id=?', u.id))
                fail('Sem permissão.', 403);
            return { items: await rows(e, 'SELECT * FROM cd_suggestions ORDER BY created_at DESC LIMIT 100') };
        }
        if (action === 'catalog') {
            await adult(e, u.id);
            const seen = await one(e, 'SELECT seen_at FROM cd_catalog_seen WHERE user_id=?', u.id);
            return { items: await rows(e, 'SELECT x.*,u.created_at,u.mode,u.individual,u.couple FROM cd_catalog_updates u JOIN cd_experiences x ON x.id=u.experience_id ORDER BY u.created_at DESC'), unseen: (await one(e, 'SELECT COUNT(*) AS n FROM cd_catalog_updates WHERE created_at>?', seen?.seen_at || 0)).n };
        }
        if (action === 'chats') {
            const items = [];
            for (const c of await rows(e, 'SELECT id FROM cd_private_chats WHERE EXISTS(SELECT 1 FROM json_each(members) WHERE value=?) ORDER BY created_at DESC LIMIT 100', u.id)) {
                try {
                    const chat = await privateChat(e, c.id, u.id);
                    items.push({ ...chat, people: await rows(e, 'SELECT user_id,name FROM cd_profiles WHERE user_id IN(SELECT value FROM json_each(?))', chat.members) });
                }
                catch { }
            }
            // Only query previews after every conversation has passed its own ACL.
            const previews = await rows(e, 'SELECT m.chat_id,m.body,m.created_at FROM cd_private_messages m WHERE m.chat_id IN(SELECT value FROM json_each(?)) AND m.id=(SELECT latest.id FROM cd_private_messages latest WHERE latest.chat_id=m.chat_id ORDER BY latest.created_at DESC,latest.id DESC LIMIT 1)', JSON.stringify(items.map(c=>c.id)));
            for (const chat of items) {
                const last = previews.find(m=>m.chat_id===chat.id);
                (chat as typeof chat & {lastMessage: unknown}).lastMessage = last ? {text:last.body,createdAt:last.created_at} : null;
            }
            return { items };
        }
        if (action === 'messages') {
            const c = await privateChat(e, url.searchParams.get('id') || '', u.id);
            return { messages: (await rows(e, 'SELECT * FROM cd_private_messages WHERE chat_id=? ORDER BY created_at DESC,id DESC LIMIT 100', c.id)).reverse() };
        }
        fail('Ação inválida.');
    }
    if (req.headers.get('origin') !== url.origin)
        fail('Reabra o aplicativo.', 403);
    const b = await bodyJson(req);
    if(universePhaseA(e) && (b.action.startsWith('play-') || b.action.startsWith('truth-') || ['suggest','moderate','catalog-seen'].includes(b.action)))fail(privateAreaStatus.message,403);
    const rate = await one(e, 'INSERT INTO cd_rate_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits', 'community:' + u.id + ':' + Math.floor(Date.now() / 60000), Date.now() + 120000);
    if (rate.hits > 120)
        fail('Aguarde um minuto.', 429);
    if (b.action?.startsWith('play-') || b.action?.startsWith('truth-')) {
        await adult(e, u.id);
        if (b.action === 'play-favorite') {
            if (!games.some(g => g.id === b.game))
                fail('Jogo inválido.');
            if (b.favorite)
                await stmt(e, 'INSERT INTO cd_play_favorites VALUES(?,?) ON CONFLICT DO NOTHING', u.id, b.game).run();
            else
                await stmt(e, 'DELETE FROM cd_play_favorites WHERE user_id=? AND game=?', u.id, b.game).run();
            return { ok: true };
        }
        if (b.action === 'play-create') {
            if(e.PRIVATE_ROOMS)fail('Abra o Privado para criar uma sala no novo motor de jogos.',410);
            const host = await activePair(e, u.id);
            if (!host)
                fail('Somente casais completos podem criar salas.', 403);
            if (!games.some(g => g.id === b.game) || !['couple', 'friend', 'couples'].includes(b.mode) || !['Leve', 'Romântico', 'Ousado', '+18'].includes(b.intensity))
                fail('Confira jogo, modalidade e intensidade.');
            if ((await one(e, "SELECT COUNT(*) AS n FROM cd_play_sessions WHERE host=? AND state IN('waiting','active','paused') AND expires_at>?", u.id, Date.now())).n >= 5)
                fail('Encerre uma sala antes de criar outra.');
            const people: Array<{ id: string; couple: string | null }> = host.people.map(id => ({ id, couple: host.id }));
            if (b.mode === 'friend') {
                const target = String(b.target || '');
                if (await activePair(e, target))
                    fail('Convide o casal completo pela modalidade Casal + casal.');
                for (const p of host.people)
                    if (!await friend(e, p, target))
                        fail('Escolha um amigo de ambos.');
                people.push({ id: target, couple: null });
            }
            if (b.mode === 'couples') {
                const target = await activePair(e, String(b.target || ''));
                if (!target || target.id === host.id || !(await coupleRequests(e, u.id)).some(r => r.accepted && target.people.every(p => r.members.some(m => m.id === p))))
                    fail('Escolha um casal amigo com quatro autorizações.');
                people.push(...target.people.map(id => ({ id, couple: target.id })));
            }
            for (const p of people)
                await adult(e, p.id);
            const id = crypto.randomUUID(), now = Date.now();
            const initialContent=b.game==='truth'?truthConfig(u.id,people.map(p=>p.id),b):{};
            await e.DB!.batch([
                stmt(e, 'INSERT INTO cd_play_sessions(id,host,couple_id,game,mode,intensity,reveal,state,updated_at,expires_at,content) VALUES(?,?,?,?,?,?,?,?,?,?,?)', id, u.id, host.id, b.game, b.mode, b.intensity, b.game==='truth'||b.reveal === true ? 1 : 0, 'waiting', now, now + 3600000,JSON.stringify(initialContent)),
                ...people.map(p => stmt(e, 'INSERT INTO cd_play_people(session_id,user_id,couple_id,last_seen) VALUES(?,?,?,?)', id, p.id, p.couple, p.id === u.id ? now : 0)),
                ...people.filter(p=>p.id!==u.id).map(p=>stmt(e,"INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) VALUES(?,?,?,'play-invite','Você recebeu um convite para jogar. Confira Jogos no Espaço +18.',?)",'play-invite:'+id+':'+p.id,p.id,u.id,now)),
            ]);
            return { id };
        }
        return mutateRoom(e, u, b);
    }
    if (b.action === 'story-publish') {
        if (typeof b.image !== 'string' || b.image.length > 180000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(b.image))
            fail('Use uma captura JPEG de até 130 KB.');
        if ((await one(e, 'SELECT COUNT(*) AS n FROM cd_stories WHERE author=? AND expires_at>?', u.id, Date.now())).n >= 10)
            fail('Limite de 10 status por dia.');
        const pair = b.joint ? await activePair(e, u.id) : null;
        if (b.joint && !pair)
            fail('Vincule seu par para publicar status conjunto.');
        await stmt(e, 'INSERT INTO cd_stories VALUES(?,?,?,?,?,?,?,?)', crypto.randomUUID(), u.id, pair?.id || null, pair?.people.find(p => p !== u.id) || null, pair ? 0 : 1, b.image, Date.now(), Date.now() + 86400000).run();
        return { ok: true };
    }
    if (b.action === 'story-approve' || b.action === 'story-consume' || b.action === 'story-delete') {
        const s = await one(e, 'SELECT * FROM cd_stories WHERE id=?', b.id);
        await storyAccess(e, u.id, s);
        if (b.action === 'story-delete') {
            if (s.author !== u.id && s.partner !== u.id)
                fail('Sem permissão.', 403);
            await stmt(e, 'DELETE FROM cd_stories WHERE id=?', s.id).run();
            return { ok: true };
        }
        if (b.action === 'story-approve') {
            if (s.partner !== u.id)
                fail('Somente o outro parceiro pode aprovar.', 403);
            if (b.consent !== true)
                fail('Confirme a publicação conjunta.');
            await stmt(e, 'UPDATE cd_stories SET approved=1 WHERE id=?', s.id).run();
            return { ok: true };
        }
        const result = await stmt(e, 'INSERT INTO cd_story_views(story_id,user_id,consumed_at) SELECT id,?,? FROM cd_stories WHERE id=? AND expires_at>? ON CONFLICT DO NOTHING',u.id,Date.now(),s.id,Date.now()).run();
        // The claim is unique per account and precedes media delivery. Recheck revocation after claiming.
        const fresh=await one(e,'SELECT * FROM cd_stories WHERE id=?',s.id),own=await storyAccess(e,u.id,fresh);
        if (!result.meta.changes)
            fail('Você já visualizou este status.', 409);
        return {...await storyMetadata(e,u.id,{...fresh,seen:true},own),image:fresh.image,expiresAt:fresh.expires_at,pending:!fresh.approved};
    }
    if (b.action === 'catalog-seen') {
        await stmt(e, 'INSERT INTO cd_catalog_seen VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET seen_at=excluded.seen_at', u.id, Date.now()).run();
        return { ok: true };
    }
    if (b.action === 'suggest') {
        await adult(e, u.id);
        if (!['game', 'challenge'].includes(b.kind) || typeof b.title !== 'string' || !b.title.trim() || b.title.length > 80 || typeof b.description !== 'string' || !b.description.trim() || b.description.length > 1200 || !Number.isInteger(b.xp) || b.xp < 0 || b.xp > 200 || !['partner', 'joint', 'friend', 'friend-couple'].includes(b.mode) || !['Leve', 'Moderado', 'Avançado'].includes(b.intensity) || !['Romântico', 'Carinho', 'Diversão', 'Surpresa', 'Aventura', 'Conexão', 'Picante'].includes(b.category))
            fail('Confira os campos da sugestão.');
        await stmt(e, 'INSERT INTO cd_suggestions(id,kind,title,description,category,mode,intensity,xp,created_at) VALUES(?,?,?,?,?,?,?,?,?)', crypto.randomUUID(), b.kind, b.title.trim(), b.description, b.category, b.mode, b.intensity, b.xp, Math.floor(Date.now() / 3600000) * 3600000).run();
        return { ok: true };
    }
    if (b.action === 'moderate') {
        if (!await one(e, 'SELECT 1 FROM cd_game_admins WHERE user_id=?', u.id))
            fail('Sem permissão.', 403);
        const s = await one(e, "SELECT * FROM cd_suggestions WHERE id=? AND state='pending'", b.id);
        if (!s || !['approved', 'rejected', 'duplicate', 'reviewed'].includes(b.state))
            fail('Sugestão indisponível.');
        if (s.kind === 'game' && b.state === 'approved')
            fail('Jogos precisam ser implementados e testados antes de publicar. Marque como analisado.');
        const commands = [];
        if (s.kind === 'challenge' && b.state === 'approved') {
            if (typeof b.title !== 'string' || !b.title.trim() || b.title.length > 80 || typeof b.description !== 'string' || b.description.length > 1200 || !Number.isInteger(b.xp) || b.xp < 0 || b.xp > 200)
                fail('Confira conteúdo e XP aprovado.');
            const id = 'suggestion:' + s.id;
            commands.push(stmt(e, 'INSERT INTO cd_experiences VALUES(?,NULL,?,?,?,?)', id, b.title.trim(), b.description, s.category, s.intensity), stmt(e, 'INSERT INTO cd_catalog_updates VALUES(?,?,?,?,?)', id, Date.now(), s.mode, b.xp, s.mode === 'friend' ? 0 : b.xp), stmt(e, "INSERT INTO cd_notifications(id,user_id,actor,kind,message,created_at) SELECT ? || user_id,user_id,'','catalog','Novo desafio disponível!',? FROM cd_game_preferences WHERE 1 ON CONFLICT(id) DO NOTHING", 'catalog:' + id + ':', Date.now()));
        }
        commands.push(stmt(e, "UPDATE cd_suggestions SET state=? WHERE id=? AND state='pending'", b.state, s.id));
        try {
            await e.DB!.batch(commands);
        }
        catch {
            fail('Sugestão já analisada. Atualize.', 409);
        }
        return { ok: true };
    }
    if (b.action === 'chat-create') {
        const target = String(b.target || '');
        let people = [u.id, target].sort();
        if (b.kind === 'couples') {
            const r = (await coupleRequests(e, u.id)).find(r => r.accepted && r.members.some(p => p.id === target));
            if (!r)
                fail('Os casais precisam autorizar a amizade.', 403);
            people = r.members.map(p => p.id).sort();
        }
        else if (b.kind !== 'direct' || !await friend(e, u.id, target))
            fail('Escolha um amigo autorizado.', 403);
        const members = JSON.stringify(people), id = crypto.randomUUID();
        await stmt(e, 'INSERT INTO cd_private_chats VALUES(?,?,?,?) ON CONFLICT(kind,members) DO NOTHING', id, b.kind, members, Date.now()).run();
        return { id: (await one(e, 'SELECT id FROM cd_private_chats WHERE kind=? AND members=?', b.kind, members)).id };
    }
    if (b.action === 'chat-send') {
        await privateChat(e, String(b.id || ''), u.id);
        if (typeof b.messageId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(b.messageId) || typeof b.text !== 'string' || !b.text.trim() || b.text.length > 1500)
            fail('Escreva até 1500 caracteres.');
        await stmt(e, 'INSERT INTO cd_private_messages VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING', b.messageId, b.id, u.id, b.text.trim(), Date.now()).run();
        return { ok: true };
    }
    fail('Ação inválida.');
}
