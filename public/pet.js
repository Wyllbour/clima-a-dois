/* Original vector characters. All persistent state and care rules come from the server. */
(() => {
 const page=$('petView');
 page.innerHTML=`<div class="pet-top"><button class="pet-back" type="button" onclick="view('diversao')" aria-label="Voltar para Diversão">‹</button><div><span class="pet-eyebrow">UM COMPANHEIRO PARA O SEU DIA</span><h1>Meu bichinho <span aria-hidden="true">♡</span></h1></div></div><p id="petOffline" class="pet-offline" hidden>Sem conexão. Esta é uma prévia do último estado. Os cuidados só serão confirmados ao reconectar.</p><p id="petStatus" class="pet-status" role="status" aria-live="polite"></p><button id="petRetry" class="outline" hidden>Tentar novamente</button><div id="petContent" aria-busy="false"></div>`;

 let tab="room",memoryTimer=null;
 let snapshot=null,owner=null,sequence=0,loading=false,busy=false,pending=null,lastLoad=0,styleLoaded=false,loaded=false;
 const content=$('petContent'),status=$('petStatus');
 const labels={feed:'Alimentar',play:'Brincar',clean:'Dar banho'};
 const art=(kind,accessory='none',sleeping=false,color='original')=>window.petDrawing(kind,accessory,sleeping,color);
 let assetsPromise=null;
 function assets(){if(!assetsPromise)assetsPromise=Promise.all(['/pet-art.js?v=1','/pet-panels.js?v=1'].map(src=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar as ilustrações. Tente novamente.'));};document.head.append(script);}))).catch(error=>{assetsPromise=null;throw error;});return assetsPromise;}
 function adoption(){
  content.innerHTML=`<div class="pet-welcome"><span class="pet-pill">UM NOVO COMEÇO</span><h2>Cuide do seu companheirinho!</h2><p>Quatro jeitos de fazer companhia. Escolha quem vai morar no seu cantinho.</p></div><form id="petAdopt"><fieldset class="pet-species pet-four-species"><legend>Quem vai morar com você?</legend>${snapshot.catalog.species.map((pet,i)=>`<label><input type="radio" name="kind" value="${pet.id}" ${i===0?'checked':''}><span>${art(pet.id)}<b>${pet.name}</b></span></label>`).join('')}</fieldset><div class="pet-adopt-footer"><label for="petName">Como vai se chamar?</label><input id="petName" name="name" required minlength="2" maxlength="40" placeholder="Um nome cheio de carinho" autocomplete="off"><p class="pet-hint">De 2 a 20 caracteres. A espécie é mantida; o nome e a cor podem mudar depois.</p><label for="petAdoptColor">Cor do seu companheiro</label><select id="petAdoptColor" name="color">${snapshot.catalog.colors.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}</select><button class="primary" type="submit">Adotar meu bichinho ♡</button></div></form><p class="pet-note">50 moedas virtuais de boas-vindas. Sem compras com dinheiro, transferências ou publicações automáticas.</p>`;
  $('petAdopt').onsubmit=e=>{e.preventDefault();send({action:'adopt',...Object.fromEntries(new FormData(e.target))});};
 }
 function render(){
  clearTimeout(memoryTimer);
  if(!snapshot?.pet){adoption();return;}
  const p=snapshot.pet,mood=p.sleeping?'Sonhando com você':p.mood==='needs-care'?'Um pouquinho de cuidado cai bem':'Feliz por ter você por perto';
  const tabs={room:'Quarto',shop:'Loja',inventory:'Inventário',quests:'Missões',memory:'Memória',growth:'Evolução'};
  const meter=(key,icon,title)=>`<div class="pet-meter"><span>${icon} ${title}</span><strong>${p[key]}<small>/100</small></strong><progress max="100" value="${p[key]}" aria-label="${title}: ${p[key]} de 100"></progress></div>`;
  const care=(action,icon)=>`<button type="button" data-pet-action="${action}" ${p.sleeping?'disabled':''}><span aria-hidden="true">${icon}</span><b>${labels[action]}</b><small>${action==='feed'?'Um mimo gostoso':action==='play'?'Um momento junto':'Patinhas limpinhas'}</small></button>`;
  const room=`<div class="pet-layout"><div><div class="pet-scene pet-theme-${p.theme}"><div class="pet-scene-top"><span class="pet-pill">${esc(p.stage)} · Nível ${p.level}</span><span class="pet-scene-heart" aria-hidden="true">♡</span></div><div class="pet-cloud pet-cloud-one"></div><div class="pet-cloud pet-cloud-two"></div><div class="pet-sun" aria-hidden="true"></div><div class="pet-scenery" aria-hidden="true"><span>✿</span><span>✿</span><span>✿</span></div><div class="pet-avatar">${art(p.kind,p.accessory,p.sleeping,p.color)}</div><div class="pet-scene-caption"><h2>${esc(p.name)}</h2><p>${mood}</p></div></div><div class="pet-care" aria-label="Cuidados do bichinho">${care('feed','🥣')}${care('play','🎾')}${care('clean','🫧')}<button type="button" data-pet-action="${p.sleeping?'wake':'sleep'}"><span aria-hidden="true">${p.sleeping?'☀️':'🌙'}</span><b>${p.sleeping?'Acordar':'Descansar'}</b><small>Um soninho gostoso</small></button></div><p class="pet-note">🥣 ${p.foodStock} porções guardadas · Recuperação gratuita se a fome apertar.<br>Seu bichinho não morre nem desaparece por ausência.</p></div><aside class="pet-details"><section class="pet-panel"><h2>Como estou hoje</h2><div class="pet-meters">${meter('food','🥣','Saciedade')}${meter('joy','♡','Alegria')}${meter('hygiene','✦','Higiene')}${meter('energy','☀','Energia')}</div></section><section class="pet-panel"><h2>Pequenos cuidados, grandes laços</h2><p>${p.xp} XP do bichinho · ${p.activeDays} dias com cuidados</p><p>Três porções gratuitas por dia e um mimo diário para seu cantinho.</p><button class="outline" type="button" data-pet-tab="quests">Ver missões e mimos</button><button class="outline" type="button" data-pet-tab="inventory">Decorar e personalizar</button></section><section class="pet-panel"><h2>Um momento para brincar</h2><p>Encontre os pares no jogo da Memória e ganhe pequenos mimos, até cinco partidas por dia.</p><button class="outline" type="button" data-pet-tab="memory">Jogar Memória</button></section></aside></div>`;
  content.innerHTML=`<div class="pet-balance"><span><b>${esc(p.name)}</b> · ${esc(p.stage)}</span><strong aria-label="${p.coins} ClimaCoins">✦ ${p.coins} <small>ClimaCoins</small></strong></div><nav class="pet-tabs" aria-label="Opções do bichinho">${Object.entries(tabs).map(([id,label])=>`<button type="button" data-pet-tab="${id}" aria-pressed="${id===tab}">${label}</button>`).join('')}</nav><div id="petPanel">${tab==='room'?room:window.petPanelHTML(tab,snapshot)}</div><p class="pet-note">Moedas e XP exclusivos do bichinho. Sem valor em dinheiro. Visitas de amigos chegam em uma próxima etapa.</p>`;
  if($('petCustomize')){
   $('petTheme').value=p.theme;$('petAccessory').value=p.accessory;$('petColor').value=p.color;
   $('petCustomize').onsubmit=e=>{e.preventDefault();send({action:'customize',...Object.fromEntries(new FormData(e.target))});};
  }
  if($('petMotion')){$('petMotion').checked=page.classList.contains('pet-reduce-motion');$('petMotion').onchange=e=>{page.classList.toggle('pet-reduce-motion',e.target.checked);try{localStorage.setItem('clima-pet-reduce-motion',String(e.target.checked));}catch{}};}
  if(tab==='memory'&&snapshot.memory?.second!==null&&snapshot.memory?.second!==undefined){const user=account?.user.id;memoryTimer=setTimeout(()=>{if(account?.user.id===user&&currentView==='pet'&&tab==='memory')load({quiet:true});},Math.max(100,snapshot.memory.hideAt-snapshot.serverTime+150));}
  content.querySelectorAll('button:disabled').forEach(b=>b.dataset.intrinsicDisabled='true');
  lock(busy);
 }
 function lock(value){busy=value;page.setAttribute('aria-busy',String(value));content.querySelectorAll('button:not([data-pet-tab]),input,select').forEach(el=>el.disabled=el.dataset.intrinsicDisabled==='true'||!navigator.onLine||value||!!pending||!!snapshot?.pet?.sleeping&&['feed','play','clean'].includes(el.dataset.petAction));}
 async function load({quiet=false}={}){
  if(!ready||!account||loading||busy||pending)return;const user=account.user.id,token=++sequence;owner=user;loading=true;if(!quiet)status.textContent='Preparando seu cantinho…';content.setAttribute('aria-busy','true');$('petRetry').hidden=true;
  try{await assets();const result=await request('pet');if(token!==sequence||account?.user.id!==user)return;const previous=snapshot; snapshot=result;lastLoad=Date.now();loaded=true;
   // Do not adopt a newer revision behind an unsaved form: the explicit save
   // must still detect a concurrent change rather than overwrite unseen edits.
   const editing=quiet&&previous&&content.contains(document.activeElement)&&document.activeElement.matches('input,select');
   if(editing)snapshot=previous;else render();if(!quiet)status.textContent='';
  }catch(error){if(token===sequence&&account?.user.id===user){status.textContent=error.message;$('petRetry').hidden=false;}}
  finally{if(token===sequence){loading=false;content.setAttribute('aria-busy','false');}}
 }
 async function send(action){
  if(busy||!account)return;const user=account.user.id,token=++sequence;owner=user;
  const command=pending||{...action,version:snapshot?.version||0,eventId:crypto.randomUUID()};pending=command;lock(true);status.textContent='Salvando seu cuidado…';$('petRetry').hidden=true;
  try{const result=await request('pet','POST',command);if(token!==sequence||account?.user.id!==user)return;
   if(!snapshot||result.version>=snapshot.version)snapshot=result;pending=null;render();status.textContent=result.message;lastLoad=Date.now();
  }catch(error){if(token!==sequence||account?.user.id!==user)return;status.textContent=error.message;
   if(error.status&&error.status<500){pending=null;if(error.status===409){lock(false);await load();status.textContent=error.message;}}else{$('petRetry').hidden=false;status.textContent='Não foi possível confirmar o cuidado. Toque em Tentar novamente para conferir, sem duplicar.';}
  }finally{if(token===sequence)lock(false);}
 }
 content.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.petTab){tab=b.dataset.petTab;render();return;}if(b.dataset.petAction)send({action:b.dataset.petAction});else if(b.dataset.petBuy)send({action:'purchase',itemId:b.dataset.petBuy});else if(b.dataset.petClaim)send({action:'claim-quest',questId:b.dataset.petClaim});else if(b.hasAttribute('data-pet-flip'))send({action:'memory-flip',gameId:snapshot.memory.id,index:Number(b.dataset.petFlip)});else if(b.hasAttribute('data-pet-new-memory'))send({action:'memory-start',restart:true});});
 $('petRetry').onclick=()=>pending?send(pending):load();
 const baseView=view;view=function(name,button){baseView(name,button);if(name==='pet'){
  if(!styleLoaded){const style=document.createElement('link');style.rel='stylesheet';style.href='/pet.css?v=2';document.head.append(style);styleLoaded=true;}
  if(owner!==account?.user.id){snapshot=null;loaded=false;content.textContent='';}if(!loaded||Date.now()-lastLoad>15000)load();
 }};
 const clear=clearSocial;clearSocial=function(){clearTimeout(memoryTimer);tab='room';++sequence;snapshot=null;owner=null;pending=null;busy=false;loading=false;loaded=false;lastLoad=0;content.textContent='';status.textContent='';page.hidden=true;clear();};
 try{page.classList.toggle('pet-reduce-motion',localStorage.getItem('clima-pet-reduce-motion')==='true');}catch{}
 const offline=()=>{$('petOffline').hidden=navigator.onLine;if(loaded)lock(busy);};window.addEventListener('offline',offline);window.addEventListener('online',offline);offline();
 const refresh=()=>{if(currentView==='pet'&&!document.hidden&&Date.now()-lastLoad>15000)load({quiet:true});};
 window.addEventListener('focus',refresh);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
 if(ready&&currentView==='pet')view('pet');
 setInterval(()=>{if(currentView==='pet'&&!document.hidden&&!busy&&!pending)refresh();},60000);
})();
