import {SocialError,stmt,rows,one,blocked,relation,notification,coupleRequests} from './social-service';
type Env={DB?:D1Database};type User={id:string};
function fail(message:string,status=400):never{throw new SocialError(status,message)}
export function gameDay(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Campo_Grande',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
async function members(e:Env,pair:string){return (await rows(e,'SELECT user_id FROM cd_members WHERE couple_id=? ORDER BY user_id',pair)).map(x=>x.user_id);}
async function myPair(e:Env,u:string){const m=await one(e,'SELECT couple_id FROM cd_members WHERE user_id=?',u);return m?.couple_id||null;}
function level(xp:number){return {xp,level:Math.floor(Math.max(0,xp)/100)+1,progress:Math.max(0,xp)%100,next:100};}
export async function dailyStatement(e:Env,pair:string,id:string){
 const day=gameDay(),existing=await one(e,'SELECT activity_id FROM cd_daily WHERE couple_id=? AND date=?',pair,day);
 if(existing){if(existing.activity_id===id)return null;fail('Este casal já selecionou um desafio hoje. A proposta fica para outro dia.',409);}
 // Older sent cards also consume today's slot, including records made before this migration.
 const legacy=await rows(e,'SELECT payload FROM cd_entries WHERE owner_key LIKE ? AND date=?','intimacy:'+pair+':%',day);
 for(const r of legacy){try{const v=JSON.parse(JSON.parse(r.payload).note);if(v.sent||v.done)fail('Este casal já selecionou um desafio hoje.',409);}catch(error){if(error instanceof SocialError)throw error;}}
 return stmt(e,'INSERT INTO cd_daily(couple_id,date,activity_id) VALUES(?,?,?)',pair,day,id);
}
export async function activityAccess(e:Env,u:string,id:string){const a=await one(e,'SELECT * FROM cd_activities WHERE id=?',id);if(!a)fail('Atividade indisponível.',404);const participants:string[]=JSON.parse(a.participants),current=await members(e,a.couple_id);if(!participants.every(p=>current.includes(p)))fail('O vínculo desta atividade mudou.',403);if(a.visibility==='private'&&!current.includes(a.creator))fail('O vínculo desta atividade mudou.',403);if(u!==a.creator&&!participants.includes(u))fail('Atividade privada.',403);for(const p of participants)if(await blocked(e,a.creator,p))fail('Atividade indisponível.',403);if(a.kind==='friend'&&(await relation(e,a.creator,participants[0]))?.status!=='accepted')fail('A amizade desta atividade foi encerrada.',403);if(a.kind==='friend-couple'&&!(await coupleRequests(e,a.creator)).some(r=>r.accepted&&participants.every(p=>r.members.some(m=>m.id===p))))fail('A amizade entre casais mudou.',403);return {...a,people:participants};}
async function notifyActivity(e:Env,a:any,kind:string){for(const id of [...new Set<string>([a.creator,...JSON.parse(a.participants)])])await notification(e,a.id+':'+kind+':'+id,id,a.creator,kind,'Você recebeu uma nova atividade ou atualização. Confira sua área de desafios.','activity:'+a.id,a.id);}
async function award(e:Env,a:any){
 const config=JSON.parse(a.points),people:string[]=JSON.parse(a.participants),now=Date.now(),statements=[];
 let awardFilter="status='confirmed'";
 if(a.kind==='experience'){
  statements.push(stmt(e,"INSERT INTO cd_experience_awards(couple_id,experience_id,activity_id) SELECT couple_id,experience_id,id FROM cd_activities WHERE id=? AND status='confirmed' ON CONFLICT DO NOTHING",a.id));
  awardFilter+=" AND EXISTS(SELECT 1 FROM cd_experience_awards w WHERE w.couple_id=cd_activities.couple_id AND w.experience_id=cd_activities.experience_id AND w.activity_id=cd_activities.id)";
 }
 for(const p of people)statements.push(stmt(e,`INSERT INTO cd_xp(id,user_id,amount,reason,created_at) SELECT ?,?,?,?,? FROM cd_activities WHERE id=? AND ${awardFilter} ON CONFLICT(id) DO NOTHING`,'activity:'+a.id+':'+p,p,config.individual,'activity',now,a.id));
 if(config.couple)statements.push(stmt(e,`INSERT INTO cd_couple_xp(id,couple_id,amount,reason,created_at) SELECT ?,couple_id,?,'activity',? FROM cd_activities WHERE id=? AND ${awardFilter} ON CONFLICT(id) DO NOTHING`,'activity:'+a.id,config.couple,now,a.id));
 statements.push(stmt(e,"INSERT INTO cd_game_audit(id,user_id,action,details,created_at) SELECT ?,?,'award',?,? WHERE EXISTS(SELECT 1 FROM cd_xp WHERE id=?) ON CONFLICT(id) DO NOTHING",'award:'+a.id,a.creator,a.id,now,'activity:'+a.id+':'+people[0]));
 return statements;
}
export async function gameRoute(req:Request,e:Env,u:User){
 const pair=await myPair(e,u.id),url=new URL(req.url),preference=await one(e,'SELECT * FROM cd_game_preferences WHERE user_id=?',u.id),admin=!!await one(e,'SELECT 1 FROM cd_game_admins WHERE user_id=?',u.id);
 if(req.method==='GET'){
  const individual=(await one(e,'SELECT COALESCE(SUM(amount),0) AS n FROM cd_xp WHERE user_id=?',u.id)).n;
  const couple=pair?(await one(e,'SELECT COALESCE(SUM(amount),0) AS n FROM cd_couple_xp WHERE couple_id=?',pair)).n:0;
  if(url.searchParams.get('action')==='summary')return {individual:level(individual),couple:level(couple)};
  const activities=[];if(preference)for(const a of await rows(e,'SELECT * FROM cd_activities WHERE couple_id=? OR creator=? ORDER BY created_at DESC LIMIT 200',pair||'',u.id)){try{activities.push(await activityAccess(e,u.id,a.id));}catch{}}
  const catalog=preference&&pair?await rows(e,'SELECT x.*,COALESCE(m.favorite,0) AS favorite,COALESCE(m.wish,0) AS wish,EXISTS(SELECT 1 FROM cd_experience_awards w WHERE w.couple_id=? AND w.experience_id=x.id) AS completed FROM cd_experiences x LEFT JOIN cd_experience_marks m ON m.experience_id=x.id AND m.user_id=? WHERE x.couple_id IS NULL OR x.couple_id=? ORDER BY x.title',pair,u.id,pair):[];
  for(const a of activities){a.shareProposal=await one(e,'SELECT text,revision,published FROM cd_share_proposals WHERE activity_id=?',a.id);a.approvals=await rows(e,'SELECT user_id,kind FROM cd_activity_approvals WHERE activity_id=?',a.id);a.participantNames=await rows(e,'SELECT user_id,name FROM cd_profiles WHERE user_id IN(SELECT value FROM json_each(?))',a.participants);delete a.people;}
  const history=await rows(e,'SELECT id,amount,reason,created_at FROM cd_xp WHERE user_id=? ORDER BY created_at DESC LIMIT 100',u.id);
  const confirmed=activities.filter(a=>a.status==='confirmed'),badges=[];if(confirmed.length)badges.push('Primeira conexão confirmada');if(confirmed.filter(a=>a.kind!=='experience').length>=10)badges.push('Dez momentos juntos');if(individual>=1000)badges.push('1000 XP');if(couple>=5000)badges.push('5000 XP em dupla');if(confirmed.some(a=>a.kind==='weekly'))badges.push('Primeira missão semanal');
  return {adult:!!preference,notifications:preference?.notifications!==0,admin,individual:level(individual),couple:level(couple),coupleId:pair,activities,catalog,history,badges,daily:pair?await one(e,'SELECT * FROM cd_daily WHERE couple_id=? AND date=?',pair,gameDay()):null,config:admin?await rows(e,'SELECT * FROM cd_game_config'):[],audit:admin?await rows(e,'SELECT * FROM cd_game_audit ORDER BY created_at DESC LIMIT 100'):[]};
 }
 if(req.headers.get('origin')!==url.origin)fail('Reabra o app.',403);const raw=await req.text();if(raw.length>12000)fail('Solicitação muito grande.',413);let b:any;try{b=JSON.parse(raw)}catch{fail('Dados inválidos.')}
 if(b.action==='preferences'){if(b.adult!==true)fail('Confirme que tem 18 anos ou mais.');await stmt(e,'INSERT INTO cd_game_preferences(user_id,adult_at,notifications) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET notifications=excluded.notifications',u.id,Date.now(),b.notifications===false?0:1).run();return {ok:true};}
 if(!preference)fail('Confirme sua maioridade antes de continuar.',403);
 if(b.action==='config'){if(!admin)fail('Sem permissão.',403);if(!Number.isInteger(b.individual)||!Number.isInteger(b.couple)||b.individual<0||b.couple<0||b.individual>200||b.couple>200)fail('Use valores inteiros entre 0 e 200.');if(!await one(e,'SELECT kind FROM cd_game_config WHERE kind=?',b.kind))fail('Regra inválida.');await e.DB!.batch([stmt(e,'UPDATE cd_game_config SET individual=?,couple=? WHERE kind=?',b.individual,b.couple,b.kind),stmt(e,'INSERT INTO cd_game_audit VALUES(?,?,?,?,?)',crypto.randomUUID(),u.id,'config',JSON.stringify({kind:b.kind,individual:b.individual,couple:b.couple}),Date.now())]);return {ok:true};}
 if(b.action==='reverse'){if(!admin)fail('Sem permissão.',403);const a=await one(e,'SELECT * FROM cd_activities WHERE id=? AND status=\'confirmed\'',b.id);if(!a)fail('Atividade não encontrada.');const statements=[];for(const xp of await rows(e,"SELECT * FROM cd_xp WHERE id LIKE ?",'activity:'+a.id+':%'))statements.push(stmt(e,"INSERT INTO cd_xp VALUES(?,?,?,'reversal',?) ON CONFLICT DO NOTHING",'reverse:'+xp.id,xp.user_id,-xp.amount,Date.now()));for(const xp of await rows(e,'SELECT * FROM cd_couple_xp WHERE id=?','activity:'+a.id))statements.push(stmt(e,"INSERT INTO cd_couple_xp VALUES(?,?,?,'reversal',?) ON CONFLICT DO NOTHING",'reverse:'+xp.id,xp.couple_id,-xp.amount,Date.now()));statements.push(stmt(e,'INSERT INTO cd_game_audit VALUES(?,?,?,?,?)',crypto.randomUUID(),u.id,'reverse',a.id,Date.now()));await e.DB!.batch(statements);return {ok:true};}
 if(!pair)fail('Vincule seu par para usar as experiências e desafios.');const current=await members(e,pair);if(current.length!==2)fail('O casal precisa estar vinculado.');
 if(b.action==='experience-create'){
  if(typeof b.title!=='string'||!b.title.trim()||b.title.length>80||typeof b.description!=='string'||b.description.length>1200)fail('Confira título e descrição.');if((await one(e,'SELECT COUNT(*) AS n FROM cd_experiences WHERE couple_id=?',pair)).n>=100)fail('O catálogo privado permite até 100 experiências.');await stmt(e,'INSERT INTO cd_experiences VALUES(?,?,?,?,?,?)',crypto.randomUUID(),pair,b.title.trim(),b.description,String(b.category||'Conexão').slice(0,30),['Leve','Moderado','Avançado'].includes(b.difficulty)?b.difficulty:'Leve').run();return {ok:true};
 }
 if(b.action==='mark'){
  const x=await one(e,'SELECT * FROM cd_experiences WHERE id=? AND (couple_id IS NULL OR couple_id=?)',b.id,pair);if(!x)fail('Experiência privada.',403);await stmt(e,'INSERT INTO cd_experience_marks VALUES(?,?,?,?) ON CONFLICT(experience_id,user_id) DO UPDATE SET favorite=excluded.favorite,wish=excluded.wish',x.id,u.id,b.favorite?1:0,b.wish?1:0).run();return {ok:true};
 }
 if(b.action==='create'||b.action==='experience-done'||b.action==='weekly'){
  const count=(await one(e,'SELECT COUNT(*) AS n FROM cd_activities WHERE creator=? AND created_at>?',u.id,Date.now()-86400000)).n;if(count>=15)fail('Limite de 15 propostas por dia atingido.',429);
  let approvedPoints:{individual:number;couple:number}|null=null;if(b.action==='create'){const approved=await one(e,'SELECT x.*,u.mode,u.individual,u.couple FROM cd_experiences x JOIN cd_catalog_updates u ON u.experience_id=x.id WHERE x.id=? AND x.couple_id IS NULL',String(b.catalogId||''));if(!approved||approved.mode!==(b.kind||'partner'))fail('Selecione um desafio aprovado. Ideias novas vão primeiro para análise.');b.title=approved.title;b.description=approved.description;b.category=approved.category;b.intensity=approved.difficulty;approvedPoints={individual:approved.individual,couple:approved.couple};}
  let targetPair=pair,people=[current.find(x=>x!==u.id)],kind=b.kind||'partner',title=b.title,description=b.description,category=b.category,intensity=b.intensity||'Leve',visibility=b.visibility||'private',experienceId=null;
  if(b.action==='experience-done'){if(b.consent!==true)fail('Confirme sua participação voluntária.');const x=await one(e,'SELECT * FROM cd_experiences WHERE id=? AND (couple_id IS NULL OR couple_id=?)',b.id,pair);if(!x)fail('Experiência indisponível.',403);kind='experience';title=x.title;description=x.description;category=x.category;people=current;experienceId=x.id;visibility='private';}
  else if(b.action==='weekly'){kind='weekly';title='Um momento de conexão nesta semana';description='Planejem e reservem juntos um momento para conversar ou fazer uma atividade que ambos desejem.';category='Conexão';people=current;visibility='private';const week=Math.floor((Date.now()+3*86400000)/604800000);experienceId='week:'+week;if(await one(e,'SELECT 1 FROM cd_activities WHERE couple_id=? AND kind=\'weekly\' AND experience_id=? AND status NOT IN(\'rejected\',\'cancelled\')',pair,experienceId))fail('Vocês já têm uma missão nesta semana.');}
  else if(kind==='joint')people=current;
  else if(kind==='friend'||kind==='friend-couple'){
   if(typeof b.target!=='string'||(await relation(e,u.id,b.target))?.status!=='accepted'||await blocked(e,u.id,b.target))fail('Escolha um amigo disponível.');targetPair=await myPair(e,b.target);if(!targetPair)fail('O destinatário precisa estar vinculado a um casal.');const group=await members(e,targetPair);if(group.length!==2)fail('O casal destinatário precisa estar completo.');people=kind==='friend'?[b.target]:group;visibility='social';if(kind==='friend-couple'&&!(await coupleRequests(e,u.id)).some(r=>r.accepted&&people.every(x=>r.members.some(m=>m.id===x))))fail('Os casais precisam autorizar a amizade entre casais.');
  }else if(kind!=='partner')fail('Modalidade inválida.');
  if(typeof title!=='string'||!title.trim()||title.length>80||typeof description!=='string'||description.length>1200)fail('Use título de até 80 e descrição de até 1200 caracteres.');
  if(kind!=='experience'&&!['Romântico','Carinho','Diversão','Surpresa','Aventura','Picante','Conexão'].includes(category))fail('Categoria inválida.');if(visibility==='social'&&!['Romântico','Carinho','Diversão','Surpresa','Aventura','Conexão'].includes(category))fail('Esta categoria é exclusiva do casal.');if(!['private','social'].includes(visibility)||!['Leve','Moderado','Avançado'].includes(intensity))fail('Confira intensidade e privacidade.');
  if(b.deadline&&(!/^\d{4}-\d{2}-\d{2}$/.test(b.deadline)||!Number.isFinite(Date.parse(b.deadline+'T12:00:00Z'))||new Date(b.deadline+'T12:00:00Z').toISOString().slice(0,10)!==b.deadline||b.deadline<gameDay()))fail('Prazo inválido.');
  for(const id of people)if(await blocked(e,u.id,id))fail('Destinatário indisponível.');
  const config=approvedPoints||await one(e,'SELECT individual,couple FROM cd_game_config WHERE kind=?',kind),id=crypto.randomUUID(),now=Date.now();
  await stmt(e,'INSERT INTO cd_activities VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,u.id,targetPair,JSON.stringify(people),kind,title.trim(),description,category,intensity,visibility,b.deadline||null,'proposed',experienceId,JSON.stringify(config),now,now).run();
  const a=await one(e,'SELECT * FROM cd_activities WHERE id=?',id);if(kind==='experience')await stmt(e,'INSERT INTO cd_activity_approvals VALUES(?,?,?)',id,u.id,'complete').run();await notifyActivity(e,a,'proposal');return {ok:true,id};
 }
 const a=await activityAccess(e,u.id,String(b.id||''));const participants:string[]=a.people,terminal=['confirmed','rejected','cancelled'].includes(a.status);
 if(b.action==='reject'||b.action==='defer'||b.action==='cancel'){
  if(terminal)return {ok:true};if(b.action==='cancel'&&a.creator!==u.id)fail('Somente o criador pode cancelar.',403);if(b.action!=='cancel'&&!participants.includes(u.id))fail('Sem permissão.',403);if(b.action==='cancel'&&!['proposed','deferred'].includes(a.status))fail('Uma proposta aceita exige nova decisão dos participantes.');if(b.action==='defer'&&!['proposed','deferred'].includes(a.status))fail('Esta proposta já foi aceita.');await stmt(e,'UPDATE cd_activities SET status=?,updated_at=? WHERE id=? AND status=?',b.action==='cancel'?'cancelled':b.action==='reject'?'rejected':'deferred',Date.now(),a.id,a.status).run();await notifyActivity(e,a,b.action);return {ok:true};
 }
 if(b.action==='accept'){
  if(!participants.includes(u.id))fail('Somente os participantes podem aceitar.',403);if(!['proposed','deferred'].includes(a.status))return {ok:true};if(a.deadline&&a.deadline<gameDay())fail('O prazo desta proposta terminou.');if(b.consent!==true)fail('Confirme sua vontade de participar.');
  const statements=[];const daily=await dailyStatement(e,a.couple_id,a.id);if(daily)statements.push(daily);statements.push(stmt(e,'INSERT INTO cd_activity_approvals VALUES(?,?,?) ON CONFLICT DO NOTHING',a.id,u.id,'accept'));statements.push(stmt(e,"UPDATE cd_activities SET status='accepted',updated_at=? WHERE id=? AND status IN('proposed','deferred') AND (SELECT COUNT(*) FROM cd_activity_approvals WHERE activity_id=? AND kind='accept')=?",Date.now(),a.id,a.id,participants.length));try{await e.DB!.batch(statements);}catch{fail('Já existe uma seleção para este casal hoje. Atualize para conferir.',409);}await notifyActivity(e,a,'accepted');return {ok:true};
 }
 if(b.action==='complete'){
  if(!participants.includes(u.id))fail('Somente participantes podem informar a conclusão.',403);if(a.status==='confirmed')return {ok:true};if(a.kind!=='experience'&&a.status!=='accepted')fail('A atividade precisa ser aceita por todos antes de concluir.');if(a.kind==='experience'&&!['proposed','accepted'].includes(a.status))fail('Esta experiência não está pendente.');if(b.consent!==true)fail('Confirme sua participação voluntária.');
  const statements=[stmt(e,'INSERT INTO cd_activity_approvals VALUES(?,?,?) ON CONFLICT DO NOTHING',a.id,u.id,'complete')];
  const final=a.kind==='experience'||participants.includes(a.creator);
  statements.push(stmt(e,`UPDATE cd_activities SET status=?,updated_at=? WHERE id=? AND status=? AND (SELECT COUNT(*) FROM cd_activity_approvals WHERE activity_id=? AND kind='complete')=?`,final?'confirmed':'reported',Date.now(),a.id,a.status,a.id,participants.length));
  if(final)statements.push(...await award(e,a));await e.DB!.batch(statements);await notifyActivity(e,a,'completed');return {ok:true};
 }
 if(b.action==='confirm'){
  if(a.creator!==u.id)fail('Somente quem propôs pode confirmar.',403);if(a.status==='confirmed')return {ok:true};if(a.status!=='reported')fail('Aguarde a conclusão dos participantes.');if(b.consent!==true)fail('Confirme a validação da atividade.');await e.DB!.batch([stmt(e,"UPDATE cd_activities SET status='confirmed',updated_at=? WHERE id=? AND status='reported'",Date.now(),a.id),...await award(e,a)]);await notifyActivity(e,a,'confirmed');return {ok:true};
 }
 if(b.action==='share'){
  if(a.status!=='confirmed'||!current.includes(u.id)||a.couple_id!==pair)fail('Somente o casal participante pode autorizar a publicação.',403);
  if(typeof b.text!=='string'||b.text.length>500)fail('Use até 500 caracteres.');
  const previous=await one(e,'SELECT * FROM cd_share_proposals WHERE activity_id=?',a.id);if(previous?.published)return {ok:true,status:'published',postId:'activity-share:'+a.id};
  if(b.revision!==undefined&&(!previous||previous.revision!==b.revision||previous.text!==b.text.trim()))fail('O texto mudou. Atualize antes de aprovar.',409);
  const text=b.text.trim(),revision=previous?.text===text?previous.revision:crypto.randomUUID();
  await e.DB!.batch([
   stmt(e,"INSERT INTO cd_share_proposals(activity_id,proposer,couple_id,text,revision) VALUES(?,?,?,?,?) ON CONFLICT(activity_id) DO UPDATE SET text=excluded.text,revision=excluded.revision WHERE published=0 AND (?='' OR revision=?)",a.id,u.id,pair,text,revision,b.revision||'',b.revision||''),
   stmt(e,'INSERT INTO cd_share_approvals SELECT activity_id,?,revision FROM cd_share_proposals WHERE activity_id=? AND revision=? AND published=0 ON CONFLICT(activity_id,user_id) DO UPDATE SET revision=excluded.revision',u.id,a.id,revision),
   stmt(e,"INSERT INTO cd_posts(id,user_id,body,created_at) SELECT ?,?,? || text,? FROM cd_share_proposals p WHERE activity_id=? AND revision=? AND published=0 AND (SELECT COUNT(*) FROM cd_share_approvals v JOIN cd_members m ON m.user_id=v.user_id WHERE v.activity_id=p.activity_id AND v.revision=p.revision AND m.couple_id=p.couple_id)=2 ON CONFLICT(id) DO NOTHING",'activity-share:'+a.id,u.id,'Uma conquista a dois! '+JSON.parse(a.points).couple+' XP do casal. ',Date.now(),a.id,revision),
   stmt(e,"UPDATE cd_share_proposals SET published=1 WHERE activity_id=? AND EXISTS(SELECT 1 FROM cd_posts WHERE id=?)",a.id,'activity-share:'+a.id)
  ]);
  const saved=await one(e,'SELECT revision,published FROM cd_share_proposals WHERE activity_id=?',a.id);
  if(saved?.revision!==revision)fail('O texto mudou. Atualize antes de aprovar.',409);
  const published=!!saved.published;
  if(!published)for(const id of current.filter(id=>id!==u.id))await notification(e,'share:'+a.id+':'+revision+':'+id,id,u.id,'proposal','Uma publicação do casal aguarda sua aprovação.','activity:'+a.id,a.id);
  return {ok:true,status:published?'published':'pending_approval',postId:published?'activity-share:'+a.id:undefined};
 }

 fail('Ação inválida.');
}
