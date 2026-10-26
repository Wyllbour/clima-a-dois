let playState = null, playRoom = null, playBusy = false, playFilter = 'Todos', storyState = [], cameraStream = null, storyImage = '', privateChatId = null, privateChatBusy = false, pendingPrivate = null;
let communityEpoch = 0;
async function community(action, body) {
    const user = account?.user.id, epoch = communityEpoch;
    const result = body ? await request('community', 'POST', { action, ...body }) : await request('community?action=' + action);
    if (!user || account?.user.id !== user || epoch !== communityEpoch) {
        const error = new Error('Sua sessão mudou. Reabra a área desejada.');
        error.status = 401;
        throw error;
    }
    return result;
}
function communityDialog(id, title) { const d = document.createElement('dialog'); d.id = id; d.className = 'community-dialog'; d.innerHTML = '<div class="play-heading"><h2>' + title + '</h2><button type="button" class="outline" data-close>Fechar</button></div><div class="dialog-body"></div>'; d.querySelector('[data-close]').onclick = () => d.close(); document.body.append(d); return d; }
const playDialog = communityDialog('playDialog', 'Joguem juntos'), storyDialog = communityDialog('storyDialog', 'Adicionar status'), storyViewer = communityDialog('storyViewer', 'Visualização única'), suggestDialog = communityDialog('suggestDialog', 'Sugerir para análise'), moderationDialog = communityDialog('moderationDialog', 'Moderação de sugestões'), privateDialog = communityDialog('privateDialog', 'Conversa privada');
const playSection = document.createElement('section');
playSection.id = 'playCatalog';
playSection.className = 'game-panel play-surface';
playSection.hidden = true;
playSection.innerHTML = '<div class="play-heading"><div><h2>⚄ Jogos</h2><p>Joguem juntos, mesmo à distância</p></div><button class="primary" id="suggestGame">＋ Sugerir jogo</button></div><div class="play-hero"><b>Diversão e conexão,<br>no ritmo de vocês.</b><p>Partidas privadas, participação voluntária e o casal completo em cada jogo.</p></div><label for="playSearch">Buscar jogos</label><input id="playSearch" type="search" placeholder="Cartas, dados, perguntas…"><div class="play-filters" id="playFilters"></div><p id="playCatalogStatus" role="status"></p><div id="playGames" class="play-grid"></div><h3>Suas salas e convites</h3><div id="playRooms"></div>';
document.getElementById('gameContent').prepend(playSection);
const playTab = document.createElement('button');
playTab.className = 'outline';
playTab.textContent = '⚄ Jogos';
document.querySelector('#gameContent .social-tabs').append(playTab);
const originalGamePanel = gamePanel;
gamePanel = function (name) { originalGamePanel(name); playSection.hidden = name !== 'play'; if (name === 'play')
    loadPlay(); };
playTab.onclick = () => gamePanel('play');
document.getElementById('suggestGame').onclick = () => suggest('game');
for (const filter of ['Todos', 'Cartas', 'Dados', 'Perguntas', 'Favoritos']) {
    const b = document.createElement('button');
    b.className = 'outline';
    b.textContent = filter;
    b.setAttribute('aria-pressed', filter === playFilter);
    b.onclick = () => { playFilter = filter; document.querySelectorAll('#playFilters button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderPlay(); };
    document.getElementById('playFilters').append(b);
}
document.getElementById('playSearch').oninput = () => renderPlay();
async function loadPlay() { if (!account || playBusy)
    return; playBusy = true; try {
    playState = await community('home');
    renderPlay();
}
catch (e) {
    document.getElementById('playCatalogStatus').textContent = e.message;
}
finally {
    playBusy = false;
} }
function renderPlay() { if (!playState)
    return; const q = document.getElementById('playSearch').value.toLowerCase(); document.getElementById('playGames').innerHTML = playState.games.filter(g => (g.name.toLowerCase().includes(q) || g.type.toLowerCase().includes(q)) && (playFilter === 'Todos' || g.type === playFilter || playFilter === 'Favoritos' && playState.favorites.includes(g.id))).map(g => '<article class="play-card"><div class="play-cover" aria-hidden="true">' + g.icon + '</div><h3>' + esc(g.name) + '</h3><p>' + esc(g.description) + '</p><span class="play-tag">Casal · 2 a 4 participantes · 5–30 min</span><small>Intensidade combinada antes da partida. Pular, recusar e sair sem penalidade.</small><div><button class="primary" data-play-game="' + g.id + '" ' + (!playState.canCreate ? 'disabled' : '') + '>Jogar</button><button class="outline" data-play-favorite="' + g.id + '" aria-label="Favoritar ' + esc(g.name) + '" aria-pressed="' + playState.favorites.includes(g.id) + '">' + (playState.favorites.includes(g.id) ? '♥' : '♡') + '</button></div></article>').join(''); document.getElementById('playCatalogStatus').textContent = playState.canCreate ? '' : 'Vincule e confirme seu par para criar salas. Você pode aceitar convites de casais amigos.'; document.getElementById('playRooms').innerHTML = playState.sessions.map(s => '<div class="social-post"><b>' + esc(playState.games.find(g => g.id === s.game)?.name || s.game) + '</b><p>' + esc(({ waiting: 'Aguardando confirmações', active: 'Em andamento', paused: 'Pausada', completed: 'Concluída', cancelled: 'Encerrada', expired: 'Expirada' })[s.state] || s.state) + ' · ' + s.people.map(p => esc(p.name)).join(' e ') + '</p><button class="outline" data-play-room="' + s.id + '">Abrir sala</button></div>').join('') || '<p>Os convites aparecerão aqui.</p>'; }
document.addEventListener('click', async (e) => { const game = e.target.closest('[data-play-game]'), favorite = e.target.closest('[data-play-favorite]'), room = e.target.closest('[data-play-room]'); try {
    if (room) {
        await openPlay(room.dataset.playRoom);
        return;
    }
    if (favorite) {
        await community('play-favorite', { game: favorite.dataset.playFavorite, favorite: !playState.favorites.includes(favorite.dataset.playFavorite) });
        await loadPlay();
        return;
    }
    if (!game)
        return;
    const g = playState.games.find(x => x.id === game.dataset.playGame);
    playDialog.querySelector('.dialog-body').innerHTML = '<h3>' + esc(g.name) + '</h3><p>' + esc(g.description) + '</p><p>Todos aceitam individualmente antes de começar. O jogo pausa se alguém ficar desconectado. Não é preciso enviar provas, fotos ou dados pessoais.</p><form id="playCreate"><label>Modalidade<select name="mode"><option value="couple">Jogar com meu parceiro</option><option value="friend">Casal + amigo(a) solteiro(a)</option><option value="couples">Casal + casal amigo</option></select></label><label>Convidado<select name="target"><option value="">Selecione para modalidades com amigos</option>' + (socialState?.friends || []).filter(p => p.relationship === 'friends').map(p => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join('') + '</select></label><label>Intensidade<select name="intensity"><option>Leve</option><option>Romântico</option><option>Ousado</option><option>+18</option></select></label><label><input type="checkbox" name="reveal">Autorizo mostrar as respostas de Eu Nunca nesta sala depois que todos responderem. Sem esta opção, apenas o progresso fica visível aos demais.</label><p>As propostas desta versão são de conexão e carinho. A intensidade escolhida expressa o limite combinado e não aumenta o XP.</p><button class="primary">Criar sala privada</button><p id="playCreateStatus" role="status"></p></form>';
    playDialog.showModal();
    document.getElementById('playCreate').onsubmit = async (event) => { event.preventDefault(); event.submitter.disabled = true; const f = new FormData(event.target); try {
        const r = await community('play-create', { game: g.id, mode: f.get('mode'), target: f.get('target'), intensity: f.get('intensity'), reveal: f.get('reveal') === 'on' });
        await openPlay(r.id);
    }
    catch (error) {
        document.getElementById('playCreateStatus').textContent = error.message;
    }
    finally {
        event.submitter.disabled = false;
    } };
}
catch (error) {
    toast(error.message);
} });
async function openPlay(id) { playRoom = await community('play-heartbeat', { id }); renderRoom(); if (!playDialog.open)
    playDialog.showModal(); }
function renderRoom() {
    if (!playRoom)
        return;
    const s = playRoom, me = s.people.find(p => p.id === account.user.id), turn = s.people[s.turn % s.people.length], labels = { waiting: 'Aguardando confirmações', active: 'Em andamento', paused: 'Pausada', completed: 'Concluída', cancelled: 'Encerrada', expired: 'Expirada' }, terminal = ['completed', 'cancelled', 'expired'].includes(s.state), button = (label, action) => '<button class="outline" data-room-action="' + action + '">' + label + '</button>';
    playDialog.querySelector('.dialog-body').innerHTML = '<p><b>' + esc(playState?.games.find(g => g.id === s.game)?.name || s.game) + '</b> · ' + esc(labels[s.state]) + ' · ' + esc(s.intensity) + '</p>' + s.people.map(p => '<div class="play-person"><span class="social-avatar">' + esc(p.name.slice(0, 1)) + '</span><b>' + esc(p.name) + '</b><small>' + (p.accepted ? 'Confirmou' : 'Aceite pendente') + ' · ' + (p.online ? 'Conectado' : 'Aguardando conexão') + '</small></div>').join('') + '<p>Respostas: ' + (s.reveal ? 'visíveis a todos somente após todos responderem. Ao aceitar, você concorda com essa revelação.' : 'privadas de cada participante.') + '</p><p>Recompensa potencial: ' + s.reward.individual + ' XP individual / ' + s.reward.couple + ' XP casal. ' + esc(s.rewardRules) + '</p><div class="play-actions">' + (!terminal && !me.accepted ? button('Aceitar regras e participar', 'play-accept') : '') + (s.state === 'waiting' && s.people.every(p => p.accepted) ? button('Iniciar partida', 'play-start') : '') + (s.state === 'paused' ? button('Retomar com todos', 'play-resume') : '') + '</div>' + (s.round ? '<p>Rodada ' + s.round + ' · Turno de ' + esc(turn.name) + '</p><div class="play-main">' + esc(s.content.text || '') + '</div>' : '') + (s.state === 'active' ? '<div class="play-actions">' + (s.game === 'never' ? ['Já', 'Nunca', 'Prefiro não responder'] : turn.id === account.user.id ? ['Respondido', 'Cumprido', 'Pulado', 'Recusado'] : []).map(a => '<button class="outline" data-room-answer="' + a + '">' + a + '</button>').join('') + '</div><p>' + s.answers.length + ' resposta(s) nesta rodada.</p>' + s.answers.filter(a => a.answer !== undefined).map(a => '<p>' + esc(s.people.find(p => p.id === a.userId)?.name || 'Pessoa') + ': ' + esc(a.answer) + '</p>').join('') + '<div class="play-actions">' + (turn.id === account.user.id ? button(s.game === 'dice' ? 'Lançar dados / próxima rodada' : 'Próxima rodada', 'play-next') + (s.game === 'truth' ? button('Próxima rodada: desafio', 'play-dare') : '') : '') + button('Pausar', 'play-pause') + button('Confirmar conclusão', 'play-complete') + '</div>' : '') + (!terminal ? '<div class="play-actions">' + button('Recusar e encerrar', 'play-decline') + button('Sair da partida', 'play-exit') + '</div>' : '<p>O resumo permanece privado. Nenhuma resposta foi publicada no Feed.</p>') + '<p id="roomStatus" role="status"></p>';
}
playDialog.addEventListener('click', async (e) => { const b = e.target.closest('[data-room-action],[data-room-answer]'); if (!b || !playRoom || playBusy)
    return; playBusy = true; b.disabled = true; try {
    const action = b.dataset.roomAnswer ? 'play-answer' : b.dataset.roomAction;
    playRoom = await community(action === 'play-dare' ? 'play-next' : action, { id: playRoom.id, version: playRoom.version, eventId: crypto.randomUUID(), consent: true, answer: b.dataset.roomAnswer, choice: action === 'play-dare' ? 'dare' : 'truth' });
    renderRoom();
}
catch (error) {
    document.getElementById('roomStatus').textContent = error.message;
}
finally {
    playBusy = false;
    b.disabled = false;
} });
playDialog.addEventListener('close', () => { playRoom = null; loadPlay(); });
async function loadStories() { if (!account)
    return; try {
    storyState = (await community('stories')).items;
    renderFeedFriends();
}
catch { } }
const originalFeedFriends = renderFeedFriends;
renderFeedFriends = function () {
    originalFeedFriends();
    if (!account)
        return;
    const parent = document.getElementById('socialFriendPhotos'), add = document.createElement('button');
    add.innerHTML = '<span class="social-avatar">＋</span><small>Adicionar status</small>';
    add.onclick = openCamera;
    parent.prepend(add);
    for (const s of storyState) {
        if (s.author === account.user.id || s.partner === account.user.id) {
            const b = document.createElement('button');
            b.className = 'story-new';
            b.innerHTML = '<span class="social-avatar">♡</span><small>' + (s.canApprove ? 'Aprovar nosso status' : 'Meu status') + '</small>';
            b.onclick = () => consumeStory(s.id);
            parent.append(b);
        }
    }
    for (const b of parent.querySelectorAll('[data-social-action=view]')) {
        const id = b.dataset.id, stories = storyState.filter(s => s.approved && (s.author === id || s.partner === id));
        if (stories.length) {
            b.classList.add('story-new');
            b.removeAttribute('data-social-action');
            b.onclick = () => consumeStory(stories[0].id);
            b.title = 'Abrir status de visualização única';
        }
    }
};
function stopCamera() { cameraStream?.getTracks().forEach(t => t.stop()); cameraStream = null; storyImage = ''; const v = storyDialog.querySelector('video'); if (v)
    v.srcObject = null; storyDialog.querySelector('.dialog-body').textContent = ''; }
async function openCamera() {
    stopCamera();
    storyDialog.querySelector('.dialog-body').innerHTML = '<p>Capture uma foto pela câmera. O status dura até 24 horas e cada amigo pode abri-lo uma vez. Capturas de tela e gravações externas continuam possíveis.</p><video autoplay playsinline muted></video><img hidden alt="Revisão da captura"><p id="cameraStatus" role="status"></p><div class="play-actions"><button class="primary" id="captureStory">Tirar foto</button><button class="outline" id="retakeStory" hidden>Refazer</button></div><label><input type="checkbox" id="jointStory" ' + (!account?.couple?.partner ? 'disabled' : '') + '>Nosso status — requer aprovação do meu par</label><button class="primary" id="publishStory" hidden>Enviar status</button>';
    storyDialog.showModal();
    try {
        if (!navigator.mediaDevices?.getUserMedia)
            throw Error('A câmera precisa de HTTPS e de um navegador compatível.');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: false });
        if (!storyDialog.open) {
            stream.getTracks().forEach(t => t.stop());
            return;
        }
        cameraStream = stream;
        storyDialog.querySelector('video').srcObject = stream;
    }
    catch (e) {
        document.getElementById('cameraStatus').textContent = 'Não foi possível abrir a câmera. Confira a permissão no navegador. ' + e.message;
    }
    document.getElementById('captureStory').onclick = () => { const v = storyDialog.querySelector('video'); if (!v.videoWidth)
        return; const canvas = document.createElement('canvas'), scale = Math.min(1, 720 / v.videoWidth); canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale); canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height); let quality = .8; do {
        storyImage = canvas.toDataURL('image/jpeg', quality);
        quality -= .1;
    } while (storyImage.length > 180000 && quality > .1); if (storyImage.length > 180000) {
        document.getElementById('cameraStatus').textContent = 'A imagem ficou grande. Tente outra captura.';
        return;
    } const img = storyDialog.querySelector('img'); img.src = storyImage; img.hidden = false; v.hidden = true; document.getElementById('publishStory').hidden = false; document.getElementById('retakeStory').hidden = false; };
    document.getElementById('retakeStory').onclick = () => { storyImage = ''; storyDialog.querySelector('img').hidden = true; storyDialog.querySelector('video').hidden = false; document.getElementById('publishStory').hidden = true; };
    document.getElementById('publishStory').onclick = async (event) => { event.target.disabled = true; try {
        await community('story-publish', { image: storyImage, joint: document.getElementById('jointStory').checked });
        storyDialog.close();
        toast('Status enviado. No conjunto, aguarde a aprovação do seu par.');
        await loadStories();
    }
    catch (e) {
        document.getElementById('cameraStatus').textContent = e.message;
    }
    finally {
        event.target.disabled = false;
    } };
}
storyDialog.addEventListener('close', stopCamera);
async function consumeStory(id) { try {
    const s = await community('story-consume', { id });
    const body = storyViewer.querySelector('.dialog-body');
    body.innerHTML = '<p>Esta abertura já foi registrada. Ao fechar, a imagem não poderá ser reaberta. Capturas de tela continuam possíveis.</p><img alt="Status privado">' + (s.canApprove ? '<button class="primary" id="approveStory">Aprovar publicação conjunta</button>' : '');
    body.querySelector('img').src = s.image;
    storyViewer.showModal();
    if (s.canApprove)
        document.getElementById('approveStory').onclick = async (e) => { e.target.disabled = true; try {
            await community('story-approve', { id, consent: true });
            toast('Status conjunto aprovado.');
            storyViewer.close();
        }
        catch (error) {
            toast(error.message);
            e.target.disabled = false;
        } };
    await loadStories();
}
catch (e) {
    toast(e.message);
} }
storyViewer.addEventListener('close', () => { storyViewer.querySelector('.dialog-body').textContent = ''; });
const challengeTools = document.createElement('div');
challengeTools.innerHTML = '<button class="outline" id="suggestChallenge">Sugerir novo desafio</button> <button class="outline" id="newChallenges">Novidades <span id="catalogBadge"></span></button><div id="approvedChallenges"></div>';
document.getElementById('game-challenges').prepend(challengeTools);
document.getElementById('suggestChallenge').onclick = () => suggest('challenge');
function suggest(kind) { suggestDialog.querySelector('.dialog-body').innerHTML = '<p>Envie apenas a ideia, sem nomes ou dados pessoais. A moderação recebe o conteúdo sem identificação da conta. Nenhum XP é concedido pelo envio.</p><form id="suggestForm"><label>Título<input name="title" maxlength="80" required></label><label>Descrição e mecânica<textarea name="description" maxlength="1200" required></textarea></label><label>Categoria<select name="category"><option>Conexão</option><option>Romântico</option><option>Carinho</option><option>Diversão</option><option>Surpresa</option><option>Aventura</option><option>Picante</option></select></label><label>Modalidade<select name="mode"><option value="partner">Entre parceiros</option><option value="joint">Casal</option><option value="friend">Amigo</option><option value="friend-couple">Casais amigos</option></select></label><label>Intensidade<select name="intensity"><option>Leve</option><option>Moderado</option><option>Avançado</option></select></label><label>XP sugerido<input name="xp" type="number" min="0" max="200" value="20" required></label><button class="primary">Enviar para análise</button><p id="suggestStatus" role="status"></p></form>'; suggestDialog.showModal(); document.getElementById('suggestForm').onsubmit = async (e) => { e.preventDefault(); e.submitter.disabled = true; const f = new FormData(e.target); try {
    await community('suggest', { kind, title: f.get('title'), description: f.get('description'), category: f.get('category'), mode: f.get('mode'), intensity: f.get('intensity'), xp: Number(f.get('xp')) });
    suggestDialog.close();
    toast('Sugestão enviada para análise.');
}
catch (error) {
    document.getElementById('suggestStatus').textContent = error.message;
}
finally {
    e.submitter.disabled = false;
} }; }
async function loadCatalog(open = false) { if (!account || !gameState?.adult)
    return; try {
    const r = await community('catalog');
    document.getElementById('catalogBadge').textContent = r.unseen ? '! ' + r.unseen : '';
    if (open) {
        document.getElementById('approvedChallenges').innerHTML = r.items.map(x => '<article class="social-post"><h4>' + esc(x.title) + '</h4><p>' + esc(x.description) + '</p><p>' + x.individual + ' XP · ' + esc(x.mode) + '</p><button class="outline" data-catalog-propose="' + esc(x.id) + '">Propor este desafio</button></article>').join('') || '<p>Nenhum desafio novo aprovado.</p>';
        await community('catalog-seen', {});
        document.getElementById('catalogBadge').textContent = '';
    }
}
catch (e) {
    toast(e.message);
} }
document.getElementById('newChallenges').onclick = () => loadCatalog(true);
document.getElementById('gameCreate').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, kind = document.getElementById('gameKind').value, id = form.dataset.catalogId;
    if (!id) {
        suggest('challenge');
        document.querySelector('#suggestForm [name=title]').value = document.getElementById('gameTitle').value;
        document.querySelector('#suggestForm [name=description]').value = document.getElementById('gameDescription').value;
        document.querySelector('#suggestForm [name=mode]').value = kind;
        return;
    }
    if (await gameAction({ action: 'create', catalogId: id, kind, target: document.getElementById('gameTarget').value, visibility: kind.startsWith('friend') ? 'social' : document.getElementById('gameVisibility').value, deadline: document.getElementById('gameDeadline').value })) {
        delete form.dataset.catalogId;
        form.reset();
    }
};
document.querySelector('#gameCreate button[type=submit],#gameCreate button.primary').textContent = 'Enviar proposta ou ideia para análise';
const previousRenderGame = renderGame;
renderGame = function () { previousRenderGame(); loadCatalog(); };
document.addEventListener('click', async (e) => { const b = e.target.closest('[data-catalog-propose]'); if (!b)
    return; try {
    const r = await community('catalog'), x = r.items.find(x => x.id === b.dataset.catalogPropose);
    document.getElementById('gameKind').value = x.mode;
    document.getElementById('gameTitle').value = x.title;
    document.getElementById('gameDescription').value = x.description;
    document.getElementById('gameCategory').value = x.category;
    document.getElementById('gameIntensity').value = x.difficulty;
    document.getElementById('gameCreate').dataset.catalogId = x.id;
    document.getElementById('gameCreate').closest('details').open = true;
    document.getElementById('gameCreate').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
catch (error) {
    toast(error.message);
} });
const moderationButton = document.createElement('button');
moderationButton.className = 'outline';
moderationButton.textContent = 'Moderar sugestões anônimas';
document.getElementById('gameAdmin').prepend(moderationButton);
moderationButton.onclick = loadModeration;
async function loadModeration() { try {
    const r = await community('moderation');
    moderationDialog.querySelector('.dialog-body').innerHTML = r.items.map(s => '<form class="suggestion-form" data-moderate="' + s.id + '"><b>' + esc(s.kind === 'game' ? 'Jogo' : 'Desafio') + ' · ' + esc(s.state) + '</b><p>' + esc(s.mode) + ' · ' + esc(s.category) + '</p><label>Título<input name="title" value="' + esc(s.title) + '" maxlength="80" required></label><label>Descrição<textarea name="description" maxlength="1200">' + esc(s.description) + '</textarea></label><label>XP aprovado<input name="xp" type="number" min="0" max="200" value="' + s.xp + '"></label>' + (s.state === 'pending' ? '<button class="primary" name="state" value="' + (s.kind === 'game' ? 'reviewed' : 'approved') + '">' + (s.kind === 'game' ? 'Marcar como analisado' : 'Editar e aprovar') + '</button><button class="outline" name="state" value="rejected">Rejeitar</button><button class="outline" name="state" value="duplicate">Duplicado</button>' : '') + '</form>').join('') || '<p>Nenhuma sugestão.</p>';
    if (!moderationDialog.open)
        moderationDialog.showModal();
}
catch (e) {
    toast(e.message);
} }
moderationDialog.addEventListener('submit', async (e) => { const f = e.target.closest('[data-moderate]'); if (!f)
    return; e.preventDefault(); const values = new FormData(f); try {
    await community('moderate', { id: f.dataset.moderate, state: e.submitter.value, title: values.get('title'), description: values.get('description'), xp: Number(values.get('xp')) });
    await loadModeration();
}
catch (error) {
    toast(error.message);
} });
const privateList = document.createElement('section');
privateList.innerHTML = '<h3>Amigos e casais</h3><p>Conversas individuais só podem ser lidas pelos dois participantes.</p><label for="privateTarget">Iniciar conversa com amigo</label><select id="privateTarget"></select><div class="play-actions"><button class="outline" id="newPrivateChat">Conversa individual</button><button class="outline" id="newCoupleChat">Conversa entre casais</button></div><div id="privateChats"></div>';
document.getElementById('chatView').append(privateList);
async function loadPrivateChats() { if (!account)
    return; try {
    const r = await community('chats');
    document.getElementById('privateTarget').innerHTML = (socialState?.friends || []).filter(p => p.relationship === 'friends').map(p => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join('');
    document.getElementById('privateChats').innerHTML = r.items.map(c => '<button class="private-chat-row" data-private-chat="' + c.id + '"><span class="social-avatar">♡</span><span><b>' + c.people.filter(p => p.user_id !== account.user.id).map(p => esc(p.name)).join(' e ') + '</b><small> · ' + (c.kind === 'direct' ? 'Individual' : 'Entre casais') + '</small></span> ›</button>').join('') || '<p>Nenhuma conversa ainda.</p>';
}
catch (e) {
    toast(e.message);
} }
for (const [id, kind] of [['newPrivateChat', 'direct'], ['newCoupleChat', 'couples']])
    document.getElementById(id).onclick = async () => { try {
        const r = await community('chat-create', { kind, target: document.getElementById('privateTarget').value });
        await openPrivateChat(r.id);
    }
    catch (e) {
        toast(e.message);
    } };
document.addEventListener('click', e => { const b = e.target.closest('[data-private-chat]'); if (b)
    openPrivateChat(b.dataset.privateChat); });
async function openPrivateChat(id) { privateChatId = id; pendingPrivate = null; privateDialog.querySelector('.dialog-body').innerHTML = '<p>Apenas os participantes desta conversa têm acesso.</p><div id="privateMessages"></div><form id="privateSend"><label for="privateText">Mensagem</label><textarea id="privateText" maxlength="1500" required></textarea><button class="primary">Enviar</button><p id="privateStatus" role="status"></p></form>'; await refreshPrivate(); privateDialog.showModal(); document.getElementById('privateSend').onsubmit = async (e) => { e.preventDefault(); e.submitter.disabled = true; const text = document.getElementById('privateText').value; pendingPrivate = pendingPrivate?.text === text ? pendingPrivate : { messageId: crypto.randomUUID(), text }; try {
    await community('chat-send', { id: privateChatId, ...pendingPrivate });
    document.getElementById('privateText').value = '';
    pendingPrivate = null;
    await refreshPrivate();
}
catch (error) {
    document.getElementById('privateStatus').textContent = error.message;
}
finally {
    e.submitter.disabled = false;
} }; }
async function refreshPrivate() { if (!privateChatId || privateChatBusy)
    return; privateChatBusy = true; try {
    const id = privateChatId, r = await community('messages&id=' + encodeURIComponent(id));
    if (id !== privateChatId)
        return;
    document.getElementById('privateMessages').innerHTML = r.messages.map(m => '<div class="private-message ' + (m.author === account.user.id ? 'mine' : '') + '">' + esc(m.body) + '<small>' + new Date(m.created_at).toLocaleString('pt-BR') + '</small></div>').join('') || '<p>Envie a primeira mensagem.</p>';
}
catch (e) {
    toast(e.message);
    if ([401, 403].includes(e.status))
        privateDialog.close();
}
finally {
    privateChatBusy = false;
} }
privateDialog.addEventListener('close', () => { privateChatId = null; pendingPrivate = null; privateDialog.querySelector('.dialog-body').textContent = ''; if(account&&currentView==='chat')loadPrivateChats(); });
const oldView = view;
view = function (name, button) { oldView(name, button); if (name === 'chat')
    loadPrivateChats(); if (name === 'feed')
    loadStories(); if (name === 'game')
    loadCatalog(); };
const oldClear = clearSocial;
clearSocial = function () { communityEpoch++; oldClear(); playRoom = null; playState = null; storyState = []; privateChatId = null; for (const d of [playDialog, storyDialog, storyViewer, suggestDialog, moderationDialog, privateDialog])
    d.close(); document.getElementById('privateChats').textContent = ''; document.getElementById('playRooms').textContent = ''; document.getElementById('playGames').textContent = ''; };
setInterval(async () => { if (!account || document.hidden)
    return; if (playDialog.open && playRoom && !playRoom.content?.truthVersion && !playBusy) {
    playBusy = true;
    try {
        const s = await community('play-heartbeat', { id: playRoom.id });
        if (playRoom && s.id === playRoom.id) {
            playRoom = s;
            renderRoom();
        }
    }
    catch (e) {
        toast(e.message);
    }
    finally {
        playBusy = false;
    }
} if (privateDialog.open)
    refreshPrivate(); }, 5000);
setInterval(() => { if (account && !document.hidden && currentView === 'feed')
    loadStories(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.hidden) {
    if (storyViewer.open)
        storyViewer.close();
    if (storyDialog.open)
        storyDialog.close();
} });
const adultHero = document.createElement('section');
adultHero.className = 'adult-space-hero';
adultHero.innerHTML = '<div class="eyebrow">SEU ESPAÇO PRIVADO</div><h2>Espaço +18</h2><p>Conexão, carinho e novas experiências, no ritmo de vocês.</p><div class="adult-space-categories"><button class="primary" id="adultChallenges">♡ Desafios</button><button class="primary" id="adultGames">⚄ Jogos</button><button class="outline" id="adultPrivate">♡ Entre nós</button></div>';
document.getElementById('gameView').prepend(adultHero);
document.getElementById('adultChallenges').onclick = () => gamePanel('challenges');
document.getElementById('adultGames').onclick = () => { if (!gameState?.adult) {
    toast('Confirme sua maioridade nas preferências abaixo.');
    return;
} gamePanel('play'); playSection.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
document.getElementById('adultPrivate').onclick = () => view('intimacy');
const previousSocialPerson = socialPerson;
socialPerson = function (p, manage = false) { const html = previousSocialPerson(p, manage); return p.relationship === 'friends' ? html.slice(0, -6) + '<button class="outline" data-private-target="' + esc(p.id) + '">Mensagem</button></div>' : html; };
document.addEventListener('click', async (e) => { const b = e.target.closest('[data-private-target]'); if (!b)
    return; try {
    const r = await community('chat-create', { kind: 'direct', target: b.dataset.privateTarget });
    await openPrivateChat(r.id);
}
catch (error) {
    toast(error.message);
} });
