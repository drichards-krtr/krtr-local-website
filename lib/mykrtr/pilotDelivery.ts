import {unsubscribeToken} from './security';
import {pilotAccessSnapshot,renderPilotOffer} from './pilotOffer';
export async function processPilotOffer(db:any,job:any,settings:any,key:string,origin:string){
 let outcome='queued',provider:string|null=null,message:string|null=null;
 try{
  const {data:member,error}=await db.from('mykrtr_members').select('*').eq('id',job.member_id).single();if(error||!member)throw Error('Member unavailable');
  const {data:{user},error:userError}=await db.auth.admin.getUserById(member.user_id);if(userError||!user?.email||!user.email_confirmed_at)throw Error('Verified recipient unavailable');
  const unsubscribe=new URL('/my-krtr/unsubscribe?token='+unsubscribeToken(job.member_id),origin).href;
  const rendered=renderPilotOffer(member,{origin,unsubscribe,postal:settings.postal_address});
  const edition={version:1,date:'2027-02-01',fallback:false,events:[],stories:[],changes:[],ledger:[],pilot_access:pilotAccessSnapshot(member)};
  const payload={from:'My KRTR Local <'+settings.from_email+'>',to:[user.email],reply_to:settings.reply_to,...rendered,headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'},tags:[{name:'mykrtr_job',value:job.id}]};
  const prepared=await db.rpc('mykrtr_prepare',{p_id:job.id,p_token:job.claim_token,p_payload:payload,p_edition:edition,p_email:user.email,p_version:member.preference_version});if(prepared.error)throw Error('Pilot follow-up eligibility changed');if(!prepared.data)return {accepted:0,errors:0};
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'mykrtr/'+job.id},body:JSON.stringify(prepared.data),signal:AbortSignal.timeout(10000)});
  const result=await response.json().catch(()=>null);provider=response.ok&&typeof result?.id==='string'?result.id:null;outcome=provider?'accepted':response.status===429||response.status>=500?'queued':'failed';message=provider?null:'Email provider response '+response.status;
 }catch{message='Pilot follow-up could not be confirmed; safe retry/reconciliation required';}
 const finish=await db.rpc('mykrtr_finish',{p_id:job.id,p_token:job.claim_token,p_state:outcome,p_provider:provider,p_error:message});
 return outcome==='accepted'&&!finish.error?{accepted:1,errors:0}:{accepted:0,errors:1};
}
