# Chamber commercial verification — November 29, 2026

## Releases and migrations

- Main/CMS `dpl_7aE36kfN4Hj1wGGdsxxJTNRpdAAP`, READY, existing root/district
  custom domains retained; source snapshot 188 files.
- Sales `dpl_F3vJaYBGPLD8uUBBwhnBXkM63A8V`, READY at sales.krtrlocal.tv;
  source snapshot 99 files, including the five-minute scheduled coverage job.
- Source based on `c01de530f00d4fef53257f345953dc2872ca84d5` plus local
  commercial changes. No Git push, no NRCS deploy. Deployment-only ignore
  override; repository path filters unchanged.
- Sales migrations applied: `20261129172625_chamber_monthly_commerce.sql`,
  `20261129174127_chamber_scheduled_goodwill.sql`,
  `20261129174519_chamber_link_modes.sql`.
- CMS migrations applied: `20261129172625_chamber_paid_entitlements.sql`,
  `20261129174516_chamber_catalog_flags.sql`. Remote metadata aligned to files.

## Evidence

- Complete Sales suite: 129 tests passed after the main recurring extension.
  Focused Chamber commerce suite passed after the scheduled-goodwill follow-up.
  Both production builds/typechecks passed.
- PostgreSQL tests verify exact twelve-month dates, per-district pricing, monthly
  tax rounding, linked identity/scope, separate-product quotes, client-only signing,
  twelve invoices, no ad-slot reservation, zero commission before collection,
  $15 per paid $50 advertising month, deduplication, late-month restoration,
  unchanged term end, owner-only bounded goodwill and test/live isolation.
- CMS suite passed after the final catalog follow-up: original handoff journey
  against legacy coverage plus managed paid-through checks. Public list/grid/detail
  markup, rename, account/district status, both NRCS highlight types and removal
  are checked through the real CMS API/SQL and Calendar React component using
  isolated fixtures. A new raw-active account remains publicly ineligible without
  an entitlement. Stale sync versions cannot revive expired coverage.
- Public-cache regression passed, including DLPC/root fallback invalidation.
- Live signed-out Chamber sales/draft routes redirect to login; unsigned job and
  CMS catalog requests return 401; public Calendar returns 200.
- A real scheduled run was observed after release: CMS coverage changed from
  unmanaged/version 0 to managed/version 3 with service_from=2026-12-01 and
  service_until=2027-01-01T06:00:00Z. No manual direct-table entitlement update
  or privileged-key retrieval was used. The existing dedicated bridge is working.
- Hosted public catalog shows the future-scheduled Chamber ineligible now, with
  boolean coverage flags and no contacts/notes. New tables have RLS, no client
  writes, and anonymous sync execution is denied. Existing Supabase guarded-
  definer/Auth-password advisories remain; no new anonymous admin RPC exposure.
- Release error/fatal log scans for both projects returned no records.

## Real records changed and remaining review

Only the authorized owner goodwill record, stable customer/Chamber association,
unsigned/unsent draft quote and normal CMS entitlement metadata were added. No
real agreement was signed, invoice generated, check cleared, charge made, customer
message sent, payroll/owner withdrawal created or live event published for testing.
Production monthly-invoice and signed-Chamber counts remain zero.

The existing Chamber display was previously accepted by Dan. New commercial
forms still need his authenticated review; Windows browser inspection was not
repeated after the earlier unsupported-browser policy stop. Live tax treatment
must be set and the draft recalculated before it can be shared/signed. A test
customer can exercise CH1 using an isolated TEST reference, without public delivery.
NRCS retirement still requires explicit approval.


## Monthly/annual proposal choice — November 29, 2026

Sales migration `20261129175643_chamber_annual_billing.sql` is applied, with hosted
migration metadata aligned. CH1 product version 2 adds the billing choice without
changing the $50 monthly equivalent or old frozen product/quote versions.

Sales deployment `dpl_FNwqaR1HoET8EonPDnFKEXeYUKjV` contains 99 source/config/package
files and the proposal selector, unsigned/signed terms, one/twelve invoice display,
finance labels and billing status. Main/CMS and NRCS do not require redeployment
for this option; the existing entitlement API accepts the computed annual end.

The full Sales suite passed 132 tests. New cases verify monthly-to-annual draft
revision preserves the historical monthly version; one annual invoice at $600
per district; annual tax rounding; mixed/invalid frequency rejection; no uncollected
commission; $180 allocation on a full $600 advertising collection; continued paid
coverage across month boundaries; fixed term expiry; accepted quote immutability;
and TEST annual invoice/payout/public-delivery isolation. Build/typecheck passed.

Hosted checks confirmed product version 2, the new catalogue billing terms, no
anonymous sync grant, zero real annual invoices, and the existing draft remaining
monthly until Dan explicitly changes its proposal choice. No real signature,
invoice, receipt, payment, email or commission was created for this addition.
Live tax setup remains required before the draft can be sent.

Final annual-choice deployment is READY. Live login returned 200; signed-out edit
and billing pages redirected to login; unsigned scheduled-job request returned
401. Post-deployment error/fatal log scan returned no records. Hosted goodwill
start/expiry remains December 1, 2026 through January 1, 2027 (exclusive).
