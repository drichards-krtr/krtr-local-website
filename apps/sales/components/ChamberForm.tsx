"use client";
import Link from "next/link";
import {useFormState,useFormStatus} from "react-dom";
import {saveChamber} from "@/lib/chamber-actions";
import type {ChamberAccount,ChamberCatalog} from "@/lib/chambers";
function Submit(){const {pending}=useFormStatus();return <button disabled={pending}>{pending?'Saving…':'Save Chamber'}</button>;}
export default function ChamberForm({account,districts,coverage,requestId,isNew=false}:{account:ChamberAccount;districts:ChamberCatalog['districts'];coverage:ChamberCatalog['coverage'];requestId:string;isNew?:boolean}){
 const [state,action]=useFormState(saveChamber,{error:''});
 const editable=isNew||account.canEditDetails;
 return <form action={action} className="card">
 <input type="hidden" name="id" value={account.id}/><input type="hidden" name="request_id" value={requestId}/><input type="hidden" name="revision" value={isNew?'':account.revision}/>
 {state.error&&<div className="error" role="alert"><p>{state.error}</p><p>Your form entries are still here. Retry the same form if the response was not confirmed. For a conflict, <Link href={isNew?'/chambers':'/chambers/'+account.id}>reload the account</Link> and review the current values.</p></div>}
 {editable?<><label>Chamber name<input name="name" required maxLength={200} defaultValue={account.name}/></label><label>City<input name="city" required maxLength={200} defaultValue={account.city}/></label><label>Account status<select name="active" required defaultValue={isNew?'':String(account.active)}><option value="" disabled>Choose status</option><option value="true">Active</option><option value="false">Inactive</option></select></label><label>Contact name<input name="contact_name" maxLength={320} defaultValue={account.contact_name||''}/></label><label>Contact email<input name="contact_email" type="email" maxLength={320} defaultValue={account.contact_email||''}/></label><label>Contact phone<input name="contact_phone" maxLength={320} defaultValue={account.contact_phone||''}/></label><label>Internal notes<textarea name="notes" maxLength={4000} defaultValue={account.notes||''}/></label></>:<p>This account is shared with districts outside your authority. You can change your district coverage; the owner or a manager with complete coverage authority must change shared details or account status.</p>}
 <h2>District coverage</h2><p>Each district is independent. Paid coverage follows signed terms, invoice clearance or a dated owner goodwill exception. Event assignments remain in NRCS.</p>
 {districts.map(d=><label key={d.district_key}>{d.display_name}<input type="hidden" name="district_key" value={d.district_key}/>{coverage.some(c=>c.chamber_id===account.id&&c.district_key===d.district_key&&c.sales_managed)&&<input type="hidden" name={'coverage:'+d.district_key} value={String(coverage.some(c=>c.chamber_id===account.id&&c.district_key===d.district_key&&c.active))}/> }{coverage.some(c=>c.chamber_id===account.id&&c.district_key===d.district_key&&c.sales_managed)&&<span>Managed by billing / owner goodwill</span>}<select disabled={coverage.some(c=>c.chamber_id===account.id&&c.district_key===d.district_key&&c.sales_managed)} name={'coverage:'+d.district_key} defaultValue={String(coverage.some(c=>c.chamber_id===account.id&&c.district_key===d.district_key&&c.active))}><option value="false">Inactive</option><option value="true">Active</option></select></label>)}
 <p>Names may repeat. Account details do not change billing, signatures or cleared payment facts.</p><Submit/>
 </form>;
}
