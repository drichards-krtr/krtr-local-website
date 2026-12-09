import {notFound} from 'next/navigation';
import {createPublicClient} from '@/lib/supabase/public';
import {validateAlertSnapshot,displayedAlertStatus,type AlertSnapshot} from '@/lib/official-alerts/model';
import AlertResources from '@/components/public/AlertResources';
export const dynamic='force-dynamic';
export default async function AlertDetail({params}:{params:Promise<{id:string}>}){
 if(process.env.OFFICIAL_ALERTS_ENABLED!=='true')notFound();
 const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))notFound();
 const db=createPublicClient();const [{data,error},{data:history,error:historyError}]=await Promise.all([db.from('official_alert_public').select('snapshot').eq('id',id).maybeSingle(),db.from('official_alert_public_history').select('revision,snapshot,change_kind').eq('alert_id',id).order('revision',{ascending:false})]);
 if(error||historyError)throw new Error('Official alert is temporarily unavailable.');if(!data)notFound();
 const a=data.snapshot as AlertSnapshot;validateAlertSnapshot(a);const time=(value:string)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',dateStyle:'full',timeStyle:'short'}).format(new Date(value))+' Central time';
 return <main className="mx-auto max-w-3xl px-4 py-8">
  <a href="/alerts" className="underline">All alerts</a><p className="mt-5">{a.source==='krtr'?'KRTR Local community alert':'Official notice from '+a.organizationName}</p>
  <h1 className="my-3 text-3xl font-bold">{a.headline}</h1><p className="font-bold">{a.priority} · {displayedAlertStatus(a)}</p>
  {a.krtrIntervention&&<p className="my-3 font-semibold">Updated by KRTR Local. The original issuing organization remains {a.organizationName}.</p>}
  <dl className="my-4 grid gap-2"><div><dt className="font-semibold">Affected area</dt><dd>{a.affectedArea}</dd></div><div><dt className="font-semibold">Effective</dt><dd>{time(a.effectiveAt)}</dd></div><div><dt className="font-semibold">Last updated</dt><dd>{time(a.updatedAt)}</dd></div>{a.expiresAt&&<div><dt className="font-semibold">Expires</dt><dd>{time(a.expiresAt)}. Expiration does not establish that the condition has been resolved.</dd></div>}</dl>
  <p className="whitespace-pre-wrap">{a.message}</p><AlertResources resources={a.resources}/>
  <p className="my-6 text-sm">Supplemental community information. Continue to use established official emergency notification systems.</p>
  <details><summary className="cursor-pointer font-semibold">Published revision history</summary>{history?.map(row=><article key={row.revision} className="my-3 border-t py-3"><h2 className="font-semibold">Revision {row.revision} · {row.change_kind.replaceAll('_',' ')}</h2><p>{row.snapshot.headline}</p><p className="whitespace-pre-wrap">{row.snapshot.message}</p></article>)}</details>
 </main>;
}
