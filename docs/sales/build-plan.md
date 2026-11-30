# Sales Phase 1 implementation plan

Authority: Sales Phase 1 Launch specification dated October 11, 2026 and Dan's
subsequent clarifications in this chat. The original PDF remains at
`C:/Users/Dan/Desktop/Sales Phase 1 Launch - Codey Build Prompt.pdf`.

## Accepted clarifications

- Dedicated Sales Supabase project: `krtr-sales-production`. Dan will create it
  later; foundation development must work without the project.
- Root and DLPC homepages share DLPC homepage inventory while the root falls back
  to DLPC content. Do not create two exclusive sales for the same purchase.
- Longer coverage sponsorships use whole two-week increments.
- Tax settings are configurable by Sales Manager or higher, mapped to scoped
  district/regional managers and owner; no tax values are invented.
- Studio and show sponsor in-video layouts are reviewed just before building
  those production integrations; do not turn them into unsolicited web banners.
- Provider-neutral financial domain comes early; Stripe adapter near the end.
- Sales is a separate Vercel app in this repository; app-only commits must not
  redeploy unrelated projects.
- Chunk 8 decisions approved November 29, 2026: salesperson renewal reminders
  begin seven days before the end of campaigns lasting four weeks or less, and
  thirty days before longer agreements end; timing remains configurable.
- A monthly-billed Chamber cancellation after launch stops service while the
  remaining installments under the signed one-year agreement remain due, unless
  an authorized manager explicitly approves a release. Do not silently accelerate
  installment due dates or fabricate a refund/payment.
- Chunk 8 social reporting: automatic Publer imports are the default; manual
  reporting remains available with source, period, as-of and correction history.
  Dan already has Publer Business. Sales needs its own server-side reporting key;
  the Codex connector is not the application's unattended credential.
- Added November 18, 2026: include the existing Chamber Event Highlight
  administration handoff to Sales. Schedule it as Chunk 6B below; this scope
  addition authorizes planning now, not immediate implementation or retirement
  of the existing NRCS controls. See [the handoff plan](./chamber-highlight-handoff-plan.md).

Current infrastructure status: the dedicated Sales database is now created,
the existing migrations and hosted clearance fix are applied, and Dan confirmed
successful owner sign-in on the live Sales app. Historical connected-check gates
below are partly satisfied; remaining verification is tracked in
[the hosted setup record](./hosted-setup-2026-11-18.md). Chunk 5 assets/readiness is implemented and its Sales-only database migration is applied. Dan completed the connected Chunk 5 testing, including quote signing, invoice creation and asset workflow. Chunk 6 website migration is deployed; see `chunk-6-setup.md` and `chunk-6-verification.md`.

Test-customer isolation was added before Chunk 5 customer acceptance. See
[test workspace operating instructions](./test-customer-workspace.md). It preserves
future Stripe sandbox payments without enabling card checkout early.

## Chunks and gates

1. **Foundation:** separate app, isolated variables/migrations/deployments,
   authentication, owner/role permissions, district/region/studio/show structure,
   setup-aware UI and tests. Local implementation complete only after checks pass;
   connected setup verification remains pending until Dan creates the project.
2. **Customers/pipeline:** locally implemented organization invitations and permissions,
   ownership, district expansion/transfers and action-driven follow-ups. Connected
   verification remains pending until the Sales Supabase project/email are configured.
3. **Catalogue/quotes/inventory:** locally implemented; connected Auth/UI and
   independent-connection booking verification awaits the Sales database. Immutable versions, prices, two-week coverage
   blocks, tax configuration, discounts, date/deadline rules, scoped overrides,
   transaction-safe exclusive/four-advertiser reservations.
4. **Agreements/financial foundation:** locally implemented signing, holds, invoices,
   checks, provider-neutral events, commission/owner ledger and fake-provider tests.
   Connected Auth/Storage, scheduled expiry and independent-connection verification
   await the dedicated Sales Supabase project. Stripe remains Chunk 9.
5. **Assets/readiness:** intake, versioned previews/approval, per-asset fees and
   revision accounting, standing authorization, block reasons/exceptions, notices.
6. **Website migration:** eligible Sales-backed public interfaces, shared
   root/DLPC placement behavior, new sizes/layouts, concurrent-safe rotation,
   tracking, calendar and archived coverage credit; remove obsolete CMS ads.
   **6B. Chamber Event Highlight administration handoff:** Sales administration is
   deployed; authenticated UI acceptance and explicit NRCS retirement approval
   remain pending (see `chunk-6b-setup.md`). Dan has accepted existing-account
   display and added full Chamber commercial/pipeline integration as a required
   gate before Chunk 7. That integration is now deployed; see
   `chamber-commercial-setup.md` and `chamber-commercial-verification.md`. Live tax
   setup and authenticated commercial review remain. Add the authorized
   Sales account/contact/status/district-coverage workflows using the existing
   CMS API and dedicated Sales credential. Preserve CMS record authority and IDs,
   NRCS event assignment/publication, and existing calendar presentation. Confirm
   Sales administrator roles and district mapping; verify the complete handoff
   while retaining NRCS administration. Request Dan's explicit cutover approval
   only after Sales is deployed and verified, then retire the NRCS admin surface
   through the flags on both apps and verify that event highlights still work.
7. **NRCS fulfillment:** agreed video layouts, authenticated idempotent contracts,
   rundown insertion/order/picker, persistent alerts, restore and delivery reports.
   Implemented and connected; see `chunk-7-setup.md` and
   `chunk-7-verification.md` for release evidence and the first real-booking
   acceptance boundary. TEST customers remain excluded from live production.
8. **Operations:** cancellation, refunds/make-goods, renewals, source-aware metrics,
   reliable scheduled notices and dashboards. Implemented and connected; see
   `chunk-8-setup.md` and `chunk-8-verification.md`. Publer reporting is automatic
   by default with sourced manual fallback and explicit per-metric preferences.
   First live campaign acceptance remains part of Chunk 10.
9. **Stripe plugin:** hosted checkout, verified webhooks, return verification,
   reconciliation, refunds, idempotency and late-payment conflict handling.
10. **Launch verification:** required four-Tuesday acceptance scenario, paid
    artwork scenario, Chamber handoff/cutover regression, complete edge cases,
    evidence and operational instructions.

Chunk numbering stays stable. After Chunk 6, four numbered
chunks remain (7–10), plus the added 6B work package. Chunk 6B precedes Chunk 7;
it does not depend on Stripe and does not define a new catalogue price or billing
policy. It has its own verified-deployment and explicit-retirement approval gate.

Security, audits, meaningful tests and recovery are part of each chunk. Test
records/payments precede live campaigns. Employee payroll stays inactive until
its prerequisites; owner draw is available when the financial chunk is built.
No customer billing, external service provisioning or live advertising occurs
as part of the foundation build.
