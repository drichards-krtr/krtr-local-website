import {timingSafeEqual} from "node:crypto";
import {syncChamberCoverage} from "@/lib/chamber-commerce";
export const runtime="nodejs";
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET||process.env.SALES_CRON_SECRET,actual=request.headers.get('authorization')||'',expected='Bearer '+secret;
 if(!secret||secret.length<32||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401});
 try{return Response.json(await syncChamberCoverage(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Chamber coverage sync failed; retry is safe.'},{status:503});}
}
