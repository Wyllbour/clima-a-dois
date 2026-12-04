import {truthDeck} from '../truth-deck';
type Draw={question:string;dice?:number[];choices?:string[]};
type Plugin={id:string;name:string;icon:string;description:string;kind:'bottle'|'answers';draw:(context:{intensity:string},pick:(deck:string[])=>string,random:(n:number)=>number)=>Draw};
const cards=['Que cuidado faz você se sentir acolhido(a)?','Qual lembrança de vocês merece ser repetida?','O que você gostaria de aprender junto?','Qual música representa este momento?','Como seria um dia perfeito sem pressa?','Conte uma qualidade de cada pessoa da mesa.','Que pequeno gesto melhora seu dia?','Qual sonho você quer compartilhar?'];
const never=['Eu nunca preparei uma surpresa.','Eu nunca me emocionei com uma música.','Eu nunca escrevi uma carta de amor.','Eu nunca fiz uma viagem sem planejar.','Eu nunca cozinhei algo que deu errado.','Eu nunca mandei uma mensagem para a pessoa errada.','Eu nunca fiz uma playlist para alguém.','Eu nunca esqueci uma data importante.'];
// New answer/card/dice plugins reuse the same authorization, seats, transport and rewards.
export const gamePlugins:Record<string,Plugin>={
 truth:{id:'truth',name:'Verdade ou Desafio',icon:'♧',description:'Uma garrafa, perguntas e desafios que vocês escolhem aceitar.',kind:'bottle',draw:(context,pick)=>({question:pick(truthDeck[context.intensity])})},
 dice:{id:'dice',name:'Dados do Clima',icon:'⚄',description:'Dois dados combinam um gesto e um jeito de se conectar.',kind:'answers',draw:(_context,_pick,random)=>{const dice=[random(6)+1,random(6)+1];return {dice,question:['Um elogio','Uma lembrança feliz','Uma pergunta carinhosa','Uma música','Um cuidado','Um plano para dois'][dice[0]-1]+' · '+['com sinceridade','sem pressa','com humor','com gratidão','com carinho','olhando nos olhos'][dice[1]-1]};}},
 cards:{id:'cards',name:'Cartas do Clima',icon:'♡',description:'Cartas para conversar, descobrir e ouvir uns aos outros.',kind:'answers',draw:(_context,pick)=>({question:pick(cards)})},
 never:{id:'never',name:'Eu Nunca',icon:'☾',description:'Histórias e descobertas, com liberdade para não responder.',kind:'answers',draw:(_context,pick)=>({question:pick(never),choices:['Já','Nunca','Prefiro não responder']})},
};
export const games=Object.values(gamePlugins).map(({id,name,icon,description})=>({id,name,icon,description}));
