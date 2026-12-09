import {timingSafeEqual} from 'node:crypto';
import {processMembership} from '@/lib/mykrtr/server';
export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
export async function GET(request:Request){const configured=process.env.CRON_SECRET;const supplied=request.headers.get('authorization')||'';const expected='Bearer '+configured;if(!configured||supplied.length!==expected.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401});
 try{return Response.json(await processMembership(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Membership delivery needs administrator attention'},{status:503});}}
