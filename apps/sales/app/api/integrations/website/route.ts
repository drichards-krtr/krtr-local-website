import {createHash} from "node:crypto";
import sharp from "sharp";
import {createSalesAdminClient} from "@/lib/admin";
import {bridgeKey,verifyBridge,mediaToken,verifyMediaToken,isUuid,publicDestination} from "@/lib/website-contract.mjs";
import {privateImageBytes} from "@/lib/asset-media";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function POST(request:Request){
 let key;try{key=bridgeKey(process.env);}catch{return Response.json({error:"Website integration unavailable"},{status:503,headers});}
 const body=await request.text();if(body.length>4096)return new Response(null,{status:413,headers});
 if(!verifyBridge(body,request.headers.get("x-sales-timestamp"),request.headers.get("x-sales-signature"),key))return new Response(null,{status:401,headers});
 try{
 const input=JSON.parse(body);const db=createSalesAdminClient();
 const call=async(name:string,args:Record<string,unknown>)=>{const {data,error}=await db.rpc(name,args);if(error)throw new Error("Website operation could not complete.");return data;};
 let data;
 if(input.op==="serve"){
 if(!isUuid(input.requestId))return new Response(null,{status:400,headers});
 data=await call("sales_serve_web_ad",{p_district:input.district,p_product:input.product,p_request:input.requestId,p_source:input.source});
 }else if(input.op==="credit"){
 if(!isUuid(input.storyId))return new Response(null,{status:400,headers});
 data=await call("sales_capture_article_credit",{p_story:input.storyId,p_district:input.district,p_product:input.product,p_published:input.publishedAt});
 if(data){if(!isUuid(input.requestId))return new Response(null,{status:400,headers});data=await call("sales_select_article_credit",{p_story:input.storyId,p_request:input.requestId,p_source:input.source});}
 }else if(input.op==="media"||input.op==="impression"||input.op==="click"){
 const token=verifyMediaToken(input.token,key);
 data=await call(token.kind==="delivery"?"sales_web_delivery":"sales_article_credit",token.kind==="delivery"?{p_delivery:token.id,p_event:input.op==="media"?null:input.op}:{p_story:token.id});
 if(!data)return new Response(null,{status:410,headers});
 if(token.kind==="credit"&&input.op==="impression")return new Response(null,{status:400,headers});
 if(input.op==="impression")return new Response(null,{status:204,headers});
 if(input.op==="click")return Response.json({destination:publicDestination(data.material.destination_url)},{headers});
 const {data:m,error}=await db.from("sales_asset_media").select("public_id,format,sha256").eq("id",data.material.media_id).single();if(error||!m)return new Response(null,{status:410,headers});
 const bytes=await privateImageBytes(m.public_id,m.format);if(createHash('sha256').update(bytes).digest('hex')!==m.sha256)return new Response(null,{status:410,headers});
 const output=await sharp(bytes).webp({quality:85,alphaQuality:100}).toBuffer();
 return new Response(new Uint8Array(output),{headers:{...headers,"Content-Type":"image/webp"}});
 }else return new Response(null,{status:400,headers});
 if(!data)return Response.json(null,{headers});
 const material=data.material;const token=mediaToken("delivery",data.delivery_id,key,Date.now(),data.story_id||null);
 // Only explicitly public display fields leave Sales. No asset IDs or financial data.
 return Response.json({token,advertiser:material.advertiser,recognition:material.recognition||null,width:material.width,height:material.height},{headers});
 }catch{return Response.json({error:"Website operation unavailable"},{status:503,headers});}
}
