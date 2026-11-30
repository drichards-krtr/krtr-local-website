# Chunk 8 operating notes

## Campaign changes

Open **Changes & renewals**, choose an agreement, then choose its product line.
Customers with signing authority and scoped sales staff may request a change.
Requests reserve no replacement inventory and change no payment facts.

- A scoped manager approves or denies the request and records a specific reason.
  Policy exceptions require an explicit selection and supporting reason.
- A replacement needs customer acceptance of the exact dates and confirmation
  that retained artwork remains accurate. Availability is checked again when the
  amendment is accepted. A proposal may be declined without losing signed dates.
- The customer-safe printable amendment excludes private manager discussion.
  Staff may upload its actually signed PDF and record the signer/signature date.
  Printing alone does not accept an amendment or reserve replacement inventory.
- Approved credits reduce the amount due while the original invoice face and
  signed agreement remain recorded. A refund entitlement is separate from money
  actually returned. Record an executed check/bank-transfer refund with its actual
  date and reference. Card refunds belong to the Stripe adapter in Chunk 9.
- Resale recovery requires later, fully paid replacement inventory matching the
  released resource, date, slot and TEST/live workspace. Recovery is capped and
  cannot reuse the same recovered dollar twice.
- A make-good transfers paid value to agreed replacement dates; it does not
  dilute the value of unaffected placements. A documented KRTR failure can also
  receive an undelivered-portion refund through scoped manager review.
- Original allocation facts and seller attribution stay immutable. Pre-collection
  credits have separate allocation adjustments. Refunds after collection do not
  automatically claw back earned commission. Owner draw uses adjusted balances;
  employee payroll prerequisites remain unchanged.

## Chamber cancellation and renewals

Stopping Chamber service does not erase the signed annual obligation or move its
installment due dates. Standard eligible prelaunch cancellation credits apply.
A manager can explicitly release outstanding current/future obligations in the
selected district, including after service has stopped. Such a release retains
paid money and leaves earlier overdue monthly installments due. It cannot apply
the same line credit repeatedly or waive another district's portion.

A renewal request prompts a new proposal using current rates, tax and the current
salesperson. It requires its own agreement and cleared payment. It never extends
the existing campaign automatically or changes the original sale's commission.

## Reporting and reminders

**Campaign reporting** contains owner connection settings, recent retrieval
status and links to agreement reports. Staff explicitly link a synced public post
to the product that it contains; advertiser names/captions are not guessed.

Automatic retrieval defaults to 6am America/Chicago and a 90-day publication-date
lookback. The scheduler checks every five minutes and resumes bounded batches.
Publer controls when source analytics refresh; Sales records retrieval time and
retains observation history. Publication-date filters are not measurement periods.
Counts describe whole posts, not individual sponsor views or unique local people.
Reach is never summed across posts/platforms. A genuine zero remains different
from an unavailable count.

Staff can add a sourced manual observation, including a completed measurement
period, actual as-of time and correction reason. Automatic available totals have
priority by default; manual observations provide fallback. A staff member can
explicitly prefer manual values for a metric. Clients see their own results and
history without staff correction notes or other customers' manual observations.

Owner settings also configure renewal reminder leads (7 days for terms up to four
weeks, 30 for longer), reminder time (9am Central) and one or more unresolved-work
summary times (initially 2pm Central). Payment/input/approval reminders run two
business days before the deadline and on its date. Queued work reminders are
checked against current source state before email delivery. Published exceptions
have priority. Marking a notification read does not resolve the dashboard action.
TEST agreements are excluded from live notices, financial totals and fulfillment.

## Connections and deployment isolation

Sales Production uses Sensitive `PUBLER_API_KEY` with Workspaces, Accounts, Posts
and Analytics access. All application calls to Publer are read-only GET requests.
No publishing, account connection or paid-service provisioning was introduced.

`SALES_OPERATIONS_JOB_SECRET` is a separate Sensitive credential for fresh signed
connection checks. It is not the Publer key or any CMS/NRCS/database credential.
The ordinary scheduler keeps using the existing protected cron credential.

The Sales operations job runs every five minutes. Existing Chamber, broadcast and
asset-notice jobs remain. Each app's repository ignore command is preserved;
Sales-only changes do not require NRCS or main/CMS deployments. Chunk 8 includes
one actual NRCS source change: report the CMS publication timestamp so a cancelled
scheduled placement is classified as withdrawn instead of falsely delivered.
NRCS Chamber administration has not been retired.

Temporary source-release bundles and Supabase CLI cache files are excluded from
Git. A bundle accidentally included in the intermediate Chunk 8 commit caused an
unnecessary main-site build; the bundles are now removed. Main-site build checks
also explicitly exclude those bundles and NRCS-only migrations. NRCS checks its
own migration directory rather than all CMS migrations. The isolated Git fixture
in `tests/vercel-isolation.mjs` verifies app/migration changes in both directions.
These repository build-check updates take effect with the next Git commit/build.

## Acceptance checks in a TEST customer

1. Request a cancellation, review it as manager and confirm credits/remaining
   invoice balances. An approved refund must still say it awaits execution.
2. Propose a different date, review its printable amendment, then accept as the
   client (or record a real paper-signed PDF). Verify current readiness dates.
3. Request a renewal and link a newly prepared proposal. Confirm the old term did
   not extend. Dashboard work should disappear only after its source resolves.
4. Open Campaign reporting, link an appropriate post to a TEST campaign and review
   its source/as-of labels. Add a sourced training observation and test an explicit
   metric preference. These records do not change production campaigns.

Stripe is next (Chunk 9); first-live acceptance remains Chunk 10. No live campaign,
signature, payment, refund or publication was fabricated for these checks.
