// Presentation for the existing adult catalog. All permissions and rewards remain server-side.
(() => {
  const root = $('gameView');
  let panel = 'home';
  const categories = [
    ['Desafios', 'Mais intimidade e conexão', '♥', 'challenges'],
    ['Fantasias', 'Deixe a imaginação fluir', '✦', 'Fantasias'],
    ['Kamasutra', 'Descobertas a dois', '♡', 'Kamasutra'],
    ['Jogos', 'Brincadeiras para dois', '⚄', 'play'],
    ['Acessórios', 'Um toque de novidade', '∞', 'Acessórios'],
    ['Surpresas', 'Ideias para momentos únicos', '♧', 'Surpresa']
  ];
  adultHero.remove();
  const home = document.createElement('div');
  home.id = 'adultHome';
  home.innerHTML = `<section class="adult-banner"><div class="adult-banner-copy"><span class="adult-lock"><svg aria-hidden="true" width="20" height="24" viewBox="0 0 24 28" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="15" rx="3"/><path d="M7 11V7a5 5 0 0 1 10 0v4m-5 6v4"/></svg> +18</span><h1>Espaço +18</h1><p>Explorem juntos novas experiências,<br>desafios e descobertas.</p><button class="adult-cta" data-adult-panel="challenges">Explorar agora <span>›</span></button></div><div class="adult-banner-note">♡<span>Aqui, o foco é a conexão<br>e a intimidade de vocês.</span></div><span class="adult-heart" aria-hidden="true">♡</span></section>
    <div class="adult-heading"><h2>Categorias</h2><button class="text-button" data-adult-panel="experiences">Ver todas ›</button></div>
    <div class="adult-categories">${categories.map(([name, text, icon, target], i) => `<button class="adult-category adult-art-${i}" data-adult-category="${target}"><span class="adult-category-icon" aria-hidden="true">${icon}</span><strong>${name}</strong><small>${text}</small><span class="adult-arrow" aria-hidden="true">›</span></button>`).join('')}</div>
    <div class="adult-heading"><h2>Sugestões para vocês</h2><button class="text-button" data-adult-panel="experiences">Ver todas ›</button></div><div id="adultSuggestions" class="adult-suggestions"></div>
    <button class="adult-random" id="adultRandom"><span aria-hidden="true">⤨</span><div><strong>Descoberta aleatória</strong><small>Deixe o Clima a Dois escolher uma experiência para vocês.</small></div><b aria-hidden="true">›</b></button>
    <div class="adult-home-tools"><button class="text-button" data-adult-panel="history">♡ XP e conquistas</button><button class="text-button" id="adultSettings">Preferências +18</button><button class="text-button" id="adultIntimacy">Entre nós</button></div>`;
  root.prepend(home);
  const back = document.createElement('button');
  back.className = 'adult-back'; back.textContent = '‹ Espaço +18'; back.onclick = () => gamePanel('home');
  root.prepend(back);
  const previousPanel = gamePanel;
  gamePanel = function(name) {
    if (!gameState?.adult && name !== 'home') {
      toast('Confirme sua maioridade para acessar esta área.');
      $('gamePreferences').scrollIntoView({block:'center'}); return;
    }
    panel = name;
    previousPanel(name);
    root.dataset.adultPanel = name;
    home.hidden = name !== 'home'; back.hidden = name === 'home';
    document.body.classList.toggle('adult-games', currentView === 'game' && name === 'play');
    if (name === 'preferences') $('gamePreferences').scrollIntoView({block:'center'});
  };
  const oldRender = renderGame;
  renderGame = function() { oldRender(); renderSuggestions(); root.classList.toggle('adult-confirmed', !!gameState?.adult); };
  function renderSuggestions() {
    const items = (gameState?.catalog || []).slice(0,3);
    $('adultSuggestions').innerHTML = items.length ? items.map((x,i) => `<article class="adult-suggestion adult-art-${i}"><span class="adult-suggestion-icon" aria-hidden="true">${['♡','✦','♥'][i]}</span><button class="adult-favorite" data-game-action="favorite" data-id="${esc(x.id)}" aria-label="Favoritar ${esc(x.title)}" aria-pressed="${!!x.favorite}">${x.favorite?'♥':'♡'}</button><button class="adult-open-experience" data-adult-experience="${esc(x.id)}"><strong>${esc(x.title)}</strong><small>${esc(x.category)}</small></button></article>`).join('') : '<div class="adult-empty"><span aria-hidden="true">♡</span><div><b>O próximo momento começa com vocês</b><p>Explore as experiências disponíveis ou crie uma ideia no catálogo privado do casal.</p><button class="text-button" data-adult-panel="experiences">Explorar experiências ›</button></div></div>';
  }
  function openExperience(id) {
    const item = gameState?.catalog.find(x => x.id === id); if (!item) return;
    $('experienceSearch').value = item.title; $('experienceFilter').value = 'all'; $('experienceDifficulty').value = 'all';
    gamePanel('experiences'); renderGameExperiences();
  }
  document.addEventListener('click', event => {
    const b = event.target.closest('[data-adult-panel],[data-adult-category],[data-adult-experience]'); if (!b) return;
    if (b.dataset.adultExperience) { openExperience(b.dataset.adultExperience); return; }
    const target = b.dataset.adultPanel || b.dataset.adultCategory;
    if (['home','challenges','experiences','play','history'].includes(target)) {
      if (target === 'experiences') { $('experienceSearch').value=''; $('experienceFilter').value='all'; $('experienceDifficulty').value='all'; }
      gamePanel(target); if(target==='experiences') renderGameExperiences();
    } else {
      $('experienceSearch').value = target; $('experienceFilter').value='all'; $('experienceDifficulty').value='all';
      $('experienceCategory').value = target;
      gamePanel('experiences'); renderGameExperiences();
    }
  });
  $('adultRandom').onclick = () => {
    if (!gameState?.adult) { gamePanel('experiences'); return; }
    const items = gameState.catalog || [];
    if (!items.length) { gamePanel('experiences'); toast('Adicionem uma experiência ao catálogo privado para sortear.'); return; }
    const n = crypto.getRandomValues(new Uint32Array(1))[0]; openExperience(items[n % items.length].id);
  };
  $('adultSettings').onclick = () => gamePanel('preferences');
  $('adultIntimacy').onclick = () => view('intimacy');
  const previousView = view;
  view = function(name,button) {
    previousView(name,button);
    if(name==='game') gamePanel('home');
    document.body.classList.toggle('adult-games', name==='game' && panel==='play');
  };
  // Keep existing game actions and favorites, with new artwork and honest empty states.
  const oldPlay = renderPlay;
  renderPlay = function() {
    oldPlay();
    document.querySelectorAll('#playGames .play-card').forEach((card,i) => {
      const game = card.querySelector('[data-play-game]')?.dataset.playGame;
      card.dataset.gameArt = game || String(i);
    });
    if(playState && !$('playGames').children.length) $('playGames').innerHTML='<p class="adult-game-empty">Nenhum jogo encontrado com estes filtros.</p>';
  };
  playSection.querySelector('.play-heading').insertAdjacentHTML('afterbegin','<button class="adult-game-back" aria-label="Voltar ao Espaço +18">‹</button>');
  playSection.querySelector('.adult-game-back').onclick = () => gamePanel('home');
  playSection.querySelector('.play-hero').innerHTML='<div><b>Diversão, conexão<br>e novas experiências</b><p>Jogos interativos para criar<br>momentos únicos a dois.</p></div><button class="adult-game-idea" id="adultGameIdea"><span>♧</span><div><strong>Tem uma ideia diferente?</strong><small>Envie sua sugestão para análise<br>da nossa equipe.</small></div><b>›</b></button>';
  $('adultGameIdea').onclick = () => suggest('game');
  const clear = clearSocial;
  clearSocial = function() { clear(); document.body.classList.remove('adult-games'); $('adultSuggestions').textContent=''; panel='home'; root.dataset.adultPanel='home'; home.hidden=false; back.hidden=true; };
  renderSuggestions(); gamePanel('home');
})();
