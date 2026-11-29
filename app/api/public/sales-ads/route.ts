import {salesWebsite,coverageProduct} from "@/lib/sales-website-bridge";
import {createServiceClient} from "@/lib/supabase/admin";
import {headers as requestHeaders} from "next/headers";
import {resolveDistrictFromHost,isExplicitDistrictHost} from "@/lib/districts";
async function websiteScope(){const host=(await requestHeaders()).get("host");return {district:resolveDistrictFromHost(host),source:isExplicitDistrictHost(host)?"district":"root"};}
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const uuid=(x:unknown)=>typeof x==='string'&&/^[0-9a-f-]{36}$/i.test(x);
async function visibleStory(id:string){
 const {data,error}=await createServiceClient().from('stories').select('id,status,published_at').eq('id',id).eq('district_key',(await websiteScope()).district).eq('status','published').single();
 if(error||!data?.published_at)return false;
 const stamp=/(?:Z|[+-]\d{2}:\d{2})$/.test(data.published_at)?data.published_at:data.published_at+'Z';return new Date(stamp).getTime()<=Date.now();
}
export async function POST(request:Request){
 const origin=request.headers.get('origin');if(request.headers.get('sec-fetch-site')==='cross-site'||(origin&&new URL(origin).host!==(request.headers.get('host')||new URL(request.url).host)))return new Response(null,{status:403,headers});
 const raw=await request.text();if(raw.length>4096)return new Response(null,{status:413,headers});
 try{
 const input=JSON.parse(raw);let response;
 if(input.op==='serve'){
 if(!['P01','P02','P03','P06'].includes(input.product)||!uuid(input.requestId))return new Response(null,{status:400,headers});
 response=await salesWebsite({op:'serve',product:input.product,requestId:input.requestId,district:(await websiteScope()).district,source:(await websiteScope()).source});
 }else if(input.op==='credit'){
 if(!uuid(input.requestId)||!uuid(input.storyId)||!await visibleStory(input.storyId))return Response.json(null,{headers});
 const {data,error}=await createServiceClient().from('sales_story_publications').select('district_key,published_at,primary_category,tags').eq('story_id',input.storyId).single();if(error||!data)return Response.json(null,{headers});
 response=await salesWebsite({op:'credit',storyId:input.storyId,requestId:input.requestId,source:(await websiteScope()).source,district:data.district_key,product:coverageProduct(data.primary_category,data.tags),publishedAt:data.published_at});
 }else if(input.op==='impression')response=await salesWebsite({op:'impression',token:input.token});
 else return new Response(null,{status:400,headers});
 if(!response.ok)return new Response(null,{status:response.status,headers});
 if(response.status===204)return new Response(null,{status:204,headers});
 return Response.json(await response.json(),{headers});
 }catch{return Response.json(null,{status:503,headers});}
}
export async function GET(request:Request){
 try{
 const url=new URL(request.url),token=url.searchParams.get('token')||'';if(token.length>600||!token)return new Response(null,{status:400,headers});
 const op=url.searchParams.get('op');if(op!=='media'&&op!=='click')return new Response(null,{status:400,headers});
 {
 const body=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString());
 if(body.storyId&&(!uuid(body.storyId)||!await visibleStory(body.storyId)))return new Response(null,{status:410,headers});
 }
 const response=await salesWebsite({op,token});if(!response.ok)return new Response(null,{status:response.status,headers});
 if(op==='click'){
 const {destination}=await response.json();const target=new URL(destination);if(!['https:','http:'].includes(target.protocol)||target.username||target.password)return new Response(null,{status:410,headers});
 return new Response(null,{status:302,headers:{...headers,Location:target.href}});
 }
 return new Response(await response.arrayBuffer(),{headers:{...headers,'Content-Type':'image/webp'}});
 }catch{return new Response(null,{status:503,headers});}
}
