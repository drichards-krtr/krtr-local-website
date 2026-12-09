'use client';
import {useState} from 'react';
type Revision={revision:number;change_kind:string;reason:string;created_at:string;snapshot:{headline?:string;message?:string}};
export default function OfficialAlertHistory({alertId}:{alertId:string}){
 const [rows,setRows]=useState<Revision[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[more,setMore]=useState(true);
 async function load(){setBusy(true);try{const response=await fetch('/api/official-alerts?'+new URLSearchParams({historyFor:alertId,offset:String(rows.length)}),{cache:'no-store'});const data=await response.json();if(!response.ok)throw Error('Revision history unavailable.');setRows(current=>[...current,...data]);setMore(data.length===100);}catch(error){setError(error instanceof Error?error.message:'History unavailable.');}finally{setBusy(false);}}
 return <details onToggle={event=>{if(event.currentTarget.open&&!rows.length&&!busy)void load();}}><summary className="cursor-pointer font-semibold">Complete revision history</summary>{error&&<p role="alert">{error}</p>}{rows.map(row=><article key={row.revision} className="my-3 border-t py-3"><h3 className="font-semibold">Revision {row.revision} · {row.change_kind.replaceAll('_',' ')}</h3><p>{row.created_at} · {row.reason}</p><p>{row.snapshot.headline}</p><p className="whitespace-pre-wrap">{row.snapshot.message}</p></article>)}{more&&rows.length>0&&<button type="button" disabled={busy} className="underline" onClick={()=>void load()}>Load older revisions</button>}</details>;
}
