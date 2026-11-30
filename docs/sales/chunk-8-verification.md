# Chunk 8 verification

Verified November 30, 2026. Implementation source was committed by Dan as
`291fa21c083991cd03c12b71ed0e3a90e110f8fc`; final mapping/reminder/isolation fixes
and these notes remain in the working tree for the next commit. Deployments were
created from the current source, including those final reporting changes.

## Production releases

- Sales: `dpl_5udGLdzdaoiJtkkhFY4Usg67xMo9`, READY at
  <https://sales.krtrlocal.tv>.
- NRCS: `dpl_2ZS1PcVjxyppAn2N6twhRzrsXVd2`, READY at
  <https://nrcs.krtrlocal.tv>. The functional change adds the verified CMS
  publication timestamp to frozen Sales delivery evidence.
- No main/CMS source deployment was submitted by this release procedure. An
  intermediate user commit included temporary release bundles and caused an
  unnecessary Git-driven main-site deployment (`dpl_8jXwUdzNTsGjJCpzSXs3g2awvfDP`).
  The bundles and generated CLI cache are removed; Git/build exclusions now
  prevent this recurrence. Eight isolated-repository checks cover Sales, NRCS,
  main, their migration directories, docs and release bundles.

The repository retains its real ignore commands. Source-upload deployments used
an explicit build override only in the submitted payload. The final repository
isolation adjustments are for subsequent Git builds and do not change app routes.

## Database and permissions

Sales migrations applied and version-aligned:

- `20261130032122_campaign_operations`
- `20261130033719_operations_finance_fulfillment`
- `20261130034810_social_reporting`
- `20261130040343_operations_followup`
- `20261130041138_operations_notices`
- `20261130132341_operation_reminder_dates`

Before/after comparisons confirm identical agreement/invoice/payment-event/
allocation counts and an identical digest of signed agreement snapshots. No real
signature, payment, refund, commission payout or publication was created as a
test. A live owner-scope read returned zero unresolved live actions and zero
booked advertising; TEST records did not enter that result.

New public tables use RLS, role grants and scoped RPC checks. Background imports,
notice generation and provider-fact writing remain service-only. Customer report
projections exclude internal correction reasons and other customers' observations.
The security adviser still reports intended authenticated SECURITY DEFINER RPCs,
the existing token-based anonymous invitation inspection, private deny-by-default
RLS tables and the existing disabled leaked-password-protection setting. This is
not a claim that all adviser warnings disappeared; new role boundaries were
verified by executable permission tests.

## Connected reporting

Dan's `PUBLER_API_KEY` is Sensitive Production configuration; its value was never
retrieved. A separate Sensitive operations-check credential was provisioned.
Fresh signed requests to the protected operations endpoint returned HTTP 200 and
`complete`, with 82 posts checked across Facebook, Instagram and TikTok.

The first import exposed a mismatch between the published API schema (plain
numbers) and actual responses (`{name,value,tooltip}`). Mapping was corrected and
both shapes now have regression coverage. A verified repeat import produced 422
available current metric values, including 233 genuine zeros. Missing/unsupported
metrics remain unavailable. Initial unavailable observations remain in immutable
history; no campaign was automatically linked to those observations.

64-bit post IDs are preserved exactly. Wrapped integer strings and grouped
thousands are accepted only when exact. Rounded values such as `1.2K` are not
invented as exact counts. Only verified public Facebook/Instagram/TikTok post URLs
are exposed. Publer calls are fixed-host, bounded, read-only GET requests with
safe persisted error messages, leases, pagination progress and retries.

## Automated checks

- Sales full suite: **177 passed**, zero failures.
- Sales TypeScript check and optimized production build: passed.
- NRCS TypeScript check and hosted production build: passed.
- Deployment isolation fixture: **8 scenarios passed**.
- Operations checks include scoped/customer boundaries, idempotency, partial
  invoice credits, retained earned commission, executed-refund proof, Chamber
  obligations/release, resale recovery caps, make-good value conservation,
  acceptance-time inventory conflicts, declined proposals, excess-payment
  reconciliation, manual/automatic metric priority, privacy and reminder removal.
- Broadcast regression confirms that cancellation before publication classifies
  stale frozen placement evidence as withdrawn, while historical delivery remains
  immutable.
- Reminder regression uses the accepted replacement input deadline, including
  cases where material is still unassigned. Reading a notification does not
  remove unresolved source work; resolved work is rejected at email claim time.
- Latest Sales/NRCS production error/fatal log queries returned no entries in the
  checked 30-minute window.

## Public checks and remaining acceptance

Sales/NRCS login pages returned HTTP 200. Logged-out operations/report pages
redirected to Sales login. An unsigned operations job call returned HTTP 401.
The existing published November 20 episode remained HTTP 200; the unpublished
November 23 edition remained HTTP 404.

An authenticated browser session was unavailable, so the new protected pages were
verified through build/type checks, database role tests and connected service
requests, rather than claiming a signed-in browser walkthrough. Use the TEST
customer checks in `chunk-8-setup.md` for user acceptance. No live bookings were
invented to manufacture delivery or performance evidence.

Stripe remains Chunk 9. First-live campaign acceptance remains Chunk 10. Existing
NRCS Chamber administration remains available pending explicit retirement approval.
