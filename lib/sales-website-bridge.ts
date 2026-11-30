import "server-only";
import {createHmac} from "node:crypto";
export async function salesWebsite(input:Record<string,unknown>){
 const key=process.env.SALES_WEBSITE_BRIDGE_SECRET;if(!key||key.length<32)throw new Error("Sales website connection is not configured.");
 const origin=new URL(process.env.SALES_WEBSITE_API_ORIGIN||"https://sales.krtrlocal.tv");
 if(origin.protocol!=="https:"&&!['localhost','127.0.0.1'].includes(origin.hostname))throw new Error("Invalid Sales website origin.");
 const body=JSON.stringify(input),stamp=String(Date.now());
 return fetch(new URL('/api/integrations/website',origin),{method:"POST",headers:{"Content-Type":"application/json","x-sales-timestamp":stamp,"x-sales-signature":createHmac('sha256',key).update(stamp+'\n'+body).digest('hex')},body,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
}
export function coverageProduct(primary:{slug?:string}|null,tags:string[]=[]){
 const map:Record<string,string>={elections:'P07',sports:'P08','school-sports':'P08','sports-leagues':'P08','local-government':'P09',government:'P09','lpc-government':'P09','dysart-government':'P09','vinton-government':'P09','shellsburg-government':'P09',schools:'P10','school-activities':'P10',ucsd:'P10',vscsd:'P10',bcsd:'P10',events:'P11','community-events':'P11'};
 // Editorial primary category wins; geography or secondary tags cannot override it.
 if(primary?.slug)return map[primary.slug]||null;
 const eligible=[...new Set(tags.map(t=>map[t]).filter(Boolean))];return eligible.length===1?eligible[0]:null;
}
