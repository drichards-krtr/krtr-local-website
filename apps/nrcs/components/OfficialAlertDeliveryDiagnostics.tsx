'use client';
import {useState} from 'react';
export default function OfficialAlertDeliveryDiagnostics({alertId}:{alertId:string}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 return <details><summary className="cursor-pointer font-semibold">Delivery diagnostics</summary><p className="my-2 text-sm">Aggregate delivery results only. Organization users cannot access subscriber information.</p><button type="button" disabled={busy} className="rounded border p-2" onClick={()=>{setBusy(true);void fetch('/api/official-alerts?'+new URLSearchParams({metricsFor:alertId}),{cache:'no-store'}).then(async response=>{const data=await response.json();if(!response.ok)throw Error(data.error||'Diagnostics unavailable.');setMessage(data.state==='disabled'?'Subscriber email is disabled.':(data.states||[]).map((s:{state:string;count:number})=>`${s.count} ${s.state}`).join(' · ')+` · ${data.batchesNeedingReview} batches need reconciliation`);}).catch(error=>setMessage(error.message)).finally(()=>setBusy(false));}}>Refresh delivery results</button>{message&&<p role="status" className="my-3">{message}</p>}</details>;
}
