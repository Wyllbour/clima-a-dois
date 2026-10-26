type Env={DB?:D1Database};
export const notificationScope="n.user_id=? AND NOT(n.kind='xp' AND n.id LIKE 'xp:%' AND EXISTS(SELECT 1 FROM cd_notifications canonical WHERE canonical.user_id=n.user_id AND canonical.id='earned:activity:'||substr(n.id,4))) AND NOT EXISTS(SELECT 1 FROM cd_blocks b WHERE (b.user_id=? AND b.target=n.actor) OR (b.target=? AND b.user_id=n.actor))";
export async function unreadNotificationCount(e:Env,u:string){return (await e.DB!.prepare(`SELECT COUNT(*) AS n FROM cd_notifications n WHERE ${notificationScope} AND n.read=0`).bind(u,u,u).all<{n:number}>()).results[0].n;}
export function notificationSummary(n:{kind:string}){
 const content:Record<string,[string,string,string]>={
 'message':['Nova mensagem','Você recebeu uma nova mensagem.','message'],
 'referral':['Convite utilizado','Uma nova conta entrou pelo seu convite.','gift'],
 'friend-request':['Solicitação de amizade','Você recebeu uma solicitação de amizade.','people'],
 'friend-accepted':['Amizade aceita','Sua solicitação de amizade foi aceita.','people'],
 'couple-request':['Convite de amizade','Você recebeu um convite de amizade entre casais.','people'],
 'couple-photo':['Foto do casal','Há uma atualização da foto do casal para conferir.','heart'],
 'play-invite':['Convite para jogar','Você recebeu um convite para uma partida.','game'],
 'play-turn':['Sua vez no jogo','Há uma ação aguardando você na partida.','game'],
 'xp':['XP e conquistas','Seu XP foi atualizado.','star'],
 'feed-like':['Reação no Feed','Alguém reagiu à sua publicação.','heart'],
 'feed-comment':['Comentário no Feed','Há um novo comentário na sua publicação.','message'],
 'post-published':['Publicação disponível','Sua publicação está disponível no Feed.','post'],
 'live':['Atualização no calendário','Há uma atualização no seu calendário.','calendar'],
 'catalog':['Novidade no app','Há uma nova atividade disponível.','game'],
 'security':['Segurança da conta','Um novo acesso à sua conta foi registrado.','shield'],
 'test':['Teste de notificação','Você solicitou um teste de notificação neste aparelho.','bell']
 };
 const [title,body,icon]=(Object.hasOwn(content,n.kind)?content[n.kind]:null)||(['proposal','accepted','completed','confirmed','cancel','reject','defer'].includes(n.kind)?['Atualização de atividade','Você recebeu uma atualização de atividade.','game']:['Novidade no Clima a Dois','Há uma novidade para você no app.','bell']);return {title,body,icon};
}
