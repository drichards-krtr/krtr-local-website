'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createNrcsBrowserClient} from '@/lib/browser';
import {localDateTimeInputToUtcIso,formatDateTimeForInput} from '@/lib/localDates';
import {staffAlertPermission,type ActorKind,type StaffRole} from '../../../lib/official-alerts/permissions';
import OfficialAlertsAdmin from './OfficialAlertsAdmin';
import OfficialAlertEventReview from './OfficialAlertEventReview';
import {officialAlertRequest} from '@/lib/officialAlertClient';
import OfficialAlertResources from './OfficialAlertResources';
import OfficialAlertHistory from './OfficialAlertHistory';
import OfficialAlertDeliveryDiagnostics from './OfficialAlertDeliveryDiagnostics';

type AlertBody={headline:string;message:string;affectedArea:string;typeId:string;priority:string;effectiveAt:string;expiresAt:string|null;resources?:Array<{kind:'image'|'map'|'document'|'link';label:string;url:string}>};
export type AlertContext={
 userId?:string;
 actorKind:ActorKind;role:StaffRole|null;grants:string[];mfa:boolean;
 permissions?:Record<string,number>;
 settings:{enabled:boolean;agreement_version:number;agreement:string;manager_responsibility:string};
 types:Array<{id:string;category_id:string;category_name:string;name:string;requires_review:boolean;active:boolean}>;
 organizations:Array<{id:string;name:string;status:string;allowed_types:string[];is_krtr:boolean;critical_enabled:boolean}>;
 memberships:Array<{organization_id:string;user_id:string;email?:string;role:string;status:string;allowed_types:string[];critical_enabled:boolean}>;
 records:Array<{id:string;organization_id:string;revision:number;status:string;proposed:AlertBody|null;public_snapshot:(AlertBody&{revision:number;status:string})|null;website_delivery?:string}>;
 identities?:Array<{id:string;email:string;kind:string|null}>;
 terms?:Array<{id:string;name:string}>;
 notifications?:Array<{id:number;action:string;alert_id:string;created_at:string}>;
 deliveryStats?:Array<{state:string;count:number}>;
};
const inputClass='w-full rounded border border-neutral-400 bg-white px-3 py-2 text-neutral-950';
const buttonClass='rounded bg-neutral-900 px-4 py-2 font-semibold text-white disabled:opacity-50';

export default function OfficialAlertsPortal({initialContext=null}:{initialContext?:AlertContext|null}) {
 const [context,setContext]=useState<AlertContext|null>(initialContext),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [selected,setSelected]=useState(''),[organization,setOrganization]=useState(''),[preview,setPreview]=useState(false);
 const [factor,setFactor]=useState(''),[qr,setQr]=useState('');
 const [notifications,setNotifications]=useState(initialContext?.notifications||[]);
 const [feedbackLocation,setFeedbackLocation]=useState<'global'|'save'|'publish'>('global');
 const feedbackRef=useRef<HTMLDivElement>(null);
 const refresh=useCallback(async()=>{const response=await fetch('/api/official-alerts',{cache:'no-store'});const result=await response.json();if(!response.ok)throw new Error(result.error||'Access unavailable.');setContext(result);},[]);
 useEffect(()=>{let current=true;refresh().catch(e=>{if(current)setError(e.message);});return()=>{current=false;};},[refresh]);
 useEffect(()=>{if(context?.actorKind!=='human'||!(context.permissions?context.permissions['alerts.administer']>0:context.role==='admin')||!context.mfa)return;const controller=new AbortController();const poll=async()=>{if(document.hidden)return;try{const response=await fetch('/api/official-alerts?notificationsOnly=1',{cache:'no-store',signal:controller.signal});if(response.ok)setNotifications(await response.json());}catch{/* Administrative polling cannot block publication. */}};void poll();const timer=setInterval(()=>void poll(),30000);return()=>{controller.abort();clearInterval(timer);};},[context?.actorKind,context?.role,context?.mfa]);
 useEffect(()=>{if(error||notice){feedbackRef.current?.focus({preventScroll:true});feedbackRef.current?.scrollIntoView({block:'nearest',behavior:'auto'});}},[error,notice,feedbackLocation]);
 async function perform(work:()=>Promise<void>,location:'global'|'save'|'publish'='global') {setFeedbackLocation(location);setBusy(true);setError('');setNotice('');try{await work();}catch(e){setError(e instanceof Error?e.message:'Could not complete the action.');}finally{setBusy(false);}}
 function feedback(location:typeof feedbackLocation){return feedbackLocation===location&&(error||notice)?<div ref={feedbackRef} tabIndex={-1} role={error?'alert':'status'} className={'rounded border p-3 font-medium outline-offset-2 '+(error?'border-red-400 bg-red-50 text-red-900':'border-green-400 bg-green-50 text-green-900')}>{error||notice}</div>:null;}
 const record=context?.records.find(a=>a.id===selected);
 const org=context?.organizations.find(o=>o.id===(record?.organization_id||organization));
 const ownMembership=context?.memberships.find(m=>m.user_id===context.userId&&m.organization_id===org?.id&&m.status==='active');
 const can=(permission:Parameters<typeof staffAlertPermission>[2])=>!!context?.role&&(context.permissions?context.permissions['alerts.'+permission]>0:staffAlertPermission(context.actorKind,context.role,permission,context.grants));
 const writable=!!context&&context.actorKind==='human'&&context.mfa;
 const defaultBody=record?.proposed||record?.public_snapshot;
 async function setupMfa(){await perform(async()=>{
  const db=createNrcsBrowserClient();const {data:factors,error}=await db.auth.mfa.listFactors();if(error)throw error;
  const existing=factors.totp.find(f=>f.status==='verified');
  if(existing){setFactor(existing.id);setQr('');return;}
  const {data,error:enrollError}=await db.auth.mfa.enroll({factorType:'totp',friendlyName:'Official Alerts '+new Date().toISOString()});if(enrollError)throw enrollError;
  setFactor(data.id);setQr(data.totp.qr_code);
 });}
 return <div className="grid gap-6">
  {feedback('global')}
  {!context&&<form className="grid max-w-md gap-3" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);void perform(async()=>{const {error}=await createNrcsBrowserClient().auth.signInWithPassword({email:String(data.get('email')),password:String(data.get('password'))});if(error)throw error;await refresh();});}}>
   <h2 className="text-xl font-semibold">Sign in</h2><p>Use your individual invited KRTR Local account.</p>
   <label>Email<input name="email" type="email" autoComplete="username" required className={inputClass}/></label>
   <label>Password<input name="password" type="password" autoComplete="current-password" required className={inputClass}/></label>
   <button className={buttonClass} disabled={busy}>Sign in</button>
  </form>}
  {context&&<><div className="flex flex-wrap items-center justify-between gap-3"><p>{context.actorKind==='ai'?'AI account · read-only':context.role?`${context.role} · human account`:'Organization account'}</p><button type="button" className="underline" onClick={()=>void perform(async()=>{await createNrcsBrowserClient().auth.signOut();setContext(null);setSelected('');setPreview(false);})}>Sign out</button></div>
   {context.actorKind==='human'&&!context.mfa&&<section className="grid max-w-lg gap-3 rounded border p-4"><h2 className="text-xl font-semibold">Multifactor authentication required</h2><button type="button" className={buttonClass} disabled={busy} onClick={()=>void setupMfa()}>Set up or verify authenticator</button>
    {qr&&<img src={qr} alt="Scan with your authenticator app" width={240} height={240}/>}
    {factor&&<form className="grid gap-3" onSubmit={event=>{event.preventDefault();const code=String(new FormData(event.currentTarget).get('code'));void perform(async()=>{const {error}=await createNrcsBrowserClient().auth.mfa.challengeAndVerify({factorId:factor,code});if(error)throw error;await refresh();setQr('');setFactor('');});}}><label>Authenticator code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required className={inputClass}/></label><button className={buttonClass} disabled={busy}>Verify</button></form>}
   </section>}
   {!context.settings.enabled&&<p role="status">Official Alerts is not activated. Draft and publishing actions are unavailable.</p>}
   {can('administer')&&notifications.length>0&&<details className="rounded border p-4"><summary className="cursor-pointer font-semibold">Recent Official Alerts activity</summary><ul>{notifications.map(n=><li key={n.id} className="my-2"><button type="button" className="underline" onClick={()=>void perform(async()=>{await refresh();setSelected(n.alert_id);setPreview(false);})}>{n.action.replaceAll('_',' ')} · {n.created_at}</button></li>)}</ul></details>}
   {can('diagnostics')&&<p className="text-sm">Website deliveries: {context.deliveryStats?.map(d=>`${d.count} ${d.state}`).join(' · ')||'No deliveries yet.'}</p>}
   {writable&&context.memberships.some(m=>m.role==='manager')&&<details className="rounded border p-4"><summary className="cursor-pointer font-semibold">Organization responsibility agreement</summary><p className="my-3 whitespace-pre-wrap">{context.settings.agreement}</p><p>{context.settings.manager_responsibility}</p>
    <form className="mt-3 grid gap-3" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);void perform(async()=>{await officialAlertRequest('admin','accept_agreement',{organizationId:data.get('organizationId'),version:context.settings.agreement_version,accepted:data.has('accepted'),managerResponsibilityAccepted:data.has('responsibility')});setNotice('Agreement accepted.');await refresh();});}}>
     <label>Organization<select name="organizationId" required className={inputClass}>{context.organizations.filter(o=>context.memberships.some(m=>m.organization_id===o.id&&m.role==='manager')).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
     <label><input name="accepted" type="checkbox" required/> I accept the organization responsibility agreement.</label><label><input name="responsibility" type="checkbox" required/> I accept responsibility for authorized invitations and timely removal of access.</label><button className={buttonClass} disabled={busy}>Accept agreement</button>
    </form></details>}
   <section className="grid gap-3"><h2 className="text-xl font-semibold">Alert history and pending work</h2>
    <label>Select an alert<select value={selected} className={inputClass} onChange={event=>{setSelected(event.target.value);setPreview(false);}}><option value="">New alert</option>{context.records.map(a=><option key={a.id} value={a.id}>{a.proposed?.headline||a.public_snapshot?.headline||'Draft'} · {a.status.replaceAll('_',' ')}</option>)}</select></label>
    {record&&<p>Revision {record.revision} · {record.status.replaceAll('_',' ')}{record.public_snapshot?` · Public revision ${record.public_snapshot.revision}`:''}{record.website_delivery?` · Website delivery: ${record.website_delivery}`:''}</p>}
    {context.records.length>=200&&<button type="button" className="w-fit underline" disabled={busy} onClick={()=>void perform(async()=>{const response=await fetch('/api/official-alerts?offset='+context.records.length,{cache:'no-store'});const more=await response.json();if(!response.ok)throw Error('Older alert history unavailable.');setContext(current=>current?{...more,records:[...new Map([...current.records,...more.records].map(a=>[a.id,a])).values()]}:more);})}>Load older alerts</button>}
    {record&&<OfficialAlertHistory key={record.id} alertId={record.id}/>}
    {record&&can('diagnostics')&&<OfficialAlertDeliveryDiagnostics key={'delivery/'+record.id} alertId={record.id}/>}
    {!writable&&record&&<article><h3 className="font-semibold">{defaultBody?.headline}</h3><p className="whitespace-pre-wrap">{defaultBody?.message}</p></article>}
   </section>
   {writable&&(!context.role||can('draft'))&&context.settings.enabled&&<form key={(selected||'new')+'/'+(record?.revision||0)} className="grid gap-4 rounded border bg-white p-4" onSubmit={event=>{event.preventDefault();const form=new FormData(event.currentTarget);const effective=localDateTimeInputToUtcIso(String(form.get('effectiveAt')),'America/Chicago');const expiry=form.get('expiresAt')?localDateTimeInputToUtcIso(String(form.get('expiresAt')),'America/Chicago'):null;if(!effective||form.get('expiresAt')&&!expiry){setFeedbackLocation('save');setNotice('');setError('Enter valid effective and expiration dates and times.');return;}
    void perform(async()=>{const result=await officialAlertRequest('alert','save',{id:record?.id,revision:record?.revision||0,organizationId:form.get('organizationId'),body:{typeId:form.get('typeId'),priority:form.get('priority'),headline:form.get('headline'),message:form.get('message'),affectedArea:form.get('affectedArea'),effectiveAt:effective,expiresAt:expiry,resources:form.getAll('resource').map(value=>JSON.parse(String(value)))}});await refresh();setSelected(result.id);setPreview(true);setNotice('Draft saved. Review the preview before publishing.');},'save');}}>
    <h2 className="text-xl font-semibold">{record?'Edit proposed revision':'Create an alert'}</h2>
    <label>Issuing organization<select name="organizationId" required value={record?.organization_id||organization} className={inputClass} onChange={event=>setOrganization(event.target.value)}><option value="">Choose organization</option>{context.organizations.filter(o=>o.status==='active'||o.id===record?.organization_id).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
    <label>Alert type<select name="typeId" defaultValue={defaultBody?.typeId||''} className={inputClass} required><option value="">Choose alert type</option>{context.types.filter(t=>t.active&&org?.allowed_types.includes(t.id)&&(context.role||ownMembership?.allowed_types.includes(t.id))).map(t=><option key={t.id} value={t.id}>{t.category_name}: {t.name}{t.requires_review?' (human review)':''}</option>)}</select></label>
    <label>Priority<select name="priority" defaultValue={defaultBody?.priority||'advisory'} className={inputClass}><option value="advisory">Advisory</option><option value="urgent">Urgent</option><option value="critical" disabled={!context.role&&!(org?.critical_enabled&&ownMembership?.critical_enabled)}>Critical — explicit authorization required</option></select></label>
    <label>Headline<input name="headline" required maxLength={240} defaultValue={defaultBody?.headline} className={inputClass}/></label>
    <label>Public message<textarea name="message" required maxLength={20000} rows={6} defaultValue={defaultBody?.message} className={inputClass}/></label>
    <label>Affected community, streets or facilities<input name="affectedArea" required maxLength={2000} defaultValue={defaultBody?.affectedArea} className={inputClass}/></label>
    <div className="grid gap-3 sm:grid-cols-2"><label>Effective date/time (Central)<input name="effectiveAt" type="datetime-local" required defaultValue={defaultBody?.effectiveAt?formatDateTimeForInput(defaultBody.effectiveAt,'America/Chicago'):''} className={inputClass}/></label><label>Expires (Central, optional)<input name="expiresAt" type="datetime-local" defaultValue={defaultBody?.expiresAt?formatDateTimeForInput(defaultBody.expiresAt,'America/Chicago'):''} className={inputClass}/></label></div>
    <p className="text-sm">Without an expiration, the alert remains active until resolved or retracted. Expiration does not mean the condition is resolved.</p>
    <OfficialAlertResources initial={defaultBody?.resources}/>
    <button className={buttonClass} disabled={busy}>Save &amp; review</button>
    {feedback('save')}
   </form>}
   {writable&&record&&<section className="grid gap-4 rounded border p-4"><h2 className="text-xl font-semibold">Review &amp; publish</h2><button type="button" className="w-fit underline" onClick={()=>setPreview(!preview)}>{preview?'Hide preview':'Show publication preview'}</button>
    {preview&&<article className="rounded bg-white p-4"><p>{context.organizations.find(o=>o.id===record.organization_id)?.name}</p><h3 className="text-2xl font-bold">{defaultBody?.headline}</h3><p>{defaultBody?.affectedArea} · {defaultBody?.priority}</p><p>{context.types.find(t=>t.id===defaultBody?.typeId)?.name}</p><p>Effective (Central): {formatDateTimeForInput(defaultBody?.effectiveAt,'America/Chicago').replace('T',' ')}</p><p>{defaultBody?.expiresAt?'Expires (Central): '+formatDateTimeForInput(defaultBody.expiresAt,'America/Chicago').replace('T',' '):'Active until resolved or retracted.'}</p><p className="mt-3 whitespace-pre-wrap">{defaultBody?.message}</p>{defaultBody?.resources?.map((r,i)=><p key={i}><a className="underline" href={r.url}>{r.label}</a></p>)}</article>}
    <form className="grid gap-3" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);void perform(async()=>{const scheduled=data.get('scheduledAt')?localDateTimeInputToUtcIso(String(data.get('scheduledAt')),'America/Chicago'):null;const result=await officialAlertRequest('alert',String(data.get('action')),{id:record.id,revision:record.revision,reason:data.get('reason'),changeKind:data.get('changeKind'),criticalConfirmed:data.has('criticalConfirmed'),scheduledAt:scheduled,eventReview:{decision:data.get('eventDecision'),note:data.get('eventNote'),changes:data.getAll('eventChange').map(value=>JSON.parse(String(value)))}});await refresh();setNotice(result.status==='pending_review'?'Submitted for human review. The approved public version remains unchanged.':`Saved as ${result.status}. Website publication is confirmed separately.`);},'publish');}}>
     <label>Action<select name="action" className={inputClass}><option value="publish">Publish / submit for review</option><option value="schedule">Schedule publication</option>{can('review')&&record.status==='pending_review'&&<option value="approve">Approve after event coordination review</option>}<option value="resolve">Resolve</option><option value="retract">Retract</option>{can('archive')&&<option value="archive">Archive</option>}</select></label>
     <label>Change classification<select name="changeKind" className={inputClass}><option value="material_update">Material update — subscribers would be notified when email is enabled</option><option value="material_correction">Material correction</option><option value="minor_correction">Minor formatting or typographical correction — no notification</option></select></label>
     <label>Reason / public change summary<textarea name="reason" required maxLength={2000} className={inputClass}/></label>
     <details><summary>Schedule publication</summary><label>Publish at (Central)<input name="scheduledAt" type="datetime-local" className={inputClass}/></label></details>
     {can('review')&&record.status==='pending_review'&&<OfficialAlertEventReview alertId={record.id}/>}
     {(defaultBody?.priority==='critical'||record.public_snapshot?.priority==='critical')&&<label className="rounded border border-red-500 p-3"><input type="checkbox" name="criticalConfirmed"/> I confirm this action affects a Critical alert and have verified the message, affected area and intended change.</label>}
     <label><input type="checkbox" required/> I reviewed the publication preview and intended action.</label><button className={buttonClass} disabled={busy||!preview}>Confirm action</button>
     {feedback('publish')}
    </form></section>}
   {writable&&can('suspend')&&<details className="rounded border border-red-400 p-4"><summary className="cursor-pointer font-semibold">Suspend publishing access</summary><form className="mt-3 grid gap-3" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);void perform(async()=>{await officialAlertRequest('admin','suspend',Object.fromEntries(data));await refresh();setNotice('Publishing access suspended. Existing public alerts remain visible.');});}}><label>Organization<select name="organizationId" required className={inputClass}>{context.organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><label>Individual account email (leave blank to suspend the organization)<input name="userEmail" type="email" className={inputClass}/></label><label>Reason<textarea name="reason" required className={inputClass}/></label><label><input type="checkbox" required/> I confirm this suspension.</label><button disabled={busy} className={buttonClass}>Suspend publishing</button></form></details>}
   {writable&&(can('administer')||context.memberships.some(m=>m.role==='manager'))&&<OfficialAlertsAdmin context={context} busy={busy} perform={perform} refresh={refresh}/>}
  </>}
 </div>;
}
