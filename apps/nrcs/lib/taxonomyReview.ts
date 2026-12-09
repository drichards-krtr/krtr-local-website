import { createNrcsServerClient, createNrcsServiceClient } from './server';
import {requireNrcsOperation} from './permissionServer';
import { getNrcsCmsApiEnv } from './env';
import { parseTaxonomy, publicTaxonomy, type ContentTaxonomy } from '../../../lib/contentTaxonomy';
import sanitizeHtml from 'sanitize-html';
export type ReviewKind='story'|'event';
export type CmsExpected={id:string;version:string}[];
const stable=(v:unknown):string=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
async function cmsRequest(path:string,init:RequestInit={}) {
  const env=getNrcsCmsApiEnv();if(!env)throw Error('CMS synchronization is not configured.');
  const response=await fetch(env.baseUrl+'/api/nrcs/metadata'+path,{...init,headers:{Authorization:'Bearer '+env.secret,'Content-Type':'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  const body=await response.json();if(!response.ok)throw Error(body.error||'CMS metadata request failed');return body;
}
export async function cmsMetadataSnapshot(kind:ReviewKind,id:string,district:string) {
  const data=await cmsRequest('?'+new URLSearchParams({kind,source:id,district}));
  return data.projections as {id:string;version:string;row:Record<string,any>}[];
}
export async function reviewSnapshot(kind:ReviewKind,id:string) {
  const db=await createNrcsServerClient();
  const {data,error}=await db.rpc('taxonomy_review_snapshot',{p_kind:kind,p_id:id});if(error)throw Error(error.message);
  const projections=await cmsMetadataSnapshot(kind,id,data.record.district_key);
  const copyIds=(data.outputs||[]).map((o:any)=>o.copy_version_id).filter(Boolean);
  const copy=copyIds.length?await db.from('nrcs_copy_versions').select('id,body_html').in('id',copyIds):{data:[]};
  const description=kind==='event'?data.record.body_html:copy.data?.[0]?.body_html||projections[0]?.row.body_html||projections[0]?.row.body_markdown||'';
  const referenceHtml=sanitizeHtml(description||'',{allowedTags:['p','h1','h2','h3','strong','em','a','ul','ol','li','br','blockquote'],allowedAttributes:{a:['href']},allowedSchemes:['http','https']});
  return {...data,referenceHtml,cmsExpected:projections.map(({id,version})=>({id,version}))};
}
export async function synchronizeMetadata(requestId:string) {
  await requireNrcsOperation('taxonomy.edit');
  const service=createNrcsServiceClient();
  const {data:task,error}=await service.from('taxonomy_metadata_outbox').select('*,taxonomy_metadata_audit(rules)').eq('request_id',requestId).single();
  if(error||!task)throw Error('Metadata delivery task unavailable');
  try {
    const expected=(task.taxonomy_metadata_audit as any)?.rules?.cmsExpected;
    if(!Array.isArray(expected))throw Error('CMS version preview is missing; reload before saving.');
    const metadata=publicTaxonomy(task.public_metadata as ContentTaxonomy|null);
    const receipt=await cmsRequest('',{method:'POST',body:JSON.stringify({request:requestId,kind:task.kind,source:task.record_id,district:task.district_key,revision:task.revision,metadata,expected})});
    if(receipt.request_id!==requestId||receipt.revision!==task.revision||receipt.source_id!==task.record_id||stable(receipt.metadata)!==stable(metadata))throw Error('CMS metadata receipt does not match the saved record');
    const actual=await cmsMetadataSnapshot(task.kind,task.record_id,task.district_key);
    if(actual.length!==receipt.count||actual.some(p=>stable(p.row.content_taxonomy)!==stable(metadata)))throw Error('CMS read-back does not match saved classifications');
    const {error:recordError}=await service.rpc('taxonomy_review_receipt',{p_request:requestId,p_status:receipt.count?'confirmed':'not_applicable',p_receipt:receipt,p_error:null});
    if(recordError)throw Error(recordError.message);return {ok:true,request:requestId,state:receipt.count?'confirmed':'not_applicable'};
  }catch(e){
    const message=e instanceof Error?e.message:'Synchronization failed';
    await service.rpc('taxonomy_review_receipt',{p_request:requestId,p_status:'failed',p_receipt:null,p_error:message});
    return {ok:false,request:requestId,state:'failed',error:message};
  }
}
export async function saveReviewBatch(items:{request:string;kind:ReviewKind;id:string;expected:string;metadata:unknown;review:string;batch?:string;rules?:Record<string,unknown>;cmsExpected:CmsExpected}[]) {
  const db=await createNrcsServerClient();
  const prepared=items.map(i=>({request:i.request,kind:i.kind,id:i.id,expected:i.expected,metadata:parseTaxonomy(i.metadata),review:i.review,batch:i.batch||'manual-review',rules:{...i.rules,cmsExpected:i.cmsExpected}}));
  const {data,error}=await db.rpc('taxonomy_review_batch',{p_items:prepared});if(error)throw Error(error.message);
  const results=[];for(const row of data)results.push(await synchronizeMetadata(row.request_id));return {saved:data.length,synchronization:results};
}
