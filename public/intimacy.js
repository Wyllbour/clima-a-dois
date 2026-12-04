const intimacyQuestions=[
 'Qual tipo de beijo meu mais mexe com você?',
 'O que eu faço, sem perceber, que desperta sua vontade?',
 'Que frase você gostaria de ouvir de mim ao pé do ouvido?',
 'Qual parte de mim mais chama sua atenção?',
 'Se tivéssemos uma noite inteira só para nós, como você gostaria de começar?',
 'Qual lembrança nossa ainda te dá aquele frio na barriga?',
 'Você prefere um beijo inesperado ou um abraço demorado com segundas intenções?',
 'Que surpresa romântica faria você perder a concentração?',
 'Qual detalhe no meu jeito de te olhar te conquista?',
 'O que faz você se sentir mais desejado(a) por mim?',
 'Que clima, música ou lugar você escolheria para uma noite especial?',
 'Que convite você tem vontade de me fazer, mas ainda não fez?',
 'Você gosta mais de provocar ou de ser surpreendido(a)? Por quê?',
 'Que carinho você gostaria de receber mais vezes?',
 'O que você gostaria que a gente descobrisse junto sobre nossos desejos?',
 'Se pudesse me mandar uma mensagem provocante agora, o que escreveria?'
];
const intimacyLegacyChallenges=[
 'Se os dois quiserem, deem um beijo demorado e deixem o celular de lado.',
 'Troquem três elogios: um sobre o corpo, um sobre o jeito e um sobre a conexão de vocês.',
 'Sussurre no ouvido do seu par o que mais te atrai nele(a).',
 'Escolham uma música e dancem bem juntinhos até ela terminar.',
 'Preparem um encontro em casa com luz suave, uma música e nenhum celular.',
 'Ofereça uma massagem nos ombros por cinco minutos. Seu par escolhe se quer receber.',
 'Olhem nos olhos um do outro por 30 segundos e depois contem o que sentiram.',
 'Mandem, pelo bate-papo, uma mensagem que deixe o outro com saudade do próximo encontro.',
 'Cada um escolhe um carinho que gostaria de receber. Combinem o que deixa os dois à vontade.',
 'Troquem um beijo e contem qual detalhe desse momento mais gostaram.',
 'Escrevam três desejos para um próximo encontro e escolham um que agrade aos dois.',
 'Façam um convite provocante para mais tarde, deixando o par livre para aceitar ou propor outro momento.',
 'Recriem o clima do primeiro beijo de vocês.',
 'Deem um abraço demorado e contem um desejo que gostariam de conversar com mais calma.'
];
const intimacyCategories=[
  {
    "name": "Aquecendo o clima",
    "cards": [
      "Beije meu corpo inteiro sem encostar nos lábios.",
      "Me venda e faça o que quiser por 3 minutos.",
      "Me mande um áudio gemendo como se estivesse gozando.",
      "Faça uma massagem erótica e termine do jeito que eu pedir.",
      "Morda levemente meu pescoço até eu arrepiar."
    ]
  },
  {
    "name": "Desafios de beijo",
    "cards": [
      "Me beije como se fosse a primeira vez.",
      "Me beije em 5 lugares diferentes do corpo.",
      "Me dê um beijo molhado de 1 minuto.",
      "Me beije de olhos vendados.",
      "Me dê um beijo que me deixe com tesão instantâneo."
    ]
  },
  {
    "name": "Exploração erótica",
    "cards": [
      "Tire uma peça de roupa minha com a boca.",
      "Lamba meus mamilos até eu gemer.",
      "Simule um oral em mim por 30 segundos.",
      "Sussurre no meu ouvido o que faria se eu estivesse amarrado(a).",
      "Passe um cubo de gelo em todo o meu corpo."
    ]
  },
  {
    "name": "Brincadeiras excitantes",
    "cards": [
      "Me provoque e pare antes que eu goze.",
      "Me faça gemer sem usar as mãos.",
      "Dance no meu colo até eu ficar excitado(a).",
      "Me faça um strip-tease lento.",
      "Me obrigue a obedecer uma ordem sexual sua."
    ]
  },
  {
    "name": "Rapidinhas ousadas",
    "cards": [
      "Me faça gozar em menos de 5 minutos.",
      "Me toque até eu implorar por mais.",
      "Me chupe sem parar até eu pedir para você parar.",
      "Me faça perder o fôlego com beijos e mordidas.",
      "Me faça gemer alto mesmo tentando segurar."
    ]
  },
  {
    "name": "Fetiches leves",
    "cards": [
      "Me amarre e me use como quiser.",
      "Me chame por um apelido safado.",
      "Me dê tapas na bunda até eu pedir mais.",
      "Lamba meu corpo como se fosse um doce.",
      "Me deixe no controle do vibrador por 10 minutos."
    ]
  },
  {
    "name": "Orgasmo adiado",
    "cards": [
      "Me faça chegar perto de gozar e pare.",
      "Me provoque com a boca sem deixar eu gozar.",
      "Use um vibrador em mim, mas só quando eu pedir.",
      "Me faça implorar antes de me penetrar.",
      "Me deixe esperando sem gozar até o próximo desafio."
    ]
  },
  {
    "name": "Adoçando a relação",
    "cards": [
      "Me alimente na boca com algo doce e depois me beije.",
      "Escreva algo safado no meu corpo com chantilly.",
      "Lamba algo do meu corpo até sumir.",
      "Me faça rir e depois gozar.",
      "Me conte uma fantasia enquanto me toca."
    ]
  },
  {
    "name": "Hard mode",
    "cards": [
      "Me faça gozar duas vezes seguidas.",
      "Me penetre em uma posição diferente.",
      "Me chupe até eu não aguentar mais.",
      "Me faça gozar sem encostar no genital.",
      "Me use como se fosse sua(o) submisso(a)."
    ]
  },
  {
    "name": "Final arrebatador",
    "cards": [
      "Me diga como você gostaria que eu te chupasse e depois faça.",
      "Me faça gozar primeiro e depois se satisfaça.",
      "Me penetre sem pressa, devagar, até eu enlouquecer.",
      "Me faça um oral como se fosse o último da vida.",
      "Me dê o orgasmo mais intenso que já tive."
    ]
  }
];
const intimacyChallenges=[...intimacyLegacyChallenges,...intimacyCategories.flatMap(group=>group.cards)];
let intimacyOpen=false,intimacyPair=null,intimacyDay=null,intimacyQ=0,intimacyC=0;
function lockIntimacy(){intimacyOpen=false;intimacyPair=null;intimacyDay=null;$('adultConfirm').checked=false;$('adultGate').hidden=false;$('intimacyContent').hidden=true;$('intimacyAnswer').value='';$('intimacyPartner').textContent='';$('intimacyCategory').value='all';$('challengeConsent').checked=false;}
function unlockIntimacy(){if(!$('adultConfirm').checked){toast('Confirme sua maioridade para acessar.');return;}intimacyOpen=true;$('adultGate').hidden=true;$('intimacyContent').hidden=false;renderIntimacy();}
function readIntimacy(entry){try{const v=JSON.parse(entry?.note||'{}');return {q:Number.isInteger(v.q)&&v.q>=0&&v.q<intimacyQuestions.length?v.q:0,c:Number.isInteger(v.c)&&v.c>=0&&v.c<intimacyChallenges.length?v.c:0,answer:typeof v.answer==='string'?v.answer:'',sent:v.sent===true||v.done===true,done:v.done===true};}catch{return {q:0,c:0,answer:'',done:false};}}
function renderIntimacy(preserve=false){
 if(!intimacyOpen)return;
 const pair=account?.couple;
 if(!pair?.partner){$('intimacyState').textContent='Vincule seu par no Cantinho para compartilhar este espaço.';$('intimacyPlay').hidden=true;intimacyPair=null;return;}
 $('intimacyPlay').hidden=false;$('intimacyState').textContent='O que vocês compartilham aqui fica restrito ao vínculo atual. O casal pode selecionar um único desafio por dia, incluindo os desafios da comunidade. Após enviar, a escolha fica fixa até amanhã (horário de Mato Grosso do Sul).';
 const day=today(),mine=allData.intimacy?.[day],saved=readIntimacy(mine);
 if(intimacyPair!==pair.id||intimacyDay!==day){preserve=false;intimacyPair=pair.id;intimacyDay=day;const seed=Number(day.replaceAll('-',''));intimacyQ=mine?saved.q:seed%intimacyQuestions.length;intimacyC=mine?saved.c:intimacyLegacyChallenges.length+seed%50;$('challengeConsent').checked=false;}
 if(!preserve){$('intimacyAnswer').value=saved.answer;}
 $('intimacyQuestion').textContent=intimacyQuestions[intimacyQ];renderIntimacyChallenge(saved);
 const otherEntry=allData.partnerIntimacy?.[day],other=readIntimacy(otherEntry),box=$('intimacyPartner');box.textContent='';
 if(!otherEntry){box.textContent='Seu par ainda não compartilhou nada hoje.';return;}
 const name=document.createElement('b');name.textContent=pair.partner.name;box.append(name);
 if(other.answer){const q=document.createElement('p'),a=document.createElement('p');q.textContent=intimacyQuestions[other.q];a.textContent=other.answer;box.append(q,a);}
 if(other.sent){const done=document.createElement('p');done.textContent=(other.done?'✓ Marcou como feito: ':'Desafio enviado para você: ')+intimacyChallenges[other.c];box.append(done);}
}
function nextIntimacy(kind){if(kind==='question'){if($('intimacyAnswer').value.trim()&&!confirm('Trocar a pergunta? A resposta deste campo será limpa. O registro online só muda quando você salvar.'))return;intimacyQ=(intimacyQ+1)%intimacyQuestions.length;$('intimacyAnswer').value='';$('intimacyQuestion').textContent=intimacyQuestions[intimacyQ];}else{drawIntimacyChallenge();}}
async function saveIntimacy(markDone=false){
 if(!intimacyOpen||!intimacyPair||intimacyPair!==account?.couple?.id||intimacyDay!==today()){toast('Reabra a área +18 para atualizar o vínculo e a data.');return;}
 if(markDone===true&&!$('challengeConsent').checked){toast('Confirme que os dois concordaram com este desafio.');return;}
 const sending=markDone==='send';
 const answer=$('intimacyAnswer').value.trim(),saved=readIntimacy(allData.intimacy?.[intimacyDay]);
 if(!markDone&&!answer){toast('Escreva sua resposta ou pule a pergunta.');return;}
 const q=markDone&&saved.answer?saved.q:intimacyQ,answerToSave=markDone?saved.answer:answer,c=saved.sent?saved.c:intimacyC,done=markDone===true?true:saved.done;
 const note=JSON.stringify({q,answer:answerToSave,c,done,sent:sending||saved.sent||done});$('intimacySave').disabled=true;$('intimacyDone').disabled=true;$('intimacySend').disabled=true;
 try{await request('entries','PATCH',{scope:'intimacy',changes:[{date:intimacyDay,entry:{tags:['outro'],note},expectedUpdatedAt:allData.versions?.intimacy?.[intimacyDay]??null}]});allData=await request('entries');renderIntimacy(markDone);toast(sending?'Desafio enviado para seu par.':markDone?'Desafio marcado. Seu par poderá ver.':'Resposta compartilhada com seu par.');}
 catch(error){toast(error.message);}
 finally{$('intimacySave').disabled=false;renderIntimacyChallenge();}
}

// Keep the original deck indices stable so past saved records keep their meaning.
function intimacyChallengePool(){
 const category=$('intimacyCategory').value;
 const start=intimacyLegacyChallenges.length;
 if(category==='all')return Array.from({length:50},(_,i)=>start+i);
 const index=Number(category);
 if(!Number.isInteger(index)||index<0||index>=intimacyCategories.length)return [];
 return Array.from({length:5},(_,i)=>start+index*5+i);
}
function renderIntimacyChallenge(saved=readIntimacy(allData.intimacy?.[intimacyDay])){
 if(saved.sent)intimacyC=saved.c;
 $('intimacySend').disabled=!!saved.sent;$('intimacySend').textContent=saved.sent?'✓ Enviado hoje — próximo amanhã':'Escolher e enviar';$('intimacyCategory').disabled=!!saved.sent;$('intimacyDraw').hidden=!!saved.sent;$('intimacyDone').hidden=!saved.sent;$('intimacyDone').disabled=!!saved.done;
 $('intimacyChallenge').textContent=intimacyChallenges[intimacyC];
 const offset=intimacyC-intimacyLegacyChallenges.length;
 $('intimacyChallengeCategory').textContent=offset<0?'Coleção anterior':intimacyCategories[Math.floor(offset/5)].name+' · Carta '+(offset%5+1)+' de 5';
 $('intimacyDone').textContent=saved.done&&saved.c===intimacyC?'✓ Você marcou como feito':'Marcar como feito';
}
function drawIntimacyChallenge(){
 if(readIntimacy(allData.intimacy?.[intimacyDay]).sent)return;
 const pool=intimacyChallengePool().filter(index=>index!==intimacyC);
 if(!pool.length)return;
 const random=new Uint32Array(1);crypto.getRandomValues(random);
 intimacyC=pool[random[0]%pool.length];
 $('challengeConsent').checked=false;renderIntimacyChallenge();
}
for(const [index,group] of intimacyCategories.entries()){
 const option=document.createElement('option');option.value=String(index);option.textContent=group.name;$('intimacyCategory').append(option);
}

setInterval(()=>{if(currentView==='intimacy')refreshShared();},5000);
