export const outreachFields=['business_name','contact_name','salesperson_name','salesperson_email','district_name','date'];
export function mergeOutreach(text,fields){return text.replace(/\{\{([a-z_]+)\}\}/g,(whole,key)=>outreachFields.includes(key)?String(fields[key]??''):whole);}
export function unresolvedOutreach(text){return /\{\{|\}\}/.test(text);}
export const outreachStates={draft:'Ready for review',queued:'Queued for delivery',processing:'Sending — awaiting confirmation',sent:'Accepted by email provider',delivered:'Delivered',failed:'Delivery failed',bounced:'Bounced',complained:'Complaint received',suppressed:'Sending stopped',review:'Needs review — check provider before retrying',test:'Training simulation — no email sent',canceled:'Canceled'};
// Keep retries on the frozen provider payload and stable request identity.
/** @param {{store:any,renderPayload:(message:any)=>Promise<any>,fetcher?:typeof fetch,key:string,id?:string|null}} options */
export async function deliverOutreachBatch({store,renderPayload,fetcher=fetch,key,id=null}){
 const rows=await store.claim(id);let sent=0,failed=0;
 for(const message of rows){let state='queued',provider=null;
  try{const payload=await store.payload(message, message.payload||await renderPayload(message));const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'sales-outreach-'+message.id},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
   const result=await response.json();provider=response.ok&&typeof result.id==='string'?result.id:null;state=provider?'sent':response.ok||response.status===429||response.status>=500?'queued':'failed';
  }catch{/* An uncertain response is retried only inside the provider idempotency window. */}
  await store.finish(message,provider,state);if(state==='sent')sent++;else failed++;
 }
 return {sent,failed};
}
