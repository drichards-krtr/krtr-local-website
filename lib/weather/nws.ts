import {unstable_cache} from 'next/cache';
export const NWS_AGENT=process.env.NWS_USER_AGENT||'KRTR Local Weather (hello@krtrlocal.tv)';
export function nwsURL(raw:string){const u=new URL(raw);if(u.protocol!=='https:'||u.hostname!=='api.weather.gov'||u.username||u.password)throw Error('Untrusted NWS URL');return u.href;}
export async function nwsFreshJSON<T>(raw:string):Promise<{data:T;asOf:string}> {
 const response=await fetch(nwsURL(raw),{headers:{'User-Agent':NWS_AGENT,Accept:'application/geo+json'},cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('NWS unavailable ('+response.status+')');
 const stamp=response.headers.get('date'),age=Number(response.headers.get('age')||0);
 const time=stamp?Date.parse(stamp):Date.now();
 return {data:await response.json() as T,asOf:new Date((Number.isFinite(time)?time:Date.now())-Math.max(0,age)*1000).toISOString()};
}
// Explicit shared Data Cache remains effective inside cached public routes whose
// fetchCache is force-no-store. No request headers/cookies enter this cache.
export async function nwsJSON<T>(raw:string,revalidate=300):Promise<{data:T;asOf:string}>{
 const url=nwsURL(raw);return unstable_cache(()=>nwsFreshJSON<T>(url),['nws-json-v1',url,String(revalidate)],{revalidate})();
}
