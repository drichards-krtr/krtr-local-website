import {bridgeSecret,readSigned} from '@/lib/broadcast-contract.mjs';
import {syncAllSales} from '@/lib/salesFulfillment';
export const runtime='nodejs';export const maxDuration=300;
export async function POST(request:Request){let input;try{input=await readSigned(request,bridgeSecret(process.env));if(input.op!=='sync')throw new Error();}catch{return Response.json({error:'Unauthorized'},{status:401});}try{const result=await syncAllSales(input.work);return Response.json(result,{status:result.failed?503:200,headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Fulfillment sync failed; retry is safe.'},{status:503});}}
