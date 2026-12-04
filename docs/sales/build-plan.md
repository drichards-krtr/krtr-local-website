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
- Added November 30, 2026: reserve Chunk 11 for the deferred client-email
  features below. Dan reports that the Resend connector is integrated. This is
  documentation only; implementation, provider changes and deployment are not
  authorized by this scope note. Launch verification is Chunk 10; deferred email features are not a launch
  prerequisite. Chunk 9.5 must precede both Chunk 10 and Chunk 11.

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
   Dan completed testing and approved Chunk 8. First live campaign acceptance
   remains part of Chunk 10 launch verification.
9. **Stripe plugin:** hosted checkout, verified webhooks, return verification,
   reconciliation, refunds, idempotency and late-payment conflict handling.
   Complete: Dan reported testing finished and enabled live checkout on December
   3, 2026. Saved-key connection verification and live webhook configuration are
   confirmed. First actual live campaign/payment acceptance remains in Chunk 10.

**9.5. KRTR Local Market Products — custom-work workflow:** client
website building and social media management, without placing ads on or changing
KRTR Local's website/social channels. Initial requirements were agreed December 1,
2026. Dan subsequently authorized implementation and commit/push. Implemented;
Dan reported custom-work testing complete December 4, 2026. Chunk 9.5 is complete.

**9.6. Nav Cleanup — implemented and deployed December 1, 2026:** replaced
the crowded link bar with intuitive dropdown groups.
Staff navigation groups Sales, Campaigns/Production, Billing and Administration;
Home and Sign out remain easy to find. Customer navigation keeps its existing
product filtering and groups campaign links. Preserve role/scope access, keyboard
navigation, small-screen usability and access to every permitted destination.

10. **Launch verification:** required four-Tuesday acceptance scenario, paid
    artwork scenario, Chamber handoff/cutover regression, complete edge cases,
    evidence and operational instructions. Not yet started as a dedicated chunk;
    ready to begin: Dan completed Chunk 9.5 testing December 4, 2026.
11. **Additional features — deferred:** salesperson-specific client emails,
    automatic document notifications with client preferences, and an in-portal
    contact form. Detailed requirements are recorded below. Start this work only
    when Dan explicitly resumes Chunk 11 at a later date, after Chunk 9.5.
12. **Campaigns & Tracking — deferred / not started:** internal marketing campaigns,
    permanent tracking links at `go.krtrlocal.tv`, downloadable QR codes,
    privacy-conscious request analytics, internal client association, dashboards
    and exports. See sub-chunks below and the [complete supplied request](./chunk-12-feature-request.md).
    Dan explicitly directed that implementation must not start now.


Updated sequence: Chunks 8, 9 and 9.5 are complete. Next is Chunk 10 launch
verification; Chunk 11 remains deferred email
features. Chunk 12 is separately deferred and is not a prerequisite for live Stripe
or the existing Sales launch.
Chunk 9.6 navigation cleanup is independent of custom-work acceptance.
Dan restored this separation on November 30, 2026. Chunk 6B precedes Chunk 7;
it does not depend on Stripe and does not define a new catalogue price or billing
policy. It has its own verified-deployment and explicit-retirement approval gate.

## Chunk 9.5 custom work — complete

Dan authorized the build after initially deferring it. The itemized proposal,
signing, invoice, payment/receipt and commission integration are implemented.

- Provide an invoice-style itemized editor for custom client services. Each row
  has an item description, rate, quantity and calculated total, with a document
  subtotal, configured tax treatment and overall total. Support multiple rows.
  Pricing is entered per proposal while initial client pricing is being learned.
- Staff prepare the itemized proposal; an authorized client reviews and approves
  it before Sales creates the invoice. Do not create a payable invoice merely
  because staff saved a draft. Freeze the exact accepted description, rates,
  quantities and totals; subsequent changes require an explicit revision.
- Use the same commission treatment as other sales. Preserve original seller
  attribution and existing clearance, tax exclusion, refund and TEST-isolation
  rules; this is not asset work that silently bypasses sales commission.
- Apply existing customer/staff scope, signing permissions, physical-agreement
  evidence and Additional Terms manager approval where relevant. Keep invoices,
  payments and receipts easy to find through the existing Billing workflow.
- Custom client website/social work must not reserve KRTR ad inventory, change
  KRTR website displays, enter NRCS rundown fulfillment or publish to KRTR social
  accounts. Client-service delivery details are separate from advertising slots.
- When prices are standardized, add established products to the catalogue and
  select them during normal quote building. Preserve earlier accepted custom
  prices and documents rather than recalculating them against the new catalogue.
- Initial implementation is one invoice per accepted custom proposal, due at the
  explicitly entered date (5pm Central), with no automatic recurring debit.
  Quantities support three decimals; USD rates use cents, and each row rounds to
  cents before subtotal and configured tax. Signed versions remain immutable.
- Custom-service tax is separately configured by a scoped manager, per district
  and TEST/live workspace; it is never inferred from advertising tax. A proposal
  cannot be saved until its custom-work tax treatment is configured.
- Manager-approved service/tax credits use existing credit and remedy records.
  Refund execution is separate (Stripe or a recorded actual manual refund).
  Pre-payment credits adjust unearned commission; earned commission is retained.
- Chunk 11 automatic document emails remain deferred; defining custom work does
  not authorize those email features early.

### Chunk 9.5 setup and acceptance

1. Open Sales → Custom-work proposals. A scoped manager configures custom-work
   tax treatment for the district. Configure TEST and live separately; no tax
   treatment or standardized service rates were invented during implementation.
2. Choose an authorized customer, title and district; enter item descriptions,
   USD rates, quantities, payment due date and optional Additional Terms. Save
   the draft, review totals, obtain any Additional Terms approval, then share.
3. The client's authorized signer accepts the current exact version; alternatively,
   staff record an actual paper-signed PDF using the existing private workflow.
   Acceptance creates one invoice; retries cannot duplicate it.
4. Open the invoice via Billing. Existing check/Stripe payment handling, receipts
   and clearance rules apply. A paid custom invoice earns the standard 30 percent
   service-sales allocation, excluding tax, to the original seller. Test records
   never create payable allocations or KRTR fulfillment.
5. Clients find accepted work under Client services. Staff use the agreement's
   manager credit/refund controls if a negotiated adjustment is needed.

Validation: 191 Sales checks and production build passed, including exact totals,
quantity rounding, tax/version freeze, signing permission, no invoice on draft,
Additional Terms approval, no ad inventory/broadcast placement, Stripe checkout
eligibility, credits/refunds, immutable commission and TEST isolation. Existing
advertising, Chamber, operations and Stripe checks remain passing. Connected
customer acceptance was subsequently completed by Dan on December 4, 2026. No
real customer charge or custom quote was fabricated by the agent for verification.
Chunk 10 is ready to begin; Chunks 11 and 12 remain deferred.

## Chunk 11 additional features — saved for later

Status: requested November 30, 2026; **on hold / deferred; not started**. Document these requirements
now without changing email behavior, provisioning senders, modifying Vercel
environment variables, sending emails or deploying application changes.

### Salesperson sender identity and setup

- Adding a salesperson at any staff permission level must automatically trigger
  the necessary Resend setup and Sales Vercel email configuration. This includes
  salespeople who also have manager or owner permissions; sending identity must
  not depend on a single salesperson role.
- Client-facing portal emails must use that client's assigned salesperson as
  both the visible sender and reply destination, rather than the generic
  `sales@krtrlocal.tv` identity. For example, Max Muscle Company's assigned
  salesperson Jake McOwen sends as Jake McOwen <jmcowen@krtrlocal.tv>, with
  replies directed to jmcowen@krtrlocal.tv. The example is illustrative; it does
  not authorize creating that user or mailbox now.
- At implementation, confirm verified-domain/sender requirements, mailbox reply
  delivery, existing staff addresses and assignment transfers. Automatically
  manage required Resend/Vercel setup; determine which settings belong in shared
  server-side environment configuration versus per-salesperson records. Do not
  assume the Codex Resend connector supplies unattended application credentials
  or that a verified sender automatically creates an email inbox.
- Expose setup failures for administrator resolution. Do not silently present a
  generic sender as the salesperson or alter staff permissions to enable email.

### Automatic client document emails and preferences

- Email clients when a quote is shared and ready for review, an agreement is
  actually signed (digital or recorded physical signature), a new invoice is
  created, or a new payment/refund receipt is recorded.
- Apply this across customers and products, including Chamber monthly/annual
  invoicing and separately approved asset-work invoices. Use the actual approved
  document/version and confirmed financial event; a draft, failed payment or
  duplicate webhook must not produce a misleading document notification.
- Clients can disable these automatic document emails within their portal.
  Decide the preference scope and defaults when implementing; disabling delivery
  must not hide documents in the portal or change signed obligations. Keep
  account/security email requirements distinct from these document preferences.
- Use private authenticated document links; decide whether printable attachments
  are also needed during implementation. Preserve retry/deduplication and delivery
  status so repeated jobs do not send duplicate notices. Keep TEST/training
  delivery isolated from production recipients and business records.

### Contact the salesperson inside the portal

- Provide a simple authenticated form so a client can email their assigned
  salesperson without opening an external email application, using Resend.
- Resolve the recipient from the client's authorized account and salesperson
  assignment, with the client's verified address as the reply destination. The
  form must not accept arbitrary recipients or impersonated sender addresses.
- Show a clear send result and keep failed sends actionable. Decide placement,
  message history and any attachment needs when this chunk resumes; an automated
  inbound email processor is not included in this request.

## Chunk 10 launch verification — retained scope

Before live launch, retain the required four-Tuesday acceptance scenario, paid
artwork scenario, Chamber handoff/cutover regression, complete edge cases,
evidence and operational instructions. Its Chunk 9.5 prerequisite was satisfied
December 4, 2026; Chunk 10 is ready to begin but is not yet executed.
Chunk 11 email enhancements are deferred
and do not replace this gate. Live Stripe enablement and real campaign acceptance
remain distinct from the completed sandbox checkout test.

Security, audits, meaningful tests and recovery are part of each chunk. Test
records/payments precede live campaigns. Employee payroll stays inactive until
its prerequisites; owner draw is available when the financial chunk is built.
No customer billing, external service provisioning or live advertising occurs
as part of the foundation build.


## Chunk 12 Campaigns & Tracking — deferred, not started

Added December 3, 2026. Authority: the [complete supplied feature request](./chunk-12-feature-request.md),
including its acceptance and handoff requirements. The attachment's implementation
instructions apply only when Dan explicitly resumes this chunk. This update
creates planning documents only: no campaigns, tracking links, DNS records,
Workers, database changes, QR artifacts, accounts or paid services are created.

The initial audience is authorized KRTR internal personnel. Existing Sales client
logins continue to function, but clients receive no access to this new module.
This is a distinct marketing tracking module; preserve existing advertising
campaign readiness, fulfillment and reporting workflows. Do not modify NRCS.

### 12A — Discovery, ownership and permission foundation

Inspect existing Sales authentication, role/scope conventions, client records,
schema and UI before designing changes. Reuse client identities; a campaign is
Internal (no client required) or Client (existing client required), with many
campaigns per client and many links per campaign. Links/events inherit ownership
through their parent campaign, not browser-supplied client IDs. Plan scoped
internal permissions, RLS, server checks, constraints, indexes, audit history,
TEST/development separation and future client access without enabling it.

Review current Cloudflare/Supabase/Vercel capabilities, anticipated request volume,
quotas, retention and cost thresholds. The requirement is no additional paid
subscriptions/upgrades at anticipated usage; verify feasibility rather than
assuming unlimited free usage. Do not automatically upgrade infrastructure.

### 12B — Internal campaign and tracking-link management

Add Campaigns & Tracking within the existing grouped Sales navigation and internal
client detail pages where practical. Implement the supplied campaign fields,
types, draft/active/archived states, ownership filters, notes, creator/timestamps,
and multiple links per campaign with names, destination types and placements.

Public links use `https://go.krtrlocal.tv/{campaign-slug}/{link-slug}`. Destinations
remain editable while activated public identifiers stay permanent. Prevent
renaming, deleting or reusing activated URLs; audit changes. Archiving campaigns
or clients must not silently break links, and campaign dates are informational
unless an explicit future policy says otherwise. Disabling an activated link
requires confirmation explaining its impact on distributed printed materials.

### 12C — Independent public redirects and UTM attribution

Build the lightweight Cloudflare Worker at `go.krtrlocal.tv`: HTTPS, HTTP 302,
no browser/CDN caching of redirect responses, validated stored HTTP/HTTPS targets,
no arbitrary public destination parameters and no tracking-domain redirect loops.
Invalid/disabled links receive a branded error page with a KRTRLocal.tv link.
Resolve destinations independently of Sales Portal availability wherever practical;
use Worker secrets and narrow database access/functions, not browser credentials
or unrestricted privileged access.

Support all five supplied UTM fields. Define collision/override behavior explicitly
while preserving unrelated query parameters and fragments. Website attribution
can use the destination site's Google Analytics; external social redirects do
not require GA and must not claim follows or conversions.

### 12D — Privacy-conscious analytics and operational resilience

Record unique event IDs, campaign/link IDs, UTC timestamps, sanitized referrers,
reasonable device/browser categories and suspected automated-traffic indicators.
Optional coarse country/region/OS categories must remain privacy-conscious.
Never persist raw IPs, precise location, PII, fingerprints, unnecessary raw headers
or sensitive referrer query parameters. Exclude HEAD and clearly non-visitor
requests from primary metrics; distinguish total from estimated human requests.
A request is not a unique visitor, confirmed QR scan, follower or conversion.

Use asynchronous recording (`waitUntil` where appropriate); analytics failure
must not block a valid redirect. Define database-outage behavior, privacy-safe
logs, retention/deletion, backup/recovery and quota monitoring. Preserve printed
URLs through application deployments and client archival/deletion. Display UTC
records in America/Chicago, including correct date-range boundaries.

### 12E — Local QR generation and downloads

Use an open-source library, with no external/paid QR API. Encode permanent tracking
URLs, not editable final destinations. Provide previews, URL copying, PNG and true
vector SVG downloads, adjustable resolution, black-on-white defaults, optional
transparency, proper quiet zones and configurable error correction. Default PNG
is at least 1200 × 1200. Give contrast/quiet-zone guidance for transparent exports.

### 12F — Internal dashboards and secure CSV exports

Build global, campaign and client aggregate views for requests, estimated humans,
active campaigns/links, activity over time, top campaigns/links, destination types,
placements and internal/client ownership. Include the supplied date presets,
custom ranges, client/type/status filters and human/all-request selection.
Aggregate in the database rather than downloading raw event history to browsers.

Export link/campaign histories and campaign/client/global summaries, respecting
all authorization, date and ownership filters. Include relevant non-sensitive
fields and neutralize spreadsheet formulas in configurable text. Client-specific
views/exports must never include another client's records. No public raw analytics
or public administrative endpoints.

### 12G — Internal flyer pilot, verification and handoff

After implementation, create KRTR Local Community Flyers (`flyer`) idempotently:
Internal ownership, no client, Community Flyers type, with the supplied description.
Verify the destinations before activation; retain these exact requested mappings:

| Tracking path | Destination |
| --- | --- |
| `/flyer/web` | `https://krtrlocal.tv/` |
| `/flyer/fb` | `https://www.facebook.com/KRTRLocal` |
| `/flyer/ig` | `https://www.instagram.com/krtr_local/` |
| `/flyer/tt` | `https://www.tiktok.com/@krtr.local` |

The website link uses `utm_source=community_flyer`, `utm_medium=qr`,
`utm_campaign=audience_growth`, `utm_content=website`. Generate PNG/SVG QR exports
for all four links and test real scanning/redirects end to end.

Verify permissions/cross-client isolation, database-side aggregation, filters,
CSV safety, UTMs, disabled/invalid targets, bot/HEAD handling, analytics-failure
resilience, destination edits and campaign/client archival without breaking
printed links. Retain development/production separation. Provide schema/source
changes, environment/secrets requirements, Worker/DNS/custom-domain instructions,
backup/retention guidance, quota/cost thresholds, actual test/deployment evidence,
limitations and any remaining user actions. Never claim unperformed deployment
or end-to-end tests.

### Explicit exclusions and future readiness

No commercial products, catalogue entries, packages, rates, invoices, Stripe or
subscription changes, entitlements, usage billing, client self-service/access,
automated client reports, expense/CPA/conversion tracking, branded QR customization
or extra/custom domains in this phase. Preserve the attachment's future-expansion
list as architecture considerations only. KRTR tests the internal module before
choosing a commercial offer. Required paid services, destructive database changes
or material architectural departures require Dan's decision when this chunk is
resumed; none are authorized now.
