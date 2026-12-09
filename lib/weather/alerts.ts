import coverage from './coverage.json';
import {geometryIntersects} from './geometry';
import {nwsJSON,nwsFreshJSON,nwsURL} from './nws';
export type NwsAlert={id?:string;type?:string;geometry:unknown;properties:Record<string,any>};
export type AlertHealth={state:'ok'|'stale'|'partial'|'unavailable';asOf:string|null;message:string};
export type AlertDetail={id:string;headline:string;severity:string|null;area:string|null;effective:string|null;expires:string|null;impacts:string|null;instructions:string|null;source:string};
export type AlertResult={alerts:AlertDetail[];health:AlertHealth;features:NwsAlert[]};
export function districtCoverage(key:string){const d=coverage.districts[key as keyof typeof coverage.districts];return d?.approved?d:null;}
export async function matchesCoverage(alert:NwsAlert,district:string,zone:(url:string)=>Promise<unknown>):Promise<boolean>{
 const d=districtCoverage(district);if(!d)throw Error('Weather coverage is not approved for this district');
 if(alert.geometry)return d.features.some(f=>geometryIntersects(f.geometry,alert.geometry));
 const p=alert.properties,urls:string[]=Array.isArray(p.affectedZones)?p.affectedZones:[];
 const ugcs:string[]=Array.isArray(p.geocode?.UGC)?p.geocode.UGC:[];
 const candidates=[...new Set([...urls,...ugcs.filter(v=>/^IA[ZC]\d{3}$/.test(v)).map(v=>'https://api.weather.gov/zones/'+(v[2]==='C'?'county':'forecast')+'/'+v)])];
 if(!candidates.length)throw Error('Alert has no usable geographic applicability');
 let failed=false;
 for(const raw of candidates){
  if(!/^https:\/\/api\.weather\.gov\/zones\/(?:county|forecast|fire)\/IA[ZC]\d{3}$/.test(raw))continue;
  try{const geometry=await zone(raw);if(d.features.some(f=>geometryIntersects(f.geometry,geometry)))return true;}catch{failed=true;}
 }
 if(failed)throw Error('Some NWS zone boundaries are unavailable');return false;
}
export async function loadAlertPages(start='https://api.weather.gov/alerts/active?area=IA',fresh=false):Promise<{features:NwsAlert[];asOf:string}>{
 let next:string|null=start,oldest=Infinity;const features:NwsAlert[]=[];const seen=new Set<string>();
 for(let pages=0;next;pages++){
  if(pages>=20||seen.has(next))throw Error('Incomplete NWS pagination');seen.add(next);
  const r:{data:{features:NwsAlert[];pagination?:{next?:string}};asOf:string}=fresh?await nwsFreshJSON(next):await nwsJSON(next,60);
  if(!Array.isArray(r.data.features))throw Error('Invalid NWS alert collection');
  oldest=Math.min(oldest,Date.parse(r.asOf));features.push(...r.data.features);next=r.data.pagination?.next?nwsURL(r.data.pagination.next):null;
  if(next&&!new URL(next).pathname.startsWith('/alerts'))throw Error('Invalid NWS pagination');
 }
 return {features,asOf:new Date(oldest).toISOString()};
}
export const loadIowaAlerts=()=>loadAlertPages();
export function sourceLink(raw:unknown,fallback:string){try{const u=new URL(String(raw));if(u.protocol==='https:'&&(u.hostname==='weather.gov'||u.hostname.endsWith('.weather.gov')))return u.href;}catch{}return fallback;}
export async function selectDistrictAlerts(input:{features:NwsAlert[];asOf:string},district:string,zone:(url:string)=>Promise<unknown>,now=Date.now()):Promise<AlertResult>{
 const matches=new Map<string,NwsAlert>();let incomplete=false;
 for(const f of input.features){const p=f.properties;if(!p||p.status!=='Actual'||p.scope&&p.scope!=='Public'||p.messageType==='Cancel')continue;
  const end=Date.parse(p.ends||p.expires||'');if(!Number.isFinite(end)){incomplete=true;continue;}if(end<=now)continue;
  const effective=Date.parse(p.effective||p.sent||'');if(!Number.isFinite(effective)){incomplete=true;continue;}if(effective>now)continue;
  const id=p.id||f.id;if(typeof id!=='string'||!id){incomplete=true;continue;}
  try{if(await matchesCoverage(f,district,zone)){const previous=matches.get(id);if(!previous||String(p.sent)>String(previous.properties.sent))matches.set(id,f);}}catch{incomplete=true;}
 }
 const stale=now-Date.parse(input.asOf)>5*60000;
 return {features:[...matches.values()],alerts:[...matches].map(([id,f])=>({id,headline:f.properties.headline||f.properties.event||'NWS weather alert',severity:f.properties.severity||null,area:f.properties.areaDesc||null,effective:f.properties.effective||null,expires:f.properties.expires||null,impacts:f.properties.description||null,instructions:f.properties.instruction||null,source:sourceLink(f.properties.web,sourceLink(f.id,'https://www.weather.gov/'))})),health:{state:stale?'stale':incomplete?'partial':'ok',asOf:input.asOf,message:stale?'Weather alert information may be outdated.':incomplete?'Some weather alert coverage could not be verified.':'Checked against the National Weather Service.'}};
}
