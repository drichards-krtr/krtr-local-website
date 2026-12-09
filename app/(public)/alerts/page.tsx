import {notFound} from 'next/navigation';
import {publicOfficialAlerts} from '@/lib/official-alerts/public';
import {displayedAlertStatus} from '@/lib/official-alerts/model';
export const dynamic='force-dynamic';
export default async function AlertsPage({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 if(process.env.OFFICIAL_ALERTS_ENABLED!=='true')notFound();
 const [alerts,filters]=await Promise.all([publicOfficialAlerts(),searchParams]);
 const names=new Map(alerts.map(a=>[a.organizationId,a.organizationName]));
 const categories=[...new Set(alerts.map(a=>a.categoryId))];
 const selected=alerts.filter(a=>(!filters.organization||a.organizationId===filters.organization)&&(!filters.category||a.categoryId===filters.category)&&(!filters.status||displayedAlertStatus(a)===filters.status));
 return <main className="mx-auto max-w-site px-4 py-8"><h1 className="text-3xl font-bold">Official Alerts</h1><p className="my-4">Official notices retain their issuing organization’s attribution. KRTR Local community alerts are identified separately. This service supplements established emergency notification systems.</p>
 <form className="mb-6 flex flex-wrap gap-4"><label>Organization<select name="organization" defaultValue={filters.organization||''} className="block rounded border p-2"><option value="">All organizations</option>{[...names].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label>Category<select name="category" defaultValue={filters.category||''} className="block rounded border p-2"><option value="">All categories</option>{categories.map(c=><option key={c} value={c}>{c.replaceAll('-',' ')}</option>)}</select></label><label>Status<select name="status" defaultValue={filters.status||''} className="block rounded border p-2"><option value="">All statuses</option>{['active','resolved','expired','retracted','archived'].map(s=><option key={s} value={s}>{s}</option>)}</select></label><button className="self-end rounded bg-krtrNavy px-4 py-2 text-white">Filter</button></form>
 <div className="grid gap-4">{selected.map(a=><article key={a.id} className="rounded border p-4"><p>{a.organizationName} · {a.priority} · {displayedAlertStatus(a)}</p><h2 className="text-xl font-bold"><a className="underline" href={'/alerts/'+a.id}>{a.headline}</a></h2><p>{a.affectedArea}</p><p className="mt-2 whitespace-pre-wrap">{a.message}</p></article>)}{selected.length===0&&<p>No alerts match these filters.</p>}</div></main>;
}
