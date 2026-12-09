# Quotes and customer document visibility

Requested December 9, 2026. Quotes now show the customer name, document title,
Draft / Sent / Accepted-signed / Withdrawn status, version, amount and saved date.
Search by customer, title or quote ID; filter by status and archive state. Staff
default to live, unarchived quotes; Test or combined workspace views are explicit.

Archive / Restore is available to staff who can work on the quote, including from
quote cards and quote detail pages for catalogue and custom-work proposals.
Archiving is a reversible filing action, not a lifecycle change. It does not
withdraw a sent quote or stop customer acceptance, cancel signed agreements,
change invoices/payments/commissions, affect inventory or delete historical versions.
Use the existing Withdraw action when a sent offer must no longer be accepted.
Archived quotes remain on customer records and in the Archived/All staff filters.
Clients retain access under the same document permissions regardless of staff filing.

Customer pages show quote/agreement counts near the top, counts by quote status,
archived count for staff, all visible quote cards and signed agreement links with
signature date and total. Agreement billing links open invoices, payments and
receipts. Agreements are labeled Signed because that is the immutable agreement
fact; filing does not invent an Active/Completed/Cancelled service status.
Existing client RLS continues to hide drafts and unpublished revisions. Latest
authorized quote versions are selected by version number, not timestamp. A client
whose newer revision is unpublished sees the prior shared version labeled
Previously sent, rather than the unpublished title or amount.

The Sales-only migration adds archived_at and archived_by to sales_quotes, a paired
identity constraint and customer lookup index. Authenticated archival uses a scoped
RPC, row lock and existing quote-work permissions. Repeated archive/restore is
idempotent; normal quote audit records preserve the change. No RLS policy is widened.
Customer summaries query through the user’s authenticated Supabase client and
existing policies. Quote/version requests page and bound ID filters to avoid
silently truncating larger histories.

Verification includes unauthorized client/production/other-district denial, disabled
user denial, idempotent archive/restore, sent quote acceptance while filed, and exact
preservation of signed agreement/invoice/version/publication facts. Summary tests
cover customer names, lifecycle labels and unpublished-revision confidentiality.
Hosted migration, release and final regression results are appended after deployment.

All 204 regression checks passed; TypeScript and the production build passed.
Hosted Sales migration 20261209154816_quote_archiving is applied and the local
filename matches hosted history. Owner-scoped read checks confirmed six existing
quotes (two Draft, two Accepted, two Withdrawn) and two signed agreements. None
was archived or modified for verification. Anonymous archive execution and direct
authenticated quote updates remain denied. Advisor review showed only the expected
new authenticated, internally authorized archival RPC; anonymous exposure is unchanged.

## Connected release

Application code was pushed in 11aca05171478e12a47ce98e5b09237b5aac75e7.
Its deployment exposed an existing shallow-history problem in Sales' ignore command:
the previous deployed commit was absent from Vercel's checkout. Follow-up commit
489df6bd1fef43891f296b74421a5c1b371ceb15 replaces the fragile diff command with a
dependency-free check that fetches a missing base when possible and requests a build
when history cannot be proven, instead of failing the deployment. Its isolated Git
test passes for unrelated NRCS commits, relevant Sales commits and missing history.

Sales deployment dpl_Feu4vDcVtVk7Cuiz3FHEmudZDQTb reached READY and is assigned
to sales.krtrlocal.tv. Main/CMS and NRCS builds for that commit were CANCELED by
their app-specific guards. Deployed quote/archive-filter/customer routes redirect
unsigned requests to login; no application error/fatal entries appeared in the
deployment's release-time runtime-log scan. Existing production records were not
archived or signed for testing. Signed-in visual acceptance remains a user check.
