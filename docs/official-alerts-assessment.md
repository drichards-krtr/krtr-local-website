# Official Alerts: infrastructure assessment, implementation plan, and costs

Reviewed December 5, 2026 (America/Chicago). Historical assessment. The publisher subsequently approved implementation and the [Human/AI and Official Alerts permissions](official-alerts-permissions.md), with email disabled/inaccessible. Production access/distribution activation remains unapproved. Current progress: [implementation and activation](official-alerts-implementation.md).

## Assessment scope and evidence

Inspected the current workspace, including its uncommitted My KRTR and taxonomy changes, and queried production metadata read-only through the connected Supabase, Resend, and Vercel tools. No subscriber identities or message contents were needed. No migrations, invitations, deliveries, service upgrades, deployments, worker prompt changes, or scheduled-task changes were performed. This assessment does not certify the security or performance of the finished system.

Production checks confirmed separate healthy CMS, NRCS, and Sales Supabase projects; the Supabase organization is on Pro. CMS and NRCS database sizes were approximately 25 MB and 34 MB. Vercel has separate website, NRCS, and Sales applications. The Vercel connector did not expose the team's billing plan or remaining compute allowance in the returned team/project details; hosting headroom remains unverified.

### Existing infrastructure

| Area | Finding | Reuse and required change |
|---|---|---|
| Staff identity | NRCS uses its own Supabase Auth, active staff profiles, district memberships, and admin invitations. Roles are admin/editor/producer/contributor. | Reuse NRCS Auth for external publishers, with separate organization memberships. Never create external users as ordinary staff to get them through existing guards. |
| Authorization | Live alert policies permit producer-or-higher access within a district. Staff profile fields do not distinguish human users from automation. | New organization and explicit human capabilities must govern official alerts at the database and API layers. Do not inherit staff publishing authority automatically. |
| MFA/revocation | Existing staff helper checks an authenticated user and active profile; it does not enforce MFA. NRCS currently has zero verified MFA factors. Staff deactivation updates a profile, without an explicit session revocation step in the inspected action. | Add enrollment, MFA assurance checks, recovery, session revocation and current authorization checks. Re-enabling membership must not restore an old revoked session. |
| Alert authoring | `nrcs_priority_alerts` has headline/message, district, timing, active/archive state, revision number, and story/event/external target. A live trigger prohibits overlapping enabled alerts within a district. | Reuse editorial conventions and publication machinery; remove the overlap limitation only through a tested migration. Current shape lacks organization authority, categories, priorities and full lifecycle history. |
| NRCS-to-CMS delivery | Saving an alert queues a versioned publication snapshot and uses Next.js `after()` to attempt delivery. Receipts, hashes, stale-revision rejection, leases, and explicit resend exist. | The first attempt is already automatic. Add durable automatic recovery; do not rely on one post-response attempt or a person pressing resend. |
| Public presentation | Legacy banner and article chrome select one legacy alert; NRCS priority alerts are separately rendered on the homepage. Each query is capped at 20 candidates. Weather takes precedence over the legacy banner. | A shared active-alert selector and accessible presentation must cover all these paths, including cached pages and articles. Weather must not conceal official critical alerts. |
| Time handling | NRCS uses timezone-aware instants. CMS legacy alerts use naive timestamps; legacy and NRCS presentation interpret them differently. | New canonical timing uses UTC instants with Central-time input/display. Preserve legacy interpretation during migration; do not bulk shift timestamps blindly. |
| History cleanup | Live `cleanup_old_alerts` cron is enabled daily and its function attempts to delete alerts whose end time is more than seven days old. Its latest three runs failed because a STABLE function attempts DELETE. | Existing operational defect and incompatible retention policy. Do not merely repair the function so it starts deleting history. Exclude official/history records and define safe legacy handling before cutover. |
| Consumer identity | My KRTR has email codes, verification, account sessions, consent, preferences, signed unsubscribe links, and private member records. Tables/functions are deployed; sending is currently disabled. | Reuse the same consumer identity and account. Free alerts get an independent subscription entitlement and service preferences; no paid entitlement requirement. |
| Event notifications | My KRTR records event changes and previously communicated snapshots. Enqueue/prepare require pilot/complimentary/paid entitlement. Change sends wait at least ten minutes; cron is configured every five minutes and claims at most 25 jobs per invocation. | Reuse change capture and recipient ledger. Official alerts must bypass paid eligibility, digest timing, and this throughput ceiling. Coordinate both paths before either independently sends. |
| Email reliability | Existing code has durable jobs, leases, preference-version checks, immutable prepared payloads, retries, idempotency, webhook verification, early/out-of-order event handling, suppressions, and an ambiguous-send review state after 23 hours. | Extend this delivery subsystem with alert message kinds and a shared event/alert recipient ledger, preserving existing membership behavior. |
| Email configuration | `krtrlocal.tv` is verified for sending; receiving is disabled. My KRTR and Sales each have an enabled delivery webhook. Open/click tracking is off. | `KRTR Local Alerts <alerts@krtrlocal.tv>` can use the existing verified domain, subject to application-key scope and a controlled sender test before launch. Reuse the webhook processing infrastructure; no inbox purchase needed. |
| Canonical registry | CMS has taxonomy terms, entities, shared identities, aliases, availability and organization types; NRCS has a projection. Union CSD exists as a school identity; matching city government organization terms were not found by name. Town geography terms are not government issuers. | Resolve/create issuer identities in the canonical registry through its admin workflow. Reuse school identity linkage. Attach explicit Official Alerts participation; never infer authority from taxonomy membership. |
| Audit/admin | Permission audit records, taxonomy audit, membership audit, publication receipts and existing admin interfaces are present. | Extend conventions, with immutable alert revisions and administrative events. A revision counter alone is not complete history. Organizations receive their own alert history, never subscriber records. |
| Attachments | Existing NRCS media integration includes Cloudinary upload/signature and media-library endpoints guarded by ordinary staff permissions. | Reuse media infrastructure through alert-specific, organization-scoped upload endpoints. Do not grant outsiders staff/media-library access. Restrict formats, size and content; quarantine unsafe documents until validated. |

Key source files: `apps/nrcs/lib/auth.ts`, `apps/nrcs/lib/roles.ts`, `apps/nrcs/app/(protected)/users/page.tsx`, `apps/nrcs/app/api/editorial/[kind]/route.ts`, `apps/nrcs/lib/publicationDelivery.ts`, `app/api/nrcs/publications/route.ts`, `lib/publicEditorial.ts`, `components/public/AlertBanner.tsx`, `components/public/ArticleChrome.tsx`, `components/public/HomePageContent.tsx`, `lib/articleChrome.ts`, `lib/publicCache.ts`, `lib/publicCacheRouting.ts`, `proxy.ts`, `lib/mykrtr/{server,core,security,emailLayout}.ts`, `app/api/mykrtr/{auth,v1,cron,webhook}/route.ts`, and the December 5 My KRTR migrations.

## Approved decisions and remaining checkpoints

- Subsequent approval: build email capability but keep it disabled and inaccessible until separately authorized. Gate public enrollment/preferences and server-side distribution independently of paid editions; prepare configuration-based activation rather than an unfinished feature revealed by a UI toggle.
- Staff authority over external alerts will be reviewed together before that permission work starts. This plan assigns no new privileges to an existing staff role.
- Authorized emergency publication must not wait for KRTR availability. Routine school activity changes require human review. Proposed implementation: the rule follows alert type and explicit emergency authority, not a user-selected priority alone. The exact exceptional case of an emergency submitted as an activity-change type needs publisher confirmation at the rules checkpoint; prefer a distinct direct emergency notice, with subsequent event coordination. This is not a blanket mandatory-review policy.
- Material revisions to reviewed alerts return for review; the approved version remains visible until the revision is approved.
- Suspension blocks new/scheduled publication and leaves existing alerts visible unless KRTR separately retracts them.
- Revised agreement acceptance blocks organization management only, not otherwise authorized alert publication. Initial manager activation still requires acceptance. KRTR authorizes manager replacement and can perform it for the organization; replacement managers must accept the current agreement before managing users.
- Initial matching is organization plus category. Affected streets/facilities/areas are descriptive, not geographic targeting.
- Notification rules below were approved. Push and SMS remain out of scope. No worker prompt/task changes without separate authorization.

| Change | Approved notification behavior |
|---|---|
| Initial publication | Matching verified subscribers |
| Material update | Current eligible subscribers, including newly subscribed users; require a change summary |
| Correction affecting action or understanding | Notify; clearly identify the correction |
| Typographical/formatting change | Revision only; no email |
| Meaningful resolution/all-clear | Previous recipients who remain eligible |
| Retraction | Previous recipients who remain subscribed/eligible |
| Routine expiration/archive | No email |

Material includes affected locations, times, instructions, severity or the underlying disruption. Suggest classification and show distribution behavior before confirmation. Always honor current consent and delivery suppressions. For misclassified organization/category/area corrections and retractions, address the previous audience using the original subscription context while honoring current consent; do not let the erroneous replacement classification prevent corrective notice. Never infer consent from paid membership. A unified event/alert notification satisfies either eligible preference, once per underlying change and recipient.

## Proposed architecture

Retain NRCS as the canonical editorial/lifecycle authority, CMS as the public projection and consumer/delivery authority, and the existing CMS taxonomy as registry owner. This best preserves current ownership and publication contracts. Adding alert-specific tables is an extension of these systems, not a new authentication, registry, or email service.

1. Dedicated external-user routes reuse NRCS Auth but check organization membership rather than staff profiles. Live authorization combines actor identity, organization participation/suspension, user suspension source, role/capability grants, type/priority restrictions, MFA assurance, and session validity. Only explicitly identified humans may publish, approve or manage credentials. Automation can have bounded read/diagnostic access without consumer PII. Service credentials must remain outside worker reach; a shared service secret must never by itself grant arbitrary official issuance.
2. NRCS transaction commits canonical revisions, approval state, audit events and durable publication outbox entries together. Use expected revision checks and deterministic operation IDs. Store proposed revisions separately from the approved public revision. Category/type deactivation preserves history. Lock authoritative permission rows during sensitive changes so suspension and publication have a defined order.
3. Attempt CMS projection immediately, with independent scheduled recovery for missed or failed attempts. CMS atomically applies a validated public revision and records its distribution event/outbox. Reject stale or conflicting snapshots. A website receipt means the CMS applied the revision, not that a source record was merely saved. Cross-database updates are not one transaction: expose pending/failure clearly and reconcile automatically.
4. A scheduled publication must recheck current organization/user authorization and required approval when due, before it becomes publicly eligible. Cancel/hold pending new publication on suspension and invalidate old grants; do not pre-project a future row that will appear despite suspension. Suspension does not automatically retract an already published record. For already accepted distribution of a live alert, do not silently cancel recipient delivery as if the alert had been retracted; handle a withdrawal explicitly.
5. Public reads use one selector for legacy and official records with source-specific time normalization, scope, status and priority. Preserve legacy IDs and links. Include all eligible alerts using pagination rather than a 20-row cutoff. Provide `/alerts` and stable individual URLs, clear issuer identity, full history/status and supplemental-service wording. Add `/alerts` to routing exclusions: the present single-segment fallback treats an unknown route as a Daily page. Invalidate all relevant public/chrome cache tags on changes; scheduled transitions and expiration need timed freshness as well. Already open pages need bounded refresh/revalidation, not a permanently frozen banner.
6. Extend the existing CMS delivery subsystem with free-alert preferences, independent consent/pause/unsubscribe scope, alert revision notification kinds, and a common ledger keyed by recipient, channel and real-world change. Keep paid editions governed by existing entitlement rules. Existing global unsubscribe choices must remain honored; do not automatically reinterpret past unsubscribes as consent for the new service.
7. A deterministic recipient delivery row coordinates event and official-alert audiences. Reviewer explicitly links events and chooses publication/distribution behavior. Record already accepted sends as well as queued sends; an email already sent cannot be recalled. If it already communicated the same facts, skip redundant delivery; genuinely new official instructions warrant an identified update. Event associations alone do not edit events. Approval of a combined workflow must explicitly authorize any event change and record its resulting change IDs.
8. Run bounded delivery workers promptly after commit, plus a frequent recovery schedule. Reuse durable queue/lease mechanisms; prioritize critical and urgent jobs while reserving capacity for account-access and Sales mail. Observe actual provider headers and Retry-After. Website publication and staff-notification failures do not block one another or public distribution. Alert retries retain exact payload/idempotency keys; ambiguous old sends require reconciliation rather than blind replay.
9. Reuse Resend webhooks to record accepted/delivered/delayed/failed outcomes and apply suppressions across relevant delivery paths. Persist verified webhook events before acknowledging success. Distinguish service unsubscribe from address-level hard-bounce/complaint suppression. Provide admin-only delivery statistics and diagnostics. No promotional copy, upsells, or new monitored inbox promise in alert emails.

### Data migration outline

Final names will follow repository conventions. Proposed additions/extensions:

| Owner | Data |
|---|---|
| CMS canonical taxonomy | Missing issuer identities/shared identity links and any approved alert-specific taxonomy dimensions; projection versioning |
| NRCS | Participation settings referencing canonical identities; organization memberships/invitations; human/automation identity classification; explicit capabilities and suspension provenance; agreement versions/acceptances; categories/types and authority rules |
| NRCS | Extend alert records or add a related official-alert domain under the existing alert service; immutable revisions, public-approved revision pointer, lifecycle events, event associations, attachments, review decisions, scheduled operations and outbox |
| CMS | Extend the existing alert projection or related public projection to support multiple alerts, issuer, lifecycle, priority, revision and stable URL; no ordinary news insertion |
| CMS | Free-alert subscriptions on existing consumer identity, organization/category choices, consent versioning, recipient/change deduplication ledger, alert jobs, webhook reconciliation and aggregate monitoring |

Use additive migrations first. RLS on exposed tables; narrow function execution grants; no subscriber access for organizations. Preserve legacy timestamp meaning and original IDs. Map existing alert rows without treating them as externally issued or granting public distribution retroactively. Replace the overlapping-alert invariant only after multi-alert rendering is ready. Protect official history from DELETE/TRUNCATE and legacy cleanup. Retain revision/audit history; review long-term delivery-payload retention separately, without silently deleting the canonical record.

## Implementation plan

| Stage | Deliverable and exit condition |
|---|---|
| 0. Baseline and integration | Record deployed migration versions and current workspace dependencies; preserve uncommitted work. Establish an isolated database/application environment with no production secrets, test-only recipients and no live web projection. Run baseline root/NRCS typechecks before feature work. |
| 1. Design checkpoint | Review this architecture and migrations. Confirm the emergency/activity review rule. Walk through staff permissions together before implementing those permissions, including correction/retraction/resolution/archive, human review, manager replacement and configuration. Roles remain unassigned until that discussion. |
| 2. Secure foundation | Organization participation, dedicated portal shell, invitation lifecycle, MFA, revocation, issuer restrictions, manager replacement, agreements and audit. Demonstrate no cross-organization/ordinary-NRCS/subscriber access. Inviting manager cannot escalate capabilities or reverse KRTR suspension. |
| 3. Lifecycle and publication | Fast authoring with defaults/progressive disclosure, preview, Critical confirmation, canonical revisions, review queue, schedules, expiration versus resolution, safe attachments and reliable projection/recovery. Show distinct saved/queued/public states. |
| 4. Public presentation | Shared active-alert selection, existing single-alert style, accessible carousel, critical prominence, `/alerts`, detail/history/filtering, issuer attribution and cache/routing integration across main pages/articles/district hosts. No news-feed insertion. |
| 5. Free subscriptions and delivery | Existing-account signup/code verification, independent free preferences, accessible management, service-specific unsubscribe, nonpromotional templates, delivery-time eligibility, priority dispatch, retries, suppressions, revision notifications and admin diagnostics. |
| 6. Event coordination | Human event-match review, unresolved-match flag, explicit associations and authorized event changes, combined recipient ledger, handling already-sent notices, approved revisions and no AI approval. |
| 7. Operational acceptance | Full isolated end-to-end security, lifecycle, delivery failure, burst, accessibility and regression testing. Load testing uses a fake provider/test sink, not real subscribers. Root/NRCS builds, migration/advisor checks and deploy/rollback instructions. |
| 8. Publisher release decision | Review evidence and remaining limitations; approve any paid upgrade and production configuration separately. Production organization invitations/access and live subscriber distribution require explicit activation approval. |

No recurring paid queue product is currently justified: durable database jobs plus bounded server workers and a recovery scheduler can extend the existing infrastructure. Final scheduler placement depends on verified Vercel billing/cron capability and isolated burst results. Prefer existing Supabase Cron/Edge Functions if the Vercel plan cannot support the needed schedule. Do not make a request-lifetime callback the only queue consumer.

### Acceptance targets and failure cases

Proposed normal-condition targets, to validate rather than promise: routine authoring within one minute; a confirmed publication visible on a fresh public request within ten seconds of CMS receipt; start email dispatch within one minute; submit a 5,000-recipient burst within five minutes at an approved paid provider capacity. Inbox arrival is outside application control. Report oldest job age and actual completion percent, not just API success. Open-tab refresh and scheduled publication latency must be measured separately.

Test live-token revocation (including reactivation), organization suspension races, stale MFA, expired/reused invitations, cross-organization IDs, actor spoofing, worker approval/publishing attempts, unsafe attachments, parallel edits, schedule/DST boundaries, prior approved revision preservation, duplicate clicks, network timeout after commit, out-of-order projection/webhooks, provider throttling/quota exhaustion, idempotency expiry, unsubscribe during fanout, changed preferences, removed paid entitlement, and event-versus-alert dispatch races. A critical selection must not turn an ordinary activity change into an unreviewed alert. Test that independently authorized emergency types still publish when no reviewer is available.

## Cost estimate

All figures are USD/month before tax, assessed December 5, 2026. This estimates incremental infrastructure, not development labor. Provider bills are shared with existing KRTR services.

### Verified capacity and pricing

Resend account tools returned 8/100 daily emails used, 25/3,000 monthly used, and a rate limit of 10 API requests/second. These are account-wide, not reserved for alerts. The current tier cannot support a community launch even when monthly usage looks low: one 500-recipient message exceeds its entire daily allowance.

[Resend published pricing](https://resend.com/pricing): Pro is $20/month for 50,000 emails, no daily email limit, and $0.90 per extra 1,000 emails with paid overage enabled. Overage enablement needs approval; upgrading the plan alone does not establish permission for uncapped spending. Account-access codes, invitations, admin notices, Sales and My KRTR all consume capacity too. Storing subscribers in the existing database does not require adding them as Resend marketing contacts.

Formula: total account mail = existing mail B + subscriber deliveries A + operational mail O. Pro estimate = $20 + $0.90 × ceiling(max(0, B + A + O − 50,000) / 1,000). Each recipient counts, including updates and resolutions. Preference matching/deduplication reduces A; signup activity increases O.

| Eligible subscribers per send | Notification sends/month | Alert deliveries A | Pro email bill if B+O=0 | If B+O=30,000 |
|---:|---:|---:|---:|---:|
| 500 | 10 | 5,000 | $20 | $20 |
| 1,000 | 20 | 20,000 | $20 | $20 |
| 2,500 | 20 | 50,000 | $20 | $47 |
| 5,000 | 20 | 100,000 | $65 | $92 |
| 10,000 | 30 | 300,000 | $245 | $272 |

These are modeled uniform audiences, not a demand forecast. The 30,000 baseline illustrates roughly 1,000 daily edition recipients over 30 days; it is not current measured production volume. Ten notification sends might represent six initial alerts plus four material updates/resolutions. Do not automatically choose the $90 Scale tier merely because volume reaches 100,000: Pro plus published overage is cheaper under this model; review provider terms before upgrade.

### Other incremental infrastructure

| Item | Planning estimate | Qualification |
|---|---:|---|
| Existing Supabase projects/auth/basic TOTP MFA | $0 additional fixed subscription | Organization already on Pro. Reuse existing projects; no new production database proposed. Quotas are shared. |
| Database queue/scheduler/worker | $0 additional fixed service assumed | Existing database jobs and bounded workers. Invocation/compute charges depend on placement and actual remaining usage. |
| Hosting, storage, egress, monitoring | Budget $0–$10 for a small pilot | Engineering allowance, not verified spare capacity or a provider quote; validate Vercel plan and shared usage before release. Prefer existing monitoring. |
| Optional isolated hosted staging | From approximately $10 for an additional Micro database project, if needed | Local isolated testing avoids this fixed addition. New hosted project/branch costs require approval before provisioning. |
| Dedicated inbox, phone MFA, push/SMS, dedicated IP | $0 planned | Not needed or outside scope; no purchase proposed. |

[Supabase pricing](https://supabase.com/pricing) lists Pro allowances including 8 GB database per project, 100,000 MAUs, 100 GB storage and 250 GB egress, with paid overages. Basic MFA is included. These are published allowances, not measured remaining account capacity. [Edge Functions pricing](https://supabase.com/docs/guides/functions/pricing) and [Vercel pricing](https://vercel.com/pricing) govern worker usage; Vercel's published Pro baseline is $20/month, which must not be added again if KRTR already pays it. The Vercel plan remains unverified, so a required plan change is excluded from the pilot allowance and must be priced before activation.

Practical pilot budget: approximately $20–$30 incremental/month with Resend Pro, existing hosting/database capacity and at most 50,000 total account emails. At 100,000 total account emails, approximately $65–$75 under the same assumptions. These ranges exclude a hosting plan change, optional staging and unexpected usage; no upgrades were made.

Burst capacity matters independently of monthly volume. The current membership path's 25 jobs per five-minute invocation is at most 300/hour before failures: 5,000 recipients would take about 16.7 hours. It cannot be the official-alert dispatcher. At the observed 10 requests/second, individual provider submissions alone have a theoretical 500-second minimum for 5,000 recipients, without other traffic or database work. [Resend batch sending](https://resend.com/docs/api-reference/emails/send-batch-emails) supports up to 100 individual messages per API request; use bounded immutable batches with per-recipient eligibility and ledger entries, or seek a higher verified limit. Batch requests have 24-hour idempotency and do not support attachments; email should link to supporting documents. Batching improves requests/second, not recipient quota or billing. Never expose recipient lists in a multi-recipient To field.

At 100,000 deliveries/month, even 2–5 KB of job/payload/audit storage per recipient produces roughly 0.2–0.5 GB/month before indexes and copies. This is a planning assumption, not a measurement. Deduplicate shared alert bodies, monitor growth, and agree delivery-payload retention before prolonged operation; keep canonical alert revisions and necessary accountability records. Attachment bandwidth can dominate: 5,000 downloads of a 2 MB file are approximately 10 GB.

## Risks and decisions required before release

1. Staff permission walkthrough remains deferred by instruction. Do not implement or grant those privileges first and ask afterward.
2. Confirm the narrow emergency/activity rule during design; emergency issuance cannot depend on reviewer availability.
3. Approve a Resend paid plan and an explicit overage policy before community enrollment. Never silently suppress authorized alerts for an internal budget threshold; provider quota failures must remain visible, queued where recoverable and operationally escalated. Website publication stays independent.
4. Verify Vercel plan, worker scheduling/runtime, remaining shared usage, application sender-key scope, invitation delivery and MFA configuration. Existing projects being healthy does not establish unused compute capacity.
5. Protect history from legacy cleanup; migrate multi-alert invariants and all presentation/cache paths together. The cleanup job's existing failure is recorded, not repaired in this assessment.
6. Stabilize the uncommitted My KRTR/taxonomy baseline before applying dependent migrations. Confirm registry identities without treating town geography as issuer authorization.
7. Select an escalation destination for critical operational failures and measure reviewer queue coverage. Notification failure must not impede public alert publication. No on-call availability or emergency-service replacement is promised.

## Verification performed

Read-only source and live metadata assessment, production function/policy inspection, aggregate readiness counts, current email quota/domain/webhook checks, project/plan discovery and primary-source pricing/documentation review. No functional tests, burst tests, auth changes or end-to-end deliveries were run because no implementation was performed. All acceptance tests above remain future release gates.
