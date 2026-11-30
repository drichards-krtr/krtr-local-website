import 'server-only';
import {createSalesAdminClient} from './admin';
import {normalizeInsights,parseProviderJson,reportingAccounts,verifiedWorkspace} from './social-reporting-core.mjs';

class ReportingError extends Error {}
type Cursor={workspace?:string;accounts?:string[];account?:number;page?:number};

async function publerGet(path:string,key:string,workspace?:string){
 const response=await fetch('https://app.publer.com/api/v1'+path,{method:'GET',headers:{Authorization:`Bearer-API ${key}`,...(workspace?{'Publer-Workspace-Id':workspace}:{})},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!response.ok){await response.body?.cancel();throw new ReportingError(response.status===401||response.status===403?'Publer access was denied. Check reporting key permissions.':response.status===429?'Publer rate limit reached. Reporting will retry.':'Publer did not return a successful response. Reporting will retry.');}
 const reader=response.body?.getReader();if(!reader)throw new ReportingError('Publer returned an empty response.');
 const decoder=new TextDecoder();let body='',size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2_000_000)throw new ReportingError('Publer response exceeded the reporting size limit.');body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}
 finally{await reader.cancel();}
 return parseProviderJson(body);
}

// Restricted connection check: schema and metric samples, never credentials,
// captions, workspace owners or arbitrary provider response bodies.
export async function inspectSocialReporting(){
 const key=process.env.PUBLER_API_KEY;if(!key)return {state:'unconfigured'};
 const db=createSalesAdminClient();const {data:settings,error}=await db.from('sales_reporting_settings').select('workspace_name,workspace_id').single();if(error)throw new Error('Reporting settings unavailable.');
 const workspace=verifiedWorkspace(await publerGet('/workspaces',key),settings);
 const accounts=reportingAccounts(await publerGet('/accounts',key,workspace));
 const shapes=[];
 const to=new Date().toISOString().slice(0,10),from=new Date(Date.now()-90*86400000).toISOString().slice(0,10);
 for(const account of accounts){
  const query=new URLSearchParams({from,to,page:'0',sort_by:'scheduled_at',sort_type:'ASC'});
  let response;try{response=await publerGet(`/analytics/${account.id}/post_insights?${query}`,key,workspace);}catch(error){shapes.push({channel:account.provider,error:error instanceof ReportingError?error.message:'Provider data could not be inspected.'});continue;}
  const post=response?.posts?.[0];
  const shape=(value:unknown):unknown=>Array.isArray(value)?{type:'array',length:value.length,first:value[0]&&typeof value[0]==='object'?Object.keys(value[0]):typeof value[0]}:value&&typeof value==='object'?Object.fromEntries(Object.entries(value).slice(0,30).map(([k,v])=>[k,typeof v==='number'?v:v===null?'null':typeof v==='object'?{type:Array.isArray(v)?'array':'object',keys:Object.keys(v).slice(0,20),...(['video_views','reach','likes','comments','shares','saves','link_clicks','post_clicks','engagement'].includes(k)&&'value' in v?{value_type:typeof (v as {value:unknown}).value,value:(v as {value:unknown}).value}: {})}:typeof v])):typeof value;
  shapes.push({channel:account.provider,post_keys:post?Object.keys(post):[],analytics:shape(post?.analytics),metrics:shape(post?.metrics),insights:shape(post?.insights)});
 }
 return {state:'inspected',shapes};
}

export async function syncSocialReporting(force=false){
 const key=process.env.PUBLER_API_KEY;
 if(!key)return {state:'unconfigured',checked:0};
 const db=createSalesAdminClient();const claimed=await db.rpc('sales_claim_social_sync',{p_force:force});
 if(claimed.error)throw new Error('Reporting job could not be claimed.');
 const job=claimed.data;if(!job)return {state:'idle',checked:0};
 let cursor:Cursor=job.cursor||{},checked=0,requests=0;const started=Date.now();
 const get=async(path:string,workspace?:string)=>{requests++;return publerGet(path,key,workspace);};
 const save=async(state:string,error:string|null=null)=>{const result=await db.rpc('sales_finish_social_sync',{p_id:job.id,p_token:job.claim_token,p_state:state,p_cursor:cursor,p_count:checked,p_error:error});if(result.error)throw new Error('Reporting progress could not be saved.');};
 try{
  const workspace=verifiedWorkspace(await get('/workspaces'),job.settings);
  if(cursor.workspace&&cursor.workspace!==workspace)throw new ReportingError('Reporting workspace changed during a sync. Manager review required.');
  const accounts=reportingAccounts(await get('/accounts',workspace));
  const stored=await db.rpc('sales_store_social_accounts',{p_workspace:workspace,p_accounts:accounts});if(stored.error)throw new Error();
  if(!cursor.accounts)cursor={workspace,accounts:accounts.map(a=>a.id),account:0,page:0};
  const ids=cursor.accounts!;
  while((cursor.account||0)<ids.length){
   if(requests>=45||Date.now()-started>180000){await save('pending');return {state:'pending',checked};}
   const id=ids[cursor.account||0];if(!accounts.some(a=>a.id===id))throw new ReportingError('A reporting account changed during sync. Manager review required.');
   const page=cursor.page||0;
   const query=new URLSearchParams({from:job.from_on,to:job.to_on,page:String(page),sort_by:'scheduled_at',sort_type:'ASC'});
   const normalized=normalizeInsights(await get(`/analytics/${encodeURIComponent(id)}/post_insights?${query}`,workspace),id);
   const seen=new Date().toISOString();
   const storedPage=await db.rpc('sales_store_social_page',{p_run:job.id,p_token:job.claim_token,p_account:id,p_seen:seen,p_posts:normalized.posts});if(storedPage.error)throw new Error();
   checked+=normalized.posts.length;
   if((page+1)*10>=normalized.total){cursor.account=(cursor.account||0)+1;cursor.page=0;}
   else{if(normalized.posts.length===0)throw new ReportingError('Publer pagination was incomplete. Reporting will retry.');cursor.page=page+1;}
  }
  await save('complete');return {state:'complete',checked};
 }catch(error){
  // Never persist response bodies, authorization headers or arbitrary error text.
  await save('failed',error instanceof ReportingError?error.message:'Reporting could not verify provider data. A scheduled retry is required.');
  return {state:'failed',checked};
 }
}
