// Keep the established profile form and photo cropper, with the supplied presentation.
(() => {
  const pane=$('social-profile'),form=$('socialProfileForm');
  const icon=(name)=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+({heart:'<path d="M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13Z"/>',camera:'<path d="M8 5l2-2h4l2 2h4v15H4V5Z"/><circle cx="12" cy="12" r="4"/>',person:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3Z"/>',mail:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',back:'<path d="m15 4-8 8 8 8"/>',arrow:'<path d="M3 12h18m-8-8 8 8-8 8"/>'})[name]+'</svg>';
  pane.classList.add('profile-page');
  const hero=document.createElement('div');hero.className='profile-hero';hero.innerHTML=`<div class="profile-heading"><span class="profile-mark">${icon('heart')}</span><div><h2>Meu perfil <span>•</span></h2><p>Seus dados no Clima a Dois.</p></div><button type="button" class="profile-back" aria-label="Voltar ao Cantinho">${icon('back')}</button></div><span class="profile-heart profile-heart-one" aria-hidden="true">♥</span><span class="profile-heart profile-heart-two" aria-hidden="true">♥</span><span class="profile-heart profile-heart-three" aria-hidden="true">♡</span>`;
  hero.querySelector('.profile-back').onclick=()=>setSocialTab('home');
  const photoHead=form.querySelector('.social-photo-head');
  photoHead.classList.add('profile-photo');
  const alter=photoHead.querySelector('.outline');alter.innerHTML=icon('camera')+'<span>Alterar foto</span>';
  const camera=document.createElement('button');camera.type='button';camera.className='profile-camera';camera.setAttribute('aria-label','Alterar foto do perfil');camera.innerHTML=icon('camera');camera.onclick=()=>pickSocialPhoto('profile');photoHead.append(camera);
  $('myPhotoFallback').innerHTML=icon('person');hero.append(photoHead);pane.prepend(hero);
  const main=document.createElement('div');main.className='profile-fields';form.prepend(main);
  function field(id,text,glyph){const label=document.querySelector(`label[for="${id}"]`),input=$(id),row=document.createElement('div');row.className='profile-field';const symbol=document.createElement('span');symbol.className='profile-field-icon';symbol.innerHTML=glyph;row.append(symbol);const content=document.createElement('div');label.textContent=text;content.append(label,input);row.append(content);main.append(row);return row;}
  field('socialName','Nome',icon('person'));$('socialName').autocomplete='name';
  field('socialUsername','ID / nome de usuário','<span aria-hidden="true">@</span>');$('socialUsername').autocomplete='username';
  const emailLabel=document.createElement('label');emailLabel.htmlFor='profileEmail';const email=document.createElement('input');email.id='profileEmail';email.type='email';email.readOnly=true;email.setAttribute('aria-describedby','profileEmailHint');form.append(emailLabel,email);const emailRow=field('profileEmail','E-mail',icon('mail'));emailRow.querySelector('div').insertAdjacentHTML('beforeend','<small id="profileEmailHint">E-mail usado para entrar na sua conta.</small>');
  const sex=document.createElement('fieldset');sex.className='profile-sex';sex.innerHTML=`<legend>Sexo <small>Opcional · visível somente para você</small></legend><div class="profile-sex-options">${[['male','♂','Masculino'],['female','♀','Feminino'],['undisclosed','⊘','Prefiro não informar']].map(([value,symbol,label])=>`<label><input type="radio" name="profileSex" value="${value}" ${value==='undisclosed'?'checked':''}><span><b aria-hidden="true">${symbol}</b>${label}</span></label>`).join('')}</div>`;main.append(sex);
  const extras=document.createElement('details');extras.className='profile-extras';extras.innerHTML='<summary>Biografia e privacidade</summary>';
  for(const id of ['socialBio','socialPrivacy']){const label=document.querySelector(`label[for="${id}"]`);extras.append(label,$(id));}
  extras.append($('socialShowCouple').closest('label'));
  for(const p of form.querySelectorAll(':scope > .privacy-copy'))extras.append(p);
  main.append(extras);
  const save=form.querySelector('button.primary');save.id='profileSave';save.innerHTML='<span>Salvar alterações</span>'+icon('arrow');main.append(save);
  const status=document.createElement('p');status.id='profileStatus';status.className='profile-status';status.setAttribute('role','status');main.append(status);
  const publicButton=document.createElement('button');publicButton.type='button';publicButton.className='profile-public';publicButton.innerHTML=icon('eye')+'<span>Ver perfil público</span><b aria-hidden="true">›</b>';publicButton.onclick=()=>{if(account)openSocialProfile(account.user.id);};main.append(publicButton);
  const additional=document.createElement('details');additional.className='profile-additional';additional.innerHTML='<summary>Foto do casal e conquistas</summary>';
  for(const node of [...pane.children])if(node!==hero&&node!==form)additional.append(node);pane.append(additional);
  const accountSettings=$('accountSettings');accountSettings.classList.add('profile-account-settings');pane.append(accountSettings);
  $('nameForm').hidden=true;$('accountName').closest('.settings-hero').hidden=true;
  const createCouple=document.createElement('button');createCouple.id='profileCreateCouple';createCouple.type='button';createCouple.className='primary';createCouple.textContent='Gerar convite para meu par';createCouple.onclick=()=>coupleAction('create');$('coupleStatus').after(createCouple);
  function sync(){email.value=account?.user.email||'';createCouple.hidden=!!account?.couple;if(socialState?.me){const value=socialState.me.sex||'undisclosed';sex.querySelectorAll('input').forEach(x=>x.checked=x.value===value);}}
  const load=loadSocial;loadSocial=async function(silent=false){const busy=socialLoading;await load(silent);if(!busy&&!silent)sync();};
  const tab=setSocialTab;setSocialTab=async function(name){await tab(name);document.body.classList.toggle('in-profile',currentView==='settings'&&name==='profile');if(name==='profile')sync();};
  const oldView=view;view=function(name,button){oldView(name,button);document.body.classList.toggle('in-profile',name==='settings'&&socialTab==='profile');};
  const renderPhoto=renderMySocialPhoto;renderMySocialPhoto=function(){renderPhoto();photoHead.querySelector('.text-button').hidden=!socialPhoto;};
  form.onsubmit=async event=>{event.preventDefault();save.disabled=true;status.textContent='Salvando…';const user=account?.user.id;try{const name=$('socialName').value.trim();const ok=await socialAction({action:'profile',name,username:$('socialUsername').value,bio:$('socialBio').value,photo:socialPhoto,visibility:$('socialPrivacy').value,showCouple:$('socialShowCouple').checked,sex:sex.querySelector('input:checked').value});if(account?.user.id!==user)return;if(ok){account.user.name=socialState?.me.name||name;updateAccount();status.textContent='Alterações salvas.';}else status.textContent=$('socialStatus').textContent||'Não foi possível salvar. Tente novamente.';}finally{save.disabled=false;}};
  const clear=clearSocial;clearSocial=function(){clear();document.body.classList.remove('in-profile');email.value='';status.textContent='';sex.querySelector('[value="undisclosed"]').checked=true;};
  renderMySocialPhoto();sync();
})();
