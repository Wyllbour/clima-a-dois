import { SocialError } from './social-service';

// Read-only administrative metrics. The caller must already be authenticated
// by person() in couple-service (Supabase + device session).
type Env={DB?:D1Database};
type User={id:string};
async function scalar(e:Env,sql:string,...params:unknown[]){
 const {results}=await e.DB!.prepare(sql).bind(...params).all<{n:number}>();
 return Math.max(0,Number(results[0]?.n)||0);
}
export async function adminDashboardRoute(req:Request,e:Env,user:User){
 if(req.method!=='GET')throw new SocialError(405,'Método não permitido.');
 if(!e.DB)throw new SocialError(503,'Banco indisponível.');
 const permission=await e.DB.prepare('SELECT user_id FROM cd_game_admins WHERE user_id=? LIMIT 1').bind(user.id).all();
 if(!permission.results.length)throw new SocialError(403,'Acesso restrito aos administradores.');
 const days=Number(new URL(req.url).searchParams.get('days')||14);
 if(![7,14,30].includes(days))throw new SocialError(400,'Período inválido.');
 const threshold=Date.now()-days*86400000;
 const users=await scalar(e,'SELECT count(*) AS n FROM cd_profiles p WHERE NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=p.user_id)');
 const couples=await scalar(e,'SELECT count(*) AS n FROM cd_couples c WHERE (SELECT count(*) FROM cd_members m WHERE m.couple_id=c.id)=2');
 const singles=await scalar(e,'SELECT count(*) AS n FROM cd_profiles p WHERE NOT EXISTS(SELECT 1 FROM cd_members m WHERE m.user_id=p.user_id) AND NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=p.user_id)');
 const invitations=await scalar(e,'SELECT count(*) AS n FROM cd_personal_invites');
 const posts=await scalar(e,'SELECT count(*) AS n FROM cd_posts');
 const messages=await scalar(e,'SELECT count(*) AS n FROM cd_messages')+await scalar(e,'SELECT count(*) AS n FROM cd_private_messages');
 const challenges=await scalar(e,"SELECT count(*) AS n FROM cd_activities WHERE status='confirmed'");
 const games=await scalar(e,'SELECT count(*) AS n FROM cd_play_sessions');
 const registrations=await e.DB.prepare("SELECT date(created_at/1000,'unixepoch') AS day,count(*) AS n FROM cd_social WHERE created_at>=? GROUP BY date(created_at/1000,'unixepoch') ORDER BY day").bind(threshold).all<{day:string;n:number}>();
 const recent=await e.DB.prepare("SELECT p.name,s.created_at,CASE WHEN EXISTS(SELECT 1 FROM cd_members m WHERE m.user_id=p.user_id) THEN 'casal' ELSE 'solteiro' END AS status FROM cd_profiles p JOIN cd_social s ON s.user_id=p.user_id WHERE NOT EXISTS(SELECT 1 FROM cd_deleted_accounts d WHERE d.user_id=p.user_id) ORDER BY s.created_at DESC LIMIT 6").all<{name:string;created_at:number;status:string}>();
 const totals=new Map(registrations.results.map(x=>[x.day,Number(x.n)||0]));
 const start=new Date();start.setUTCHours(0,0,0,0);
 const trend=Array.from({length:days},(_,i)=>{const date=new Date(start.getTime()-(days-1-i)*86400000).toISOString().slice(0,10);return {date,users:totals.get(date)||0};});
 return {generatedAt:Date.now(),days,metrics:{users,couples,singles,invitations,posts,messages,challenges,games},trend,recentUsers:recent.results.map(x=>({name:x.name,status:x.status,createdAt:x.created_at})),moderation:{available:false}};
}
