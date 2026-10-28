/* Load the casual game only when its view is opened. */
(() => {
 let loaded=false,pending=null;
 function boot(){
  if(loaded||pending)return;
  $('petView').textContent='Preparando seu cantinho…';
  pending=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/pet.js?v=2';script.onload=()=>{loaded=true;resolve();};script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar o bichinho.'));};document.head.append(script);});
  pending.then(()=>{pending=null;if(ready&&currentView==='pet')view('pet');}).catch(()=>{pending=null;const root=$('petView');root.textContent='Não foi possível carregar. Confira sua conexão e tente novamente.';const retry=document.createElement('button');retry.type='button';retry.className='outline';retry.textContent='Tentar novamente';retry.onclick=boot;root.append(retry);});
 }
 const previous=view;view=function(name,button){previous(name,button);if(name==='pet')boot();};
 if(ready&&currentView==='pet')boot();
})();
