import 'server-only';
import {requireNrcsOperation} from './permissionServer';
import {createHash} from 'node:crypto';
import {createNrcsServiceClient} from './server';
import {getNrcsCmsApiEnv} from './env';
import {bridgeSecret,signedFetch,validateBatch,uuid} from './broadcast-contract.mjs';
import type {PublicationEnvelope} from './editorialContract';

const endpoint=()=>{const base=process.env.NRCS_SALES_API_BASE_URL||'https://sales.krtrlocal.tv';const url=new URL(base);if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid Sales host');return url.origin+'/api/nrcs/fulfillment';};
async function sales(value:unknown){const response=await signedFetch(endpoint(),value,bridgeSecret(process.env));if(!response.ok)throw new Error('Sales handoff did not confirm; retry is safe.');return response;}
export type PlacementStatus={id:string;revision:number;advertiser:string;product_code:string;eligible:boolean;withdrawn:boolean;blocks:{code:string;exception_id:string|null}[];materials:any[];position:number|null;item_id:string|null;missing:string|null;story_items:string[]};
export async function checkSalesEdition(id:string,system=false):Promise<PlacementStatus[]>{if(!system)await requireNrcsOperation('sales.read','nrcs_editions',id);const {data,error}=await createNrcsServiceClient().rpc('nrcs_sales_check',{p_edition:id});if(error)throw new Error('Sales placement status unavailable.');return data;}
export async function salesArtwork(id:string,revision:number,media:string){return sales({op:'media',id,revision,media_id:media});}
async function verifyArtwork(p:any){for(const m of p.payload.materials){const r=await salesArtwork(p.id,p.revision,m.media_id);if(Number(r.headers.get('content-length')||0)>20000000)throw new Error('Artwork too large');const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>20000000||createHash('sha256').update(bytes).digest('hex')!==m.sha256)throw new Error('Approved artwork identity did not match');}}
async function syncSalesEpisode(program:string,date:string){
 const db=createNrcsServiceClient();const batch=validateBatch(await (await sales({op:'prepare',program_id:program,run_on:date})).json(),program,date);
 if(!batch.mapped)return {mapped:false,placements:0};
 const {data:local,error:pe}=await db.from('nrcs_programs').select('district_key').eq('id',program).single();if(pe||local.district_key!==batch.district_key)throw new Error('Sales/NRCS district mapping mismatch');
 const {data:editions,error:ee}=await db.from('nrcs_editions').select('id,air_at').eq('program_id',program).gte('air_at',date+'T00:00:00Z').lt('air_at',new Date(Date.parse(date+'T00:00:00Z')+2*86400000).toISOString());if(ee)throw ee;
 const matches=(editions||[]).filter(e=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(e.air_at))===date);
 if(matches.length>1)throw new Error('Multiple editions match this Sales show/date. Resolve the duplicate before fulfillment.');
 const edition=matches[0];
 if(edition){const {data:published,error:pe}=await db.from('nrcs_sales_publications').select('event_id').eq('edition_id',edition.id).not('reported_at','is',null).limit(1).maybeSingle();if(pe)throw pe;if(published)return {mapped:true,placements:batch.placements.length,published:true};}
 const {data:prior,error:pre}=await db.from('nrcs_sales_placements').select('id,revision').eq('program_id',program).eq('run_on',date);if(pre)throw pre;
 for(const p of batch.placements){
 const {error}=await db.rpc('nrcs_sales_receive',{p_program:program,p_district:batch.district_key,p_on:date,p_placement:p});if(error)throw error;
 if(!edition)continue;
 const {data:frozen,error:fe}=await db.from('nrcs_sales_publications').select('edition_id').eq('edition_id',edition.id).not('reported_at','is',null).limit(1).maybeSingle();if(fe)throw fe;if(frozen)continue;
 if(p.status==='withdrawn'||!p.payload.eligible){
 const {data:b,error:be}=await db.from('nrcs_sales_bindings').select('item_id,material_ids').eq('placement_id',p.id).eq('edition_id',edition.id).maybeSingle();if(be)throw be;
 if(b?.item_id){const {error:de}=await db.from('nrcs_rundown_items').delete().eq('id',b.item_id).eq('item_type','script').like('segment_kind','Sales %');if(de)throw de;}
 if(b?.material_ids?.length){const {error:ae}=await db.from('nrcs_edition_assets').delete().eq('edition_id',edition.id).in('asset_id',b.material_ids);if(ae)throw ae;}continue;
 }
 try{await verifyArtwork(p);}catch{
 await sales({op:'ack',id:p.id,revision:p.revision,status:'missing',evidence:{edition_id:edition.id,missing:'Retained artwork could not be verified; production recovery is required.'}});
 throw new Error('Retained artwork unavailable. Sales now shows the missing material.');
 }
 const {data:binding,error:be}=await db.from('nrcs_sales_bindings').select('placement_id,revision').eq('placement_id',p.id).eq('edition_id',edition.id).maybeSingle();if(be)throw be;
 // First arrival and explicit revised instructions apply automatically. Deletion
 // at the same revision stays visible until the producer chooses Restore.
 if(!binding||binding.revision!==p.revision||!prior?.some(x=>x.id===p.id)){
 const {error:re}=await db.rpc('nrcs_sales_restore',{p_placement:p.id,p_edition:edition.id});if(re)throw re;
 }
 }
 if(edition){const {error:orderError}=await db.rpc('nrcs_sales_order',{p_edition:edition.id});if(orderError)throw orderError;await acknowledgeEdition(edition.id);}
 return {mapped:true,placements:batch.placements.length};
}
export async function syncSalesEdition(id:string){await requireNrcsOperation('sales.sync','nrcs_editions',id);const db=createNrcsServiceClient();const {data:e,error}=await db.from('nrcs_editions').select('program_id,air_at').eq('id',id).single();if(error)throw error;const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(e.air_at));return syncSalesEpisode(e.program_id,date);}
export async function acknowledgeEdition(id:string){for(const p of await checkSalesEdition(id,true)){if(p.withdrawn)continue;await sales({op:'ack',id:p.id,revision:p.revision,status:p.missing?'missing':'retained',evidence:{edition_id:id,missing:p.missing}});}}
export async function restoreSalesPlacement(edition:string,id:string,actor:string){
 await requireNrcsOperation('sales.restore','nrcs_editions',edition);
 await syncSalesEdition(edition);const p=(await checkSalesEdition(edition)).find(p=>p.id===id);if(!p||!p.eligible||p.withdrawn)throw new Error('Placement is blocked or withdrawn in Sales');await verifyArtwork({id:p.id,revision:p.revision,payload:{materials:p.materials}});
 const {error}=await createNrcsServiceClient().rpc('nrcs_sales_restore',{p_placement:id,p_edition:edition,p_actor:actor});if(error)throw new Error(error.message);const {error:orderError}=await createNrcsServiceClient().rpc('nrcs_sales_order',{p_edition:edition});if(orderError)throw orderError;await acknowledgeEdition(edition);
}
export async function freezeSalesEvidence(envelope:PublicationEnvelope){
 if(envelope.kind!=='daily'||!['published','scheduled'].includes(envelope.payload.status))return;
 await syncSalesEdition(envelope.payload.edition_id);
 const checks=await checkSalesEdition(envelope.payload.edition_id);const evidence=checks.filter(p=>!p.withdrawn&&(p.product_code==='P04'||p.product_code==='P05'||p.product_code==='P13'||p.story_items.length>0)).map(p=>({id:p.id,revision:p.revision,complete:!p.missing,item_id:p.item_id,story_items:p.story_items,missing:p.missing,materials:p.materials}));
 const db=createNrcsServiceClient();const {error}=await db.from('nrcs_sales_publications').upsert({edition_id:envelope.payload.edition_id,event_id:envelope.request_id,evidence},{onConflict:'event_id',ignoreDuplicates:true});if(error)throw error;
}
export async function reportSalesPublications(){
 const db=createNrcsServiceClient();const {data:rows,error}=await db.from('nrcs_sales_publications').select('*').is('reported_at',null).limit(100);if(error)throw error;
 const cms=getNrcsCmsApiEnv();if(!cms)throw new Error('CMS publication confirmation is not configured');let reported=0;
 for(const row of rows||[]){try{
 const {data:delivery,error:de}=await db.from('nrcs_publication_deliveries').select('source_id,revision,status,package').eq('request_id',row.event_id).maybeSingle();if(de)throw de;if(delivery?.status!=='received')continue;
 const r=await fetch(cms.baseUrl+'/api/nrcs/episode-status?'+new URLSearchParams({edition_id:row.edition_id}),{headers:{Authorization:'Bearer '+cms.secret},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error('CMS episode confirmation unavailable');const proof=await r.json();
 if(proof.published!==true)continue;if(proof.edition_id!==row.edition_id||proof.source_id!==delivery.source_id||proof.revision!==delivery.revision||proof.episode_url!==`https://www.krtrlocal.tv/episodes/${row.edition_id}`)throw new Error('Published episode revision does not match frozen evidence');
 await sales({op:'publication',event_id:row.event_id,episode_id:row.edition_id,episode_url:proof.episode_url,placements:row.evidence.map((e:Record<string,unknown>)=>({...e,published_at:proof.published_at}))});
 const {error:update}=await db.from('nrcs_sales_publications').update({reported_at:new Date().toISOString(),episode_url:proof.episode_url,last_error:null}).eq('event_id',row.event_id);if(update)throw update;reported++;
 }catch{await db.from('nrcs_sales_publications').update({last_error:'Published delivery reporting needs retry; original evidence is retained.'}).eq('event_id',row.event_id);}}
 return {reported};
}
export async function syncAllSales(suppliedWork?:unknown){const work=suppliedWork??(await (await sales({op:'list'})).json()).work;if(!Array.isArray(work)||work.length>1000)throw new Error('Invalid Sales work list');let failed=0;for(const row of work){if(!uuid(row.program_id)||!/^\d{4}-\d{2}-\d{2}$/.test(row.run_on))throw new Error('Invalid work identity');try{await syncSalesEpisode(row.program_id,row.run_on);}catch{failed++;}}const result=await reportSalesPublications();return {...result,episodes:work.length,failed};}
