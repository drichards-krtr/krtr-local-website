import {timingSafeEqual} from 'node:crypto';
import {deliverOutreachEmails} from '@/lib/outreach-delivery';
export const runtime='nodejs';export const maxDuration=120;
export async function GET(request:Request){const key=process.env.CRON_SECRET||process.env.SALES_CRON_SECRET,actual=request.headers.get('authorization')||'',expected='Bearer '+key;if(!key||key.length<32||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401});try{return Response.json(await deliverOutreachEmails(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Outreach delivery needs attention.'},{status:503});}}
