import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function load(file){const m={exports:{}};const js=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;vm.runInThisContext('(function(require,module,exports){'+js+'})',{filename:file})(n=>n==='@/lib/mykrtr/billingState'?{BILLING_TERMS_VERSION:'test'}:n==='@/lib/mykrtr/billingPresentation'?presentation:require(n),m,m.exports);return m.exports;}
const presentation=load('lib/mykrtr/billingPresentation.ts'),Component=load('components/MyKrtrBilling.tsx').default,now=Math.floor(Date.now()/1000);
for(const unsafe of ['javascript:alert(1)','http://billing.stripe.com','https://billing.stripe.com.evil.example','https://evil.example','https://user:password@billing.stripe.com'])assert.equal(presentation.stripeLink(unsafe),null);
assert.equal(presentation.stripeLink('https://invoice.stripe.com/i/test'),'https://invoice.stripe.com/i/test');
const base={mode:'sandbox',phase:'subscribed',lastSyncedAt:null,hasCustomer:true,checkoutEnabled:true,quote:null,invoices:[]};
const active={status:'active',accessUntil:now+86400,accessKind:'paid',paidUntil:now+86400,cancelAtPeriodEnd:false};
const render=v=>renderToStaticMarkup(React.createElement(Component,{initialView:v}));
assert.match(render({...base,state:active}),/Review cancellation/);
for(const scheduled of [{...active,cancelAt:now+86400},{...active,cancelAtPeriodEnd:true}]){
 assert.equal(presentation.billingHeadline(scheduled,'subscribed',now),'Cancellation scheduled');
 const html=render({...base,state:scheduled});assert.match(html,/will not renew/);assert.match(html,/Current access ends/);assert.doesNotMatch(html,/Review cancellation/);
}
assert.equal(presentation.cancellationScheduled({...active,cancelAt:now-1},now),false);
assert.equal(presentation.cancellationScheduled({...active,status:'canceled',cancelAt:now+86400},now),false);
assert.equal(presentation.billingHeadline({...active,status:'canceled'},'subscribed',now),'Subscription cancelled — retained access');
assert.doesNotMatch(render({...base,state:{...active,status:'canceled'}}),/Review cancellation/);
assert.doesNotMatch(render({...base,state:active}),/Continue to Stripe test setup/);
assert.match(render({...base,state:{...active,status:'canceled',accessUntil:null,accessKind:'expired'}}),/Continue to Stripe test setup/,'An expired returning subscriber can restart');
assert.doesNotMatch(render({...base,state:{...active,status:'canceled',cancelAtPeriodEnd:true}}),/Continue to Stripe test setup/,'Retained paid access prevents overlapping checkout');
assert.match(render({...base,phase:'ready',state:null,quote:{id:'test',expires:now+300,starts:now,trialEnds:now+7*86400,firstPaymentAt:now+7*86400,firstPeriodEnds:now+20*86400,invoiceTotal:17,amountDue:17,amountToCollect:0,carryForward:17,previousBalance:0,renewalAt:now+20*86400}}),/\$0\.00.*\$0\.17.*carry forward/s);
const consent=render({...base,phase:'new',state:null});assert.doesNotMatch(consent,/checked=""/);assert.match(consent,/disabled=""/);
const poisoned=render({...base,state:active,invoices:[{id:'invoice',status:'open',created:now,total:500,paid:0,url:'https://evil.example'}]});assert.doesNotMatch(poisoned,/href="https:\/\/evil/);
assert.equal(presentation.billingHeadline({...active,accessKind:'payment_grace'},'subscribed',now),'Payment overdue — grace period active');
assert.equal(presentation.billingHeadline(active,'creating',now),'Subscription confirmation is processing');
assert.equal(presentation.billingHeadline(active,'review',now),'Billing needs assistance');
console.log('PASS: customer billing states, restart without overlapping access, unselected consent, small-balance disclosure, and safe invoice links.');
