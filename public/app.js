let referralFromLink=new URLSearchParams(location.search).get('convite')||'';if(!/^CLIMA-[A-Z0-9]{8,32}$/i.test(referralFromLink))referralFromLink='';
let partnerFromLink=new URLSearchParams(location.search).get('convite')||'';if(!/^[A-Z2-9]{10}$/i.test(partnerFromLink))partnerFromLink='';else partnerFromLink=partnerFromLink.toUpperCase();
const types=[['boa','☀️','De boa','#e6ae45'],['brava','🌩️','Irritado(a)','#d87694'],['doente','🤒','Doente','#6ca99c'],['cabeca','🤕','Dor de cabeça','#a68acc'],['cansada','😴','Cansado(a)','#8d9fce'],['semclima','☁️','Sem clima','#a9b8bb'],['outro','💬','Outro motivo','#c7b59c'],['triste','😢','Triste','#819bc7'],['brigou','💢','Brigou comigo','#c86c7e']];
const moodBg={boa:'#fff0d5',brava:'#fbe0e9',doente:'#e2f3ed',cabeca:'#eee5fb',cansada:'#e7ebfc',semclima:'#eef0f7',outro:'#f5e7f0',triste:'#e5edfa',brigou:'#fbe0e6'};
const $=id=>document.getElementById(id),editor={open:false,close(){this.open=false;view('calendar');},showModal(){this.open=true;view('register');}};
let partnerSticker='';
let accountEpoch=0;
let account,allData=emptyData(),data={},scope='me',currentView='feed',ready=false,refreshing=false,refreshPromise,authState='login',invite;
let selected=iso(new Date()),month=new Date(selected+'T12:00:00'),chosen=new Set(),editingVersion,editingScope;
function emptyData(){return {me:{},partner:{},us:{},legacy:{},partnerLegacy:{},perception:{},partnerPerception:{},intimacy:{},partnerIntimacy:{},versions:{}};}
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function today(){return iso(new Date());}
function esc(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fmt(k){return new Date(k+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});}
function valid(d){return d&&typeof d==='object'&&!Array.isArray(d)&&Object.entries(d).every(([k,v])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&v&&Array.isArray(v.tags)&&v.tags.length&&v.tags.every(t=>types.some(x=>x[0]===t))&&typeof v.note==='string'&&v.note.length<=1500);}
let toastTimer;
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
async function request(path,method='GET',body,retry=true){
 const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(22000)});
 if(r.status===401&&retry&&path!=='auth'){
  if(!refreshPromise)refreshPromise=(navigator.locks?navigator.locks.request('clima-session-refresh',async()=>{const check=await fetch('/api/account',{credentials:'same-origin',cache:'no-store'});if(check.ok)return;if(check.status!==401){const error=Error('A conexão está temporariamente indisponível.');error.status=503;throw error;}return request('auth','POST',{action:'refresh'},false);}):request('auth','POST',{action:'refresh'},false)).finally(()=>{refreshPromise=null;});
  await refreshPromise;return request(path,method,body,false);
 }
 const value=await r.json().catch(()=>({}));
 if(!r.ok){const error=Error(value.error||'Não foi possível concluir. Tente novamente.');error.status=r.status;throw error;}return value;
}
function pendingInvite(){try{return partnerFromLink||sessionStorage.getItem('clima-invite')||'';}catch{return partnerFromLink;}}
function rememberPartnerInvite(code){partnerFromLink=code;try{sessionStorage.setItem('clima-invite',code);}catch{}}
function clearInvite(){partnerFromLink='';try{sessionStorage.removeItem('clima-invite');}catch{}}
function showLogin(message=''){
 ++accountEpoch;document.body.classList.remove('auth-boot');
 ready=false;account=null;currentView='feed';allData=emptyData();data={};invite=null;if(typeof lockIntimacy==='function')lockIntimacy();chatCouple=null;chatSignature='';pendingChat=null;$('chatMessages').textContent='';$('chatText').value='';editor.open=false;$('notes').value='';$('history').textContent='';$('dayDetail').textContent='';$('accountEmail').textContent='';$('profileName').value='';$('inviteResult').hidden=true;document.body.classList.add('locked');authMode(referralFromLink||pendingInvite()?'signup':'login');if(typeof clearSocial==='function')clearSocial();$('authError').textContent=message;$('inviteNotice').hidden=!pendingInvite();
}
function authMode(mode){
 authState=mode;if($('referralWrap')){$('referralWrap').hidden=mode!=='signup';$('referralCode').required=mode==='signup';$('authAdult').required=mode==='signup';}$('authError').textContent='';const signup=mode==='signup',recover=mode==='recover',reset=mode==='set-password';
 $('authTitle').textContent=signup?'Começa com você.':recover?'Vamos recuperar seu acesso.':reset?'Escolha sua nova senha.':'Entre para continuar vivendo momentos especiais.';
 if(mode==='login')$('authTitle').innerHTML='Entre para<br>continuar vivendo<br><em>momentos especiais.</em>';$('authScreen').dataset.mode=mode;$('authFirstAccess').hidden=mode!=='login';$('authInviteHint').hidden=mode!=='login';$('authPassword').type='password';$('authPasswordToggle').setAttribute('aria-label','Mostrar senha');$('authPasswordToggle').setAttribute('aria-pressed','false');
 $('authSubtitle').textContent=signup?'Para entrar como par, use o convite de casal de 10 caracteres. Códigos CLIMA-… são convites de amigos.':recover?'Enviaremos as instruções para o e-mail da sua conta.':reset?'Use pelo menos 6 caracteres.':'Conecte-se, converse, compartilhe e faça o seu Clima a Dois ainda mais especial. 💕';
 if(signup&&!$('referralCode').value&&pendingInvite())$('referralCode').value=pendingInvite();
 $('authNameWrap').hidden=!signup;$('authName').required=signup;$('authEmailWrap').hidden=reset;$('authEmail').required=!reset;
 $('authPasswordWrap').hidden=recover;$('authPassword').required=!recover;$('authPassword').minLength=signup||reset?6:1;$('authPassword').placeholder=signup||reset?'Mínimo de 6 caracteres':'Senha';$('authPassword').autocomplete=signup||reset?'new-password':'current-password';
 $('authSubmitLabel').textContent=signup?'Criar minha conta':recover?'Enviar instruções':reset?'Salvar nova senha':'Entrar';$('signupLink').hidden=signup||reset;$('loginLink').hidden=mode==='login';$('recoverLink').hidden=recover||reset;
}
$('authForm').onsubmit=async e=>{
 e.preventDefault();const button=$('authSubmit');button.disabled=true;$('authError').textContent='';
 try{const inviteCode=$('referralCode').value.replace(/\s/g,'').toUpperCase(),result=await request('auth','POST',{action:authState,name:$('authName').value,email:$('authEmail').value,password:$('authPassword').value,referralCode:inviteCode,adult:$('authAdult').checked});
  if(authState==='signup'&&/^[A-Z2-9]{10}$/.test(inviteCode.replaceAll('-','')))rememberPartnerInvite(inviteCode.replaceAll('-',''));
  if(result.confirmation){authMode('login');$('authError').textContent=result.message+' Use a opção Entrar após confirmar. Não é preciso criar a conta novamente.';$('authPassword').value='';}
  else if(authState==='recover'){$('authError').textContent=result.message;$('authPassword').value='';}
  else{$('authPassword').value='';await initialize();}
 }catch(error){$('authError').textContent=error.name==='TimeoutError'?'A conexão demorou. Tente novamente.':error.message;}finally{button.disabled=false;}
};
async function initialize(){
 const epoch=++accountEpoch;
 try{const freshAccount=await request('account'),freshData=await request('entries');if(epoch!==accountEpoch)return;account=freshAccount;allData=freshData;if(!['me','partner','us','legacy'].every(k=>valid(allData[k])))throw Error('Não foi possível carregar o calendário.');
  if(typeof loadSocial==='function')loadSocial();ready=true;document.body.classList.remove('locked','auth-boot');data=allData[scope];updateAccount();render();view(currentView);$('syncStatus').textContent='♡ Calendário sincronizado';
  if(pendingInvite()&&!account.couple){$('joinCode').value=pendingInvite();await openAccountSettings();$('accountMessage').textContent='Convite de casal recebido. Confira o código e toque em Aceitar convite e vincular.';$('joinForm').scrollIntoView({block:'center'});}
 }catch(error){if(epoch!==accountEpoch)return;if([401,400,403].includes(error.status))showLogin(error.status===401?'':error.message);else if(ready){$('syncStatus').textContent='Conexão interrompida. Seus dados continuam nesta tela.';}else{document.body.classList.add('auth-boot');$('bootMessage').textContent=navigator.onLine?'Não foi possível recuperar a conexão. Tente novamente.':'Você está sem conexão. Conecte-se para recuperar sua sessão.';$('bootRetry').hidden=false;}}
}
function updateAccount(){
 $('accountName').textContent=account.user.name;$('accountEmail').textContent=account.user.email;if(document.activeElement!==$('profileName'))$('profileName').value=account.user.name;
 const pair=account.couple,partner=pair?.partner;
 $('coupleStatus').textContent=partner?'Você e '+partner.name+' estão conectados.':pair?'Seu espaço está pronto. Gere um convite para seu par.':'Vocês ainda não estão vinculados.';
 $('pairingPanel').hidden=!!partner||!['calendar','history'].includes(currentView);$('createCoupleBtn').hidden=!!pair;$('pairingTitle').textContent=pair?'Só falta seu par.':'Vamos conectar vocês?';
 $('pairingText').textContent=pair?'Seu espaço já está pronto. Gere um convite no Cantinho e compartilhe com quem divide os dias com você.':'Você já pode registrar seu dia. Crie o espaço do casal ou aceite o convite que recebeu.';
 $('inviteControls').hidden=!pair||!!partner;$('joinForm').hidden=!!pair;$('leaveCouple').hidden=!pair;document.querySelector('[data-scope="partner"]').textContent=partner?partner.name:'Seu dia';$('legacyTab').hidden=!Object.keys(allData.legacy).length&&!Object.keys(allData.partnerLegacy).length;updateScope();
}
function writable(){return scope==='me'||scope==='perception'&&!!account?.couple?.partner||scope==='legacy'&&Object.keys(allData.legacy).length>0||scope==='us'&&!!account?.couple;}
function updateScope(){
 data=(scope==='legacy'&&!Object.keys(allData.legacy).length?allData.partnerLegacy:allData[scope])||{};document.querySelectorAll('[data-scope]').forEach(b=>b.classList.toggle('active',b.dataset.scope===scope));
 $('scopeCaption').textContent=scope==='perception'?'Como você percebeu seu par hoje. Este é o seu ponto de vista e seu par pode ler. Só você pode editar.':scope==='partnerPerception'?'Como seu par percebeu você. É o ponto de vista dele(a), separado do que você relata sentir. Somente seu par pode editar.':scope==='me'?'Seu dia, nas suas palavras.':scope==='partner'?'O dia do seu par. Você pode ler; só essa pessoa pode editar.':scope==='us'?'Memórias e anotações que vocês dois podem editar.':'Registros anteriores preservados. A autoria original foi mantida sem atribuir o humor a outra pessoa.';
 $('quickPanel').hidden=currentView!=='calendar'||!writable();$('editDay').hidden=!writable();
}
function setScope(next){scope=next;updateScope();render();}
async function refreshShared(){
 if(!ready||refreshing||editor.open||document.hidden)return;refreshing=true;const epoch=accountEpoch,user=account?.user.id;
 try{const freshAccount=await request('account'),fresh=await request('entries');if(epoch!==accountEpoch||user!==account?.user.id)return;account=freshAccount;allData=fresh;updateAccount();render();if(currentView==='intimacy'&&typeof renderIntimacy==='function')renderIntimacy(true);$('syncStatus').textContent='♡ Calendário sincronizado';}
 catch(error){if(epoch!==accountEpoch)return;if(error.status===401||error.status===403)showLogin(error.message);else $('syncStatus').textContent='Sem conexão — toque para tentar novamente';}finally{refreshing=false;}
}
function tags(v){return v.tags.map(t=>{const x=types.find(a=>a[0]===t);return '<span class="tag" style="--mood-bg:'+moodBg[t]+'">'+x[1]+' '+x[2]+'</span>';}).join('');}
function render(){
 const y=month.getFullYear(),m=month.getMonth();$('month').textContent=month.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});$('days').innerHTML='';
 for(let i=0;i<new Date(y,m,1).getDay();i++)$('days').append(document.createElement('div'));
 for(let n=1;n<=new Date(y,m+1,0).getDate();n++){
  const k=iso(new Date(y,m,n)),b=document.createElement('button');b.className='day'+(k===selected?' selected':'')+(k===today()?' now':'');
  if(data[k]){b.classList.add('recorded');b.style.setProperty('--mood-bg',moodBg[data[k].tags[0]]);}
  b.setAttribute('aria-label',fmt(k)+(data[k]?', '+data[k].tags.map(t=>types.find(x=>x[0]===t)[2]).join(', '):', sem registro'));b.setAttribute('aria-pressed',k===selected);
  b.innerHTML='<span>'+n+'</span><span class="dots">'+(data[k]?data[k].tags.slice(0,2).map(t=>types.find(x=>x[0]===t)[1]).join(''):'')+'</span>';b.onclick=()=>{selected=k;render();};$('days').append(b);
 }
 const entry=data[selected];$('selectedDate').textContent=fmt(selected);$('dayTitle').textContent=entry?'O clima deste dia':'Um dia, uma história.';$('editDay').textContent=entry?'Editar registro':'＋ Registrar este dia';
 const unavailable=['perception','partnerPerception'].includes(scope)&&!account?.couple?.partner||scope==='partner'&&!account?.couple?.partner||scope==='us'&&!account?.couple;
 $('dayDetail').innerHTML=entry?tags(entry)+'<p class="note">'+esc(entry.note)+'</p>':'<div class="empty"><div class="cloud">'+(unavailable?'♡':'🌤️')+'</div><p>'+(unavailable?'Vincule seu par no Cantinho para compartilhar os dias.':'Ainda sem registro por aqui.<br>Cada dia guarda uma história.')+'</p></div>';
 const list=Object.entries(data).filter(([k])=>k.startsWith(y+'-'+String(m+1).padStart(2,'0')));$('total').textContent=list.length;$('happy').textContent=list.filter(([,v])=>v.tags.includes('boa')).length;$('care').textContent=list.filter(([,v])=>v.tags.some(t=>['doente','cabeca','cansada'].includes(t))).length;renderHistory();
}
function renderHistory(){
 const filter=$('historyFilter').value,entries=Object.entries(data).filter(([,v])=>filter==='all'||v.tags.includes(filter)).sort((a,b)=>b[0].localeCompare(a[0]));
 $('history').innerHTML=entries.length?'':'<div class="empty"><span class="cloud">🗓️</span><p>Nenhum registro por aqui ainda.</p></div>';
 entries.forEach(([k,v])=>{const d=document.createElement('div');d.className='historyitem';d.innerHTML=(writable()?'<button>Editar</button>':'')+'<div class="date">'+fmt(k)+'</div><p>'+tags(v)+'</p><p class="note">'+esc(v.note)+'</p>';if(writable())d.querySelector('button').onclick=()=>edit(k);$('history').append(d);});
}
function move(n){month=new Date(month.getFullYear(),month.getMonth()+n,1);render();}
function goToday(){selected=today();month=new Date(selected+'T12:00:00');render();}
function drawChoices(){
 $('choices').innerHTML='';types.forEach(t=>{const b=document.createElement('button');b.type='button';b.className='choice'+(chosen.has(t[0])?' on':'');b.setAttribute('aria-pressed',chosen.has(t[0]));b.style.setProperty('--mood-bg',moodBg[t[0]]);b.innerHTML='<span class="choice-emoji">'+t[1]+'</span><span>'+t[2]+'</span>'+(chosen.has(t[0])?'<span class="choice-check">✓</span>':'');b.onclick=()=>{chosen.has(t[0])?chosen.delete(t[0]):chosen.add(t[0]);drawChoices();};$('choices').append(b);});
}
function loadDate(){const e=allData[editingScope][$('dateInput').value];chosen=new Set(e?.tags||[]);$('notes').value=e?.note||'';$('deleteBtn').hidden=!e;editingVersion=allData.versions?.[editingScope]?.[$('dateInput').value]??e?.version??null;drawChoices();updateRegister();}
function edit(k,preset){
 if(!ready){toast('Entre na sua conta para registrar.');return;}if(!writable()){setScope('me');toast('Você está registrando o seu dia.');}
 editingScope=scope;document.querySelector('.dialog-subtitle').textContent=editingScope==='perception'?'Como você percebeu seu par? Seu par poderá ler este registro.':'Escolha o clima e guarde o que foi importante.';$('formError').textContent='';$('dateInput').value=typeof k==='function'?k():k;loadDate();if(preset){chosen.add(preset);drawChoices();}editor.showModal();
}
$('dateInput').onchange=loadDate;
$('form').onsubmit=async e=>{
 e.preventDefault();$('formError').textContent='';if(!chosen.size&&!$('notes').value.trim()){$('formError').textContent='Escolha um clima ou escreva uma observação.';return;}if(!chosen.size)chosen.add('outro');
 const submit=$('saveBtn');submit.disabled=true;submit.textContent='Salvando…';const date=$('dateInput').value;
 try{await request('entries','PATCH',{scope:editingScope,changes:[{date,entry:{tags:[...chosen],note:$('notes').value.trim(),...(editingScope==='perception'?{sticker:allData.perception?.[date]?.sticker||''}:{})},expectedUpdatedAt:editingVersion}]});editor.close();selected=date;month=new Date(date+'T12:00:00');await refreshShared();toast('Dia salvo online.');}
 catch(error){$('formError').textContent=error.message;if(error.status===409)$('formError').textContent+=' Copie sua anotação, feche este painel e aguarde a atualização antes de editar novamente.';}finally{submit.disabled=false;submit.textContent='Salvar registro';}
};
async function removeEntry(){if(!confirm('Excluir o registro deste dia?'))return;try{await request('entries','PATCH',{scope:editingScope,changes:[{date:$('dateInput').value,entry:null,expectedUpdatedAt:editingVersion}]});editor.close();await refreshShared();toast('Registro excluído.');}catch(error){$('formError').textContent=error.message;}}
function view(name,button){currentView=name;editor.open=name==='register';$('socialFriendPhotos').hidden=!['calendar','feed'].includes(name);$('welcomePanel').hidden=name!=='calendar';const diary=['calendar','history'].includes(name);$('scopeTabs').hidden=!diary;$('scopeCaption').hidden=!diary;$('diaryTools').hidden=!diary;document.querySelector('.syncrow').hidden=!diary;$('pairingPanel').hidden=!(diary&&!account?.couple?.partner);['feed','game','calendar','history','settings','chat','intimacy','register','universe','diversao','privateArea','pet'].forEach(x=>$(x+'View').hidden=x!==name);const nav=name==='pet'?'diversao':name==='history'?'calendar':name==='privateArea'?'universe':name==='intimacy'?'game':name;document.querySelectorAll('.bottom button').forEach(b=>{const active=b.dataset.view===nav;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});updateScope();if(name==='settings'&&typeof loadSocial==='function'){setSocialTab('home');loadSocial();loadCantinhoXp();}if(name==='feed'&&typeof loadSocialFeed==='function')loadSocialFeed();if(name==='game'&&typeof loadGame==='function')loadGame();if(name==='chat'){updateChatContact();refreshChat();}if(name==='intimacy')renderIntimacy();}
function openSocialSection(tab){view('settings');setSocialTab(tab);window.scrollTo({top:0,behavior:'smooth'});}

function openCantinho(){view('settings',document.querySelector('.bottom button:last-child'));$('settingsView').scrollIntoView({behavior:'smooth',block:'start'});}
async function coupleAction(action,extra={}){
 $('accountMessage').textContent='';try{const result=await request('account','POST',{action,...extra});
  if(action==='invite'){invite=result;$('inviteResult').hidden=false;$('inviteCode').textContent=result.code;$('inviteExpiry').textContent='Válido até '+new Date(result.expiresAt).toLocaleDateString('pt-BR')+'. Gerar outro cancela este código.';await openAccountSettings();return;}
  if(action==='revoke-invite'){$('inviteResult').hidden=true;invite=null;toast('Convite cancelado.');return;}
  account=result;if(action==='join'){clearInvite();$('joinCode').value='';toast('Vocês estão conectados! ♡');}await refreshShared();
  if(action==='create')await coupleAction('invite');
 }catch(error){$('accountMessage').textContent=error.message;toast(error.message);}
}
$('nameForm').onsubmit=e=>{e.preventDefault();coupleAction('name',{name:$('profileName').value});};
$('joinForm').onsubmit=async e=>{e.preventDefault();if(confirm('Vincular sua conta a este casal? Vocês poderão ler os registros pessoais um do outro e editar as anotações “Nós dois”.'))await coupleAction('join',{code:$('joinCode').value});};
async function leaveCouple(){if(confirm('Desvincular o casal? Cada pessoa mantém seus registros pessoais. As anotações “Nós dois” ficam arquivadas. Exporte um backup antes se quiser guardá-las.')){await coupleAction('leave');invite=null;$('inviteResult').hidden=true;setScope('me');}}
async function shareCalendar(){if(!invite){toast('Gere um convite no Cantinho primeiro.');openCantinho();return;}try{if(navigator.share)await navigator.share({title:'Clima a Dois',text:'Vamos guardar nossos dias juntos? ♡ Convite: '+invite.code,url:invite.url});else{await navigator.clipboard.writeText(invite.url);toast('Convite copiado!');}}catch(error){if(error.name!=='AbortError')toast('Copie o código do convite e envie ao seu par.');}}
async function logout(){try{await request('auth','POST',{action:'logout'});showLogin();}catch(error){toast(error.message);}}
async function deleteMyData(){if(!confirm('Encerrar seu acesso e apagar seu perfil e registros pessoais do app? Isso é permanente. A identidade de login no provedor e as anotações compartilhadas arquivadas são mantidas. Exporte seu backup antes.'))return;try{await request('account','POST',{action:'delete-data'});showLogin('Seus dados pessoais do app foram apagados e seu acesso foi encerrado.');}catch(error){toast(error.message);}}
function backup(){const payload={version:2,exportedAt:new Date().toISOString(),me:allData.me,us:allData.us,legacy:allData.legacy,partner:allData.partner,perception:allData.perception,partnerPerception:allData.partnerPerception};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='clima-a-dois-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('restore').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;try{if(f.size>900000)throw Error('Use um backup de até 900 KB.');const parsed=JSON.parse(await f.text());const sets=parsed.version===2?{me:parsed.me,us:parsed.us,legacy:parsed.legacy,perception:parsed.perception||{}}:{legacy:parsed};if(!Object.values(sets).every(valid))throw Error('Arquivo de backup inválido.');
  if(!confirm('Importar os seus registros e os registros “Nós dois”? Datas iguais serão substituídas. Os registros do seu par não serão alterados.'))return;
  if(Object.keys(sets.perception||{}).length&&!account.couple?.partner)throw Error('Vincule seu par antes de importar as percepções.');
  if(Object.keys(sets.us||{}).length&&!account.couple)throw Error('Crie ou vincule seu casal antes de importar os registros “Nós dois”.');
  for(const [target,entries]of Object.entries(sets)){const changes=Object.entries(entries).map(([date,entry])=>({date,entry}));if(changes.length>1000)throw Error('Use um backup de até 1000 dias por calendário.');if(changes.length)await request('entries','PATCH',{scope:target,changes});}
  await refreshShared();toast('Backup importado.');
 }catch(error){toast(error.message||'Arquivo de backup inválido.');}finally{e.target.value='';}
};
$('legend').innerHTML=types.slice(0,6).map(t=>'<span><i style="background:'+t[3]+'"></i>'+t[2]+'</span>').join('');
types.forEach(t=>{const b=document.createElement('button');b.className='quick-mood';b.style.background=moodBg[t[0]];b.innerHTML='<span aria-hidden="true">'+t[1]+'</span>'+t[2];b.setAttribute('aria-label','Registrar hoje: '+t[2]);b.onclick=()=>edit(today(),t[0]);$('quickMoods').append(b);const option=document.createElement('option');option.value=t[0];option.textContent=t[1]+' '+t[2];$('historyFilter').append(option);});
$('syncStatus').onclick=refreshShared;setInterval(refreshShared,15000);window.addEventListener('focus',refreshShared);document.addEventListener('visibilitychange',refreshShared);
(async()=>{
 const query=new URLSearchParams(location.search),code=query.get('convite');if(code&&/^[A-Z2-9]{10}$/i.test(code)){try{sessionStorage.setItem('clima-invite',code.toUpperCase());}catch{}}if(code)history.replaceState(null,'',location.pathname+location.hash);
 const hash=new URLSearchParams(location.hash.slice(1));
 if(hash.has('access_token')){history.replaceState(null,'',location.pathname);try{await request('auth','POST',{action:'session',access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token')});if(hash.get('type')==='recovery'){showLogin();authMode('set-password');return;}}catch(error){showLogin(error.message);return;}}
 else if(hash.has('error_description')){history.replaceState(null,'',location.pathname);showLogin('Este link expirou ou não é válido. Solicite outro.');return;}
 await initialize();
})();

let chatCouple=null,chatSignature='',chatLoading=false,pendingChat=null;
async function refreshChat(){
 if(!ready||currentView!=='chat'||document.hidden||chatLoading)return;
 chatLoading=true;
 try{const result=await request('chat');if(chatCouple&&chatCouple!==result.coupleId){$('chatText').value='';pendingChat=null;chatSignature='';}chatCouple=result.coupleId;$('chatForm').hidden=false;updateChatContact();$('chatLastMessage').textContent=result.messages.length?result.messages[result.messages.length-1].body:'Envie o primeiro oi ♡';
  const signature=JSON.stringify(result.messages);
  if(signature!==chatSignature){const list=$('chatMessages'),atBottom=list.scrollHeight-list.scrollTop-list.clientHeight<90||!chatSignature;list.textContent='';
   let messageDay='';for(const m of result.messages){const date=new Date(m.createdAt),key=date.toLocaleDateString('pt-BR');if(key!==messageDay){const divider=document.createElement('div');divider.className='chat-day-divider';divider.textContent=date.toDateString()===new Date().toDateString()?'Hoje':key;list.append(divider);messageDay=key;}const bubble=document.createElement('div');bubble.className='chat-bubble'+(m.mine?' mine':'');const name=document.createElement('b'),text=document.createElement('p'),time=document.createElement('small');name.textContent=m.mine?'Você':m.name;text.textContent=m.body;time.textContent=new Date(m.createdAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});bubble.append(name,text,time);list.append(bubble);}chatSignature=signature;if(atBottom)list.scrollTop=list.scrollHeight;}
  $('chatStatus').textContent=result.messages.length?'Só vocês dois. Conversa atualizada.':'Mande o primeiro oi. Este espaço é de vocês dois. ♡';
 }catch(error){$('chatStatus').textContent=error.message;if(error.status===403||error.status===401){chatCouple=null;chatSignature='';pendingChat=null;$('chatText').value='';$('chatMessages').textContent='';$('chatForm').hidden=true;}}
 finally{chatLoading=false;}
}
$('chatForm').onsubmit=async e=>{e.preventDefault();const text=$('chatText').value.trim();if(!text||!chatCouple)return;const button=$('chatSend');button.disabled=true;button.textContent='Enviando…';
 if(!pendingChat||pendingChat.text!==text||pendingChat.coupleId!==chatCouple)pendingChat={id:crypto.randomUUID(),text,coupleId:chatCouple};
 try{await request('chat','POST',pendingChat);if($('chatText').value.trim()===text)$('chatText').value='';pendingChat=null;chatSignature='';await refreshChat();}
 catch(error){$('chatStatus').textContent=error.message+' Sua mensagem foi mantida para tentar novamente.';}
 finally{button.disabled=false;button.textContent='Enviar ♡';}
};
setInterval(refreshChat,5000);window.addEventListener('focus',refreshChat);document.addEventListener('visibilitychange',refreshChat);

const stickerOptions=[['💗','Amor'],['😘','Beijo'],['🥰','Carinho'],['😊','Feliz'],['😴','Cansado(a)'],['🥺','Saudade'],['🔥','Apaixonado(a)'],['😈','Travesso(a)']];
function openRegister(){setScope('me');edit(today);}
function registerScope(next){if(next!=='me'&&!account?.couple?.partner){toast('Vincule seu par para registrar este momento.');return;}if($('notes').value!==(allData[editingScope]?.[$('dateInput').value]?.note||'')&&!confirm('Trocar de seção sem salvar o texto atual?'))return;editingScope=next;loadDate();}
function updateNoteCount(){$('noteCount').textContent=$('notes').value.length+'/1500';}
function updateRegister(){updateNoteCount();const name=account?.couple?.partner?.name||'Meu par';$('registerPartner').textContent='♡ '+name;$('stickerTitle').textContent='Figurinha para '+name;$('stickerCard').hidden=!account?.couple?.partner;document.querySelectorAll('[data-register]').forEach(b=>b.classList.toggle('active',b.dataset.register===editingScope));partnerSticker=allData.perception?.[$('dateInput').value]?.sticker||'';drawStickers();}
function drawStickers(){$('stickerChoices').innerHTML=stickerOptions.map(([emoji,label])=>'<button type="button" class="'+(partnerSticker===emoji?'active':'')+'" onclick="chooseSticker(this.dataset.emoji)" data-emoji="'+emoji+'"><span>'+emoji+'</span>'+label+'</button>').join('');$('stickerPreview').textContent=partnerSticker?'Prévia: '+partnerSticker+' '+(account?.couple?.partner?.name||'Seu par'):'Escolha uma figurinha.';const received=allData.partnerPerception?.[$('dateInput').value]?.sticker;if(received)$('stickerPreview').textContent+=' · Sua figurinha, escolhida pelo par: '+received;}
function chooseSticker(emoji){partnerSticker=emoji;drawStickers();}
async function savePartnerSticker(){if(!partnerSticker)return toast('Escolha uma figurinha.');const date=$('dateInput').value,e=allData.perception?.[date];try{await request('entries','PATCH',{scope:'perception',changes:[{date,entry:{tags:e?.tags||['outro'],note:e?.note||'',sticker:partnerSticker},expectedUpdatedAt:allData.versions?.perception?.[date]??null}]});allData=await request('entries');if(editingScope==='perception')editingVersion=allData.versions.perception[date];toast('Figurinha salva para seu par.');}catch(e){toast(e.message);}}

function updateChatContact(){const p=account?.couple?.partner,name=p?.name||'Seu par';$('chatPartnerListName').textContent=name;$('chatPartnerName').textContent=name+' ♡';$('partnerConversation').hidden=!p;$('chatSearchEmpty').hidden=!!p;if(!p)$('chatSearchEmpty').textContent='Vincule seu par no Cantinho para começar a conversar.';const friend=socialState?.friends?.find(f=>f.id===p?.id);for(const id of ['chatListAvatar','chatHeaderAvatar']){const el=$(id);el.textContent=name.slice(0,1);if(friend?.photo){const img=document.createElement('img');img.src=friend.photo;img.alt='Foto de '+name;el.textContent='';el.append(img);}}}
function filterChatConversation(){const match=!!account?.couple?.partner&&$('chatPartnerListName').textContent.toLowerCase().includes($('chatSearch').value.trim().toLowerCase());$('partnerConversation').hidden=!match;$('chatSearchEmpty').hidden=match;$('chatSearchEmpty').textContent='Nenhuma conversa encontrada.';}
function openPartnerChat(){$('chatView').classList.add('chat-open');refreshChat();}
function closePartnerChat(){$('chatView').classList.remove('chat-open');}

$('authPasswordToggle').onclick=()=>{const visible=$('authPassword').type==='password';$('authPassword').type=visible?'text':'password';$('authPasswordToggle').setAttribute('aria-label',visible?'Ocultar senha':'Mostrar senha');$('authPasswordToggle').setAttribute('aria-pressed',String(visible));};

$('bootRetry').onclick=()=>{ $('bootRetry').hidden=true; $('bootMessage').textContent='Recuperando seu acesso…'; initialize(); };
window.addEventListener('online',()=>{if(!ready&&document.body.classList.contains('auth-boot'))initialize();});
