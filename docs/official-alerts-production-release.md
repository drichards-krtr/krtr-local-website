# Official Alerts production release

## NRCS Users permissions visibility — December 6, 2026

NRCS deployment `dpl_Anyh3WqpZMm5Po3x9ayCzDQ96j2o` replaces `dpl_GYj69mCMCBEZkPdRGdteAEXBoY2j` with a Users-page-only update. The admin page reads trusted classifications and individual alert grants and shows Account type, Stored role, Effective NRCS role and Official Alerts permissions separately. AI/unclassified effective Contributor restrictions, disabled classifications and the MFA requirement for human alert changes are explicit. Failed classification reads display unavailable permissions rather than inferring access from stored roles. Existing audited classification/grant management remains linked from this page; the update does not add a second write path or alter accounts.

The exact live source baseline was verified before creating `.vercel/nrcs-users-permissions-release`; only `apps/nrcs/app/(protected)/users/page.tsx` changed. TypeScript, existing MFA and dormant-email checks passed, the production build reached READY, and anonymous Users/alert/MFA guards passed after promotion. No database or configuration changes were made. Email/invitation sending remains disabled, and external onboarding remains paused. Release baseline/hash is recorded in `.vercel/nrcs-users-permissions-manifest.json`.

## Save feedback follow-up

NRCS deployment `dpl_GYj69mCMCBEZkPdRGdteAEXBoY2j` replaces `dpl_FubAYE7tTAXdxwpfF87dzPHJyE4u` with one component change: save success/errors appear immediately below **Save & review**, and action success/errors below **Confirm action**. Feedback receives focus and scrolls only as needed into view, without a page reload or loss of unsaved input on failure. Local date/time validation uses the same save feedback location. The source is isolated in `.vercel/official-alerts-feedback-release`, with its baseline/hash in `.vercel/official-alerts-feedback-manifest.json`.

TypeScript, existing portal rendering, MFA and disabled-email gate checks passed, and the production build reached READY before promotion. Live portal and anonymous auth guards passed after promotion. No database, permissions, MFA, email or invitation configuration changed. The initial integrated release record follows.

December 5, 2026. **Live, following the publisher's explicit approval of classifications, publishing grant and integrated production deployment. MFA is preserved. Official Alerts email and invitation sending remain disabled.**

## Live applications

| Application | Live address | Production deployment | Previous deployment |
|---|---|---|---|
| NRCS | https://nrcs.krtrlocal.tv/official-alerts | `dpl_FubAYE7tTAXdxwpfF87dzPHJyE4u` | `dpl_A6kmmQz2S9H46u4NXVyS1LiY7qhN` |
| Website | https://www.krtrlocal.tv/alerts | `dpl_Cr3WqhhVQRkoSXabfMpdNCX4mCbv` | `dpl_DQDhKUF2un9GoZRs1E4PCkCPHCo5` |

Both production-target builds reached READY before promotion. The website receiver was released first, then NRCS, then persistent website publishing was activated. Source was assembled from the exact current production baselines plus the accepted alert implementation, retaining the standalone MFA pages, password/Google challenge routing, proxy/API gates and shared staff assurance guard. The complete CLI deployment file trees confirm that all 448 uploaded source files match the local integrated candidate for each deployment. The smaller connector file-tree responses were explicitly partial and were not treated as exhaustive.

Frozen source and hashes are in `.vercel/official-alerts-production-release` and `.vercel/official-alerts-production-manifest.json`. Private pre-release function/schema/profile inventories are retained under `.vercel/official-production-*-database-baseline.json`. Unrelated shared-workspace edits were not released wholesale. The existing website membership cron was preserved.

## Applied production classifications

| Account | Stored role | Trusted classification | Official Alerts grants |
|---|---|---|---|
| Dan Richards, `drichards@krtrlocal.tv` | Admin, unchanged | Human, enabled | `publish_krtr` |
| AI Agents, `ai-agents@krtrlocal.tv` | Producer, unchanged | AI, enabled | None; always read-only |

AI Agents' effective broader NRCS role is Contributor. Dan's verified MFA factor remains intact. Passwords, Auth factors, stored roles and district memberships were not changed by this release. No Publisher role was introduced. No service or bridge credential was supplied to the AI account.

The authority migration and exact-UUID classification bootstrap committed together, with before/after values, owner actor, execution context and approval reference in the immutable alert audit. KRTR Local's internal organization identity and active DLPC issuer were established for the approved publishing grant. No external organization, Manager or Authorized Representative was activated, invited or granted Critical authority.

## Database and configuration

- CMS installed `official_alerts_public_delivery` with the tested safe-update-qualified directory replacement, public projection/history, dormant email infrastructure and shared notification ledger wrapper.
- NRCS installed `official_alerts_authority_and_approved_classifications`, including the audited bootstrap. The first composition attempt had a dollar-quote replacement syntax error; it did not install the authority table. After confirming rollback, the corrected complete transaction applied successfully.
- Only the reviewed additive production changes were applied; no historical staging bootstrap/replay history was merged or rerun.
- Both production projects have `OFFICIAL_ALERTS_ENABLED=true`, `OFFICIAL_ALERTS_EMAIL_ENABLED=false` and `OFFICIAL_ALERTS_INVITATIONS_ENABLED=false`.
- A new dedicated bridge secret is shared only by the application servers. NRCS has its own scheduler secret. The website's existing membership cron secret was preserved. Temporary local copies of the newly generated secrets were removed after configuration/verification.
- Production uses the canonical HTTPS server bridge. Staging's optional trusted-source header integration is off in production; the normal live receiver remains protected by the dedicated application bridge secret.
- Platform configuration confirms NRCS `* * * * *` at `/api/official-alerts/cron`; website retains `*/5 * * * *` at `/api/mykrtr/cron`. The Official Alerts email cron was not added to the website.

## Verification completed

- Both isolated integrated local builds, including TypeScript, passed. Both clean dependency installations reported zero npm vulnerabilities; no forced or legacy peer installation was used.
- Full Official Alerts regression suite and standalone MFA tests passed. A new bootstrap test verified exact identities/grant, audit records, unchanged stored roles, internal issuer only and complete transaction rollback when owner MFA is absent.
- Production permission checks used existing Auth session metadata under the authenticated database role, without creating/modifying sessions or obtaining user credentials. Dan's current MFA context had effective Admin, Human classification and `publish_krtr`. A draft and publication reached active inside a transaction that was explicitly rolled back. AI Agents had effective Contributor and AI context, and mutation was denied. **No test alert was committed or delivered publicly.** This is database authorization verification, not impersonated HTTP sign-in or a new personal browser acceptance run.
- The live NRCS authorized recovery endpoint returned `processed`, `received: 0`, `failed: 0`. It successfully synchronized the KRTR Local directory across the real server bridge to CMS.
- Website `/alerts` and `/api/official-alerts/active` returned 200; the initial active feed was empty. NRCS `/official-alerts` returned 200; anonymous API and cron requests returned 401. Standalone account security and MFA pages still redirected anonymous users to sign-in.
- Website alert preferences, subscriptions and email-dispatch routes returned 404. Both project flags were inspected after release and remain false for email/invitations. Persistent CMS enrollment/delivery switches remain false, activation time null, and email jobs/batches remain zero.
- Both databases' post-migration security advisors returned no ERROR-level findings. Warning-level findings remain, including intentionally authenticated guarded SECURITY DEFINER APIs and legacy function-path findings; this is not a blanket security certification. [Authenticated SECURITY DEFINER review guidance](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

Actual timed scheduling/expiration and external Critical browser/public-delivery acceptance were already demonstrated in isolated staging. Production verified the configuration and a manual recovery call; no live emergency or fake public notice was created merely to exercise the clock. The first real authorized publication will supply the production website-delivery acknowledgement in the portal.

## Use and remaining separate approvals

Dan can refresh NRCS and open **Official Alerts**, or use the direct address above. The existing MFA session can remain valid; sign in and verify the authenticator again if the session has expired. Select **KRTR Local** as issuer for KRTR-originated notices. The public directory is available even before any notices are published.

External organizations require their own approval, scoped types, Manager appointment and individual authority. Invitation sending stays off. Email activation remains a separately authorized release with sender/provider, recovery, consent and delivery testing; neither staff roles nor the portal can activate it.

## Rollback boundary

If needed, stop source publishing through the persistent NRCS setting, preserve all audit/revision records and use the previous application deployment references above after checking schema compatibility. NRCS rollback must preserve the working MFA release. Do not silently relabel AI as Human or restore its privileged effective role. Classification reversal, Auth resets or removal of audit history are not authorized rollback shortcuts. The new schema is additive and retains its guarded role behavior; application rollback does not undo the approved classifications.
