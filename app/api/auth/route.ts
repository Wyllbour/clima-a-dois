import { env } from 'cloudflare:workers';
import { handleApp } from '../../../lib/couple-service';
export const POST=(req:Request)=>handleApp(req,env,'auth');
