/* Individual inbox; preferences and push delivery are separate from event history. */
let openNotificationCenter,navigateNotificationTarget;
(() => {
 const center=document.createElement('section');center.id='notificationsView';center.className='notification-center';center.hidden=true;
 center.innerHTML='<div class="notice-heading"><button type="button" id="noticeBack" class="notice-back" aria-label="Voltar à tela anterior">‹</button><span class="notice-brand" aria-hidden="true">♡</span><div><h1 tabindex="-1">Notificações <em>•</em></h1><p>Novidades e conexões, num só lugar.</p></div></div><div class="notice-toolbar"><div role="group" aria-label="Filtrar notificações"><button type="button" data-notice-filter="all" aria-pressed="true">Todas</button><button type="button" data-notice-filter="unread" aria-pressed="false">Não lidas</button></div><button type="button" id="noticeReadAll">Marcar todas como lidas</button></div><p class="notice-status" id="noticeStatus" role="status" aria-live="polite"></p><div id="noticeLoading" class="notice-loading" hidden aria-label="Carregando notificações"><span></span><span></span><span></span></div><div id="noticeItems" role="list" aria-label="Suas notificações"></div><button type="button" id="noticeMore" class="outline" hidden>Carregar mais</button><button type="button" id="noticeRetry" class="outline" hidden>Tentar novamente</button>';
 $('feedView').after(center);
 const bell=document.createElement('button');bell.type='button';bell.className='notification-bell';bell.id='notificationHeaderBell';bell.setAttribute('aria-label','Notificações');bell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span data-notice-badge hidden></span>';document.querySelector('header').append(bell);
 const feedBell=$('homeUnread')?.closest('button'),chatBell=bell.cloneNode(true);chatBell.id='notificationChatBell';document.querySelector('.chat-page-title').append(chatBell);
 const legacy=$('social-notifications');legacy.hidden=true;
 let filter='all',items=[],cursor=null,count=0,sequence=0,loading=false,lastFetch=0,lastMutation=0,handlingHistory=false,pendingRoute=location.pathname.replace(/\/$/,'')==='/notificacoes',owner=null,returnSnapshot=null,opening=false,renderSignature='';
 const page=$('noticeItems'),status=$('noticeStatus');
 const postDialog=communityDialog('notificationPostDialog','Publicação');
 const systemDialog=communityDialog('notificationSystemDialog','Notificação');
 const baseView=view,baseTab=setSocialTab;
 const validView=name=>['feed','calendar','history','chat','settings','game','intimacy','universe','diversao','privateArea','pet'].includes(name)?name:'feed';
 const currentSnapshot=()=>({view:validView(currentView),tab:socialTab,path:location.pathname+location.search,scroll:window.scrollY});
 function badges(value){count=Math.max(0,Number.isSafeInteger(value)?value:0);const label=count?`Notificações, ${count} não lida${count===1?'':'s'}`:'Notificações';for(const el of [bell,feedBell,chatBell].filter(Boolean))el.setAttribute('aria-label',label);for(const button of [bell,chatBell]){const badge=button.querySelector('[data-notice-badge]');badge.textContent=count>9?'9+':String(count);badge.hidden=count===0;}if($('homeUnread')){$('homeUnread').textContent=count>9?'9+':String(count);$('homeUnread').hidden=count===0;}if($('socialUnread')){$('socialUnread').textContent=count?String(count):'';$('socialUnread').hidden=count===0;}if(socialState)socialState.unreadCount=count;$('noticeReadAll').disabled=!count;}
 function relative(time){const delta=Math.max(0,Date.now()-time),minutes=Math.floor(delta/60000);if(minutes<1)return 'Agora';if(minutes<60)return `Há ${minutes} min`;const hours=Math.floor(minutes/60);if(hours<24)return `Há ${hours} h`;const days=Math.floor(hours/24);return days===1?'Ontem':days<7?`Há ${days} dias`:new Date(time).toLocaleDateString('pt-BR');}
 const glyphs={message:'<path d="M21 11a9 9 0 0 1-9 9H3l2-5a9 9 0 1 1 16-4Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>',gift:'<path d="M3 8h18v4H3Zm2 4v9h14v-9M12 8v13M12 8S4 9 5 4c1-4 7 4 7 4Zm0 0s8 1 7-4c-1-4-7 4-7 4Z"/>',people:'<circle cx="9" cy="7" r="4"/><path d="M2 22v-3a7 7 0 0 1 14 0v3m1-19a4 4 0 0 1 0 8m4 11v-5a7 7 0 0 0-3-5"/>',game:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 7h.01M17 7h.01M12 12h.01M7 17h.01M17 17h.01"/>',star:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',heart:'<path d="M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13Z"/>',post:'<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 11h18"/>',shield:'<path d="m12 2 9 4v6c0 6-9 10-9 10S3 18 3 12V6Z"/><path d="m8 12 3 3 5-6"/>',bell:'<path d="M4 17h16l-2-3V9a6 6 0 0 0-12 0v5Zm5 3a3 3 0 0 0 6 0M12 1v2"/>'};
 const symbols=Object.fromEntries(Object.entries(glyphs).map(([name,paths])=>[name,'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>']));
 function render(){
  const visible=items.filter(n=>filter!=='unread'||!n.read),signature=JSON.stringify([filter,visible,cursor,status.textContent]);if(signature===renderSignature&&page.children.length){for(const node of page.querySelectorAll('[data-notice-id]')){const item=visible.find(n=>n.id===node.dataset.noticeId);if(item)node.querySelector('time').textContent=relative(item.createdAt);}return;}renderSignature=signature;page.innerHTML=visible.map(n=>{const absolute=new Date(n.createdAt).toLocaleString('pt-BR');return `<article class="notice-card${n.read?'':' notice-unread'}" role="listitem" data-notice-id="${esc(n.id)}"><button type="button" class="notice-open" data-notice-open="${esc(n.id)}" aria-label="${esc(n.title+(n.read?'':', não lida'))}"><span class="notice-icon" aria-hidden="true">${symbols[n.icon]||symbols.bell}</span><span class="notice-copy"><b>${esc(n.title)}</b><span>${esc(n.body)}</span><time datetime="${new Date(n.createdAt).toISOString()}" title="${esc(absolute)}" aria-label="${esc(absolute)}">${relative(n.createdAt)}</time></span>${n.read?'':'<i class="notice-dot" aria-hidden="true"></i>'}<span aria-hidden="true">›</span></button>${n.read?'':`<button type="button" class="notice-mark" data-notice-read="${esc(n.id)}" aria-label="Marcar ${esc(n.title)} como lida">Marcar como lida</button>`}</article>`;}).join('');
  if(!visible.length&&!loading&&!status.textContent)page.innerHTML=`<div class="notice-empty"><span aria-hidden="true">♡</span><h2>${filter==='unread'?'Tudo em dia!':'Seu cantinho de novidades'}</h2><p>${filter==='unread'?'Você não tem notificações não lidas.':'Seus avisos aparecerão aqui quando houver novidades.'}</p></div>`;
  $('noticeMore').hidden=!cursor;$('noticeMore').disabled=loading;center.querySelectorAll('[data-notice-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.noticeFilter===filter)));
 }
 async function load(more=false,quiet=false){
  if(!ready||!account||more&&loading)return;const user=account.user.id,token=++sequence,started=Date.now();loading=true;owner=user;
  if(!quiet){status.textContent=more?'Carregando mais…':'';$('noticeLoading').hidden=more;if(!more){page.textContent='';renderSignature='';}}page.setAttribute('aria-busy','true');$('noticeRetry').hidden=true;
  try{const q=new URLSearchParams({filter});if(more&&cursor)q.set('cursor',cursor);const result=await request('notifications?'+q);if(token!==sequence||account?.user.id!==user)return;if(started<lastMutation){loading=false;return load(false,true);}
   const combined=more?[...items,...result.items]:result.items;items=[...new Map(combined.map(n=>[n.id,n])).values()].sort((a,b)=>b.createdAt-a.createdAt||(a.id===b.id?0:a.id>b.id?-1:1));cursor=result.nextCursor;if(started>=lastMutation)badges(result.unreadCount);lastFetch=Date.now();status.textContent='';
  }catch(error){if(token!==sequence||account?.user.id!==user)return;status.textContent='Não foi possível carregar as notificações. '+error.message;$('noticeRetry').hidden=false;}
  finally{if(token===sequence){loading=false;$('noticeLoading').hidden=true;page.removeAttribute('aria-busy');render();}}
 }
 async function restore(snapshot){const state=snapshot||{view:'feed',tab:'home',scroll:0};handlingHistory=true;try{view(validView(state.view));if(state.view==='settings'&&typeof state.tab==='string'&&/^[a-z-]+$/.test(state.tab)&&state.tab!=='notifications')await setSocialTab(state.tab);window.scrollTo({top:state.scroll||0});}finally{handlingHistory=false;}}
 openNotificationCenter=async function(options={}){
  if(!ready||!account){pendingRoute=true;return;}
  if(currentView!=='notifications')returnSnapshot=currentSnapshot();
  if(options.history!==false&&location.pathname.replace(/\/$/,'')!=='/notificacoes'){
   history.replaceState({...history.state,climaView:returnSnapshot},'',location.href);history.pushState({climaCenter:true},'','/notificacoes');
  }
  handlingHistory=true;try{view('notifications');}finally{handlingHistory=false;}window.scrollTo({top:0});center.querySelector('h1').focus({preventScroll:true});await load();
 };
 view=function(name,button){
  if(pendingRoute&&ready&&!handlingHistory){pendingRoute=false;openNotificationCenter({history:false});return;}
  bell.hidden=name==='feed';
  if(name==='notifications'){baseView(name,button);center.hidden=false;return;}
  if(currentView==='notifications'&&!handlingHistory&&location.pathname.replace(/\/$/,'')==='/notificacoes')history.pushState({climaView:{view:validView(name),tab:'home',scroll:0}},'','/');
  center.hidden=true;baseView(name,button);
 };
 setSocialTab=async function(name){if(name==='notifications')return openNotificationCenter();return baseTab(name);};
 const openSection=typeof openSocialSection==='function'?openSocialSection:null;if(openSection)openSocialSection=function(name){return name==='notifications'?openNotificationCenter():openSection(name);};
 renderSocialNotifications=function(){if(currentView==='notifications'&&!loading&&Date.now()-lastFetch>15000)load(false,true);};
 document.querySelectorAll('button[onclick*="notifications"]').forEach(b=>{b.removeAttribute('onclick');b.onclick=()=>openNotificationCenter();});bell.onclick=chatBell.onclick=()=>openNotificationCenter();
 $('noticeBack').onclick=()=>{if(history.state?.climaCenter&&returnSnapshot){history.back();return;}history.replaceState({},'','/');restore(returnSnapshot);};
 window.addEventListener('popstate',()=>{postDialog.close();systemDialog.close();if(!ready){pendingRoute=location.pathname.replace(/\/$/,'')==='/notificacoes';return;}if(location.pathname.replace(/\/$/,'')==='/notificacoes')openNotificationCenter({history:false});else if(currentView==='notifications')restore(history.state?.climaView||returnSnapshot);});
 center.querySelector('[role="group"]').onclick=event=>{const b=event.target.closest('[data-notice-filter]');if(!b||b.dataset.noticeFilter===filter)return;filter=b.dataset.noticeFilter;cursor=null;items=[];load();};
 $('noticeRetry').onclick=()=>load();$('noticeMore').onclick=()=>load(true);
 async function mark(id,all=false){if(!account)return;lastMutation=Date.now();++sequence;loading=false;$('noticeLoading').hidden=true;page.removeAttribute('aria-busy');const user=account.user.id;try{const result=await request('notifications','POST',all?{action:'read-all'}:{action:'read',id});if(account?.user.id!==user)return;lastMutation=Date.now();items=items.map(n=>(all?n.createdAt<=result.readThrough:n.id===id)?{...n,read:true}:n);if(socialState)socialState.notifications=socialState.notifications.map(n=>(all?n.created_at<=result.readThrough:n.id===id)?{...n,read:1}:n);badges(result.unreadCount);render();if(filter==='unread')await load(false,true);}catch(e){status.textContent=e.message;$('noticeRetry').hidden=false;}}
 $('noticeReadAll').onclick=()=>mark(null,true);
 navigateNotificationTarget=async function(target){
  if(!ready||!account)return;
  if(target.type==='private-chat'){view('chat');await openPrivateChat(target.id);return;}
  if(target.type==='couple-chat'){view('chat');await refreshShared();if(account?.couple?.id!==target.id)throw Error('Esse conteúdo não está mais disponível');openPartnerChat();return;}
  if(target.type==='private-room'){view('game');await window.privateGames.open(target.id);return;}
  if(target.type==='room'){view('game');await loadGame();gamePanel('play');await openPlay(target.id);return;}
  if(target.type==='post'){const {post}=await request('notifications?action=post&id='+encodeURIComponent(target.id));postDialog.querySelector('.dialog-body').innerHTML=renderSocialPosts([post]);postDialog.showModal();return;}
  if(target.type==='activity'||target.type==='activities'){view('game');await loadGame();gamePanel('suite-challenges');if(target.id){const node=document.querySelector('[data-id="'+CSS.escape(target.id)+'"]');node?.scrollIntoView({block:'center',behavior:'smooth'});}return;}
  if(target.type==='calendar'){view('calendar');return;}
  if(target.type==='system'){systemDialog.querySelector('h3').textContent=target.title||'Notificação';systemDialog.querySelector('.dialog-body').textContent=target.body||'Há uma novidade no Clima a Dois.';systemDialog.showModal();return;}
  view('settings');await loadSocial();
  if(target.type==='invite')await setSocialTab('invite');else if(target.type==='friends'){await setSocialTab('friends');if(target.pending)document.querySelector('[data-friend-filter="pending"]')?.click();}else if(target.type==='couple-photo'){await setSocialTab('profile');$('couplePhotoStatus')?.scrollIntoView({block:'center'});}else await setSocialTab('home');
 };
 page.onclick=async event=>{
  const read=event.target.closest('[data-notice-read]');if(read){read.disabled=true;await mark(read.dataset.noticeRead);return;}
  const button=event.target.closest('[data-notice-open]');if(!button||opening||!account)return;opening=true;button.disabled=true;const user=account.user.id;
  try{const result=await request('notifications','POST',{action:'open',id:button.dataset.noticeOpen});if(account?.user.id!==user)return;if(!result.available){status.textContent=result.message;return;}lastMutation=Date.now();items=items.map(n=>n.id===button.dataset.noticeOpen?{...n,read:true}:n);badges(result.unreadCount);render();await navigateNotificationTarget(result.target);}
  catch(e){if(account?.user.id===user){status.textContent=e.message||'Esse conteúdo não está mais disponível';toast(status.textContent);}}
  finally{opening=false;button.disabled=false;}
 };
 const originalLoad=loadSocial;loadSocial=async function(silent=false){const started=Date.now();await originalLoad(silent);if(!ready||!account||!socialState)return;if(started>=lastMutation)badges(socialState.unreadCount||0);else badges(count);if(currentView==='notifications'&&!loading&&Date.now()-lastFetch>15000)load(false,true);};
 window.addEventListener('focus',()=>{if(ready&&currentView==='notifications')load(false,true);});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ready&&currentView==='notifications')load(false,true);});
 if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type==='clima-push'&&account?.user.id===event.data.userId){if(currentView==='notifications')load(false,true);else request('notifications?action=count').then(r=>{if(account?.user.id===event.data.userId)badges(r.unreadCount);}).catch(()=>{});}});
 const originalClear=clearSocial;clearSocial=function(){++sequence;items=[];cursor=null;count=0;loading=false;owner=null;returnSnapshot=null;filter='all';lastFetch=0;lastMutation=Date.now();opening=false;pendingRoute=location.pathname.replace(/\/$/,'')==='/notificacoes';center.hidden=true;page.textContent='';renderSignature='';status.textContent='';postDialog.close();systemDialog.close();postDialog.querySelector('.dialog-body').textContent='';systemDialog.querySelector('.dialog-body').textContent='';badges(0);originalClear();};
 bell.hidden=currentView==='feed';for(const id of ['suiteNotifications','gameNotifications']){const control=$(id),label=control?.closest('label');if(label){label.style.display='none';if(id==='suiteNotifications'){const link=document.createElement('button');link.className='outline';link.type='button';link.textContent='Preferências de notificações';link.onclick=async()=>{view('settings');await setSocialTab('push');};label.after(link);}}}
 badges(socialState?.unreadCount||0);if(ready&&pendingRoute){pendingRoute=false;openNotificationCenter({history:false});}
})();
