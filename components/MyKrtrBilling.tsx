'use client';
import {useCallback,useEffect,useState} from 'react';
import {BILLING_TERMS_VERSION} from '@/lib/mykrtr/billingState';
import {billingDate,billingHeadline,cancellationScheduled,money,stripeLink,type BillingView} from '@/lib/mykrtr/billingPresentation';
const primary='w-fit rounded bg-[#24263d] px-6 py-3 font-semibold text-white hover:bg-[#363957] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#24263d] disabled:opacity-50';
const secondary='w-fit rounded border border-slate-500 px-5 py-3 font-semibold hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 disabled:opacity-50';
export default function MyKrtrBilling({setupReturn,initialView}:{setupReturn?:'complete'|'cancelled';initialView?:BillingView}){
 const [view,setView]=useState<BillingView|null>(initialView||null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false),[setupAgree,setSetupAgree]=useState(false),[agree,setAgree]=useState(false),[cancelReview,setCancelReview]=useState(false);
 const load=useCallback(async(signal?:AbortSignal)=>{const r=await fetch('/api/mykrtr/billing',{cache:'no-store',signal});const p=await r.json();if(!r.ok)throw Error(p.error||'Billing is temporarily unavailable.');setView(p);},[]);
 useEffect(()=>{if(initialView)return;const controller=new AbortController();let active=true;
  (async()=>{try{if(setupReturn==='complete'){const r=await fetch('/api/mykrtr/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'refresh'}),signal:controller.signal});if(!r.ok)throw Error('Payment setup is still processing. Refresh your status shortly.');}await load(controller.signal);}catch(e){if(active){setError(true);setMessage((e as Error).message);}}})();
  return ()=>{active=false;controller.abort();};
 },[load,setupReturn,initialView]);
 useEffect(()=>{setAgree(false);},[view?.quote?.id]);
 async function action(action:string,extra:Record<string,unknown>={}){
  setBusy(true);setError(false);setMessage('');
  try{const r=await fetch('/api/mykrtr/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});const p=await r.json();if(!r.ok)throw Error(p.error||'Please try again.');
   if(p.result?.url){const url=stripeLink(p.result.url);if(!url)throw Error('Billing link unavailable. Please contact support.');window.location.assign(url);return;}
   await load();setCancelReview(false);
   setMessage(action==='cancel'?'Cancellation is scheduled. Your access remains available through the date shown below.':action==='confirm'?(view?.mode==='live'?'Your subscription is recorded. See your access and payment status below.':'Your sandbox subscription is recorded. No real payment or pilot delivery change occurred.'):action==='quote'?'Your offer is ready to review.':'Billing status refreshed.');
  }catch(e){setError(true);setMessage((e as Error).message);}finally{setBusy(false);}
 }
 const sandbox=view?.mode==='sandbox';
 const state=view?.state||null,now=Math.floor(Date.now()/1000),active=!!state?.accessUntil&&state.accessUntil>now,q=view?.quote;
 const cancelled=cancellationScheduled(state,now)||state?.status==='canceled';
 const canStart=view&&['new','setup','subscribed'].includes(view.phase)&&(!state||!active&&['canceled','incomplete_expired'].includes(state.status));
 return <div className="grid gap-7" aria-busy={busy}>
  {sandbox&&<aside className="rounded border-2 border-amber-700 bg-amber-50 p-5"><strong>Sandbox testing only</strong><p>Use a Stripe test card. No real money is charged, and these billing tests do not change your January pilot email access.</p></aside>}
  {setupReturn==='cancelled'&&<p role="status" className="rounded border p-4">You returned without completing payment setup. Saving a payment method alone does not start a subscription.</p>}
  {message&&<p role={error?'alert':'status'} className={'rounded border p-4 '+(error?'border-red-700 bg-red-50':'border-slate-300 bg-slate-50')}>{message}</p>}
  {!view?<>{!error?<p role="status">Loading your billing status…</p>:<button type="button" className={secondary} disabled={busy} onClick={()=>action('refresh')}>Retry billing status</button>}</>:<>
   <section className="grid gap-3 rounded border border-slate-300 p-5" aria-labelledby="billing-status"><h2 id="billing-status" className="text-2xl font-semibold">{billingHeadline(state,view.phase,now)}</h2>
    {state?.trialUntil&&active&&state.accessKind==='trial'&&<p>Free trial ends <strong>{billingDate(state.trialUntil)}</strong>.</p>}
    {state?.paidUntil&&state.paidUntil>now&&<p>Paid access through <strong>{billingDate(state.paidUntil)}</strong> (end time exclusive).</p>}
    {state?.graceUntil&&state.accessKind==='payment_grace'&&active&&<p>Update your payment method before <strong>{billingDate(state.graceUntil)}</strong> to keep delivery. Repeated payment attempts do not extend this seven-day grace period.</p>}
    {cancelled&&<p>Your subscription will not renew.{active&&<> Current access ends <strong>{billingDate(state!.accessUntil)}</strong> (end time exclusive).</>} No partial-month refund is issued. Any outstanding balance remains payable.</p>}
    {state&&['incomplete','incomplete_expired'].includes(state.status)&&<p>No paid access has been granted. Open the invoice or Manage billing to complete any required payment authentication.</p>}
    {view.phase==='ready'&&<p>Your payment method is saved. Review the offer below and explicitly confirm to start the subscription.</p>}
    {view.phase==='creating'&&<p>Your confirmation is processing. Refresh your status rather than starting another subscription.</p>}
    {view.phase==='review'&&<p>Contact <a className="underline" href="mailto:hello@krtrlocal.tv">hello@krtrlocal.tv</a>. Do not start another checkout while this request is being reconciled.</p>}
    {!!state?.deferredCents&&<p>Balance carried forward: <strong>{money(state.deferredCents)}</strong>. Amounts below Stripe’s minimum charge are collected with a later eligible invoice.</p>}
    <div className="flex flex-wrap gap-3"><button type="button" className={secondary} disabled={busy} onClick={()=>action('refresh')}>Refresh billing status</button>{view.hasCustomer&&<button type="button" className={secondary} disabled={busy} onClick={()=>action('portal')}>Manage billing and payment method</button>}</div>
    {view.lastSyncedAt&&<p className="text-base text-slate-600">Last checked: {billingDate(Date.parse(view.lastSyncedAt)/1000)}</p>}
   </section>
   {canStart&&<section className="grid gap-4" aria-labelledby="setup-title"><h2 id="setup-title" className="text-2xl font-semibold">Set up your subscription</h2><p>First save a payment method securely with Stripe. Then return here to review your exact first invoice and renewal dates. This step does not start billing.</p><label className="flex min-h-11 items-start gap-3"><input className="mt-1 h-5 w-5 shrink-0 accent-[#24263d]" type="checkbox" checked={setupAgree} onChange={e=>setSetupAgree(e.target.checked)}/><span>I understand this saves a payment method only. I will review and confirm the subscription separately.</span></label><button type="button" className={primary} disabled={busy||!setupAgree||!view.checkoutEnabled} onClick={()=>action('start',{agree:true,termsVersion:BILLING_TERMS_VERSION})}>{sandbox?'Continue to Stripe test setup':'Continue to Stripe payment setup'}</button>{!view.checkoutEnabled&&<p>New checkout is paused. Existing billing information can still be managed.</p>}</section>}
   {view.phase==='ready'&&<section className="grid gap-4 rounded border-2 border-[#24263d] p-5" aria-labelledby="offer-title"><h2 id="offer-title" className="text-2xl font-semibold">Review your subscription</h2>
    {!q?<><p>Prepare a current offer showing the first invoice, any free period, and your next renewal.</p><button type="button" className={primary} disabled={busy||!view.checkoutEnabled} onClick={()=>action('quote')}>Prepare my offer</button></>:<>
     <dl className="grid gap-4"><div><dt className="font-semibold">Monthly price</dt><dd>$5.00 USD plus applicable tax, billed on the 1st. No annual plan.</dd></div>
      {q.trialEnds&&<div><dt className="font-semibold">Free access period in this offer</dt><dd>{billingDate(q.starts)} through {billingDate(q.trialEnds)}.</dd></div>}
      <div><dt className="font-semibold">Amount due today</dt><dd>{q.trialEnds?'$0.00':money(q.amountToCollect)}</dd></div>
      {q.automaticTax&&<><div><dt className="font-semibold">First invoice before tax</dt><dd>{money(q.subtotal||0)}</dd></div><div><dt className="font-semibold">Applicable sales tax</dt><dd>{money(q.tax||0)}</dd></div></>}
      <div><dt className="font-semibold">First invoice</dt><dd>{money(q.invoiceTotal)} on {billingDate(q.firstPaymentAt)}, covering the period ending {billingDate(q.firstPeriodEnds)}.</dd></div>
      {q.previousBalance!==0&&<div><dt className="font-semibold">Existing balance or credit</dt><dd>{money(q.previousBalance)} {q.previousBalance>0?'owed':'credit'} is included in the amount due.</dd></div>}
      <div><dt className="font-semibold">First amount to collect</dt><dd>{money(q.amountToCollect)} on {billingDate(q.firstPaymentAt)}.{q.carryForward>0&&<> The {money(q.carryForward)} due is below Stripe’s minimum charge and will carry forward instead.</>}</dd></div>
      <div><dt className="font-semibold">Next full-month renewal</dt><dd>$5.00 plus applicable tax on {billingDate(q.renewalAt)}, adjusted for any carried balance or credit.</dd></div></dl>
     <p className="text-base">This offer is reserved until {billingDate(q.expires)}. If it expires, refresh it and review the updated dates before confirming.</p>
     {q.automaticTax&&<p className="text-base">Tax is calculated using your saved billing address. Future invoice tax can change with your address or applicable tax rules.</p>}
     <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#24263d]" checked={agree} onChange={e=>setAgree(e.target.checked)}/><span>I authorize the payment schedule shown above and recurring $5 monthly billing plus applicable tax. I agree to the <a className="underline" href="/my-krtr/terms" target="_blank" rel="noreferrer">subscription terms</a>, including cancellation at the end of my trial or paid period and no refunds.</span></label>
     <div className="flex flex-wrap gap-3"><button type="button" className={primary} disabled={busy||!agree||q.expires<=now||!view.checkoutEnabled} onClick={()=>action('confirm',{agree:true,termsVersion:BILLING_TERMS_VERSION,quoteId:q.id})}>{sandbox?'Confirm sandbox subscription':'Confirm subscription'}</button><button type="button" className={secondary} disabled={busy} onClick={()=>action('quote')}>Refresh offer</button></div>
    </>}
   </section>}
   {state&&active&&!cancelled&&view.phase==='subscribed'&&<section className="grid gap-3" aria-labelledby="cancel-title"><h2 id="cancel-title" className="text-2xl font-semibold">Cancel renewal</h2>{!cancelReview?<button type="button" className={secondary} disabled={busy} onClick={()=>setCancelReview(true)}>Review cancellation</button>:<div className="grid gap-3 rounded border p-5"><p>Cancel renewal and retain access until <strong>{billingDate(state.accessUntil)}</strong>? There is no refund for unused time. Your account and preferences remain saved.</p><div className="flex flex-wrap gap-3"><button type="button" className={secondary} disabled={busy} onClick={()=>action('cancel')}>Confirm cancellation</button><button type="button" className={secondary} disabled={busy} onClick={()=>setCancelReview(false)}>Keep subscription</button></div></div>}</section>}
   <section className="grid gap-3" aria-labelledby="invoice-title"><h2 id="invoice-title" className="text-2xl font-semibold">Recent invoices and receipts</h2>{!view.invoices.length?<p>No invoices yet.</p>:<ul className="grid gap-3">{view.invoices.map(i=><li key={i.id} className="rounded border p-4"><p>{billingDate(i.created)} · {money(i.total)} · {i.status}</p><p className="text-base">Collected: {money(i.paid)}</p>{stripeLink(i.url)&&<a className="inline-block py-2 underline" href={stripeLink(i.url)!} target="_blank" rel="noreferrer">{i.status==='open'?'Open invoice to pay or authenticate':'View invoice or receipt'}<span className="sr-only"> for {billingDate(i.created)}</span> (opens in a new tab)</a>}</li>)}</ul>}<p className="text-base">Manage billing provides your full Stripe invoice history. A zero-dollar or balance-adjusted invoice may be settled without a new card charge.</p></section>
  </>}
  <aside className="grid gap-2 rounded bg-slate-50 p-5"><h2 className="text-xl font-semibold">Email delivery and billing are separate</h2><p>Pausing or unsubscribing email does not cancel subscription billing. Cancelling renewal does not erase your preferences.</p><a className="w-fit py-2 underline" href="/my-krtr">Change interests, delivery schedule, pause or unsubscribe</a><a className="w-fit py-2 underline" href="mailto:hello@krtrlocal.tv">Get help with your subscription</a></aside>
 </div>;
}
