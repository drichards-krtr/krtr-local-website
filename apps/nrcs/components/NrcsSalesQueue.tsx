import Link from 'next/link';
import {createNrcsServerClient} from '@/lib/server';
import {checkSalesEdition} from '@/lib/salesFulfillment';
export default async function NrcsSalesQueue({districtKey}:{districtKey:string}){
 const db=await createNrcsServerClient(),today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const [{data:rows,error},{data:failures,error:fe}]=await Promise.all([
 db.from('nrcs_sales_placements').select('id,program_id,run_on,payload,revision').eq('district_key',districtKey).eq('withdrawn',false).gte('run_on',today).order('run_on').order('id').limit(101),
 db.from('nrcs_sales_publications').select('edition_id,last_error').is('reported_at',null).not('last_error','is',null).limit(20)]);
 if(error||fe)return <section role="alert">Paid placement queue is unavailable. Review Sales handoff before publication.</section>;
 const entries=await Promise.all((rows||[]).slice(0,100).map(async p=>{
 const {data:editions,error}=await db.from('nrcs_editions').select('id,air_at').eq('program_id',p.program_id).gte('air_at',p.run_on+'T00:00:00Z').lt('air_at',new Date(Date.parse(p.run_on+'T00:00:00Z')+2*86400000).toISOString());
 const matching=(editions||[]).filter(e=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(e.air_at))===p.run_on);
 let status='Awaiting matching rundown',edition:string|null=null;
 if(error)status='Rundown status unavailable';else if(matching.length>1)status='Duplicate matching editions need resolution';else if(matching.length===1){const editionId=String(matching[0].id);edition=editionId;try{const check=(await checkSalesEdition(editionId)).find(c=>c.id===p.id);status=check?.missing||'Copy and graphics present';}catch{status='Placement check needs retry';}}
 return {...p,status,edition};
 }));
 return <section className="grid gap-3 rounded border border-amber-300 bg-amber-50 p-4"><h2 className="text-lg font-semibold">Paid production queue · Sales</h2><p>Placements stay visible through production. Missing or changed material needs recovery before publication.</p>{entries.map(p=><p key={p.id}><strong>{p.payload.advertiser}</strong> · {p.run_on} · {p.payload.product_code} · {p.status}{p.edition&&<> · <Link href={`/editions/${p.edition}`}>Open rundown and recovery</Link></>}{!p.edition&&<> · <Link href="/programs">Programs and editions</Link></>}</p>)}{!entries.length&&<p>No upcoming paid instructions have been received for this district.</p>}{rows&&rows.length>100&&<p>Showing the next 100 placements. Each edition shows its complete placement list.</p>}{failures?.map(f=><p role="alert" key={f.edition_id}>Published delivery report needs retry · <Link href={`/editions/${f.edition_id}`}>Review retained episode evidence</Link></p>)}</section>;
}
