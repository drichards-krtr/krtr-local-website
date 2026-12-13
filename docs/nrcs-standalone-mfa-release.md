# Standalone NRCS MFA release

December 5, 2026. **Deployed to live NRCS following the publisher's explicit authorization to deploy what is required for personal testing.** No production users, classifications, grants, passwords, database policies or provider credentials were changed. Email and invitations remain disabled.

## Production result

Production deployment `dpl_A6kmmQz2S9H46u4NXVyS1LiY7qhN` built READY using the live NRCS project's production configuration, then was promoted to `https://nrcs.krtrlocal.tv`. Personal setup is available at **https://nrcs.krtrlocal.tv/account/security**. Anonymous verification passed: login 200, setup/challenge/dashboard redirect to login, and Official Alerts page/API remain 404. All checked responses use private/no-store cache control. The live hostname resolves to the new deployment. Authenticated personal enrollment remains Dan's next step, not an automated production account action.

The deployment explicitly sets `OFFICIAL_ALERTS_ENABLED=false`, `OFFICIAL_ALERTS_EMAIL_ENABLED=false` and `OFFICIAL_ALERTS_INVITATIONS_ENABLED=false`. No migration or classification bootstrap was run. Rollback reference is `dpl_E6gddVdd6Q7fw1ohioNgnSCHg6wj`. The manifest records both staging evidence and production/rollback references. Do not promote the staging preview to production: it uses isolated staging Auth.

## Exact release candidate

Recovered all 189 source files from live NRCS deployment `dpl_E6gddVdd6Q7fw1ohioNgnSCHg6wj`, verifying each SHA-1 against the deployment file tree. The frozen candidate is `.vercel/nrcs-mfa-release`; `.vercel/nrcs-mfa-release-manifest.json` records SHA-256 hashes of its eleven changed/new files. Six baseline files changed and five were added; every other baseline file remains byte-identical. The candidate's `auth.ts` has no identity classification changes, and its navigation has no Official Alerts addition.

Protected staging **preview**, not a production promotion: `dpl_BRrfGc6N4bARTjdyFJEZX559pkZD`, https://krtr-official-alerts-staging-nrcs-qbgdeutfj.vercel.app. It uses the existing staging NRCS project and isolated `vamcuawytekcczntilgz` Auth. Existing staging review aliases were not moved. No live domain was changed.

An initial CLI link-path mistake created a blank `nrcs-mfa-release` Vercel project; its build failed and the mistakenly created project was deleted. It did not receive production credentials or a live domain. The final preview above targets the intended existing staging project.

## Reviewable behavior

- Every signed-in account can open `/account/security`, independently of Official Alerts and the classification table. NRCS navigation includes **Account Security**.
- Enrollment displays a private TOTP QR code and optional manual setup key, requires a successful six-digit challenge, then clears the setup secret from component state. Cancel removes that pending factor.
- Password and Google sign-in go through `/auth/mfa`. Accounts without a verified factor continue normally; enrolled accounts must verify their authenticator. This does not force enrollment for all staff or AI accounts.
- The NRCS proxy checks authenticated pages and API requests, including Supabase bearer sessions. Enrolled AAL1 sessions get a page challenge or API `403 mfa_required`. `/account/security`, the challenge and login/callback remain reachable so the user can finish authentication. Refresh cookies survive redirects. Existing non-user bridge/cron authentication remains the responsibility of its existing handlers.
- The shared staff authorization helper also rejects enrolled sessions without verified AAL2 claims. Failed claims verification fails closed for enrolled accounts. These are application gates; this release does not retrofit all existing database policies or privileged RPCs with MFA requirements, and does not claim direct database access is universally MFA-gated.
- Redirect destinations are restricted to local app paths; callback exchange failures return to login.
- At AAL2 the user can enroll a backup authenticator and remove a factor when another remains. The UI does not remove the last verified authenticator. This is not a new backend prohibition on Supabase's existing self-service factor APIs.

## Dan's enrollment after release

1. Sign in at `https://nrcs.krtrlocal.tv` as `drichards@krtrlocal.tv`.
2. Choose **Account Security**, or open `https://nrcs.krtrlocal.tv/account/security`.
3. Select **Set up authenticator**, scan the QR code privately, and enter the current six-digit code.
4. Verify the enabled status. Add and verify a separate backup authenticator if available.
5. Sign out, sign back in using the usual password or Google method, and complete the authenticator challenge before opening the dashboard.

No enrollment QR/secret or live code should be pasted into chat or recorded in acceptance artifacts. No one enrolls a factor on Dan's behalf.

## Recovery boundary

This integration does not generate recovery codes. A separately enrolled backup authenticator can be selected during sign-in. Password/Google authentication alone does not bypass an enrolled factor. If every authenticator is lost, recovery requires a privately verified owner request and a separately authorized administrator reset using Supabase's supported factor administration. No automatic reset endpoint, email bypass or support impersonation has been added. Before personal enrollment, confirm the owner can still access the Supabase project administration through an independent secured account; dashboard account MFA is separate from NRCS user MFA.

## MFA-only release contents

New files:

- `apps/nrcs/lib/mfa.ts`
- `apps/nrcs/components/NrcsMfa.tsx`
- `apps/nrcs/app/account/security/page.tsx`
- `apps/nrcs/app/auth/mfa/page.tsx`

Existing-file changes to include:

- `apps/nrcs/components/NrcsLoginForm.tsx`: password success redirects to challenge.
- `apps/nrcs/app/api/auth/callback/route.ts`: safe destination, exchange error handling, challenge redirect.
- `apps/nrcs/components/NrcsShell.tsx`: **only** the Account Security navigation item.
- `apps/nrcs/lib/auth.ts`: **only** the MFA helper import and assurance rejection after verified `getUser()`.
- `apps/nrcs/proxy.ts`: refresh boundary plus page/API MFA gate, with its helper import and matcher.

The working checkout contains unrelated work and unshipped alert authority changes in `auth.ts` and `NrcsShell.tsx`. **Do not deploy the checkout or copy those two whole files into a production snapshot.** The isolated candidate applies only the MFA changes to the verified production baseline. It excludes new alert/classification routes, identity-role changes, alert migrations, email routes, provider credentials and new cron configuration. No database migration or new environment variable is required. The existing production Supabase client lock resolves to 2.112.4, supporting the used APIs.

The recovered NRCS dependency tree had 32 audit findings, including a critical Next.js advisory. Candidate `package.json`/lockfile also include the already-staging-verified security updates: Next 16.4.6, sanitize-html 2.18.2, sharp 0.35.6 and matching pinned Tiptap 3.30.5 components/core/pm/optional menus. A clean install succeeds without force or legacy peer resolution and reports zero vulnerabilities. These are the only additional non-MFA application changes. The baseline root website package/lock remain unchanged; only NRCS is built/released.

## Validation completed

- `node tests/nrcs-mfa.cjs`: policy/redirect and proxy behavior; component enrollment, invalid-code rejection, successful verification, secret cleanup and last-factor UI guard.
- `npm run typecheck` in `apps/nrcs`: passed.
- `npm run build` in `apps/nrcs`: passed, including both new dynamic routes.
- `node scripts/test-official-alerts.cjs`: all existing checks passed, including dormant email gates.
- `git diff --check`: passed with existing line-ending warnings.

The separately assembled production-baseline candidate also passed its optimized build. `node scripts/nrcs-mfa-hosted.cjs` passed real isolated Auth enrollment, rejection of an invalid code, TOTP verification, logout/fresh password login, hosted page redirect, both cookie and bearer API denial at AAL1, security-page access and AAL2 passage. A disposable `.invalid` staging user was seeded without sending email, then signed out, disabled, banned and its sessions removed. No real user's factor was enrolled. Google callback changes are code-reviewed and built but a live Google OAuth browser round trip has not been exercised; no claim of full browser acceptance is made for this standalone UI. The previous Official Alerts browser acceptance tested the underlying provider's TOTP enrollment flow, not this new component.

## Deployment review and remaining steps

1. Completed: recover and verify the exact live NRCS baseline, isolate and hash the MFA-only candidate, with the dependency security patches listed above.
2. Completed: clean install, isolated source build, protected preview and real hosted password/TOTP checks. Component tests cover cancellation eligibility and last-factor removal guard; full browser Google/backup selection checks remain unclaimed.
3. Completed: publisher authorized deployment; the live baseline still matched the recovered source immediately before release.
4. Completed: preserved rollback reference, built a production-target candidate without domain assignment, then promoted it and verified live anonymous navigation and disabled alert routes. Existing bridge handlers are unchanged; no new privileged or paid integration action was exercised in production. Email flags stay off; no classification/bootstrap migration ran.
5. Dan enrolls personally; recheck verified-factor status read-only, then personally test a fresh sign-in challenge.

If production verification fails, stop onboarding and restore the prior application deployment. Keep enrolled Auth factors intact: reverting the UI must not be presented as preserving the new application challenge enforcement. Restore the MFA-capable release promptly or keep affected application access restricted; resetting factors or changing identities is a separate authorization. Do not erase audit records or alter production staff classifications as a rollback shortcut.
