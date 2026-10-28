export const petRules={version:2,initial:80,maxAbsentHours:12,decay:{food:2,energy:1,hygiene:1,joy:1.5},sleepRecovery:18,careCooldown:60000,careXp:10,dailyBonus:10,welcome:50,freeFood:3,memoryReward:{coins:5,xp:5,limit:5},growth:{young:{xp:150,days:3},adult:{xp:500,days:10}}} as const;
export const species=[{id:'cat',name:'Gatinho'},{id:'dog',name:'Cachorrinho'},{id:'rabbit',name:'Coelhinho'},{id:'fox',name:'Raposinha'}] as const;
export const petColors=[{id:'original',name:'Original'},{id:'cream',name:'Creme'},{id:'gray',name:'Cinza'}] as const;
export const petShop=[
 {id:'food',name:'Porção de alimento',type:'food',value:'food',price:5,active:true,icon:'🥣'},
 {id:'bow',name:'Lacinho rosa',type:'accessory',value:'bow',price:15,active:true,icon:'🎀'},
 {id:'bandana',name:'Bandana lilás',type:'accessory',value:'bandana',price:20,active:true,icon:'♡'},
 {id:'hat',name:'Chapéu de passeio',type:'accessory',value:'hat',price:35,active:true,icon:'🎩'},
 {id:'clouds',name:'Entre as nuvens',type:'theme',value:'clouds',price:40,active:true,icon:'☁️'},
 {id:'sunset',name:'Fim de tarde',type:'theme',value:'sunset',price:40,active:true,icon:'🌅'}
] as const;
export const petQuests=[{id:'feed-once',name:'Uma refeição com carinho',description:'Alimente uma vez hoje.',target:1,kind:'feed',coins:5,xp:5,period:'daily'},{id:'play-twice',name:'Tempo de brincar',description:'Brinque duas vezes hoje.',target:2,kind:'play',coins:8,xp:8,period:'daily'},{id:'care-three-days',name:'Uma amizade crescendo',description:'Cuide em três dias diferentes.',target:3,kind:'activeDays',coins:20,xp:15,period:'lifetime'}] as const;
