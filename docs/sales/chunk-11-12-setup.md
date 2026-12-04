# Chunks 11 and 12 — operating guide

Implemented December 4, 2026 following Dan’s instruction to proceed with both.
Chunk 10 remains on hold for a genuine client use case. No real payment, client
booking, social publication or NRCS cutover was initiated for these checks.

## Client emails

Account → Email preferences controls quote, agreement, invoice and receipt emails
per client user and organization. Defaults are enabled; disabling them does not
hide documents or change obligations. Account → Contact your salesperson sends
to the current assigned salesperson, with the verified client address as Reply-To.
The form allows ten messages per account per hour and shows recent delivery states.
TEST organization messages are retained for training without sending.

Administration → Client email setup shows sender readiness and recent deliveries.
Selling staff at any permission level, including owner/managers, automatically
receive sender records when their role, verified email or profile changes. The
address must be active, verified and at krtrlocal.tv. Missing setup visibly blocks
delivery; it never silently substitutes a generic sender.

The existing verified Resend domain and shared sensitive RESEND_API_KEY are reused.
No per-person API key or Vercel variable is needed. Resend does not create inboxes:
staff mailboxes must already exist to receive replies. Unattempted messages use
the current assignment; identity changes after an attempt stop for owner review.

Only future shared quotes, signed agreements (including recorded paper signatures),
new invoices and recorded receipts queue notices. Historical documents are not
backfilled. TEST documents never send. Links require sign-in and current access;
printable documents remain in the portal. No attachments or inbound email processor
were introduced.

Production variables: existing RESEND_API_KEY, SALES_EMAIL_FROM, Sales/Supabase URL
and server credentials, cron secret, plus SALES_RESEND_WEBHOOK_SECRET. The dedicated
webhook is https://sales.krtrlocal.tv/api/integrations/resend, subscribed to sent,
delivered, delivery_delayed, bounced, complained, failed and suppressed. Its new
signing secret was saved directly to Vercel as Sensitive, outside source/chat.

The five-minute email job freezes the exact payload and sender/recipient before
its first attempt. Retries reuse the same idempotency key, use bounded backoff and
stop after 23 hours, within Resend’s 24-hour idempotency window. Permanent rejection
requires review; bounce/complaint/suppression hashes block further mail. Signed
webhooks handle delivery status even when arriving before the send response.
Sent means accepted by Resend, not read by a person. Private operational outbox
content is retained for review. Do not blindly reset review-state messages; first
inspect provider acceptance to avoid duplicates.

## Campaigns & Tracking

Campaigns → Campaigns & tracking is for the owner and explicitly authorized internal
staff. The owner grants read/manage rights separately for Internal or each existing
client. A salesperson role alone does not grant this module. Client logins have no
access. Authorized customer pages link to consolidated client campaign performance.
No duplicate client system, catalogue products or billing integration were created.

Campaigns support ownership, existing client association, types, notes, dates,
draft/active/archived status and multiple links. Dates do not expire links. Activated
campaign/link slugs and ownership cannot change or be reused. Destinations and UTMs
remain editable. Archiving preserves enabled links; disabling requires confirmation
because printed materials may be affected. Foreign keys prevent deleting a client
out from under its public URLs.

The separate Cloudflare Worker krtr-sales-tracking serves https://go.krtrlocal.tv.
Cloudflare created the custom-domain DNS record and TLS certificate; do not add a
competing CNAME. The existing unrelated Worker, main/CMS and NRCS were preserved.
Sales deployments do not deploy this Worker; app-specific build guards remain.

Source: apps/sales-tracking/worker.mjs. Upload deployment.json metadata and worker.mjs
as an ES-module multipart Workers script upload. Remove template-only name and
required_secrets fields from upload metadata. Compatibility date: 2026-12-04.
PUBLIC_HOST and SUPABASE_URL are plain bindings. SUPABASE_ANON_KEY and
TRACKING_ACCESS_TOKEN are Worker secrets. The dedicated random 64-hex token has
only its SHA-256 hash in tracking_keys. The Worker has no service-role key; two
token-protected database functions resolve minimal destinations and record events.
An anonymous/public key alone cannot use these functions successfully.

For rotation, add a new active token hash, deploy its matching Worker secret, verify
a redirect, then deactivate the old hash. Keep credentials outside Git/logs. Restore
the Worker secret and matching database hash together during recovery.

Redirects use HTTP 302 with browser/CDN no-store. Incoming destination query parameters
are ignored. Only configured public HTTP/HTTPS targets without credentials or
tracking-domain loops are allowed. HEAD does not count. GET analytics uses waitUntil
and retries the same event UUID. Analytics failure does not stop a valid redirect.
Database lookup outages return a branded 503; unknown/disabled links return a branded
404. Redirects do not depend on Sales Portal availability.

Analytics stores UTC time, Central calendar day, sanitized referrer origin, coarse
device/browser/OS, country and suspected-bot flag. No IP, raw User-Agent, precise
location, fingerprint, headers or referrer query/path is stored. Worker invocation
logs are disabled, query strings redacted and persisted request traces disabled.
Application logs contain category codes only. Infrastructure providers still handle
requests under their own policies. Requests are not unique people, confirmed QR
scans, followers or conversions. Unknown bots can remain in estimated-human counts.

Database aggregates power campaign/link/client/global dashboards and filters.
Raw history is retained 90 days; daily aggregates indefinitely. The daily retention
job deletes up to 50,000 expired events per run; monitor backlog at high traffic.
CSV applies current access and filters, neutralizes spreadsheet formulas and uses
a fixed history watermark. Raw exports cap at 50,000 rows with an explicit notice;
narrow the range for complete exports. Older periods remain in aggregate exports.

QR generation uses the local qrcode library: PNG defaults to 1200×1200, SVG stays
vector, with selectable size/error correction and optional transparency. Preserve
the four-module quiet zone and light contrasting background. Physically test final
printed materials. Codes encode permanent go URLs, so destination edits need no
reprint.

## Initial flyer campaign

KRTR Local Community Flyers: slug flyer, Internal, Community Flyers. Unique slugs
and ON CONFLICT DO NOTHING make seeding idempotent without overwriting later edits.

| Permanent URL | Destination |
| --- | --- |
| https://go.krtrlocal.tv/flyer/web | https://krtrlocal.tv/ |
| https://go.krtrlocal.tv/flyer/fb | https://www.facebook.com/KRTRLocal |
| https://go.krtrlocal.tv/flyer/ig | https://www.instagram.com/krtr_local/ |
| https://go.krtrlocal.tv/flyer/tt | https://www.tiktok.com/@krtr.local |

Website UTMs: source community_flyer, medium qr, campaign audience_growth, content
website. Nonempty configured UTMs replace same-name destination keys; unrelated
query parameters/fragments remain. Attribution depends on the destination’s existing
analytics configuration. No external social conversion measurement is claimed.

All destinations returned HTTP 200 before activation. Facebook/Instagram titles
matched KRTR. TikTok returned a generic shell; the connected Publer workspace also
confirmed a KRTR TikTok account. The requested handle was preserved. All four public
URLs returned expected uncached 302s and recorded one automated check apiece, zero
estimated humans. Unknown link returned 404. No visitor or financial facts were
fabricated.

## Operations and recovery

No new paid subscription or upgrade was introduced. Cloudflare Workers Free currently
allows 100,000 requests/day and 10 ms CPU per invocation; network wait is separate.
Existing Supabase/Vercel/Resend quotas still apply. Monitor errors/requests, database
storage and retention backlog, email quota/bounces and scheduled jobs. Do not
automatically upgrade services when limits approach.

Keep Worker code and migrations in Git. Existing Supabase backups and an approved
offsite database backup must cover public campaign/link records, private aggregates,
raw history, audit records and key hashes. Git does not back up live data. Restore
the database before checking known printed URLs, then restore the Worker and domain.
Preserve IDs, slugs and ownership. Development uses a separate project/domain/token,
never production DNS or secrets. TEST client campaigns cannot activate public links.

## Verification

All 198 regression checks passed, including QR decoding for all
16 URL/error-correction combinations. Production build and TypeScript checks passed.
Coverage includes scopes, client isolation, permanent URLs, archive/disable behavior,
destination edits, UTMs, dates, CSV safety, event deduplication, bot distinction,
analytics failure, retention, email preferences, exact payload retries, TEST isolation
and signed webhook verification. Private deny-all RLS and intentionally callable
SECURITY DEFINER advisor notices were reviewed: the new anonymous functions require
the dedicated Worker token. Existing leaked-password protection warning is unchanged.

Physical print/phone scanning and
actual future client mail receipt remain acceptance activities. No ad-hoc real-client
email was sent for testing.

## Connected release evidence — December 4, 2026

- Code commit 877710000c8ceeee5045ed1aa51024cead160da6 was pushed to main.
- Sales production deployment dpl_CzMo4EUNo1x8PNxgA5VaD64zE6k1 reached READY
  and is assigned to sales.krtrlocal.tv. Main/CMS and NRCS builds were CANCELED
  by their existing ignore guards for that exact commit.
- Sales-only migrations 20261204174119_client_email_workflows and
  20261204174125_campaigns_tracking were applied successfully; local filenames
  match hosted migration versions.
- Cloudflare Worker upload de90423ab31e482a88ac56a5e27eb0ef serves the custom
  domain. Read-back confirmed secret bindings, query redaction, disabled invocation
  logs and non-persisted request traces.
- All four live flyer URLs returned correct uncached 302s. An invalid link returned
  404. HEAD returned 302 without increasing event counts; an arbitrary incoming
  destination query did not alter the configured redirect.
- Owner-scoped live database reports show one campaign, four requests, zero estimated
  humans and four history rows. These are labeled automated verification requests.
- Protected tracking, QR/export, preferences, contact and owner setup routes redirect
  unsigned visitors to login. Both new job endpoints reject unauthorized calls (401).
- The deployed Resend endpoint accepted a correctly signed ignored verification
  event (200) and rejected a bad signature (400), without sending mail or adding
  a fabricated delivery record. The new signing secret is configured in Production.
- Automatic email processing is enabled; owner sender is ready. Initial outbox
  count is zero, confirming no historical documents were backfilled.
- Eight initial flyer artifacts were generated at
  C:/Users/Dan/Downloads/KRTR-Flyer-QR (web/fb/ig/tt, PNG and SVG). Portal downloads
  provide the same permanent URLs and can be regenerated at any time.
- Authenticated visual browser verification was unavailable because the current
  Windows browser does not support the computer-use URL policy. No authentication
  was bypassed. Automated application/database tests and deployed route/service
  checks passed; do not interpret them as completed client UI acceptance.

No new manual DNS, Vercel or Resend setup is required from Dan for this release.
