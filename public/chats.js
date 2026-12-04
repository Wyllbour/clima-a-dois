/* Shared conversation layout. Message access remains enforced by both APIs. */
let chatFilter = 'all', chatItems = [], activeChatKind = 'partner', chatListBusy = false, privateSignature = '', chatRowsSignature = '';
const chatIcons = { heart: '<path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-5 5 8 15 8 15S25 10 20 5Z"/>', back: '<path d="m15 4-8 8 8 8"/>', message: '<path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>', search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>', people: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3"/>', dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 7h.01M17 7h.01M12 12h.01M7 17h.01M17 17h.01"/>', spark: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z"/>', plus: '<path d="M12 4v16M4 12h16"/>', emoji: '<circle cx="12" cy="12" r="9"/><path d="M8 9h.01M16 9h.01M8 14s1 3 4 3 4-3 4-3"/>' };
const chatIcon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + chatIcons[name] + '</svg>';
const chatTitle = document.querySelector('.chat-page-title');
chatTitle.innerHTML = '<button type="button" class="chat-title-back" onclick="view(\'feed\')" aria-label="Voltar ao Feed">' + chatIcon('back') + '</button><span class="chat-title-mark">' + chatIcon('heart') + '</span><div><h2>Conversa<span>.</span></h2><p>Suas conexões em um só lugar.</p></div><button type="button" id="chatNew" class="chat-new" aria-label="Nova conversa">' + chatIcon('plus') + '</button>';
const sidebar = document.querySelector('.chat-sidebar');
sidebar.querySelector('h3').hidden = true;
const search = document.getElementById('chatSearch');
search.placeholder = 'Buscar conversa…';
const searchBox = document.createElement('div');
searchBox.className = 'chat-searchbox';
search.before(searchBox);
searchBox.innerHTML = chatIcon('search');
searchBox.append(search);
const filters = document.createElement('div');
filters.className = 'chat-filters';
filters.setAttribute('aria-label', 'Filtrar conversas');
searchBox.after(filters);
for (const [id, label, icon] of [['all', 'Todos', 'message'], ['partner', 'Parceiro', 'heart'], ['direct', 'Amigos', 'people'], ['couples', 'Casais', 'people']]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.chatFilter = id;
    b.setAttribute('aria-pressed', String(id === 'all'));
    b.innerHTML = chatIcon(icon) + label;
    b.onclick = () => { chatFilter = id; filters.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderConversationList(); };
    filters.append(b);
}
const partnerCaption = document.createElement('p');
partnerCaption.id = 'chatPartnerCaption';
partnerCaption.className = 'chat-section-caption';
partnerCaption.innerHTML = chatIcon('heart') + 'Seu parceiro';
document.getElementById('partnerConversation').before(partnerCaption);
const partnerTime = document.createElement('time');
partnerTime.id = 'chatPartnerTime';
document.getElementById('partnerConversation').append(partnerTime);
new MutationObserver(() => { partnerTime.textContent = document.querySelector('#chatMessages .chat-bubble:last-child small')?.textContent || ''; }).observe(document.getElementById('chatMessages'), { childList: true, subtree: true });
const privateRows = document.getElementById('privateChats');
document.getElementById('chatConversationList').append(privateRows);
const composeDialog = communityDialog('chatComposeDialog', 'Nova conversa');
composeDialog.querySelector('.dialog-body').append(privateList);
privateList.querySelector('h3').hidden = true;
document.getElementById('chatNew').onclick = () => { loadPrivateChats(); composeDialog.showModal(); };
const composeStatus = document.createElement('p');
composeStatus.setAttribute('role', 'status');
privateList.append(composeStatus);
for (const [id, kind] of [['newPrivateChat', 'direct'], ['newCoupleChat', 'couples']])
    document.getElementById(id).onclick = async (event) => { event.target.disabled = true; composeStatus.textContent = ''; try {
        const result = await community('chat-create', { kind, target: document.getElementById('privateTarget').value });
        await openPrivateChat(result.id);
    }
    catch (error) {
        composeStatus.textContent = error.message;
    }
    finally {
        event.target.disabled = false;
    } };
document.querySelector('.chat-sidebar-note').textContent = 'Cada conversa tem seus próprios participantes. As mensagens individuais ficam entre quem conversa.';
const originalPartnerThread = document.createElement('div');
originalPartnerThread.id = 'partnerThreadContent';
const thread = document.querySelector('.chat-thread');
while (thread.firstChild)
    originalPartnerThread.append(thread.firstChild);
thread.append(originalPartnerThread);
const privateThread = document.createElement('div');
privateThread.id = 'privateThreadContent';
privateThread.hidden = true;
thread.append(privateThread);
const placeholder = document.createElement('div');
placeholder.id = 'chatNoSelection';
placeholder.innerHTML = '<span>' + chatIcon('message') + '</span><h3>Uma conversa faz a diferença.</h3><p>Escolha seu par ou um amigo para começar.</p>';
placeholder.hidden = true;
thread.append(placeholder);
function friendFor(id, name) { const p = socialState?.friends?.find(f => f.id === id && f.relationship === 'friends'); return p || { id, name, photo: '' }; }
function chatFaces(people) { return '<span class="chat-faces">' + people.map(p => socialAvatar(friendFor(p.user_id || p.id, p.name))).join('') + '</span>'; }
function chatClock(time) { if (!time)
    return ''; const date = new Date(time); return date.toDateString() === new Date().toDateString() ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); }
function renderConversationList() {
    if (!account)
        return;
    const q = search.value.trim().toLocaleLowerCase('pt-BR'), partner = account.couple?.partner, showPartner = !!partner && ['all', 'partner'].includes(chatFilter) && partner.name.toLocaleLowerCase('pt-BR').includes(q);
    document.getElementById('partnerConversation').hidden = !showPartner;
    partnerCaption.hidden = !showPartner;
    const list = chatItems.filter(c => (chatFilter === 'all' || chatFilter === c.kind) && c.people.some(p => p.name.toLocaleLowerCase('pt-BR').includes(q))).sort((a, b) => (b.lastMessage?.createdAt || b.created_at) - (a.lastMessage?.createdAt || a.created_at));
    const signature = JSON.stringify([account.user.id, partner?.id, partner?.name, q, chatFilter, chatItems, privateChatId, activeChatKind, (socialState?.friends || []).map(p => [p.id, p.name, p.photo, p.relationship])]);
    if (signature === chatRowsSignature)
        return;
    chatRowsSignature = signature;
    privateRows.innerHTML = (list.length ? '<p class="chat-section-caption">' + chatIcon('message') + 'Mensagens</p>' : '') + list.map(c => { const people = c.people.filter(p => p.user_id !== account.user.id); return '<button class="chat-conversation-row ' + (privateChatId === c.id ? 'selected' : '') + '" data-private-chat="' + esc(c.id) + '">' + chatFaces(people) + '<span class="chat-row-copy"><b>' + people.map(p => esc(p.name)).join(' e ') + '</b><small>' + esc(c.lastMessage?.text || (c.kind === 'couples' ? 'Conversa entre casais' : 'Envie o primeiro oi ♡')) + '</small></span><time>' + esc(chatClock(c.lastMessage?.createdAt)) + '</time></button>'; }).join('');
    const empty = document.getElementById('chatSearchEmpty');
    empty.hidden = showPartner || list.length > 0;
    empty.textContent = q ? 'Nenhuma conversa encontrada.' : chatFilter === 'partner' ? 'Vincule seu par no Cantinho para conversar a dois.' : 'Suas conversas vão aparecer aqui. Toque em + para começar.';
    if (!partner && activeChatKind === 'partner') {
        originalPartnerThread.hidden = true;
        placeholder.hidden = false;
    }
    else if (activeChatKind === 'partner') {
        originalPartnerThread.hidden = false;
        placeholder.hidden = true;
    }
}
filterChatConversation = renderConversationList;
loadPrivateChats = async function () { if (!account || chatListBusy)
    return; chatListBusy = true; try {
    const result = await community('chats');
    chatItems = result.items;
    document.getElementById('privateTarget').innerHTML = (socialState?.friends || []).filter(p => p.relationship === 'friends').map(p => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join('');
    renderConversationList();
}
catch (error) {
    toast(error.message);
}
finally {
    chatListBusy = false;
} };
const previousOpenPartner = openPartnerChat;
openPartnerChat = function () { activeChatKind = 'partner'; privateChatId = null; pendingPrivate = null; privateSignature = ''; privateThread.hidden = true; privateThread.textContent = ''; placeholder.hidden = true; originalPartnerThread.hidden = false; previousOpenPartner(); renderConversationList(); };
closePartnerChat = function () { document.getElementById('chatView').classList.remove('chat-open'); loadPrivateChats(); };
function chatShortcuts() { return '<div class="chat-shortcuts"><button type="button" data-chat-shortcut="challenges">' + chatIcon('spark') + 'Desafios</button><button type="button" data-chat-shortcut="play">' + chatIcon('dice') + 'Jogos</button></div>'; }
const partnerHeader = document.querySelector('#partnerThreadContent .chat-thread-header');
partnerHeader.insertAdjacentHTML('afterend', chatShortcuts());
const emojiPopover = document.createElement('div');
emojiPopover.id = 'chatEmojiPicker';
emojiPopover.className = 'chat-emoji-picker';
emojiPopover.hidden = true;
emojiPopover.setAttribute('aria-label', 'Escolher emoji');
for (const emoji of ['❤️', '💕', '😘', '🥰', '😊', '😂', '🥺', '☀️', '✨', '🎲', '👍', '💬']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = emoji;
    b.setAttribute('aria-label', 'Inserir ' + emoji);
    b.onclick = () => { const input = document.getElementById(activeChatKind === 'partner' ? 'chatText' : 'privateText'); if (!input)
        return; const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start; if (input.value.length - (end - start) + emoji.length > 1500)
        return; input.setRangeText(emoji, start, end, 'end'); input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); emojiPopover.hidden = true; };
    emojiPopover.append(b);
}
thread.append(emojiPopover);
function addEmojiControl(form) { const button = document.createElement('button'); button.type = 'button'; button.className = 'chat-emoji-toggle'; button.setAttribute('aria-label', 'Escolher emoji'); button.setAttribute('aria-controls', 'chatEmojiPicker'); button.innerHTML = chatIcon('emoji'); button.onclick = () => { emojiPopover.hidden = !emojiPopover.hidden; }; form.insertBefore(button, form.lastElementChild); }
addEmojiControl(document.getElementById('chatForm'));
document.getElementById('chatText').placeholder = 'Escreva uma mensagem…';
document.getElementById('chatText').rows = 1;
openPrivateChat = async function (id) {
    const user = account?.user.id;
    if (!chatItems.some(c => c.id === id))
        await loadPrivateChats();
    if (account?.user.id !== user)
        return;
    const chat = chatItems.find(c => c.id === id);
    if (!chat) {
        toast('Esta conversa não está disponível. Atualize a lista.');
        return;
    }
    activeChatKind = chat.kind;
    privateChatId = id;
    pendingPrivate = null;
    privateSignature = '';
    originalPartnerThread.hidden = true;
    placeholder.hidden = true;
    privateThread.hidden = false;
    const people = chat.people.filter(p => p.user_id !== account.user.id);
    privateThread.innerHTML = '<div class="chat-thread-header"><button type="button" class="chat-back" onclick="closePartnerChat()" aria-label="Voltar às conversas">‹</button>' + chatFaces(people) + '<div><h3>' + people.map(p => esc(p.name)).join(' e ') + '</h3><small>' + (chat.kind === 'couples' ? 'Conversa dos casais' : 'Conversa individual privada') + '</small></div></div>' + chatShortcuts() + '<p id="privateStatus" class="chat-state" role="status"></p><div id="privateMessages" class="chat-list" role="log" aria-label="Mensagens da conversa" aria-live="polite"></div><form id="privateSend" class="chat-composer"><label class="sr-only" for="privateText">Sua mensagem</label><textarea id="privateText" rows="1" maxlength="1500" placeholder="Escreva uma mensagem…" required></textarea><button id="privateSendBtn" class="primary" aria-label="Enviar mensagem">Enviar</button></form>';
    addEmojiControl(document.getElementById('privateSend'));
    document.getElementById('chatView').classList.add('chat-open');
    if (currentView !== 'chat')
        view('chat');
    composeDialog.close();
    document.getElementById('socialPublicProfile').close();
    renderConversationList();
    await refreshPrivate();
    document.getElementById('privateSend').onsubmit = async (event) => { event.preventDefault(); const text = document.getElementById('privateText').value.trim(); if (!text)
        return; const chatId = privateChatId; const button = event.submitter; button.disabled = true; pendingPrivate = pendingPrivate?.text === text ? pendingPrivate : { messageId: crypto.randomUUID(), text }; try {
        await community('chat-send', { id: chatId, ...pendingPrivate });
        if (chatId !== privateChatId)
            return;
        document.getElementById('privateText').value = '';
        pendingPrivate = null;
        await refreshPrivate();
        await loadPrivateChats();
    }
    catch (error) {
        const status = document.getElementById('privateStatus');
        if (status && chatId === privateChatId)
            status.textContent = error.message + ' Sua mensagem foi mantida para tentar novamente.';
    }
    finally {
        button.disabled = false;
    } };
};
refreshPrivate = async function () {
    if (!privateChatId || privateChatBusy || currentView !== 'chat')
        return;
    privateChatBusy = true;
    const id = privateChatId;
    try {
        const result = await community('messages&id=' + encodeURIComponent(id));
        if (id !== privateChatId)
            return;
        const list = document.getElementById('privateMessages');
        if (!list)
            return;
        const signature = JSON.stringify(result.messages);
        if (signature !== privateSignature) {
            const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 90 || !privateSignature;
            list.textContent = '';
            let day = '';
            for (const m of result.messages) {
                const date = new Date(m.created_at), key = date.toLocaleDateString('pt-BR');
                if (day !== key) {
                    const label = document.createElement('div');
                    label.className = 'chat-day-divider';
                    label.textContent = date.toDateString() === new Date().toDateString() ? 'Hoje' : key;
                    list.append(label);
                    day = key;
                }
                const bubble = document.createElement('div');
                bubble.className = 'chat-bubble' + (m.author === account.user.id ? ' mine' : '');
                const author = chatItems.find(c => c.id === id)?.people.find(p => p.user_id === m.author);
                if (activeChatKind === 'couples' && m.author !== account.user.id) {
                    const name = document.createElement('b');
                    name.className = 'chat-group-author';
                    name.textContent = author?.name || 'Participante';
                    bubble.append(name);
                }
                const text = document.createElement('p'), time = document.createElement('small');
                text.textContent = m.body;
                time.textContent = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                bubble.append(text, time);
                list.append(bubble);
            }
            if (!result.messages.length) {
                const empty = document.createElement('p');
                empty.className = 'chat-empty-message';
                empty.textContent = 'O primeiro oi pode virar uma boa conversa. ♡';
                list.append(empty);
            }
            privateSignature = signature;
            if (atBottom)
                list.scrollTop = list.scrollHeight;
        }
        document.getElementById('privateStatus').textContent = 'Apenas os participantes desta conversa têm acesso.';
    }
    catch (error) {
        const status = document.getElementById('privateStatus');
        if (status && id === privateChatId)
            status.textContent = error.message;
        if ([401, 403, 404].includes(error.status) && id === privateChatId) {
            privateChatId = null;
            privateThread.textContent = '';
            privateThread.hidden = true;
            placeholder.hidden = false;
            closePartnerChat();
        }
    }
    finally {
        privateChatBusy = false;
    }
};
document.addEventListener('click', event => { const b = event.target.closest('[data-chat-shortcut]'); if (!b)
    return; emojiPopover.hidden = true; view('game'); gamePanel(b.dataset.chatShortcut); });
const previousChatView = view;
view = function (name, button) { document.body.classList.toggle('in-chat', name === 'chat'); if (name !== 'chat')
    emojiPopover.hidden = true; previousChatView(name, button); if (name === 'chat') {
    renderConversationList();
} };
const previousChatContact = updateChatContact;
updateChatContact = function () { previousChatContact(); renderConversationList(); };
const previousClearChat = clearSocial;
clearSocial = function () { previousClearChat(); document.body.classList.remove('in-chat'); chatItems = []; chatRowsSignature = ''; activeChatKind = 'partner'; privateSignature = ''; privateThread.textContent = ''; privateThread.hidden = true; originalPartnerThread.hidden = false; emojiPopover.hidden = true; composeDialog.close(); document.getElementById('chatView').classList.remove('chat-open'); };
document.querySelector('.chat-title-back').onclick = () => { if (document.getElementById('chatView').classList.contains('chat-open'))
    closePartnerChat();
else
    view('feed'); };
setInterval(() => { if (account && !document.hidden && currentView === 'chat') {
    if (privateChatId)
        refreshPrivate();
    loadPrivateChats();
} }, 5000);
