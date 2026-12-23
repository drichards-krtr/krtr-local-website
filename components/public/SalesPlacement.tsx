"use client";
import {useEffect,useRef,useState} from "react";
type Display={token:string;advertiser:string;recognition:string|null;width:number;height:number};
export default function SalesPlacement({product,storyId}:{product?:'P01'|'P02'|'P03'|'P06';storyId?:string}){
 const [display,setDisplay]=useState<Display|null>(null);const [loadedToken,setLoadedToken]=useState<string|null>(null);const frame=useRef<HTMLDivElement>(null);
 useEffect(()=>{
 let active=true,running=false,hadDisplay=false;const controller=new AbortController();let requestId=crypto.randomUUID();
 const refresh=async()=>{if(running||document.hidden)return;running=true;try{
 const response=await fetch('/api/public/sales-ads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(storyId?{op:'credit',storyId,requestId}:{op:'serve',product,requestId}),cache:'no-store',signal:controller.signal});
 if(active){if(response.ok){const next=await response.json();setDisplay(next);if(!next&&hadDisplay){requestId=crypto.randomUUID();setTimeout(()=>void refresh(),0);}hadDisplay=!!next;}else setDisplay(null);}
 }catch{/* Editorial content remains usable during integration outages. */}finally{running=false;}};
 // Cancel Strict Mode's discarded effect before making a serving request.
 const start=setTimeout(()=>void refresh(),0);const interval=setInterval(()=>void refresh(),60000);
 const foreground=()=>{if(!document.hidden)void refresh();};document.addEventListener('visibilitychange',foreground);
 return()=>{active=false;controller.abort();clearTimeout(start);clearInterval(interval);document.removeEventListener('visibilitychange',foreground);};
 },[product,storyId]);
 useEffect(()=>{if(!display||loadedToken!==display.token||!frame.current)return;
 let timer:ReturnType<typeof setTimeout>|undefined;let ratio=0;let sent=false;
 const clear=()=>{if(timer)clearTimeout(timer);timer=undefined;};
 const check=()=>{clear();if(!sent&&ratio>=0.5&&!document.hidden)timer=setTimeout(()=>{sent=true;void fetch('/api/public/sales-ads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'impression',token:display.token}),keepalive:true}).catch(()=>{});},1000);};
 const observer=new IntersectionObserver(entries=>{ratio=entries[0]?.intersectionRatio||0;check();},{threshold:[0,0.5,1]});observer.observe(frame.current);document.addEventListener('visibilitychange',check);
 return()=>{clear();observer.disconnect();document.removeEventListener('visibilitychange',check);};
 },[display,loadedToken,storyId]);
 if(!display)return null;const endpoint='/api/public/sales-ads?';const image=endpoint+new URLSearchParams({op:'media',token:display.token});
 return <div ref={frame} className={storyId?'my-4 flex items-center gap-3 rounded border border-black/10 p-3':'mx-auto my-6 w-full max-w-[900px]'}>
 <a data-track="sponsor_click" data-track-label={product||'coverage'} className={storyId?"shrink-0":"block"} href={endpoint+new URLSearchParams({op:'click',token:display.token})} rel="sponsored noopener" aria-label={`Sponsor: ${display.advertiser}`}>
 <img src={image} alt={`${display.advertiser} sponsor ${storyId?'logo':'banner'}`} width={display.width} height={display.height} className={storyId?'h-16 w-16 object-contain':'block h-auto w-full'} onLoad={()=>setLoadedToken(display.token)} onError={()=>setDisplay(null)}/>
 </a>{storyId&&<p className="text-sm">{display.recognition||`Coverage supported by ${display.advertiser}`}</p>}
 </div>;
}
