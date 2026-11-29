const fields=['id','name','city','active','contact_name','contact_email','contact_phone','notes'];
export const isChamberUuid=x=>typeof x==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(x);
export function authorizedScope(scope){return scope?.owner===true||Array.isArray(scope?.districts)&&scope.districts.length>0;}
export function chamberView(catalog,scope){
 if(!authorizedScope(scope))throw new Error('Chamber administration requires owner or assigned manager authority.');
 const allowed=new Set(scope.districts);
 const districts=catalog.districts.filter(d=>scope.owner||allowed.has(d.district_key));
 const accounts=catalog.accounts.flatMap(account=>{
   const rows=catalog.coverage.filter(c=>c.chamber_id===account.id);
   if(!scope.owner&&!rows.some(c=>allowed.has(c.district_key)))return [];
   const canEditDetails=scope.owner||rows.length>0&&rows.every(c=>allowed.has(c.district_key));
   const publicFields={id:account.id,name:account.name,city:account.city,active:account.active,revision:account.revision};
   return [{...(canEditDetails?account:publicFields),canEditDetails,shared:!canEditDetails}];
 });
 return {accounts,districts,coverage:catalog.coverage.filter(c=>accounts.some(a=>a.id===c.chamber_id)&&(scope.owner||allowed.has(c.district_key)))};
}
export function chamberSave(catalog,scope,input){
 const view=chamberView(catalog,scope);
 if(!isChamberUuid(input.id)||!isChamberUuid(input.requestId))throw new Error('Invalid Chamber or save identity.');
 const full=catalog.accounts.find(a=>a.id===input.id),visible=view.accounts.find(a=>a.id===input.id);
 if(full&&!visible)throw new Error('Chamber access denied.');
 if(!(input.expected===null||Number.isSafeInteger(input.expected)&&input.expected>0))throw new Error('Invalid account revision.');
 // CMS checks the revision atomically after checking its durable retry receipt.
 // A precheck here would reject a successful save whose response was lost.
 const permitted=new Set(view.districts.map(d=>d.district_key));
 if(Object.entries(input.coverage).some(([k,v])=>!permitted.has(k)||typeof v!=='boolean'))throw new Error('Choose only known districts within your authority.');
 const coverage=Object.fromEntries(catalog.coverage.filter(c=>c.chamber_id===input.id).map(c=>[c.district_key,c.active]));
 for(const [key,enabled] of Object.entries(input.coverage))if(enabled||key in coverage)coverage[key]=enabled;
 if(!full&&!scope.owner&&!Object.entries(coverage).some(([k,v])=>permitted.has(k)&&v))throw new Error('Select at least one active district within your authority.');
 let account;
 if(full&&!visible.canEditDetails){
   if(input.details)throw new Error('Shared account details require authority over every associated district.');
   account=Object.fromEntries(fields.map(k=>[k,full[k]]));
 }else{
   const d=input.details;if(!d||typeof d.active!=='boolean')throw new Error('Choose an explicit account status.');
   account={id:input.id,name:String(d.name||'').trim(),city:String(d.city||'').trim(),active:d.active};
   if(!account.name||!account.city||account.name.length>200||account.city.length>200)throw new Error('Name and city are required (up to 200 characters).');
   for(const field of fields.slice(4)){
     const value=d[field];if(value!=null&&typeof value!=='string')throw new Error('Invalid contact details.');
     if((value?.length||0)>(field==='notes'?4000:320))throw new Error('Contact details or notes are too long.');
     account[field]=value?.trim()||null;
   }
 }
 return {account,coverage,expected_revision:input.expected,request_id:input.requestId,allowed_districts:scope.owner?null:scope.districts};
}
export async function chamberRequest(path,options={},env=process.env,transport=fetch){
 const secret=env.SALES_CMS_CHAMBER_API_SECRET;
 if(!secret||secret.length<32)throw new Error('Chamber connection is not configured. Contact the owner.');
 const origin=new URL(env.SALES_CMS_CHAMBER_BASE_URL||'https://www.krtrlocal.tv');
 if(origin.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(origin.hostname)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw new Error('Invalid Chamber CMS base URL.');
 let response;try{response=await transport(new URL('/api/nrcs/chambers'+path,origin),{method:options.body?'POST':'GET',headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/json'},body:options.body?JSON.stringify(options.body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});}catch{throw new Error('CMS could not be reached. Your changes were not confirmed. Retry this same form; do not create another account.');}
 if(!response.ok){const messages={400:'Check the account fields and district choices.',401:'The Chamber connection credential was rejected. Contact the owner.',403:'Your authority does not cover this change.',409:'This Chamber changed. Reload it before making another change.'};throw new Error(messages[response.status]||'CMS could not confirm the save. Retry this same form; do not create another account.');}
 return response.json();
}
