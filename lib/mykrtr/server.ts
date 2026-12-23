import {cancellationIsVisible} from '../eventPresentation';
import 'server-only';
import {invitedEmail} from './privateAccess';
import {createClient} from '@supabase/supabase-js';
import {cookies} from 'next/headers';
import {createServerClient} from '@supabase/ssr';
import {createServiceClient} from '../supabase/admin';
import {buildEdition,centralTime,centralInstant,addDays,renderEdition,changeOrder,contentFingerprint,type Content,type Member,type Seen,type Change,type Edition} from './core';
import {unsubscribeToken} from './security';
import {publicTaxonomy} from '../contentTaxonomy';
import type {TrialInfo} from './trial';
import {processPilotOffer} from './pilotDelivery';
import {processBillingNotices} from './billingNotice';
import {liveBillingConfigured,liveBillingRuntime} from './billingRuntime';
export async function trialInfo():Promise<TrialInfo>{const {data,error}=await createServiceClient().from('mykrtr_settings').select('trial_signup_enabled,trial_signup_closes_at,trial_delivery_starts_at,trial_delivery_ends_at').eq('singleton',true).single();if(error||!data)throw Error('Trial signup is temporarily unavailable');return {accepting:data.trial_signup_enabled&&Date.now()<Date.parse(data.trial_signup_closes_at),closes_at:data.trial_signup_closes_at,starts_at:data.trial_delivery_starts_at,ends_at:data.trial_delivery_ends_at};}
export {memberOrigin} from './origin';
import {memberOrigin} from './origin';
export async function memberClient(request?:Request){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL!,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
 const bearer=request?.headers.get('authorization');
 if(bearer?.startsWith('Bearer '))return createClient(url,key,{global:{headers:{Authorization:bearer}},auth:{persistSession:false,autoRefreshToken:false}});
 const jar=await cookies();return createServerClient(url,key,{cookies:{getAll:()=>jar.getAll(),setAll:values=>{try{for(const v of values)jar.set(v.name,v.value,v.options);}catch{/* Reads cannot update cookies; API requests refresh. */}}}});
}
export async function currentMember(request?:Request){const db=await memberClient(request);const {data:{user}}=await db.auth.getUser();if(!user||!user.email_confirmed_at)return {db,user:null,member:null};const {data:member,error}=await db.from('mykrtr_members').select('*').eq('user_id',user.id).maybeSingle();if(error)throw Error('Membership unavailable');if(!member&&!invitedEmail(user.email))return {db,user:null,member:null};const access=member?await createServiceClient().rpc('mykrtr_delivery_access',{p_member:member.id}):null;if(access?.error)throw Error('Access check unavailable');return {db,user,member:member?{...member,delivery_access:access?.data===true}:null};}
export function sameOrigin(request:Request){if(request.headers.get('authorization')?.startsWith('Bearer '))return;const origin=request.headers.get('origin');if(!origin||origin!==new URL(request.url).origin)throw Error('Request origin is not allowed');}
async function pages(make:(from:number)=>any){const all:any[]=[];for(let from=0;;from+=500){const {data,error}=await make(from);if(error)throw Error('Content is temporarily unavailable: '+error.message);all.push(...data||[]);if((data?.length||0)<500)break;}return all;}
export async function memberRegistry(){const db=createServiceClient();const [terms,edges]=await Promise.all([pages(n=>db.from('taxonomy_terms').select('id,dimension,slug,name').eq('active',true).order('id').range(n,n+499)),pages(n=>db.from('taxonomy_edges').select('parent_id,child_id').order('parent_id').order('child_id').range(n,n+499))]);return {terms,edges};}
const eventColumns='id,title,status,start_at,end_at,location_name,address,city,state,zip,district_key,nrcs_source_id,real_world_status,cancellation_visible_until,content_taxonomy,image_url';
const storyColumns='id,title,status,published_at,tease,slug,district_key,nrcs_story_id,content_taxonomy,image_url';
const plain=(v:string|null)=>String(v||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
function eventItem(e:any):Content{return {id:e.id,source:e.nrcs_source_id||e.id,kind:'event',title:e.title,district_key:e.district_key,status:e.status,start_at:e.start_at?.replace(' ','T'),end_at:e.end_at?.replace(' ','T')||null,location:[e.location_name,e.address,e.city,e.state,e.zip].filter(Boolean).join(', '),event_status:e.real_world_status||'scheduled',image_url:e.image_url,taxonomy:publicTaxonomy(e.content_taxonomy||null)};}
function storyItem(s:any):Content{return {id:s.id,source:s.nrcs_story_id||s.id,kind:'story',title:s.title,district_key:s.district_key,status:s.status,published_at:s.published_at?.replace(' ','T'),tease:plain(s.tease),slug:s.slug,image_url:s.image_url,taxonomy:publicTaxonomy(s.content_taxonomy||null)};}
export async function editionInput(memberId:string,now=new Date()){
 const db=createServiceClient(),clock=centralTime(now),today=clock.slice(0,10),through=addDays(today,7);
 const [memberResult,seen,changes,stories,latest,events,registry]=await Promise.all([
 db.from('mykrtr_members').select('*').eq('id',memberId).single(),
 pages(n=>db.from('mykrtr_seen').select('kind,source_id,snapshot,sent_at').eq('member_id',memberId).order('kind').order('source_id').range(n,n+499)),
 pages(n=>db.from('mykrtr_event_changes').select('*').gte('occurred_at',new Date(now.getTime()-7*86400000).toISOString()).order('id').range(n,n+499)),
 pages(n=>db.from('stories').select(storyColumns).eq('status','published').lte('published_at',now.toISOString()).gte('published_at',centralInstant(addDays(today,-7),0).toISOString()).order('id').range(n,n+499)),
 db.from('stories').select(storyColumns).eq('status','published').lte('published_at',now.toISOString()).order('published_at',{ascending:false}).order('id').limit(1),
 pages(n=>db.from('events').select(eventColumns).eq('status','published').lt('start_at',through).or('start_at.gte.'+today+',end_at.gte.'+today).order('id').range(n,n+499)),memberRegistry()]);
 if(memberResult.error||!memberResult.data||latest.error)throw Error('Edition input is unavailable');
 const extraIds=[...new Set(changes.map((c:any)=>c.event_id))];const extra=[];
 for(let i=0;i<extraIds.length;i+=100){const {data,error}=await db.from('events').select(eventColumns).eq('status','published').in('id',extraIds.slice(i,i+100));if(error)throw Error('Event changes unavailable');extra.push(...data||[]);}
 const items=[...events,...extra].filter(e=>cancellationIsVisible(e,clock)).map(eventItem).concat([...stories,...latest.data||[]].map(storyItem));
 return {member:memberResult.data as Member,items,seen:seen as Seen[],changes:changes as Change[],...registry};
}
export async function memberEdition(memberId:string,channel:'email'|'feed'='email'){const input=await editionInput(memberId);return buildEdition(input.member,input.items,channel==='feed'?[]:input.seen,channel==='feed'?[]:input.changes,input.terms,input.edges);}
export async function processMembership(){
 const db=createServiceClient();const {data:settings,error}=await db.from('mykrtr_settings').select('*').eq('singleton',true).single();if(error)throw Error('Delivery settings unavailable');
 let billingErrors=0;if(liveBillingConfigured())billingErrors=(await (await liveBillingRuntime()).gateway.work(18000)).errors;
 const transition=await db.rpc('mykrtr_pilot_transition');if(transition.error)throw Error('Pilot access transition needs attention');
 // Billing acknowledgments remain available during a digest pause.
 const noticeKey=process.env.RESEND_API_KEY;
 const billingNotices=noticeKey&&settings.from_email&&settings.reply_to&&settings.postal_address?await processBillingNotices(db,settings,noticeKey,memberOrigin()):{accepted:0,errors:0};
 if(!settings.sending_enabled)return {state:'paused',accepted:0,billingNotices};
 const key=process.env.RESEND_API_KEY;
 if(!key||!process.env.MYKRTR_LINK_SECRET||!process.env.MYKRTR_RESEND_WEBHOOK_SECRET||!settings.from_email||!settings.reply_to||!settings.postal_address)throw Error('Delivery configuration incomplete; no messages submitted');
 const offers=await db.rpc('mykrtr_pilot_enqueue');if(offers.error)throw Error('Pilot follow-up enqueue failed');
 const enqueue=await db.rpc('mykrtr_enqueue');if(enqueue.error)throw Error('Enqueue failed');const claim=await db.rpc('mykrtr_claim');if(claim.error)throw Error('Queue claim failed');let accepted=0,errors=0;
 for(const job of claim.data||[]){let outcome='queued',provider:null|string=null,message:string|null=null;
 if(job.kind==='pilot_offer'){const result=await processPilotOffer(db,job,settings,key,memberOrigin());accepted+=result.accepted;errors+=result.errors;await new Promise(resolve=>setTimeout(resolve,600));continue;}
 try{
 const input=await editionInput(job.member_id),{data:{user},error:userError}=await db.auth.admin.getUserById(input.member.user_id);if(userError||!user?.email||!user.email_confirmed_at)throw Error('Verified recipient unavailable');
 const origin=memberOrigin(),unsubscribe=new URL('/my-krtr/unsubscribe?token='+unsubscribeToken(job.member_id),origin).href;
 let edition=buildEdition(input.member,input.items,input.seen,input.changes,input.terms,input.edges);
 if(job.kind==='change'){
 const target=input.changes.find(c=>c.id===job.change_id);const current=target&&input.changes.filter(c=>c.source_id===target.source_id).sort(changeOrder)[0];
   const updates=edition.changes.filter(c=>{const source=input.changes.find(x=>x.id===c.id);return source&&Date.parse(source.occurred_at)<=Date.now()-10*60000;});if(!input.member.change_emails||!current||current.id!==job.change_id||!updates.some(c=>c.id===job.change_id)){await db.rpc('mykrtr_finish',{p_id:job.id,p_token:job.claim_token,p_state:job.payload?'review':'cancelled',p_provider:null,p_error:job.payload?'Change superseded after submission; reconcile provider outcome':'Change superseded or already communicated'});continue;}
 edition={...edition,fallback:false,events:[],stories:[],changes:updates,ledger:updates.map(c=>({kind:'event',source:c.after.source,snapshot:c.after}))};}
 // Filter already-coordinated change notices, keeping the normal paid edition's
 // news and event listings. Missing additive tables preserve pre-rollout behavior.
 if(edition.changes.length){
 const shared=await db.from('community_notification_ledger').select('change_id,owner_job_id').eq('user_id',input.member.user_id).in('change_id',edition.changes.map(c=>c.id));
 if(shared.error&&!['PGRST205','42P01'].includes(shared.error.code))throw Error('Coordinated notification eligibility unavailable');
 const covered=new Set((shared.data||[]).filter(row=>row.owner_job_id!==job.id).map(row=>row.change_id));
 if(covered.size){
 if(job.kind==='change'&&covered.has(job.change_id)){await db.rpc('mykrtr_finish',{p_id:job.id,p_token:job.claim_token,p_state:job.payload?'review':'cancelled',p_provider:null,p_error:'Equivalent change already reserved by coordinated notification'});continue;}
 const coveredSources=new Set(edition.changes.filter(c=>covered.has(c.id)).map(c=>c.after.source));
 edition={...edition,changes:edition.changes.filter(c=>!covered.has(c.id)),ledger:edition.ledger.filter(item=>item.kind!=='event'||!coveredSources.has(item.source)||edition.events.some(event=>event.source===item.source))};
 }
 }
 // Never silently mutate a payload already submitted to the provider. Changed content requires reconciliation.
 if(job.payload){const prior=job.edition as Edition;const stale=prior.ledger.some(item=>!input.items.some(i=>i.kind===item.kind&&i.source===item.source&&contentFingerprint(i)===contentFingerprint(item.snapshot)));if(stale){await db.rpc('mykrtr_finish',{p_id:job.id,p_token:job.claim_token,p_state:'review',p_provider:null,p_error:'Content changed after submission; reconcile provider outcome'});continue;}edition=prior;}
 const rendered=renderEdition(edition,{origin,unsubscribe,postal:settings.postal_address,changeOnly:job.kind==='change'});
 const payload={from:'My KRTR Local <'+settings.from_email+'>',to:[user.email],reply_to:settings.reply_to,...rendered,headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},tags:[{name:'mykrtr_job',value:job.id}]};
 const prepared=await db.rpc('mykrtr_prepare',{p_id:job.id,p_token:job.claim_token,p_payload:payload,p_edition:edition,p_email:user.email,p_version:input.member.preference_version});if(prepared.error)throw Error('Delivery eligibility changed; retry after refresh');if(!prepared.data)continue;
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'mykrtr/'+job.id},body:JSON.stringify(prepared.data),signal:AbortSignal.timeout(10000)});
 const result=await response.json().catch(()=>null);provider=response.ok&&typeof result?.id==='string'?result.id:null;outcome=provider?'accepted':response.status===429||response.status>=500?'queued':'failed';message=provider?null:'Email provider response '+response.status;
 }catch{message='Delivery could not be confirmed; safe retry/reconciliation required';}
 const finish=await db.rpc('mykrtr_finish',{p_id:job.id,p_token:job.claim_token,p_state:outcome,p_provider:provider,p_error:message});if(outcome==='accepted'&&!finish.error)accepted++;else errors++;
 // Respect account-wide provider limits and avoid starving existing editorial/sales sends.
 await new Promise(resolve=>setTimeout(resolve,600));
 }return {state:errors||billingErrors||billingNotices.errors?'attention':'processed',accepted,errors,billingErrors,billingNotices,claimed:claim.data?.length||0};
}
