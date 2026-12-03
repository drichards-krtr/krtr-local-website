# Chunk 9 — Stripe adapter

Authorized November 30, 2026. Dan selected the existing KRTR Local sandbox first,
then live after verification. Planner guide `iguide_61VqsqW3qtMxzFbBD41D86i6c27zL`
accepted hosted browser Checkout. The CLI planner was unavailable; the connected
Stripe planner supplied the supported fallback. SDK pinned to 23.2.0, API
2026-11-18.endive.

Sales remains authoritative for signed terms, tax, invoices, holds, credits,
Chamber monthly/annual schedules, remedies and allocation attribution. Checkout
collects the frozen adjusted USD amount, with no extra Stripe invoices,
subscriptions, new tax engine, automatic debit mandate or automatic term renewal.
Adaptive pricing stays disabled for the USD-only financial contract. Eligible
payment methods use Stripe's dynamic configuration; delayed success remains
unpaid until verified. Short remaining holds cannot be extended by Checkout's
minimum session lifetime.

1. Persist checkout attempts and provider identity before API creation, with one
   active attempt per invoice, stable API idempotency, retries, stale-session
   expiry, immutable observed money facts and strict account/TEST mode matching.
2. Hosted Checkout, required signed webhook handlers, verified return lookup,
   reconciliation and durable retries. A return-page parameter never marks paid.
3. Bind card refunds to approved remedy IDs and actual available Stripe charges.
   Only confirmed successful refunds create money facts; pending/failed refunds
   retain actionable state. Prevent duplicate execution, including manual refunds.
4. Record actual fees and bank payout evidence separately from gross collections
   and earned commission. Never allocate an entire mixed Stripe account payout to
   an individual Sales invoice or fabricate fee rates/bank clearance.
5. Add customer payment actions and scoped manager controls, preserve existing
   checks and owner-draw/payroll rules, and report connection/retry states plainly.
6. Verify SDK signatures, account/mode mismatch, amounts/currency, duplicates,
   partial/late money, stale checkout, refunds, fees, asynchronous outcomes and
   monorepo isolation. Connected tests must use TEST customers/sandbox exclusively.

Sandbox: `acct_1Uh9AzD86i6c27zL`; live: `acct_1Uh9saDBmIbBFtiP`.
No live money movement is part of implementation testing. Runtime restricted API
keys and webhook signing secrets belong only in Sensitive Vercel configuration.
The first requested setup is `SALES_STRIPE_TEST_API_KEY`; never paste it in chat.


## Customer portal update — November 30, 2026

Customer navigation and Home now derive product links from current/upcoming
signed agreements. Billing remains available after a term ends. The customer
view omits staff workflows and the test-workspace navigation; RLS remains the
access boundary. Authorized training customers can see their own test records.
Staff production lists keep their existing live-only default.

Billing provides separate, private invoice and payment/refund receipt pages,
with print/save-PDF controls and links from standard, Chamber and asset-work
agreements. Credit-adjusted amounts use the existing balance RPC. No new
financial facts, tax rules or permission grants are introduced.

The Stripe return resolves an already-owned, confirmed attempt to its exact
payment receipt and redirects there. Pending/asynchronous payments retain a
status screen. Internal provider events remain private; the receipt lookup is
bound to the owned invoice and recorded PaymentIntent. A return URL alone never
confirms money. Successful sandbox acceptance is recorded for TEST-3 ($25);
live checkout remains disabled.

Validation: navigation boundary/date tests, existing financial privacy tests,
Stripe tests and production build. The update is deployed to Sales only.


## Connected acceptance checklist before live enablement

Status December 3, 2026: Dan reported Chunk 9 testing complete. The checklist
below is retained as the coverage record; it is not a claim that the agent
independently observed every manual scenario. Live setup and owner activation
were subsequently completed; see the December 3 record below.

Completed: TEST-3 captured $25 once; both Stripe success webhooks processed;
Sales return verified; $1.03 processor fee recorded separately; test inventory
booked; no production allocation created. Automated tests also cover financial
permissions, mode isolation, duplicate facts, late payment, disputes and refunds.
These local tests do not establish connected acceptance for every scenario below.

- Verify the new automatic receipt redirect after the customer-portal update,
  and open/print/save both invoice and receipt using the client account.
- Exercise declined payment, abandoned/canceled checkout and safe resume; verify
  no false paid status, duplicate charge or duplicate receipt on retries.
- Execute an approved sandbox refund through Sales and verify the refund receipt,
  amount, remedy state and retry protection. No real refunds are authorized here.
- Verify sandbox webhook replay/reconciliation recovers the same payment without
  duplicate receipts. Check the scheduled retry worker and failure visibility.
- Exercise Chamber monthly and annual invoice checkout, preserving invoice amount,
  twelve-month term and installment behavior. If delayed payment methods are
  enabled, verify pending status and eventual success/failure before live use.

Live configuration and activation are recorded below. The checklist itself did
not authorize test charges with real money. Custom-work implementation has since
completed; its customer acceptance remains. Chunk 10 remains on hold pending that
acceptance, and Chunk 11 remains deferred.


## Live configuration and owner activation — December 3, 2026

Chunk 9 is complete: Dan reported testing finished, then used the owner-only
Verify saved connection and Enable live checkout controls. The saved production
record confirms `enabled=true` for `acct_1Uh9saDBmIbBFtiP`, with connection
verification at 2026-12-03 21:41:33 UTC (3:41pm Central).

- The connected live Stripe account reports charges and payouts enabled.
- `SALES_STRIPE_LIVE_API_KEY` is configured as Sensitive, Production only.
- Dedicated live webhook `we_1UihgoDBmIbBFtiPDSV5sqlA` sends to
  `https://sales.krtrlocal.tv/api/payments/stripe/live`, API 2026-11-18.endive,
  with the adapter's checkout/payment/refund/dispute/payout event subscriptions.
- Its signing secret is saved as Sensitive Production variable
  `SALES_STRIPE_LIVE_WEBHOOK_SECRET`; no credentials belong in this repository.
- Deployment `dpl_EKvrUgzXq2FHgu5eDeePf5Php4eP` is READY and serves Sales with
  both live credentials. The unsigned live webhook probe was correctly rejected
  with HTTP 400. No live signature delivery or live money movement was fabricated.
- TEST remains enabled against `acct_1Uh9AzD86i6c27zL`, with its separate key,
  webhook and immutable customer/invoice mode selection. Enabling live does not
  move training customers to live Stripe.

The first real customer payment/delivery remains part of Chunk 10 launch
verification. This activation does not release the holds on Chunks 10–12 or
claim that a live transaction has already been exercised end to end.
