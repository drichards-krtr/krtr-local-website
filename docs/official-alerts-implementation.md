# Official Alerts implementation and activation

## Current implementation — permissions approved

**Production update:** the approved integrated release is now live. The [production release report](official-alerts-production-release.md) records the applied classifications, preserved MFA, exact deployments and verification. Email and invitation sending remain disabled. Statements below about production being on hold describe earlier checkpoints.

The [hosted staging acceptance report](official-alerts-hosted-acceptance.md) records passing protected deployments, real Auth/MFA and browser Critical publication, the HTTP bridge, public presentation, automatic platform cron, disabled email boundaries, dependency patches and final builds. Production accounts remain on hold for the [classification walkthrough](official-alerts-production-classification-walkthrough.md). Email remains disabled.

The publisher approved the Human/AI permissions, Manager / Authorized Representative roles, and direct external Critical workflow. Those decisions are now implemented locally. The earlier foundation checkpoint below is retained as history, not as the current work status.

No production migrations, account classifications, organization access, deployments, invitations, subscriber enrollments, emails, or paid upgrades have been performed. Existing unrelated workspace changes remain present and were not reverted.

### Implemented behavior

- Administrator-controlled Human/AI classification, separate from the four existing roles. No Publisher role. AI accounts cannot mutate Official Alerts, even with an underlying Admin role or explicit publishing/review grants. After the migration, unclassified accounts receive Contributor-level NRCS access until classified. Legacy privileged role checks, server profile guards and live-record mutation guards enforce the distinction.
- Official Alerts requires an enabled classified identity, a current nonrevoked/nonexpired Auth session, and MFA for human mutations. MFA checks both the verified JWT assurance and the current stored session assurance. Permissions come from trusted database records, not editable account metadata.
- Organization participation, active/suspended/deactivated states, permitted types, explicit organization and individual Critical grants, Manager / Authorized Representative memberships, KRTR suspension precedence, revocation timestamps and current agreement acceptance for management. Agreement updates do not stop otherwise authorized publication.
- Invitations with random tokens stored only as hashes, expiry, single-use acceptance, current inviter authority checks, verified recipient identity, authority ceilings, and a separately disabled invitation-sending gate. External users acquire no NRCS staff profile. Existing AI or disabled accounts cannot gain organization credentials through invitations.
- A dedicated mobile-friendly `/official-alerts` portal outside the staff-only shell, using existing NRCS Auth. Includes MFA setup/verification, authoring, progressive optional resources, publication preview, Critical confirmation, review, schedules, correction/resolution/retraction/archival, revision history, access administration, agreements and type configuration.
- Human Admins/Editors can intervene in external alerts; Producers can propose changes; Contributors can create KRTR drafts and read public history. KRTR-originated publication requires an explicit individual grant even for an Admin. Editor school activity approval also requires an explicit review grant. The initial publisher grant must be assigned to the verified human publisher during setup; it is not assigned to every Admin.
- An external Critical alert publishes directly when its organization and user are explicitly authorized, active, MFA verified, scoped to its type, and the additional confirmation is supplied. Ordinary school activity types still require human review; an emergency uses an authorized Public Safety type rather than a priority-based bypass.
- Immutable canonical revisions and audit records; proposed revisions do not overwrite the approved public version. Concurrency checks reject stale edits. Scheduled publication rechecks current identity, session, membership, type, Critical and approval authority when due. Expiration is distinct from resolution.
- An automatically attempted, leased website publication outbox with independent cron recovery, bounded execution, priority ordering and idempotent/stale-safe CMS receipts. Directory sync and administrator notification polling do not block emergency publication. In-app administrator activity is derived from the mandatory audit history.
- Public `/alerts` and individual URLs, issuer attribution, historical public revisions, organization/category/status filters, supporting HTTPS links/images/maps/documents, Critical prominence, manual carousel controls, interaction pause, reduced-motion handling and periodic active-alert refresh. Existing legacy alerts retain their separate rendering and storage. The new history is outside the old cleanup job.
- Human event matching and existing-notification counts before activity approval. Reviewer explicitly chooses no reliable match, equivalent event change, or new instructions. Equivalence uses a shared per-recipient/change ledger across membership and official notices, including already accepted/prepared legacy messages. No event record is modified merely by association. Private review notes and source session IDs are not published.
- Fully dormant email integration: shared consumer email-code authentication, free organization/category preferences, explicit consent, signed service-specific unsubscribe and one-click headers, nonpromotional HTML/text, recipient eligibility/suppression checks, old-revision protection, queue leases, exact immutable batches of up to 100 individual messages, provider idempotency, bounded retries, Retry-After handling, early/out-of-order webhook reconciliation and manual review for uncertain/expired retries. Existing membership queue regression tests pass with the integration installed.

### Email remains disabled and inaccessible

`OFFICIAL_ALERTS_EMAIL_ENABLED` defaults to false. Persistent `enrollment_enabled` and `delivery_enabled` also default to false. The public preference page and enrollment/unsubscribe/delivery endpoints return 404 while disabled; the dispatcher exits before database/provider work. No signup or preference controls are added to existing public navigation. The website receiver passes the server switch into the enqueue transaction, so even accidentally enabled database settings cannot accumulate a dormant launch backlog while the server switch is off.

`OFFICIAL_ALERTS_INVITATIONS_ENABLED=false` separately prevents real organization invitation sending. `OFFICIAL_ALERTS_ENABLED=false` keeps the overall new website/portal rollout dormant until setup and release approval. These are server-only settings; no browser toggle can activate delivery.

### Migration artifacts and installation order

1. Review/stabilize the existing taxonomy and My KRTR migration baseline. This workspace contains other uncommitted work; do not deploy all workspace changes as one unreviewed bundle.
2. Test both migrations in isolated Supabase environments with synthetic accounts. The local automated database tests use PGlite with simulated Auth sessions; Docker was not available for a complete local Supabase Auth stack.
3. Install CMS migration `supabase/migrations/20261205165408_official_alerts_public_delivery.sql`. Its directory, subscriptions, jobs, batch records, event coordination and public projection are additive. Email settings remain off. It wraps the existing `mykrtr_prepare` function, preserving its original eligibility/idempotency behavior and adding the shared change ledger.
4. Install NRCS migration `supabase/nrcs/migrations/20261205165406_official_alerts_authority.sql` together with the verified human publisher bootstrap. This migration changes effective legacy roles: **do not apply it without a verified account classification plan**, or unclassified staff will temporarily lose elevated access. Bootstrap the publisher's known Auth UUID as an enabled human with the explicit `publish_krtr` grant; do not infer identity from display names or grant it to all Admins. Record the bootstrap in the audit. Classify the remaining human and AI accounts through administration.
5. The NRCS portal uses existing canonical taxonomy identities. Add missing city government identities through Master Classifications; reuse Union CSD's school identity. Configure participating organizations, allowed types and individual permissions. No actual organizations were seeded active by the migration.
6. Configure the canonical HTTPS NRCS origin, HTTPS CMS integration origin, a dedicated `OFFICIAL_ALERTS_BRIDGE_SECRET` shared only between the two application servers, and the NRCS `CRON_SECRET`. Never give application service keys or the bridge secret to AI workers.
7. `apps/nrcs/vercel.json` prepares one-minute website recovery. Verify the team's cron/runtime entitlement before deployment; use the existing Supabase scheduler instead if appropriate. No hosting plan was upgraded. Keep the independent email cron unconfigured until email activation is separately approved.
8. After isolated acceptance and publisher release approval, deploy both apps with `OFFICIAL_ALERTS_ENABLED=true` and enable website publication in persistent NRCS settings. Keep both email and invitation flags false until their separate production access approvals. API save success means queued canonical work; the portal separately reports website delivery state.

The category seed and reusable batch SQL are embedded in the migrations by `node scripts/official-alerts-seed.cjs`. Verify generated content with `node scripts/official-alerts-seed.cjs --check`. Runtime category changes use the admin interface, not regeneration of an already applied migration.

### Future email activation — configuration, not a feature rewrite

After separate publisher approval: verify Resend paid capacity/overage approval, sender scope, postal/reply configuration and the existing signed delivery webhook; complete controlled recipient/burst tests; set the email service's `activated_at` to the activation time; enable persistent enrollment/delivery switches and `OFFICIAL_ALERTS_EMAIL_ENABLED=true`; add a one-minute `/api/official-alerts/cron` schedule to the main website's deployment configuration. Do not toggle paid My KRTR edition entitlement or its sending switch to activate free alerts. No backfill enrolls existing members or sends historical alerts. A shutdown can stop the server flag and persistent switches without code changes.

Ambiguous submitted batches whose membership or consent changes are deliberately held for reconciliation rather than regrouped and blindly resent. Supporting files use public HTTPS resource links; executable/HTML file uploads are not exposed. Raw uploaded-document scanning, push, SMS and new paid infrastructure are not introduced.

### Verification and release limits

Automated checks cover database-enforced Human/AI/unclassified behavior, staff grants, MFA/current sessions, Critical confirmation, review revisions, organization isolation, invitations and authority ceilings, suspension/revocation, immutable history, scheduled grant withdrawal, public projection/replay, private notes, event/alert deduplication, disabled endpoints/no backlog, delivery eligibility, exact batch retry/consent handling, and existing membership regressions. UI rendering tests cover read-only AI views, human/MFA controls, hidden email activation, resource fields and accessible Critical carousel presentation.

Production builds of both applications passed sequentially after adding a local NRCS proxy boundary. The first parallel build attempt exhausted memory; the successful commands used a process-scoped `NODE_OPTIONS=--max-old-space-size=3072`. No environment file was changed to obtain those results. Final verification commands/results are recorded at the end of this document.

Real Supabase MFA/invitation acceptance in an isolated deployment, browser interaction/accessibility inspection, signed live-provider delivery tests, 5,000-recipient burst timing and deployment secret/configuration checks remain **release acceptance gates**, not claimed completed tests. No production activation has been attempted.

### Final local verification — December 5, 2026

- `node scripts/test-official-alerts.cjs`: passed all domain, database authority, public delivery, membership integration, disabled API, UI rendering and public cache checks. Synthetic recipients only; no production services used.
- Root `npm run build`: passed, including TypeScript. Existing React 18 deprecation warning remains.
- `npm run build` in `apps/nrcs`: passed, including TypeScript.
- Both builds used process-scoped `NODE_OPTIONS=--max-old-space-size=3072`.
- `git diff --check`: passed; Git reported line-ending normalization warnings.

Legacy NRCS role helpers now require a live, nonrevoked Auth session. A restrictive policy on existing NRCS tables with row security also applies that requirement to owner-based access paths. Deploying this migration therefore requires coordinated identity classification and verification of real Auth sessions before releasing staff access.

## Historical foundation checkpoint

December 5, 2026. Implementation has started locally and is paused before staff authorization work for the requested permissions walkthrough. No production deployment, database migration, invitation, enrollment, email delivery, paid upgrade, or worker/task change occurred.

## Approved scope update

The publisher approved the assessment/plan with email built for later activation but disabled and inaccessible for now. Website publication is independent. Activation must eventually require configuration and publisher approval, with minimal code work. Existing My KRTR and Sales email behavior must remain independent.

Staff permissions for externally issued alerts must be reviewed together before implementation. No new staff grants or role inheritance were added. Organization user authorization, review/approval authority, invitations, public projection and provider dispatch are not connected yet; this checkpoint is a tested domain foundation, not a deployable complete alerts platform.

## Implemented foundation

- `lib/official-alerts/model.ts`: shared priorities, lifecycle statuses, canonical snapshot shape, validation, explicit-offset instants, strict calendar/time checks, active selection, expiration distinct from resolution, stable priority ordering. Published notices about future disruptions remain visible; a scheduled record never auto-publishes merely because its effective time arrives.
- `lib/official-alerts/catalog.ts`: initial eleven categories and their types as seed data for future database administration. School activity types require review; public safety types do not acquire a blanket newsroom-review requirement. The catalog grants no publishing permissions and is not a duplicate organization registry.
- `lib/official-alerts/notifications.ts`: approved per-change notification behavior, current consent/preference/suppression checks, free eligibility independent of membership entitlement, prior-recipient resolution/retraction, and correction of mistaken audience assignments using the original subscription context. A shared deterministic recipient/change key is provided for future durable event/alert deduplication; no uniqueness guarantee exists until the database ledger is implemented.
- `lib/official-alerts/email.ts`: HTML/plain-text nonpromotional alert templates with issuer attribution, priority/status, public change summaries, Central-time display, canonical alert/preferences/unsubscribe links and one-click unsubscribe headers. Escapes public content, blocks external/insecure service links, and refuses silent-change emails and unpublished snapshots. Rendering has no network or account side effects. Preferences/unsubscribe route paths are supplied by the eventual integration, not implemented by this renderer.
- `lib/official-alerts/emailAccess.ts`: server-only default-closed gate. Both exact `OFFICIAL_ALERTS_EMAIL_ENABLED=true` and the relevant persistent service switch are required. Separate enrollment and delivery switches prevent enabling one implicitly enabling the other. Persistent settings will be added with the database integration; the helper does not create those records itself.
- `.env.example`: documents `OFFICIAL_ALERTS_EMAIL_ENABLED=false`. Actual environment settings were not changed. No email signup/preference controls, enrollment endpoints, queue consumers or provider-send endpoints were exposed.

These modules do not alter existing alert storage/rendering, staff policies, My KRTR enrollment, paid edition dispatch, or worker permissions. They intentionally do not authorize a lifecycle transition: authorization and canonical revision persistence remain server/database work after the walkthrough.

## Verification

Commands run from the existing workspace:

- Root TypeScript check: `npx tsc --noEmit --incremental false` (baseline and final passed).
- NRCS TypeScript check: the same command from `apps/nrcs` (baseline and final passed).
- `node tests/official-alerts-core.mjs`: passed. Exercises expiration boundaries, future effective dates, scheduled invisibility, DST repeated hours, malformed dates, priority ordering, catalog IDs, consent and suppression for every notifying change, original audience correction, current preferences, stable delivery keys, closed gate combinations, HTML/header injection and safe service links.
- `node tests/mykrtr-core.mjs`: passed, including existing edition, event change, timezone, link and email rendering checks.
- `git diff --check`: passed; Git emitted existing LF/CRLF normalization warnings for other changed files.

Tests use in-memory module loading and synthetic data; no production services, database writes or recipients are used. The new email gate's environment flag is restored after each test run. No dev server or production build was needed for this pure-domain checkpoint. Runtime integration, browser/accessibility testing, database security tests and full builds remain later acceptance gates.

## Permissions walkthrough: next step

Decide each authority separately for the actual NRCS human roles (admin, editor, producer, contributor), rather than automatically inheriting a ranked role check:

| Authority | Decision status |
|---|---|
| Edit/correct an externally issued alert | Walkthrough required |
| Resolve or retract it | Walkthrough required |
| Archive it or change a pending schedule | Walkthrough required |
| Approve school activity alerts and their material revisions | Publisher plus explicitly authorized human editors in the spec; exact grants required |
| Suspend users/organizations and replace managers | KRTR retains ultimate authority; exact staff grants required |
| Manage alert taxonomy, priority authority and agreements | Exact staff grants required |
| Publish KRTR-originated alerts | Initially publisher only; identify that human account explicitly |

Distinguish routine correction from a material change requiring renewed human review. Preserve original issuer and record the actual staff actor/reason. No AI worker receives publishing, approval, credential management or impersonation authority. No policies for these decisions have been implemented.

## Email completion and eventual activation

After the authorization checkpoint, finish canonical revisions and public projection, free service preferences on the existing consumer identity, persistent email switches (default false), signed service-specific unsubscribe, queue/ledger integration with event notifications, rate-limited batch dispatch, webhook reconciliation, monitoring and fake-provider burst tests. Every enrollment/auth-code/claim/send boundary must check the server gate and fresh persistent state, with database restrictions as a second layer. Do not accumulate a launch backlog of old email notifications while disabled.

Keep enrollment and delivery off through deployment. Before later activation, verify sender/key scope, capacity and paid/overage approval, current suppressions, cron/recovery health, queue latency and website publication independence; run controlled acceptance tests; obtain publisher authorization. Then enable the server configuration and persistent switches deliberately. Activation must not silently enroll existing members or send historical alerts. If a route or worker is still incomplete, do not describe email as ready for activation.
