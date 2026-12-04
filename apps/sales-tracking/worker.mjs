const noStore={'Cache-Control':'no-store, no-cache, max-age=0','CDN-Cache-Control':'no-store','Cloudflare-CDN-Cache-Control':'no-store','Pragma':'no-cache','Expires':'0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
export function destinationUrl(value,utm={}){
 const target=new URL(value);const host=target.hostname.toLowerCase().replace(/\.$/,'');
 if(!['https:','http:'].includes(target.protocol)||target.username||target.password||!host.includes('.')||/^\d+(\.\d+)*$/.test(host)||host.includes(':')||host==='go.krtrlocal.tv'||host.endsWith('.go.krtrlocal.tv')||host.endsWith('.local')||host==='localhost')throw Error('Invalid stored destination.');
 for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'])if(typeof utm[key]==='string'&&utm[key])target.searchParams.set(key,utm[key]);
 return target.href;
}
export function requestMetadata(request){
 const ua=(request.headers.get('user-agent')||'').slice(0,512).toLowerCase();let referrer=null;
 try{const value=new URL(request.headers.get('referer'));if(['http:','https:'].includes(value.protocol)&&value.origin.length<=300)referrer=value.origin;}catch{}
 const device=/ipad|tablet/.test(ua)?'tablet':/mobile|iphone|android/.test(ua)?'mobile':ua?'desktop':'unknown';
 const browser=/edg\//.test(ua)?'edge':/opr\/|opera/.test(ua)?'opera':/firefox\//.test(ua)?'firefox':/chrome\/|crios\//.test(ua)?'chrome':/safari\//.test(ua)?'safari':'unknown';
 const os=/android/.test(ua)?'android':/iphone|ipad|ipod/.test(ua)?'ios':/windows/.test(ua)?'windows':/macintosh|mac os/.test(ua)?'macos':/linux/.test(ua)?'linux':'unknown';
 return {referrer,device,browser,os,country:/^[A-Z]{2}$/.test(request.cf?.country||'')?request.cf.country:null,suspected_bot:!ua||/bot|crawl|spider|preview|facebookexternalhit|facebot|slackbot|twitterbot|whatsapp|telegrambot|discordbot|linkedinbot|headless|curl\/|wget\/|krtr-tracking-verification/.test(ua)};
}
function errorPage(status,message){return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KRTR Local · Tracking link</title><style>body{font-family:Arial,sans-serif;background:#f2f5f6;color:#172a36;margin:0;padding:12vh 24px}main{max-width:560px;margin:auto;padding:32px;border-radius:12px;background:white}a{color:#075f65}</style><main><p>KRTR LOCAL</p><h1>This link is unavailable</h1><p>${message}</p><p><a href="https://krtrlocal.tv/">Visit KRTRLocal.tv</a></p></main></html>`,{status,headers:{...noStore,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});}
export async function handleTracking(request,env,ctx,fetcher=fetch){
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{...noStore,Allow:'GET, HEAD'}});
 const incoming=new URL(request.url);if(incoming.hostname!==env.PUBLIC_HOST)return errorPage(404,'Please check the address printed on your material.');
 const path=incoming.pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);if(!path||path[1].length>64||path[2].length>64)return errorPage(404,'This address is not an enabled KRTR Local tracking link.');
 const rpc=async(name,payload)=>{const base=new URL(env.SUPABASE_URL);if(base.protocol!=='https:'||!base.hostname.endsWith('.supabase.co'))throw Error('Invalid resolver configuration.');const response=await fetcher(new URL('/rest/v1/rpc/'+name,base),{method:'POST',headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:'Bearer '+env.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(3000)});if(!response.ok)throw Error('Tracking database unavailable.');return response.json();};
 let resolved,target;try{resolved=await rpc('sales_tracking_resolve',{p_key:env.TRACKING_ACCESS_TOKEN,p_campaign:path[1],p_link:path[2]});if(!resolved)return errorPage(404,'This link may be disabled. Please visit KRTR Local directly.');target=destinationUrl(resolved.destination,resolved.utm);}catch{console.warn(JSON.stringify({code:'tracking_lookup_unavailable'}));return errorPage(503,'Please try again shortly, or visit KRTR Local directly.');}
 if(request.method==='GET'){
  const meta=requestMetadata(request);const payload={p_key:env.TRACKING_ACCESS_TOKEN,p_event:crypto.randomUUID(),p_link:resolved.link_id,p_at:new Date().toISOString(),p_referrer:meta.referrer,p_device:meta.device,p_browser:meta.browser,p_os:meta.os,p_country:meta.country,p_bot:meta.suspected_bot};
  ctx.waitUntil((async()=>{for(let attempt=0;attempt<2;attempt++)try{await rpc('sales_tracking_record',payload);return;}catch{if(attempt===1)console.warn(JSON.stringify({code:'tracking_analytics_unavailable'}));}})());
 }
 return new Response(null,{status:302,headers:{...noStore,Location:target}});
}
export default {fetch:handleTracking};
