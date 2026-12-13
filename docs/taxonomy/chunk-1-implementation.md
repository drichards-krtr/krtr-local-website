# Chunk 1 implementation and acceptance record

Status (December 5, 2026): CLOSED by explicit publisher instruction after completed review of all 20 stories and 244 priority events and passing final technical acceptance. One intentionally held DO NOT PUBLISH draft has publication-required gaps; optional warnings and historical cleanup remain non-blocking. No Chunk 2 implementation has begun. Future delivery must share a channel-independent membership and personalization core; see delivery-channel-planning.txt.

The publisher-approved v1 document is preserved verbatim in `publisher-approved-v1.md`. It supersedes the feasibility report's earlier annual-billing proposal: a future membership is $5/month, monthly only; annual billing is deferred. No membership, billing, email, alerts, additional workers, or paid infrastructure is introduced here.

## Implemented architecture

The seed generator retains 36 dimensions, 1,191 canonical terms, 55 organizational groupings, and 919 group memberships. Repeated labels within a dimension share one term; group membership is many-to-many. All 18 event primary categories, 21 news primary categories, five initial school identities, four building roles, collegiate/professional levels, and the full sports list are retained. Unknown and Not applicable are information states, not defaults inferred from absent evidence. School/building are independently selectable roles; legacy graphics identities are linked through editorial entity source references and are never replaced.

Registries have stable UUIDs and slugs, display labels, aliases, activation, per-district availability, multiple groupings, and cycle-checked same-dimension hierarchies. Entity details/defaults stay editorial. Organization identities support multiple organization types. Story/event term relationships have foreign keys to canonical registries; snapshots on the content rows carry explicit information states and approved structured fields. Accessibility assessments distinguish verified available, verified unavailable, unknown, and not applicable per attribute, with explanatory notes.

The normal NRCS creation and editing forms expose controlled, searchable selections. School scope and independent applicability controls keep district-wide activities from requiring artificial building assignments. An untouched historical record retains NULL expanded metadata during unrelated edits. Legacy category/tag/activity interfaces and public URLs remain available; their primary-category labels are explicitly identified as legacy compatibility fields. Registry maintenance is available at `/classifications`, restricted to admins. The existing `/taxonomy` remains for preserved legacy tags/categories.

New publication requires one primary category and known geographic relevance (including explicit broader coverage terms). Events require an explicit audience and admission state; Unknown is allowed. School/building/sport/competition-level requirements are independently contextual. Optional topics/activities, applicable organizations, and unknown information generate review warnings. Warnings do not block publication. Server-side normalization verifies registry references/cardinality and publication checks exist at the database boundary. Historical rows are not unpublished, archived, or hidden by migration.

Real-world event status is independent of draft/published/archived. Stable existing event IDs are retained. Schedule/status changes append previous and revised values to history. Published cancellations receive a bounded seven-day visibility period based on the later of event end/start or first cancellation synchronization; retries do not extend that period. Public calendar list/grid labels show status, and cancellation notices remain readable under an additional bounded RLS policy. The existing recurrence-group column is preserved; no recurring-event expansion or cancellation is fabricated.

## Synchronization and public consumption

Web publication envelopes and event sync carry only the public metadata snapshot; editorial contact information is removed both in application code and by a CMS trigger. Entity defaults, entity notes, private sources, facts, and internal newsroom notes are not added to public snapshots. The receiving wrappers run metadata projection in the same transaction as the established publication receivers, preserving identity, revision, replay, rollback, and editorial authority behavior.

Admin registry updates synchronize a public-only snapshot through the authenticated `/api/nrcs/taxonomy` endpoint. A monotonically increasing source revision and one-statement database snapshot prevent stale registry snapshots from overwriting newer ones. Snapshot export includes terms, dimensions, aliases, edges, group memberships, district availability, and organization types; it excludes entity defaults/notes. Failed synchronization is visible and retryable in the admin UI. Content deliveries cannot roll back the registry's current display names.

`/discover?kind=event` and `/discover?kind=story` provide multidimensional public discovery, linked from the calendar and news tag pages. Matching is OR within a dimension and AND between dimensions, with descendant expansion and canonical content-ID deduplication. Existing calendar/news URLs and controls remain intact. Unknown admission never matches Free. Existing records without new metadata still appear in unfiltered results; they cannot truthfully match filters for metadata they do not have.

Calendar ingestion accepts optional versioned metadata as proposed evidence. Approval still creates only a draft; existing-event changes remain staged. No worker can set editorial publication state through that contract. The established approval RPC applies proposed metadata to a newly approved draft in the same transaction. External worker instructions were not modified.

## Inventory and backfill

The read-only production baseline was run December 4, 2026. It covers 78 NRCS stories, 19 CMS-only story records needing canonical-linkage review, and 239 future/ongoing NRCS events across all statuses. CMS has 227 forward/ongoing event projections and no forward CMS-only events. Among the legacy fields, 24 NRCS stories have no category and 55 forward/ongoing events have no classification. These totals are broader than the feasibility assessment's published-only totals.

Every listed row has record identity, editorial status, legacy classification/tags, expanded required gaps, conditional checks/warnings, and a proposed next action. Mapping candidates are not treated as verified facts or applied backfill. Missing audience, admission, accessibility, organizer, and level are not silently relabeled Unknown. The report includes CMS-only stories rather than assuming NRCS already contains every public record. Potential canonical duplicates need linkage review before summing unique article totals.

After deployment, editors can rerun `/metadata-quality` and download `/api/metadata-quality?district=...`. The report paginates the complete record inventory, compares CMS metadata/projection revisions, identifies missing public projections, shows duplicate-label conflicts, and lists the latest 500 failed publication deliveries. An unavailable CMS check is explicitly shown as unverified. Future/ongoing events are selected using the Central report time, including draft/archived records with those dates.

Historical-story cleanup is secondary and does not block delivery. Relevant upcoming-event/recent-story backfill must be reviewed before the chunk is accepted. The supplied baseline is the review input, not a claim that cleanup has already happened. No production content was modified during the original local implementation; the subsequently authorized deterministic backfill is documented below.

## Migrations and rollout

Created with the Supabase CLI, then generated from reviewed templates and the approved seed:

- CMS: `supabase/migrations/20261204212229_master_content_taxonomy_cms.sql`
- NRCS: `supabase/nrcs/migrations/20261204212232_master_content_taxonomy_nrcs.sql`

Both original taxonomy migrations have been applied to their hosted databases. Subsequent additive metadata-only/review migrations are recorded below. No repository dependencies were added. The existing installed TypeScript, React, and PGlite tools are sufficient for local checks. No hosting, database, email, subscription, or worker service was provisioned.

Before rollout, confirm an available full database backup and retain a schema/function dump of both projects; the targeted inventory is not a full backup. Record existing application revisions. Validate migration history and the current definitions of the wrapped receivers and candidate-review RPC against the target projects. Apply CMS additive migration first, then deploy CMS receiver/discovery changes; apply NRCS migration and deploy NRCS workflows next. Do not expose the new forms before their schema exists. Run the admin registry sync and end-to-end checks using the real authenticated roles and district hosts. Existing application infrastructure is reused; new index/storage/query consumption remains metered under current plans.

Rollback preference: revert the application versions and disable new classification entry points while retaining additive columns, registries, mappings, and history. The wrappers accept legacy payloads without metadata. Do not drop taxonomy columns/tables or restore an older entire database over newer editorial work. If function rollback is required, use the pre-rollout saved definitions; preserve newly collected metadata and change history first. No automatic down migration is supplied because deleting new editorial data would be destructive.

## Verification

Passed locally:

- Root and NRCS TypeScript checks.
- Shared contract/catalog tests: complete primary lists/school identities, full expansion sports/levels, explicit states, independent applicability, OR/AND/descendant matching, privacy, invalid URLs, duplicate references.
- PGlite tests applying both additive migrations: historical-publication preservation, normalization, required publication checks, nonblocking unknown warnings, relational assignments, status history, cancellation receiving, hierarchy cycle prevention, and anonymous access restrictions.
- Real existing CMS publication-stack integration: new taxonomy projection, private-contact removal, stable replay identity, metadata-failure atomic rollback, plus the existing Web/Homepage/Daily/Alert and chamber regressions.
- Existing calendar-ingestion suite, including draft-only approval, permission boundaries, idempotency, source validation, and archived-event protection.
- Existing publication lifecycle suite.
- Story/event field server-rendering checks, including separate primary/activity controls, accessibility states, and untouched historical NULL metadata.

Broader legacy checks encountered pre-existing harness limitations: `phase9-delivery-ui.cjs` requires Playwright absent from the root environment; `phase8-api.cjs` references the absent legacy `apps/nrcs/lib/migration.ts`; `cutover-safety.cjs` fails because its district mock lacks `parseDistrictKey`. These do not constitute successful checks and are not silently counted as passing. The unaffected referenced route/mock and absent legacy module were not changed by this work.

Live authenticated metadata saving/synchronization, keyboard shortcuts, production advisor checks, targeted backup integrity and approved backfill have now been verified. Formal screen-reader review, remaining publisher classification decisions and final acceptance are still outstanding.

## Acceptance status

The code and migrations are deployed, the approved programmatic backfill is verified, and the publisher has completed manual review. December 5 final acceptance verified 20/20 stories and 244/244 events reviewed at their current metadata revisions. All 250 CMS projections match current public metadata and story delivery revisions; 14 draft/archived records appropriately have no projection. No latest metadata or publication deliveries are failed/pending. The complete synchronized registry contains 36 dimensions, 1,197 terms (including six later publisher additions), 55 groups and 924 memberships, with no duplicate dimension/display labels. All published cohort records meet required taxonomy validation. One DO NOT PUBLISH draft remains intentionally incomplete; optional warnings do not block acceptance. Historical-story cleanup remains secondary. Delivery cadence and event-change requirements will be decided before Chunk 2; no subscription implementation was started by this acceptance check.

Final checks included current production review/metadata/projection queries, complete public registry comparison, anonymous denial on private metadata/review endpoints, public discovery HTTP success, and passing taxonomy contract, compact editor/review, metadata-only concurrency/synchronization, and original migration/approved-additions database tests. Formal assistive-technology testing and the previously documented legacy harness limitations remain validation limitations, not claimed passing checks. No live records or review states were changed during final acceptance.


## Approved cleanup and ongoing review — December 4, 2026

The approved fixed cohort contains 20 NRCS stories published since November 1 Central and 241 events starting or ending on/after December 4 local, all statuses. Approved deterministic fills were applied to 250 records (19 stories, 231 events): 1,087 dimension fills and 1,118 term assignments. All 244 existing CMS projections were read back and confirmed; six records without public projections remained nonpublic/unprojected. No editorial-field invariant failed. Eight explicit test/placeholder/do-not-publish records were held, and three other records had no automatic fill. Manual reviews remain uncompleted.

`/taxonomy-review` is an admin/district-restricted ongoing review tool with separate queues, inclusive fixed dates, completeness/review filters, read-only reference content, preselected controls, Save & Next/Previous, persistent skipping and progress, resume cursor, keyboard shortcuts, explicit-selection bulk preview/confirmation, and verified synchronization failures/retry. Legitimate optional Unknown values do not reopen completed reviews. Earlier stories remain secondary.

The shared canonical operation is `taxonomy_review_save`/`taxonomy_review_batch`, with protected audit, source/related-output version checks, durable metadata outbox and metadata revision tracking. CMS `taxonomy_apply_metadata` updates classification projections without replaying frozen editorial envelopes. Ordinary event/story delivery carries the metadata revision to prevent stale projection rollback. A protected same-transaction audit match permits a partial metadata-only correction to a published legacy event; it does not weaken ordinary publication validation. Only the server verifier can execute `taxonomy_review_receipt`.

Source migrations: CMS `20261205010526_taxonomy_metadata_only_cms.sql`; NRCS `20261205010528_taxonomy_metadata_review_nrcs.sql`, `20261205012009_taxonomy_review_navigation_nrcs.sql`, `20261205013230_restrict_taxonomy_receipt_nrcs.sql`. Hosted execution versions are respectively 20261205011439, 20261205011440, 20261205012728 and 20261205013246. Never blanket-push or regenerate/replay already applied historical migrations.

Fresh targeted before-images and audit/recovery archives are private under `work/taxonomy/approved-backfill-2026-12-04`; do not commit or publish them. Rollback is an audited compensating metadata revision with fresh concurrency checks, not a destructive down migration or whole-database restore. Local database tests cover this rollback and the same ordinary-write safety boundary.

Live verification includes both queue counts, preselected metadata, read-only references, no-change single/reverse/keyboard saves, a zero-change confirmed bulk save, persistent skip/reload/resume and verified CMS receipts. Temporary review-state tests were restored; reviewed/skipped counts at handoff are zero. The public basketball filter returned 54 matches, with private endpoint access denied anonymously. Chunk 1 still awaits the publisher's manual review and acceptance.
