# Chunk 6 — Website delivery

Implemented November 29, 2026. Sales controls eligible public advertising; CMS ad
management routes now lead to Sales. Historic CMS ads and media remain retained.
There were no active legacy ads at cutover. NRCS application and database were
not changed or redeployed. Chamber administration remains in its existing app
until the separate Chunk 6B handoff and approved retirement.

## Placements and materials

| Product | Public placement | Material |
| --- | --- | --- |
| P01 | Upper homepage, exclusive | 1800 × 200 source; up to 900 × 100 desktop |
| P02 | Story below media, rotating | Same banner dimensions |
| P03 | Lower homepage, rotating | Same banner dimensions |
| P06 | Calendar after heading, exclusive | Same banner dimensions |
| P07–P11 | Original-category article coverage recognition | Approved transparent 500 × 500 logo; 64 × 64 display |

Banners scale proportionally on mobile. Root and DLPC share DLPC inventory while
root uses DLPC content. VS and BC remain district-scoped. Rotating inventory is
limited to four by the booking foundation; serving cycles among currently
eligible lines under database locks. Historical counts never create catch-up
priority. Retries and foreground eligibility rechecks retain their selection ID.

A campaign must be live (not TEST), signed, cleared, booked for the current Central
date, and ready with current approved materials or an authorized scoped exception.
The website does not wait for broadcast NRCS acknowledgement. Other readiness
blocks remain in force. Intake/version changes invalidate old display tokens.

Article order is title/tease/date, coverage credit, media, P02 banner, body. The
CMS ledger freezes original publication/category. Sales eligibility history picks
the approved sponsor as of that publication, including when first viewed after
the purchased term. Archived credit persists; later category changes, renewals
and withdrawal do not replace it. No retroactive sponsor is invented for
pre-migration publications or missing/ambiguous classification.

Category mapping: elections P07; school-sports/sports P08; government and existing
town-government slugs P09; school-activities/school districts P10; events P11.
The primary category wins. Legacy tags are used only when they map unambiguously
to one product. See `lib/sales-website-bridge.ts` for the explicit map.

## Configuration and security

Production has a matching Sensitive `SALES_WEBSITE_BRIDGE_SECRET` on Sales and the
main website. It is server-only, at least 32 characters, and signs the exact body
with a timestamp/freshness window. Do not expose it in browser variables. Sales
origin defaults to https://sales.krtrlocal.tv; optional override
`SALES_WEBSITE_API_ORIGIN` must be HTTPS outside loopback development.

Sales alone holds its privileged database credential. Website requests pass
through the main site's same-origin endpoint; public responses contain only a
signed expiring token and approved display fields. Image delivery reads retained
private Cloudinary bytes, checks their hash and preserves transparency as WebP.
No private asset, invoice, customer-login or financial details are returned.

Sales migrations: `20261129160717_website_delivery.sql`,
`20261129163609_website_report_periods.sql`,
`20261129163815_website_future_reports.sql`. CMS migration:
`20261129161013_website_sales_credits.sql`. All are applied and migration metadata
aligned. New tables have RLS; service-only serving functions reject clients.

## Operating instructions

Open Sales → Website advertising (`/website`). Choose a live agreement and report
dates. Assign material and resolve per-date blocks through Assignments & readiness.
TEST agreements are intentionally absent and cannot become public placements.
Use isolated fixtures for public-delivery tests; never remove a customer's TEST
designation or fabricate a live paid agreement to see a banner.

Reports show source, period, as-of time, tracking start, approved asset and
selection/impression/click counts. Selections are server choices, not views. A
browser reports an impression after image load and 50% visibility for one second
in a foreground tab. Clicks are validated redirects; repeated events per
selection are deduplicated. These are not unique reach or bot-filtered analytics.
Earlier untracked and future periods are unavailable/partial rather than implied
measured zeros. Archive-logo views count on their viewing date.

Managers can stop a line's website display with a reason and confirmation. This
stops new server delivery; open foreground pages recheck within a minute. It
does not cancel a contract, refund money, remove archived credit or restore a
stopped line. Financial cancellation/refund/restore workflows remain Chunk 8.
Sales outage means no new ad display; old CMS ads are never a fallback.

Deployment filters remain unchanged: Sales-only source changes do not redeploy
root/NRCS; root-only changes do not redeploy Sales/NRCS. This chunk intentionally
deploys both affected projects. NRCS still watches shared CMS migrations, which
is necessary when its shared database contract changes. No Git push was made.

Next: Chunk 6B Chamber handoff, then 7 broadcast fulfillment, 8 operations,
9 Stripe adapter and 10 launch verification.
