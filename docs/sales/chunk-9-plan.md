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
