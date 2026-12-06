# Outreach Templates

Requested and implemented December 6, 2026. This is an addition to the Sales portal;
Chunk 10 remains on hold. No prospect or client email is sent during deployment.

## Staff workflow

Open **Sales → Outreach Templates**. Templates are shared across districts. Filter
by category or search, choose **Use template**, then select an existing prospect or
customer opportunity. Each message belongs to that opportunity’s contact log. If a
customer has no opportunity, create one on its existing customer file first.

The composer includes a search box for existing prospects/customers by business,
contact name or address. Selecting a result immediately displays business name,
contact name, the selected opportunity’s customer goal, and saved address. A single
available opportunity is selected automatically; for multiple opportunities, choose
the one whose goal/contact log applies. Missing information is labeled Not recorded.
The customer file link lets staff update the saved information. Results honor existing
customer/contact permissions. Changing the selected customer, opportunity or template
hides the old editor until the new personalized copy is loaded.

Reusable fields: `{{business_name}}`, `{{contact_name}}`, `{{salesperson_name}}`,
`{{salesperson_email}}`, `{{district_name}}`, `{{date}}`. The salesperson fields use
the person preparing the message, including managers/owner. Dates use Central time.
Unsupported fields are rejected. Templates and customized copies are plain text;
HTML is escaped rather than executed.

Personalize the filled-in subject and body and review the live preview. Normal use
requires a personal change. Rare unchanged use requires an explicit confirmation.
Preparing a preview does not send email or record contact. Changes to a single
copy never modify the saved template.

For email, verify the saved single contact address and message on the review page,
then explicitly send. The recipient is derived from the existing customer file,
never an arbitrary email form field. The verified sending user’s krtrlocal.tv address
is both From and Reply-To; there is no generic sender fallback. Delivery state and
the frozen message remain available from recent messages and the contact log.

For printed letters, choose **Printed letter / mailing**, review, then **Print / save
PDF**. Output includes KRTR letterhead/address and the recipient’s saved mailing
location. Confirm that the saved location is suitable for postal mail. No email
or automatic contact log entry is created. Record the mailed contact manually after
mailing, using **Other / mailed letter** on the opportunity’s contact log.

## Permissions and administration

| Action | Access |
| --- | --- |
| Use shared templates | Active salesperson, district/regional manager, owner; existing customer/opportunity permissions still apply |
| Create, edit, archive templates | District/regional manager responsible for the template’s owning district, or owner |
| Create, edit, archive categories | Active district/regional manager or owner; categories are global |
| Change shared business address | Owner, in Template Admin |

Owning district cannot change after creation. A manager outside that district may
use a template or create a separate copy in an assigned district, but cannot edit
or archive the source. Regional manager authority follows current region/district
assignments. Client and production-only accounts have no access.

**Template Admin** manages categories and the shared business address. Initial
categories: Prospects, Current Clients, Former Clients, Other. Category names are
unique ignoring case/outer spaces. Archiving a category hides its templates from
new use and stops queued outreach using it. Existing prepared/sent copies remain.
Archived templates/categories can be restored; they are never deleted. Concurrent
editing requires the expected version, preventing silent overwrites.

The initial address supplied by Dan is **502 Main St, La Porte City, IA 50651**.
It is editable through the portal; future prepared messages use the new address,
while saved copies retain their reviewed footer. No code update is needed.

## Email reliability and contact logging

Outreach uses the existing Resend configuration and verified salesperson identities.
No additional credentials or subscriptions are required. The new outreach cron
runs every five minutes, offset from the existing document email job. Explicit sends
also attempt delivery immediately. There is no bulk-send endpoint or automatic send
on template creation, editing, preview, printing or deployment. Per-user individual
sends are limited to 30/hour; Resend limits/retries continue to apply.

The database holds a separate outreach message and private delivery queue. Recipients,
sender, template version, subject/body and address are frozen. The complete Resend
payload is frozen before the first attempt and the same idempotency key is reused.
Timeouts, unknown results, 429 and 5xx retry; permanent rejections remain failed.
Retries stop within 23 hours of the first attempt or after eight attempts, then require
review. Do not create another copy when provider acceptance is uncertain; inspect
Resend first. Queued work is rechecked for current sender access, recipient address,
template/category availability and opt-out/suppression before sending.

Once Resend confirms acceptance, exactly one email contact entry is inserted and
the opportunity’s last-contact time is updated. It does not change commercial stage,
financial status or follow-up obligations. A duplicate send response/webhook cannot
duplicate contact history. Delivered/bounced/complained status remains distinct:
acceptance is not proof of delivery or reading. The contact entry links to the exact
saved message and current delivery state. Later bounce does not erase truthful send
history. Failed, merely queued and printed attempts do not count as contact.

The existing signed Resend webhook also updates outreach status and replays early
events when the send response is saved. Bounce/complaint/provider suppression shares
the existing hashed suppression list. All outreach includes a footer and public
unsubscribe link, with one-click email headers. GET shows confirmation; POST stores
a hashed address opt-out idempotently. Opt-out applies across outreach senders and
does not disable quote/agreement/invoice/receipt or security email preferences.
The public token endpoint exposes no recipient or customer information.

TEST customer copies can be prepared and simulated without sending external email.
They do not create automatic real-contact entries. There are no commission, invoice,
advertising, Stripe, NRCS, social publishing or fulfillment side effects.

## Implementation and verification

Sales-only migration adds categories, templates, settings, saved messages, private
delivery queue and hashed outreach opt-outs; contact history gains a unique message
reference. Public tables have RLS; authenticated writes use narrow checked RPCs.
Claim/payload/confirmation and delivery-event functions are service-only. The only
new anonymous RPC is the unguessable-token unsubscribe action. Audit history preserves
administrative changes. No unrelated workspace changes are included in the release.

Checks cover district boundaries, category administration, stale versions, literal
merge fields/HTML escaping, explicit personalization, sender identity, existing-record
recipients, exact-payload retry, duplicate confirmation, early webhooks, single contact
logging, printed/manual behavior, unsubscribes, TEST isolation and queued permission/
address changes. Production build, full suite and hosted release results are recorded
after verification. The older retained-artwork unit fixture was updated to the current
NRCS permission boundary; no NRCS application code was changed for this feature.

## Release checks — December 6, 2026

All 202 regression tests passed, followed by the final four outreach checks after
additional regional-manager and literal merge-value cases. The Next.js production
build and TypeScript checks passed. The Sales-only migration was applied as
20261206202831_outreach_templates; the local filename matches hosted history.
Owner-scoped hosted checks confirmed all four categories, correct district/template
permissions and the supplied editable address. The library and message table start
empty: no actual prospect/customer outreach or contact log was fabricated.

Security advisors were reviewed before/after: private queue/opt-out deny-all RLS
notices and explicitly authenticated RPC notices are intentional. The only new
anonymous definer function is the random-token unsubscribe action, which discloses
no contact data. Existing leaked-password protection remains outside this release.

Actual client delivery and physical printed letters remain acceptance activities;
local tests simulate provider acceptance/errors rather than emailing real contacts.

Code was committed and pushed as 946f8f901238f51a5b945e2caad52ed2cdbbd1e9.
Sales production deployment dpl_CPS8SBe8EyATNtAEC5bBC8ttS8sA reached READY and is
assigned to sales.krtrlocal.tv. Main/CMS and NRCS builds for this commit were CANCELED
by their existing guards. Unrelated working-tree changes were not committed.

Deployed library/admin/create/compose routes redirect unsigned visitors to sign-in;
the outreach job rejects unsigned callers (401). The unsubscribe confirmation is
public (200), and POST with a nonexistent token returns the same generic success
without exposing a contact or inserting an opt-out. Hosted grants confirmed no
anonymous template access, no direct authenticated template writes, and no client
access to queue claims. The initial private queue is empty. The deployment’s error/
fatal runtime-log scan returned no entries during these release checks.
