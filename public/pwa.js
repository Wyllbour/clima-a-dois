/* Installation preferences only. Private application data never enters storage. */
(() => {
    let deferred = null, installed = false, eligible = false, snoozed = false;
    const memory = {};
    const read = k => { try {
        return localStorage.getItem(k) || memory[k];
    }
    catch {
        return memory[k];
    } };
    const save = (k, v) => { memory[k] = v; try {
        localStorage.setItem(k, v);
    }
    catch { } };
    const standalone = () => installed || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
    function mode() { const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); return standalone() ? 'installed' : /Instagram|FBAN|FBAV|WhatsApp|Line\//i.test(ua) ? 'inapp' : ios ? 'ios' : deferred ? 'prompt' : /Android/i.test(ua) ? 'android' : 'desktop'; }
    const banner = document.createElement('aside');
    banner.id = 'pwaBanner';
    banner.hidden = true;
    banner.setAttribute('aria-label', 'Instalar aplicativo');
    banner.innerHTML = '<img src="/icon-192.png?v=1" width="42" height="42" alt=""><div><b>Nosso cantinho, a um toque de distância ♡</b><p>Adicione o aplicativo à tela inicial.</p><button class="primary" data-install>Como instalar</button> <button class="outline" data-snooze>Agora não</button></div>';
    document.querySelector('#feedView').append(banner);
    const guide = document.createElement('dialog');
    guide.className = 'community-dialog';
    guide.innerHTML = '<h2>Tenha o aplicativo na tela inicial</h2><div id="installSteps"></div><p id="installCopyStatus" role="status"></p><button class="outline" data-copy-link>Copiar link</button> <button class="outline" data-never>Não mostrar novamente</button> <button class="primary" data-close>Continuar no site</button>';
    document.body.append(guide);
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'outline';
    menu.textContent = 'Instalar aplicativo';
    document.querySelector('#accountSettings').append(menu);
    function render() { const m = mode(); menu.textContent = m === 'installed' ? 'Aplicativo aberto pela tela inicial' : 'Instalar aplicativo'; menu.disabled = m === 'installed'; banner.hidden = !eligible || !window.navigator.onLine || document.body.classList.contains('locked') || snoozed || read('pwa_install_never_show') === '1' || Number(read('pwa_install_snooze_until') || 0) > Date.now() || ['installed', 'desktop'].includes(m); banner.querySelector('[data-install]').textContent = m === 'prompt' ? 'Instalar aplicativo' : 'Como instalar'; }
    function snooze() { snoozed = true; save('pwa_install_snooze_until', String(Date.now() + 7 * 86400000)); render(); }
    async function open() {
        if (mode() === 'installed')
            return;
        if (mode() === 'prompt') {
            const event = deferred;
            deferred = null;
            try {
                await event.prompt();
                const choice = await event.userChoice;
                if (choice.outcome === 'accepted')
                    installed = true;
                else
                    snooze();
            }
            catch {
                snooze();
            }
            render();
            return;
        }
        const m = mode();
        document.getElementById('installSteps').innerHTML = m === 'inapp' ? '<p>Você já pode usar o aplicativo por aqui. Para instalar, abra o menu do aplicativo onde recebeu o link e escolha abrir no navegador do celular. Se necessário, copie o link e cole no Safari ou no navegador padrão.</p>' : m === 'ios' ? '<p>Instale sem usar a App Store.</p><ol><li>No Safari, toque em Compartilhar (ou menu da página → Compartilhar).</li><li>Escolha Adicionar à Tela de Início.</li><li>Se aparecer, ative Abrir como App da Web e toque em Adicionar.</li><li>Abra pelo novo ícone.</li></ol><p>Em outros navegadores, procure a opção no menu Compartilhar; se não estiver disponível, abra este link no Safari.</p>' : '<p>Abra o menu do navegador e procure Instalar aplicativo ou Adicionar à tela inicial. Se a opção não estiver disponível, continue usando o site normalmente.</p>';
        guide.showModal();
    }
    banner.querySelector('[data-install]').onclick = open;
    menu.onclick = open;
    banner.querySelector('[data-snooze]').onclick = snooze;
    guide.querySelector('[data-close]').onclick = () => guide.close();
    guide.querySelector('[data-never]').onclick = () => { save('pwa_install_never_show', '1'); render(); guide.close(); };
    guide.querySelector('[data-copy-link]').onclick = async () => { try {
        await navigator.clipboard.writeText(location.href);
        document.getElementById('installCopyStatus').textContent = 'Link copiado.';
    }
    catch {
        const input = document.createElement('input');
        input.value = location.href;
        input.readOnly = true;
        document.getElementById('installCopyStatus').replaceChildren(input);
        input.select();
    } };
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; render(); });
    addEventListener('appinstalled', () => { installed = true; deferred = null; render(); });
    new MutationObserver(() => { eligible = !document.body.classList.contains('locked'); render(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    addEventListener('online', render);
    addEventListener('offline', render);
    if ('serviceWorker' in navigator)
        addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { }));
    render();
})();
