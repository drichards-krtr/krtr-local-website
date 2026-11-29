import {createHmac,timingSafeEqual} from 'node:crypto';
export const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export function bridgeSecret(env){const key=env.SALES_NRCS_BRIDGE_SECRET;if(!key||key.length<32)throw new Error('Sales/NRCS connection is not configured.');return key;}
export const signature=(body,time,key)=>createHmac('sha256',key).update(time+'\n'+body).digest('hex');
export function authorized(body,time,sig,key,now=Date.now()){
 if(!/^\d{13}$/.test(time||'')||Math.abs(now-Number(time))>60000||!/^[a-f0-9]{64}$/.test(sig||''))return false;
 return timingSafeEqual(Buffer.from(sig),Buffer.from(signature(body,time,key)));
}
export async function signedFetch(url,value,key,timeout=25000){const body=JSON.stringify(value),time=String(Date.now());return fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-krtr-time':time,'x-krtr-signature':signature(body,time,key)},body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(timeout)});}
export async function readSigned(request,key){if(Number(request.headers.get('content-length')||0)>1000000)throw new Error('Request too large');const body=await request.text();if(Buffer.byteLength(body)>1000000||!authorized(body,request.headers.get('x-krtr-time'),request.headers.get('x-krtr-signature'),key))throw new Error('Unauthorized');return JSON.parse(body);}
export function validateBatch(value,program,date){
 if(value?.schema_version!==1||value.program_id!==program||value.run_on!==date||typeof value.mapped!=='boolean'||!Array.isArray(value.placements)||value.placements.length>100)throw new Error('Invalid Sales placement response.');
 const ids=new Set();for(const p of value.placements){if(!uuid(p.id)||ids.has(p.id)||!uuid(p.agreement_id)||!uuid(p.line_id)||!Number.isSafeInteger(p.revision)||p.revision<1||!Array.isArray(p.payload?.materials)||p.payload.materials.length>8||typeof p.payload.advertiser!=='string'||p.payload.advertiser.length>300||typeof p.payload.eligible!=='boolean'||!['P04','P05','P07','P08','P09','P10','P11','P13'].includes(p.payload.product_code))throw new Error('Invalid placement.');ids.add(p.id);
 for(const m of p.payload.materials)if(!uuid(m.media_id)||!uuid(m.asset_id)||!Number.isSafeInteger(m.version)||!/^[a-f0-9]{64}$/.test(m.sha256||'')||!['png','jpg','webp'].includes(m.format)||typeof m.content!=='object'||m.content===null)throw new Error('Invalid approved material.');}
 return value;
}
