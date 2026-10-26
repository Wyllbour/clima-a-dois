import { env } from 'cloudflare:workers';
import { handleApp } from '../../../lib/couple-service';
export const GET=(req:Request)=>handleApp(req,env,'entries');
export const PATCH=(req:Request)=>handleApp(req,env,'entries');
