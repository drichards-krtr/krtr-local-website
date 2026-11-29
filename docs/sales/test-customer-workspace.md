# Test customer workspace — November 28, 2026

## Creating the test customer

1. Sign in as the Sales owner. On Customers, create **KRTR Sales Portal Test
   Customer** with **Create as permanent TEST customer** checked. The name alone
   does not activate test mode. Only the owner can create test customers; their
   designation cannot be changed to live or applied retroactively to live records.
2. Open **Test workspace** (`/sandbox`). In Test-only tax settings, explicitly save
   the fixture tax rate for the chosen district before making quotes. Zero can be
   used for a no-tax test scenario. This private configuration never changes actual
   production tax treatment. Test quotes remain blocked while it is unconfigured.
3. Open the test customer and invite the intended test login. Existing customer
   permissions, email ownership and explicit approval/signing requirements apply.
   Invitation and review emails are real messages; use a designated test recipient.
4. Use the test workspace links for quotes, assets, approvals, agreements, readiness
   and simulated checks. Use future dates with the ordinary required lead time.
   Test activity is deliberately excluded from the ordinary operational lists.

## Isolation boundaries

- Database-owned immutable `is_test` inherits from customer to opportunities,
  quotes/versions/overrides, agreements, inventory, invoices, checks, verified payment
  events, receipts, assets, work orders and notifications. Clients cannot promote
  test records or relabel a live customer to hide its obligations.
- Signing, exact-version approval, charges, tax, holds, deadline and receipt logic
  still execute. Test and live inventory have separate capacity/industry checks;
  test sales neither consume live availability nor obtain a discount from another
  customer's sponsorship. Test customers still compete within test inventory.
- Test agreements cannot create payable allocations. Consequently there is no test
  allocation available for owner draw or employee payroll. Test totals, past-due
  invoices, checks, processor fees and follow-ups are excluded from ordinary finance,
  pipeline, dashboard, inventory and work queues. They remain inspectable explicitly
  under Test workspace and their labeled detail pages.
- Test invoices use a separate negative database sequence rendered as `TEST-N`.
  They do not consume real `KRTR-N` business invoice numbers. Test transactions have
  separately namespaced provider event identities.
- Readiness exposes `simulation_ready` for exercising requirements, but always
  returns `ready: false` and `fulfillment_allowed: false` for test campaigns, with a
  non-overridable `test_customer` block. Future website/NRCS integrations must use
  live-only data and this gate. `sales_live_inventory_units` is an invoker-security,
  live-only view for the forthcoming integrations; raw booked status is insufficient.
- Test review emails receive a TEST subject/message label. Existing private upload
  checks and access rules remain. Cloudinary storage, email delivery and account
  access are real services; provider usage is not simulated.

## Stripe compatibility

The Stripe plugin itself remains its planned later chunk. This work does not add
card checkout, keys, webhooks or fake provider code to the running app.

The provider-neutral boundary now requires a matching test/live adapter mode for
checkout, reconciliation and refund, and an explicit boolean on verified events.
The database independently checks invoice/event mode through the service-only
`sales_record_provider_event_mode` RPC. The legacy event RPC rejects test invoices.
Only a verified Stripe sandbox/test adapter may target a test invoice; a live adapter
cannot. The future adapter must validate Stripe signature, account/sandbox identity
and `livemode` against its own selected credential environment before normalization.
Stripe credentials must remain separate; a browser flag cannot choose live mode.

## Verification

Migration: `20261129001134_test_customer_isolation.sql`, applied to the dedicated
Sales Supabase project `vhmvhfhzklqrtaowiqkh` only. Hosted migration history was
aligned with the CLI-created filename. Existing records retain live status.

111 tests passed, including both directions of test/live exclusive inventory
isolation, permanent owner-only test designation, no payable commission, mode
mismatch rejection, separate tax versions, labeled review notices, completed
simulation with live fulfillment blocked, and unrelated-user denial. Typecheck
and production build passed.

`tests/hosted-sandbox-rollback.sql` exercised test creation, private tax, quote,
signing, validated-media metadata, advertiser approval, test payment and readiness
on hosted PostgreSQL, and confirmed no test commission. All fixtures and payment
events rolled back. No real Cloudinary upload, Stripe transaction or email was
performed by these checks. No test customer was retained; Dan will create it.

Security advisors retain the existing intentional guarded-RPC warnings and
pre-existing Auth leaked-password setting warning. The private test-tax table has
RLS and no client policy/grant by design. New public functions have explicit grants.

## Deployment

Sales-only source deployment `dpl_243t688h8PCKmHmLsK4pbmWME9KN` is READY at
https://sales.krtrlocal.tv. It includes 84 whitelisted source/config/package files
from local checkout based on `a8fb29a`, including the uncommitted changes. Next.js
16.4.6 / Node 24; remote build approximately 22 seconds. No Git push was performed.
Repository deployment filters remain unchanged; no CMS or NRCS deployment requested.

Live smoke: `/login` returned 200; `/sandbox`, `/customers`, `/finance` and
`/inventory` redirected signed-out requests to login (307). Anonymous Sales table
reads and privileged reservation execution remained denied. Runtime error/fatal
scan for this deployment returned no matching records. The final hosted checks
confirmed no retained fixture Auth users, test customers, queued emails or test
payable allocations, and no client permission to call the legacy event base and
bypass payment-mode checks. The authenticated browser walkthrough remains Dan's
next acceptance step; no password or live provider credentials were requested.
