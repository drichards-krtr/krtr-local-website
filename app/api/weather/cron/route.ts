import {timingSafeEqual} from 'node:crypto';
import {ingestWeather} from '@/lib/weather/ingestion';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function GET(request:Request){const secret=process.env.CRON_SECRET,expected=Buffer.from('Bearer '+secret),actual=Buffer.from(request.headers.get('authorization')||'');
 if(!secret||expected.length!==actual.length||!timingSafeEqual(expected,actual))return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
 try{const result=await ingestWeather();return Response.json(result,{status:result?.state==='unavailable'?503:200,headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Weather ingestion needs attention'},{status:503,headers:{'Cache-Control':'no-store'}});}}
