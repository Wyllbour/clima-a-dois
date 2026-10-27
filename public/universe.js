/* Phase A: navigation and truthful module status; no adult profile or match API. */
(() => {
 const aliases = new Set(['game', 'intimacy', 'privado', 'nos', '+18', 'jogos']);
 const paths = {pet:'/diversao/bichinho',feed:'/feed',diversao:'/diversao',calendar:'/calendario',universe:'/universo',privateArea:'/universo/privada-18',chat:'/chat',settings:'/cantinho'};
 const root = $('universeView');
 let navigating = false, initial = true;
 const baseView = view;
 view = function(name, button) {
  const legacy = aliases.has(name);
  if (legacy) name = 'privateArea';
  baseView(name, button);
  $('universeLegacy').hidden = !legacy && !new URLSearchParams(location.search).has('sala');
  document.body.classList.remove('adult-suite');
  if (!navigating && ready && paths[name] && location.pathname !== paths[name]) {
   history.pushState({...history.state,climaUniverseView:name},'',paths[name]);
  }
 };
 function route() {
  const path = location.pathname.replace(/\/$/,'') || '/';
  if (path === '/notificacoes') return;
  const name = Object.keys(paths).find(name => paths[name] === path);
  navigating = true;
  try { if (name) view(name); else if (['/privado','/+18','/nos','/jogos'].includes(path)) view('game'); else if (!initial) view('feed'); }
  finally { navigating = false; initial = false; }
 }
 root.addEventListener('click',event => {
  const button = event.target.closest('[data-universe-action]');
  if (!button) return;
  if (button.dataset.universeAction === 'search') openSocialSection('search');
  if (button.dataset.universeAction === 'private') view('privateArea');
 });
 const oldTarget = navigateNotificationTarget;
 navigateNotificationTarget = async function(target) {
  if (['private-area','private-room','room','activity','activities'].includes(target.type)) {
   view('privateArea'); $('universeLegacy').hidden = false; return;
  }
  return oldTarget(target);
 };
 // Legacy callers must not reopen dialogs after a notification or stale inline link.
 window.privateGames = {open:async()=>{view('privateArea');$('universeLegacy').hidden=false;},get active(){return false;}};
 window.addEventListener('popstate',()=>{if(ready)route();});
 const oldClear = clearSocial;
 clearSocial = function() { initial = true; oldClear(); };
 const oldUpdate = updateAccount;
 updateAccount = function() { oldUpdate(); if(initial && ready)route(); };
 if (ready) route();
})();
