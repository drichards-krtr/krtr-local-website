import 'server-only';
import {createHash} from 'node:crypto';
import {createServiceClient} from '@/lib/supabase/admin';
import {loadAlertPages,matchesCoverage,type NwsAlert} from './alerts';
import {nwsJSON} from './nws';
export function canonicalJSON(value:unknown):string{return JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);}
export const digest=(v:unknown)=>createHash('sha256').update(canonicalJSON(v)).digest('hex');
export function referenceIds(f:NwsAlert):string[]{return [...new Set((Array.isArray(f.properties.references)?f.properties.references:[]).map((v:any)=>v.identifier||v['@id']).filter((v:unknown):v is string=>typeof v==='string'&&v.length>0).map((v:string)=>v.startsWith('https://api.weather.gov/alerts/')?decodeURIComponent(v.slice('https://api.weather.gov/alerts/'.length)):v))];}
export async function prepareRecords(features:NwsAlert[],zone:(url:string)=>Promise<unknown>){const entries=[];let partial=false;
 for(const f of features){const p=f.properties;if(!p||p.status!=='Actual'||p.scope!=='Public')continue;
  const id=p.id||f.id;
  if(typeof id!=='string'||!id||!['Alert','Update','Cancel'].includes(p.messageType)||!Number.isFinite(Date.parse(p.sent||''))){partial=true;continue;}
  const payload={...f,properties:{...p,id}},refs=referenceIds(f),districts=[];
  try{if(await matchesCoverage(f,'dlpc',zone))districts.push('dlpc');}catch{if(p.messageType!=='Cancel')partial=true;}
  const material={geometry:f.geometry,event:p.event,headline:p.headline,description:p.description,instruction:p.instruction,severity:p.severity,urgency:p.urgency,certainty:p.certainty,areaDesc:p.areaDesc,geocode:p.geocode,affectedZones:p.affectedZones,effective:p.effective,onset:p.onset,ends:p.ends,expires:p.expires};
  entries.push({id,hash:digest(payload),materialHash:digest(material),payload,refs,districts});
 }
 return {entries,partial};
}
export async function ingestWeather(){const db=createServiceClient(),claim=await db.rpc('weather_claim');if(claim.error)throw Error('Weather claim unavailable');if(claim.data?.state!=='claimed')return claim.data;
 const token=claim.data.token;
 try{
  const last=Date.parse(claim.data.last_success||''),since=new Date(Math.max(Date.now()-6*86400000,Number.isFinite(last)?last-5*60000:Date.now()-6*3600000));
  const recent=new URL('https://api.weather.gov/alerts');recent.searchParams.set('area','IA');recent.searchParams.set('start',since.toISOString());recent.searchParams.set('limit','500');
  const [active,history]=await Promise.all([loadAlertPages(undefined,true),loadAlertPages(recent.href,true)]);
  const unique=new Map<string,NwsAlert>();for(const f of [...history.features,...active.features])unique.set(digest(f),f);
  const batch=await prepareRecords([...unique.values()],async url=>(await nwsJSON<{geometry:unknown}>(url,86400)).data.geometry);
  const activeIds=active.features.filter(f=>f.properties?.status==='Actual'&&f.properties?.scope==='Public').map(f=>f.properties.id||f.id).filter((v):v is string=>typeof v==='string');
  const r=await db.rpc('weather_finish',{p_token:token,p_entries:batch.entries,p_active:activeIds,p_as_of:active.asOf<history.asOf?active.asOf:history.asOf,p_partial:batch.partial,p_error:null});
  if(r.error)throw Error('Weather batch rejected');return r.data;
 }catch{
  const r=await db.rpc('weather_finish',{p_token:token,p_entries:[],p_active:[],p_as_of:null,p_partial:true,p_error:'NWS retrieval or validation failed; previous alerts retained.'});
  if(r.error)throw Error('Weather ingestion recovery needs attention');return r.data;
 }
}
