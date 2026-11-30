import {timingSafeEqual} from 'node:crypto';
import {readSigned} from '@/lib/broadcast-contract.mjs';
import {createSalesAdminClient} from '@/lib/admin';
import {deliverAssetNotices} from '@/lib/asset-notices';
import {syncSocialReporting,inspectSocialReporting} from '@/lib/social-reporting';
export const runtime='nodejs';
export const maxDuration=300;
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){
 const key=process.env.CRON_SECRET||process.env.SALES_CRON_SECRET,actual=request.headers.get('authorization')||'',expected='Bearer '+key;
 if(!key||key.length<32||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))return Response.json({error:'Unauthorized'},{status:401,headers});
 return run(false);
}
export async function POST(request:Request){
 const key=process.env.SALES_OPERATIONS_JOB_SECRET;
 if(!key||key.length<32)return Response.json({error:'Unauthorized'},{status:401,headers});
 let body;try{body=await readSigned(request,key);}catch{return Response.json({error:'Unauthorized'},{status:401,headers});}
 if(body?.op==='social-diagnostics'&&Object.keys(body).length===1){try{return Response.json(await inspectSocialReporting(),{headers});}catch{return Response.json({error:'Reporting inspection failed.'},{status:503,headers});}}
 if(body?.op!=='social'||body.force!==true||Object.keys(body).some(k=>!['op','force'].includes(k)))return Response.json({error:'Invalid reporting operation'},{status:400,headers});
 return run(true);
}
async function run(force:boolean){try{if(!force){const {error}=await createSalesAdminClient().rpc('sales_generate_operation_notices');if(error)throw error;await deliverAssetNotices();}const result=await syncSocialReporting(force);return Response.json(result,{status:result.state==='failed'?503:200,headers});}catch{return Response.json({error:'Reporting requires a retry.'},{status:503,headers});}}
