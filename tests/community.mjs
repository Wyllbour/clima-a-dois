import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { moduleUrl } from './module-loader.mjs';
const db = new DatabaseSync(':memory:');
for (const f of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort())
    db.exec(readFileSync('drizzle/' + f, 'utf8'));
const DB = { prepare(sql) { return { bind(...args) { return { all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) }; } }; }, async batch(stmts) { db.exec('BEGIN'); try {
        const result = [];
        for (const s of stmts)
            result.push(await s.run());
        db.exec('COMMIT');
        return result;
    }
    catch (e) {
        db.exec('ROLLBACK');
        throw e;
    } } };
const people = {};
for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
    people[id] = { id, email: id + '@example.test', email_confirmed_at: 'now', user_metadata: { name: 'Pessoa ' + id } };
    db.prepare('INSERT INTO cd_profiles VALUES(?,?)').run(id, 'Pessoa ' + id);
    db.prepare('INSERT INTO cd_game_preferences VALUES(?,?,1)').run(id, Date.now());
}
globalThis.fetch = async (url, init) => new Response(JSON.stringify(people[init.headers.Authorization?.split(' ')[1]] || {}));
const { handleApp } = await import(moduleUrl('couple-service')), env={universo_phase_a:'false',DB, SUPABASE_URL: 'https://auth.example.test', SUPABASE_PUBLISHABLE_KEY: 'test' };
async function call(route, who = 'a', body) { const name = route.split('?')[0], res = await handleApp(new Request('https://app.test/api/' + route, { method: body ? 'POST' : 'GET', headers: { Origin: 'https://app.test', 'Content-Type': 'application/json', Cookie: '__Host-clima-access=' + who }, body: body ? JSON.stringify(body) : undefined }), env, name); return { ...await res.json(), status: res.status }; }
async function ok(route, who = 'a', body) { const r = await call(route, who, body); assert.equal(r.status, 200, JSON.stringify(r)); return r; }
const post = (who, body) => ok('community', who, body), bad = async (who, body, status = 403) => assert.equal((await call('community', who, body)).status, status);
for (const id of Object.keys(people))
    await ok('account', id);
for (const [a, b] of [['a', 'b'], ['c', 'd']]) {
    await ok('account', a, { action: 'create' });
    const invite = await ok('account', a, { action: 'invite' });
    await ok('account', b, { action: 'join', code: invite.code });
}
const social = (who, b) => ok('social', who, b);
// Current partners must never be offered or accepted as a new friendship.
for(const [viewer,partner] of [['a','b'],['b','a']]){
    assert.equal((await ok('social?action=profile&id='+partner,viewer)).profile.relationship,'partner');
    assert.equal((await ok('social?action=discover',viewer)).items.find(p=>p.id===partner).relationship,'partner');
    assert.equal((await call('social',viewer,{action:'request',target:partner})).status,409);
    assert.equal((await call('social',viewer,{action:'accept',target:partner})).status,409);
}
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_friends').get().n,0);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_couple_friends').get().n,0);

const profileUpdate={action:'profile',name:'Anfitrião',username:'anfitriao',bio:'Bio pública',photo:'data:image/jpeg;base64,/9j/2Q==',visibility:'public',showCouple:true};
await social('a', {...profileUpdate,sex:'male'});
assert.equal((await social('a')).me.sex,'male');
await social('a',profileUpdate); // Older clients must not reset the optional field.
assert.equal((await social('a')).me.sex,'male');
assert.equal((await social('b')).me.sex,'undisclosed');
assert.equal((await call('social','a',{...profileUpdate,sex:'invalid'})).status,400);
assert.equal((await ok('social?action=profile&id=a','b')).profile.sex,undefined);
assert.equal((await ok('social?action=profile&id=a','a')).profile.sex,undefined);
const hidden = (await ok('social?action=profile&id=a', 'e')).profile;
assert.equal(hidden.limited, true);
for (const k of ['photo', 'xp', 'level', 'username', 'code', 'achievements'])
    assert.equal(k in hidden, false, k + ' must not leak');
assert.equal(hidden.bio, 'Bio pública');
assert.match(hidden.coupleName, /Anfitrião/);
const discovered = (await ok('social?action=discover&q=Anfitrião', 'e')).items;
assert(discovered.some(p => p.id === 'b'), 'search by partner name');
assert(discovered.every(p => !('rankingXp' in p) && !('photo' in p)));
assert.equal((await call('social', 'e', { action: 'request', target: 'a' })).status, 403);
const singleCode = (await ok('social', 'e')).me.code;
assert.equal((await call('auth', 'e', { action: 'referral-info', code: singleCode })).status, 200);
await social('a', { action: 'request', target: 'e' });
await social('e', { action: 'accept', target: 'a' });
assert((await ok('social', 'e')).friends.some(p => p.id === 'b' && p.relationship === 'friends'));
// Favorites are private, asymmetric and restricted to accepted friends.
await social('a',{action:'friend-favorite',target:'e',favorite:true});
assert.equal((await social('a')).friends.find(p=>p.id==='e').favorite,true);
assert.equal((await social('e')).friends.find(p=>p.id==='a').favorite,false);
const favoriteProfile=(await ok('social?action=profile&id=e','a')).profile;
for(const key of ['favorite','favorite_low','favorite_high'])assert.equal(key in favoriteProfile,false);
assert.equal((await call('social','a',{action:'friend-favorite',target:'f',favorite:true})).status,403);
assert.equal((await call('social','a',{action:'friend-favorite',target:'e',favorite:'true'})).status,403);
await social('a',{action:'friend-favorite',target:'e',favorite:false});
assert.equal((await social('a')).friends.find(p=>p.id==='e').favorite,false);
await social('a',{action:'friend-favorite',target:'e',favorite:true});
await social('a', { action: 'request', target: 'c' });
const cf = (await ok('social', 'a')).coupleRequests[0];
for (const p of ['b', 'c', 'd'])
    await social(p, { action: 'couple-approve', id: cf.id });
assert.equal((await ok('social', 'a')).coupleRequests[0].accepted, true);
// Partner identity takes precedence even over legacy friendship rows.
assert.equal((await ok('social?action=profile&id=b','a')).profile.relationship,'partner');
assert.equal((await ok('social?action=discover','a')).items.find(p=>p.id==='b').relationship,'partner');
// A verified referral becomes friends with both partners, only the issuer earns XP.
const { prepareReferral, bindReferral } = await import(moduleUrl('social-service'));
const code = (await ok('social', 'a')).me.code;
const ref = await prepareReferral(env, 'new@example.test', code);
await bindReferral(env, ref, 'new');
people.new = { id: 'new', email: 'new@example.test', email_confirmed_at: 'now' };
await ok('account', 'new');
await ok('account', 'new');
assert.equal(db.prepare("SELECT SUM(amount) AS n FROM cd_xp WHERE user_id='a' AND reason='invitation_verified'").get().n, 10);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_xp WHERE user_id='b' AND reason='invitation_verified'").get().n, 0);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_friends WHERE status='accepted' AND (low='new' OR high='new')").get().n, 2);
const image = 'data:image/jpeg;base64,/9j/2Q==';
await post('a', { action: 'story-publish', image });
let story = (await ok('community?action=stories', 'e')).items[0];
assert(story);
assert(!('image' in story));
await bad('f', { action: 'story-consume', id: story.id });
const results = await Promise.all([call('community', 'e', { action: 'story-consume', id: story.id }), call('community', 'e', { action: 'story-consume', id: story.id })]);
assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
await post('b', { action: 'story-consume', id: story.id });
assert.equal((await ok('community?action=stories', 'e')).items.filter(s=>!s.seen).length,0);
assert.equal((await ok('community?action=stories&includeSeen=1','e')).items.find(s=>s.id===story.id).seen,true);
await post('a', { action: 'story-publish', image, joint: true });
story = (await ok('community?action=stories', 'b')).items.find(s => s.canApprove);
assert(story);
await bad('e', { action: 'story-consume', id: story.id });
await post('b', { action: 'story-consume', id: story.id });
await post('b', { action: 'story-approve', id: story.id, consent: true });
await post('e', { action: 'story-consume', id: story.id });
await post('a', { action: 'story-publish', image });
story = (await ok('community?action=stories', 'e')).items[0];
db.prepare('UPDATE cd_stories SET expires_at=0 WHERE id=?').run(story.id);
await bad('e', { action: 'story-consume', id: story.id }, 404);
// Individual messages never become visible to the sender's partner.
const chat = await post('a', { action: 'chat-create', kind: 'direct', target: 'e' });
await post('a', { action: 'chat-send', id: chat.id, messageId: 'message-12345', text: 'Só para você' });
await post('a', { action: 'chat-send', id: chat.id, messageId: 'message-12345', text: 'Só para você' });
assert.equal((await ok('community?action=messages&id=' + chat.id, 'e')).messages.length, 1);
assert.equal((await ok('community?action=chats', 'a')).items.find(c=>c.id===chat.id).lastMessage.text, 'Só para você');
assert.equal((await ok('community?action=chats', 'b')).items.some(c=>c.id===chat.id), false, 'Individual message previews remain invisible to the partner');
assert.equal((await call('community?action=messages&id=' + chat.id, 'b')).status, 403);
const cc = await post('a', { action: 'chat-create', kind: 'couples', target: 'c' });
await post('a', { action: 'chat-send', id: cc.id, messageId: 'couples-12345', text: 'Olá, casais' });
assert.equal((await ok('community?action=messages&id=' + cc.id, 'd')).messages.length, 1);
assert.equal((await call('community?action=messages&id=' + cc.id, 'e')).status, 403);
await bad('e', { action: 'play-create', game: 'dice', mode: 'couple', intensity: 'Leve' });
await bad('a', { action: 'play-create', game: 'cards', mode: 'friend', target: 'c', intensity: 'Leve' }, 400);
const session = await post('a', { action: 'play-create', game: 'never', mode: 'friend', target: 'e', intensity: 'Leve', reveal: false });
let r = await post('a', { action: 'play-heartbeat', id: session.id });
const event = (action, extra = {}) => ({ action, id: r.id, version: r.version, eventId: crypto.randomUUID(), ...extra });
await bad('a', event('play-start'), 400);
for (const who of ['a', 'b', 'e'])
    r = await post(who, { action: 'play-accept', id: r.id, consent: true });
r = await post('a', event('play-start'));
assert.equal(r.state, 'active');
await bad('f', event('play-answer', { answer: 'Já' }));
r = await post('a', event('play-answer', { answer: 'Já' }));
const privateRoom = await ok('community?action=play-room&id=' + r.id, 'b');
assert.equal(privateRoom.answers[0].answer, undefined);
await bad('b', event('play-next'), 403);
await post('b', { action: 'play-answer', id: r.id, version: r.version, eventId: crypto.randomUUID(), answer: 'Nunca' });
r = await post('e', { action: 'play-heartbeat', id: r.id });
r = await post('e', event('play-answer', { answer: 'Prefiro não responder' }));
assert.equal(r.allAnswered, true);
assert(r.answers.filter(a => a.userId !== 'e').every(a => a.answer === undefined));
const oldVersion = r.version;
r = await post('a', event('play-next'));
assert.equal(r.round, 2);
await bad('a', { ...event('play-next'), version: oldVersion }, 409);
db.prepare('UPDATE cd_play_people SET last_seen=0 WHERE session_id=? AND user_id=?').run(r.id, 'b');
r = await post('a', { action: 'play-heartbeat', id: r.id });
assert.equal(r.state, 'paused');
await bad('e', event('play-answer', { answer: 'Já' }), 409);
await post('b', { action: 'play-heartbeat', id: r.id });
r = await post('a', { action: 'play-heartbeat', id: r.id });
r = await post('a', event('play-resume'));
assert.equal(r.state, 'active');
r = await post('e', event('play-exit'));
assert.equal(r.state, 'cancelled');
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_xp WHERE reason='multiplayer'").get().n, 0);
for (const game of ['dice', 'cards']) {
    const created = await post('a', { action: 'play-create', game, mode: 'couples', target: 'c', intensity: 'Romântico' });
    r = await post('a', { action: 'play-heartbeat', id: created.id });
    for (const p of ['a', 'b', 'c', 'd'])
        r = await post(p, { action: 'play-accept', id: r.id, consent: true });
    r = await post('a', event('play-start'));
    assert.equal(r.state, 'active');
    assert(r.content.text);
    const turn = r.people[r.turn % r.people.length].id;
    r = await post(turn, event('play-answer', { answer: 'Pulado' }));
    r = await post(turn, event('play-next'));
    assert.equal(r.round, 2);
    r = await post('a', event('play-decline'));
}
await post('e', { action: 'suggest', kind: 'challenge', title: 'Nova conexão', description: 'Conversem sobre o melhor momento da semana.', category: 'Conexão', mode: 'joint', intensity: 'Leve', xp: 25 });
assert.equal((await call('community?action=moderation', 'e')).status, 403);
db.prepare('INSERT INTO cd_game_admins VALUES(?)').run('a');
let list = (await ok('community?action=moderation')).items;
assert.equal(list.length, 1);
for (const k of ['author', 'user_id', 'email', 'couple_id'])
    assert.equal(k in list[0], false);
await post('a', { action: 'moderate', id: list[0].id, state: 'approved', title: 'Conexão da semana', description: 'Conversem sobre o melhor momento.', xp: 30 });
const catalog = await ok('community?action=catalog', 'b');
assert.equal(catalog.unseen, 1);
assert(catalog.items.some(x => x.title === 'Conexão da semana' && x.individual === 30));
await post('b', { action: 'catalog-seen' });
assert.equal((await ok('community?action=catalog', 'b')).unseen, 0);
await post('e', { action: 'suggest', kind: 'game', title: 'Ideia de jogo', description: 'Cartas com perguntas de conexão.', category: 'Conexão', mode: 'joint', intensity: 'Leve', xp: 20 });
list = (await ok('community?action=moderation')).items;
const idea = list.find(x => x.kind === 'game');
await bad('a', { action: 'moderate', id: idea.id, state: 'approved' }, 400);
await post('a', { action: 'moderate', id: idea.id, state: 'reviewed' });
// Complete a real five-round game and retry completion without duplicate XP.
const rewarded = await post('a', { action: 'play-create', game: 'dice', mode: 'couple', intensity: 'Leve' });
r = await post('a', { action: 'play-heartbeat', id: rewarded.id });
for (const p of ['a', 'b'])
    r = await post(p, { action: 'play-accept', id: r.id, consent: true });
r = await post('a', event('play-start'));
for (let i = 0; i < 5; i++) {
    const who = r.people[r.turn % r.people.length].id;
    r = await post(who, event('play-answer', { answer: 'Cumprido' }));
    if (i < 4)
        r = await post(who, event('play-next'));
}
db.prepare('UPDATE cd_play_sessions SET started_at=? WHERE id=?').run(Date.now() - 180001, r.id);
r = await post('a', event('play-complete'));
r = await post('b', event('play-complete'));
assert.equal(r.state, 'completed');
await post('b', event('play-complete'));
assert.equal(db.prepare("SELECT SUM(amount) AS n FROM cd_xp WHERE user_id='a' AND reason='multiplayer'").get().n, 20);
assert.equal(db.prepare("SELECT SUM(amount) AS n FROM cd_couple_xp WHERE reason='multiplayer'").get().n, 20);
// Approved content and XP come from the server; comments require the same text from both partners.
const approved = catalog.items.find(x => x.title === 'Conexão da semana');
assert.equal((await call('game', 'a', { action: 'create', kind: 'joint', title: 'Bypass', description: 'Bypass', category: 'Romântico' })).status, 400);
const activity = await ok('game', 'a', { action: 'create', catalogId: approved.id, kind: 'joint', title: 'Ignored', description: 'Ignored', category: 'Picante', visibility: 'private', approvedPoints: { individual: 200, couple: 200 } });
let a = db.prepare('SELECT * FROM cd_activities WHERE id=?').get(activity.id);
assert.equal(a.title, 'Conexão da semana');
assert.equal(JSON.parse(a.points).individual, 30);
for (const who of ['a', 'b'])
    await ok('game', who, { action: 'accept', id: activity.id, consent: true });
for (const who of ['a', 'b'])
    await ok('game', who, { action: 'complete', id: activity.id, consent: true });
await ok('game', 'a', { action: 'share', id: activity.id, text: 'Bom momento juntos.' });
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_posts').get().n, 0);
await ok('game', 'b', { action: 'share', id: activity.id, text: 'Outro comentário.' });
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_posts').get().n, 0);
await ok('game', 'a', { action: 'share', id: activity.id, text: 'Outro comentário.' });
await ok('game', 'a', { action: 'share', id: activity.id, text: 'Outro comentário.' });
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cd_posts').get().n, 1);
assert(!db.prepare('SELECT body FROM cd_posts').get().body.includes('Conexão da semana'));
// Unlinking closes rooms immediately and keeps individual friendships/XP.
const live = await post('a', { action: 'play-create', game: 'dice', mode: 'couple', intensity: 'Leve' });
await social('a', { action: 'request', target: 'f' });
const pendingRef = await prepareReferral(env, 'later@example.test', code);
await bindReferral(env, pendingRef, 'later');
await ok('account', 'a', { action: 'leave' });
assert.equal((await ok('community?action=play-room&id=' + live.id, 'b')).state, 'cancelled');
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_friends WHERE status='pending' AND (low='f' OR high='f')").get().n, 0);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_referral_pending WHERE invitee='later'").get().n, 1);
assert.equal((await ok('social', 'a')).canInvite, true);
assert.equal((await call('auth', 'a', { action: 'referral-info', code })).status, 200);
assert((await ok('social', 'b')).friends.some(p => p.id === 'e' && p.relationship === 'friends'));
assert.equal((await ok('community?action=messages&id=' + chat.id, 'a')).messages.length, 1);
await social('e', { action: 'remove', target: 'a' });
assert.equal((await call('social','a',{action:'friend-favorite',target:'e',favorite:true})).status,403);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cd_friends WHERE low='a' AND high='e'").get().n,0);
assert.equal((await call('community?action=messages&id=' + chat.id, 'a')).status, 403);
assert.equal((await ok('social?action=profile&id=a', 'e')).profile.limited, true);
console.log('PASS: privacy, shared friendships/referrals, isolated messages, atomic one-view stories, expiry, multiplayer consent/turns/reconnect/ACL, anonymous moderation, catalog and unlink revocation.');
