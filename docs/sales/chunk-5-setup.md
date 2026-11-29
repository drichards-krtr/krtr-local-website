# Chunk 5: assets, approvals and readiness

## Infrastructure and scope

Dedicated Sales Supabase project `vhmvhfhzklqrtaowiqkh` only. Migration
`20261119041701_assets_approvals_readiness.sql` was applied November 28, 2026;
the hosted migration-history version was aligned to the CLI-created local filename.
No CMS or NRCS schema, dependencies or deployment filters were changed.
Website publishing and broadcast fulfillment remain Chunks 6 and 7.
Chamber handoff remains planned Chunk 6B.

Dan installed Sales Production `CLOUDINARY_URL`, `RESEND_API_KEY` (Sensitive)
and `SALES_EMAIL_FROM`. Presence/types were checked without retrieving secrets.
The app keeps both integrations server-side. Cloudinary images are authenticated,
in `krtr-sales/<organization>/<asset>/<upload>`, outside existing NRCS managed media.
Uploads go directly to Cloudinary; Sales verifies provider identity, actual bytes,
dimensions, static PNG/JPEG/WebP format, 8 MB limit and real transparency for logos.
Private preview requests enforce current Sales access and retained SHA-256 identity.

## Workflow

1. Staff opens Assets & approvals, selects the customer/district and quoted asset
   identity (or creates a distinct replacement). Each KRTR graphic is $15; supplied
   finished artwork is free. Reusing an identity/version creates no new charge.
2. Submit advertiser logo, goal, offer, approver and production details. Intake is
   versioned and changing it blocks old finished material's applicability.
3. Assign a scoped production agent; upload finished material and exact associated
   spoken/post/link/recognition copy. Source sizes: banner 1800×200, display
   1080×1160, social 1080×1080, logo 500×500 with actual transparency.
4. A customer with explicit asset-approval permission approves that exact version,
   requests revision with a comment, or revokes approval. Staff cannot approve on
   the customer's behalf. Standing permission requires explicit date bounds.
5. Each asset gets its own included first revision. Additional rounds cost $5 and
   require customer signing authority before work. KRTR corrections are free and
   preserve the allowance. A new replacement has its own $15 creation order.
   Separate work invoices preserve the signed advertising price and commission.
6. Staff assigns exact versions to purchased lines, with a default or individual
   date override. Campaign readiness shows payment, inventory, input timeliness,
   current material, approval, deadline, copy and broadcast handoff blocks.
   A new asset version never silently updates an existing binding.

Earlier approval for advance recording requires manager proposal and explicit
customer acceptance. Payment/price/delivery are unchanged. Specific manager
exceptions require a reason, explicit confirmation, scope and expiry; history
retains missing facts. Inventory, missing material, stale material and missing
copy cannot be bypassed through these controls. Last-minute signing remains
strictly blocked pending a verified pre-sign payment/material/capacity workflow.

## Notices and retry

Review/work/deadline milestones create dashboard tasks and an idempotent private
email outbox. Actions attempt a batch immediately. Sales has a protected daily
Vercel retry at 13:00 UTC (07:00 CST / 08:00 CDT), five notices per batch. A fresh
Production Sensitive `CRON_SECRET` authenticates only that endpoint; its value was
not written into source or documentation. Failed sends wait at least five minutes
and stop claiming after eight attempts. Daily retry is a safety net, not a claim
of five-minute delivery or complete operations monitoring. Higher-volume retry,
failure escalation and operational reminders remain Chunk 8. Existing separate
hold-expiry scheduling still requires its own operational setup.

## Verification and acceptance

- 103 local tests passed; typecheck and production build passed.
- Hosted `tests/hosted-assets-rollback.sql` verified ready website material,
  changed-intake blocking, customer-only approval, outsider isolation and
  service-only media/notice functions. All fixtures and payment events rolled back.
- Anonymous REST reads were denied for new asset/approval/binding tables.
- Security advisors reported no exposed Sales table without RLS. Intentional
  guarded definer RPC warnings remain, plus the pre-existing Auth leaked-password
  setting warning. Private outbox has RLS and no client policies by design.
  Performance advisors still flag existing and new foreign-key/index/initplan
  opportunities; these are not a claim of production load testing.
- No real customer email, provider charge or actual Cloudinary upload was used in
  automated verification. Production setting presence does not prove provider
  credential validity, sender verification or delivery. Complete an authenticated
  upload → preview → customer review → received-email walkthrough before live use.
- A production deployment uses a source snapshot with a one-build-only ignore
  override. Repository deployment path filters remain unchanged; no Git push was
  performed. Do not replace this with unrelated-app redeploys.

## Production deployment record — November 28, 2026

Deployment `dpl_FWMrZ4cUgrMaKxvj1iHiD7bePnnt` is READY at
https://sales.krtrlocal.tv. Source snapshot: 83 app/config/package files from
local checkout based on `a8fb29a`, including uncommitted Chunk 5 follow-ups.
Build duration approximately 24 seconds, Next.js 16.4.6 / Node 24. No Git push.

Live checks: login 200; `/assets`, `/assets/new` and `/campaigns` redirect signed-out
users to login (307); media preview and notice job reject unauthenticated requests
(401). The authenticated empty-outbox notice job returned 200 with
`state: processed, sent: 0`, verifying its configured Resend/service-key gate and
hosted claim function without sending messages. The daily cron configuration was
accepted during deployment; an actual scheduled run has not yet been observed.
A post-deployment error/fatal runtime log scan returned no matching records.
This is a limited smoke check, not an authenticated end-to-end acceptance claim.

No action is currently needed to add Resend settings. Next acceptance step:
sign in at Sales, create/select a test customer asset and upload correctly sized
artwork; confirm preview, customer review permissions and delivery of the resulting
review email. Use an explicitly designated test recipient. Do not use a real
customer campaign or charge for this walkthrough.


Test-customer isolation is now available for the remaining authenticated acceptance
walkthrough. Follow [Test workspace instructions](./test-customer-workspace.md)
and explicitly select the TEST designation at customer creation. Its newer
Sales-only deployment supersedes the earlier deployment recorded above.
