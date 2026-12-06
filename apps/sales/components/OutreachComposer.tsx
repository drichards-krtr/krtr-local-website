'use client';
import {useState} from 'react';
import {prepareOutreach} from '@/lib/outreach-actions';
import {mergeOutreach,unresolvedOutreach} from '@/lib/outreach-core.mjs';
export default function OutreachComposer({template,recipient,requestId,opportunityId}:{template:any;recipient:any;requestId:string;opportunityId:string}){
 const originalSubject=mergeOutreach(template.subject,recipient),originalBody=mergeOutreach(template.body,recipient);
 const [subject,setSubject]=useState(originalSubject),[body,setBody]=useState(originalBody),[mode,setMode]=useState('email'),[unchanged,setUnchanged]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState('');
 const same=subject.trim()===originalSubject.trim()&&body.trim()===originalBody.trim();const unresolved=unresolvedOutreach(subject)||unresolvedOutreach(body);
 return <div className="grid outreach-compose"><section className="card"><h2>Personalize your copy</h2>{error&&<p role="alert" className="error">{error}</p>}<form action={async form=>{setPending(true);setError('');try{const result=await prepareOutreach(form);if(result?.error)setError(result.error);}catch{setError('Unable to prepare this copy. Your edits are still here; try again.');}finally{setPending(false);}}}>
  <input type="hidden" name="request_id" value={requestId}/><input type="hidden" name="template_id" value={template.id}/><input type="hidden" name="version" value={template.version}/><input type="hidden" name="opportunity_id" value={opportunityId}/>
  <label>Use for<select name="mode" value={mode} onChange={e=>setMode(e.target.value)}><option value="email">Individual email</option><option value="print">Printed letter / mailing</option></select></label>
  <p>{mode==='email'?'To: '+(recipient.recipient_email||'No contact email on file'):'Mailing location on file: '+(recipient.recipient_address||'Not supplied — confirm before mailing')}</p>
  <p>From: {recipient.salesperson_name||'KRTR Local'} &lt;{recipient.salesperson_email}&gt;</p>
  {mode==='email'&&!recipient.sender_ready&&!recipient.is_test&&<p className="notice">Your verified email setup needs attention before sending.</p>}
  <label>Subject / heading<input name="subject" value={subject} onChange={e=>setSubject(e.target.value)} required maxLength={200}/></label>
  <label>Message<textarea name="body" value={body} onChange={e=>setBody(e.target.value)} required maxLength={20000} rows={16}/></label>
  {same&&<p className="notice">Personalize this message for this prospect or client before continuing.</p>}
  <label className="check"><input name="unchanged" type="checkbox" checked={unchanged} onChange={e=>setUnchanged(e.target.checked)}/>This is a rare case where the filled-in template needs no further changes.</label>
  {unresolved&&<p role="alert" className="error">Resolve every template field before continuing.</p>}
  <button disabled={pending||unresolved||(same&&!unchanged)}>{pending?'Preparing…':'Review '+(mode==='email'?'email':'printable letter')}</button>
  <p>Nothing is sent or logged by preparing a preview.</p>
 </form></section><section className="card"><h2>Preview</h2><p><strong>{subject}</strong></p><div className="outreach-text">{body}</div><hr/><p className="muted">KRTR Local, LLC<br/>{recipient.postal_address}</p>{mode==='email'&&<p className="muted">An outreach unsubscribe link is included in the email footer.</p>}</section></div>;
}
