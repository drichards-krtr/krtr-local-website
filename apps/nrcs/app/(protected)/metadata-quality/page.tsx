import Link from 'next/link';
import { requireNrcsStaff } from '@/lib/auth';
import { getNrcsDistrictContext } from '@/lib/districts';
import { metadataInventory } from '@/lib/metadataInventory';

export default async function MetadataQuality({searchParams}:{searchParams:Promise<Record<string,string>>}) {
  await requireNrcsStaff('editor', 'taxonomy.edit');
  const p=await searchParams,{activeDistrict,allowedDistricts}=await getNrcsDistrictContext();
  const district=allowedDistricts.find(d=>d.district_key===p.district)?.district_key||activeDistrict?.district_key;
  if(!district)return <p>No accessible district.</p>;
  const inventory=await metadataInventory(district);
  return <main className="grid gap-5"><h1 className="text-2xl font-semibold">Metadata quality inventory</h1><p>{inventory.scope}. Generated {inventory.generatedAt}.</p>
    <form><label>District<select name="district" defaultValue={district} className="rounded border p-2">{allowedDistricts.map(d=><option key={d.district_key} value={d.district_key}>{d.display_name}</option>)}</select></label><button className="rounded border p-2">Run report</button></form>
    <p>{inventory.records.length} NRCS records; {inventory.records.filter(r=>r.errors.length).length} with required gaps; {inventory.records.filter(r=>r.warnings.length).length} with review warnings. Historical-story cleanup does not block delivery; no records are unpublished by this report.</p>
    <a className="underline" href={`/api/metadata-quality?district=${encodeURIComponent(district)}`}>Download complete JSON inventory</a>
    {inventory.cmsError&&<p role="alert" className="border border-amber-500 p-3">CMS comparison unavailable: {inventory.cmsError}. Synchronization has not been verified.</p>}
    <section><h2 className="text-xl font-semibold">Registry conflicts and delivery failures</h2><p>{inventory.classificationConflicts.length} duplicate-label conflicts; {inventory.failedDeliveries.length} failed publication deliveries (latest 500).</p>{inventory.deliveryCheckError&&<p>Delivery checks unavailable: {inventory.deliveryCheckError}</p>}{inventory.classificationConflicts.map(c=><p key={c.name}>{c.name}: {c.ids.join(', ')} — {c.issue}</p>)}{inventory.failedDeliveries.map(d=><p key={d.kind+d.source_id+d.revision}>{d.kind} {d.source_id} revision {d.revision}: {d.last_error}</p>)}</section>
    <div className="overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr>{['Record','Status','Required gaps','Review warnings','CMS comparison'].map(h=><th key={h} className="border p-2 text-left">{h}</th>)}</tr></thead><tbody>{inventory.records.map(r=><tr key={r.kind+r.id}><td className="border p-2"><Link className="underline" href={r.href}>{r.title||'Untitled'}</Link><div>{r.kind} · {r.id}</div></td><td className="border p-2">{r.status}</td><td className="border p-2">{r.errors.join(' ')||'None'}</td><td className="border p-2">{r.warnings.join(' ')||'None'}</td><td className="border p-2">{r.syncIssue||`${r.projectionCount} projection(s)`}</td></tr>)}</tbody></table></div>
    <h2 className="text-xl font-semibold">CMS-only legacy records</h2><p>{inventory.legacy.length} records require separate review; they remain accessible under existing rules.</p>{inventory.legacy.map(r=><div key={r.kind+r.id} className="rounded border p-3">{r.kind}: {r.title} ({r.id}) · {r.status}<p>{r.errors.join(' ')} {r.warnings.join(' ')}</p></div>)}
  </main>;
}
