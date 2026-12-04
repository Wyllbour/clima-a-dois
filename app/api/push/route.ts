import { env } from 'cloudflare:workers';
import { handleApp } from '../../../lib/couple-service';
export const GET=(req:Request)=>handleApp(req,env,'push');
export const POST=(req:Request)=>handleApp(req,env,'push');
