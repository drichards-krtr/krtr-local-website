'use client';
import {useEffect,useState} from 'react';
import {sortActiveAlerts,type AlertSnapshot} from '@/lib/official-alerts/model';
export default function OfficialAlertCarousel({initial=[],scope}:{initial?:AlertSnapshot[];scope:string}) {
 const [alerts,setAlerts]=useState(initial),[index,setIndex]=useState(0),[paused,setPaused]=useState(false),[interacting,setInteracting]=useState(false),[reduced,setReduced]=useState(true),[clock,setClock]=useState(()=>new Date());
 useEffect(()=>{const preference=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReduced(preference.matches);update();preference.addEventListener('change',update);return()=>preference.removeEventListener('change',update);},[]);
 useEffect(()=>{const controller=new AbortController();const refresh=async()=>{if(document.hidden)return;setClock(new Date());try{const response=await fetch('/api/official-alerts/active?scope='+encodeURIComponent(scope),{cache:'no-store',signal:controller.signal});if(response.ok)setAlerts(await response.json());}catch{/* Preserve last known message through transient failures; clock still expires old alerts. */}};void refresh();const timer=setInterval(()=>void refresh(),30000);return()=>{controller.abort();clearInterval(timer);};},[scope]);
 const active=sortActiveAlerts(alerts,clock),selected=active[index%Math.max(active.length,1)],critical=active.filter(a=>a.priority==='critical');
 useEffect(()=>{if(active.length<2||paused||interacting||reduced)return;const timer=setInterval(()=>setIndex(i=>i+1),8000);return()=>clearInterval(timer);},[active.length,paused,interacting,reduced]);
 if(!selected)return null;
 return <section aria-label="Official community alerts" aria-roledescription={active.length>1?'carousel':undefined} className="border-y border-red-300 bg-red-50 text-neutral-950" onMouseEnter={()=>setInteracting(true)} onMouseLeave={()=>setInteracting(false)} onFocusCapture={()=>setInteracting(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setInteracting(false);}}>
  <div className="mx-auto grid max-w-site gap-2 px-4 py-3">
   {critical.length>0&&<p className="font-bold text-red-900">Critical alerts: {critical.map((a,i)=><span key={a.id}>{i>0?' · ':''}<a className="underline" href={'/alerts/'+a.id}>{a.headline}</a></span>)}</p>}
   <div aria-live={paused||interacting||reduced?'polite':'off'}><p className="text-sm">{selected.organizationName} · {selected.priority}</p><a href={'/alerts/'+selected.id} className="text-lg font-bold underline">{selected.headline}</a><p>{selected.affectedArea}</p></div>
   <div className="flex flex-wrap items-center gap-4 text-sm"><a href="/alerts" className="font-semibold underline">View all alerts ({active.length})</a>{active.length>1&&<><button type="button" className="rounded border border-neutral-600 px-3 py-1" aria-label="Previous alert" onClick={()=>setIndex(i=>(i%active.length+active.length-1)%active.length)}>Previous</button><span>{index%active.length+1} of {active.length}</span><button type="button" className="rounded border border-neutral-600 px-3 py-1" aria-label="Next alert" onClick={()=>setIndex(i=>i+1)}>Next</button>{!reduced&&<button type="button" className="rounded border border-neutral-600 px-3 py-1" aria-pressed={paused} onClick={()=>setPaused(p=>!p)}>{paused?'Resume rotation':'Pause rotation'}</button>}</>}</div>
  </div>
 </section>;
}
