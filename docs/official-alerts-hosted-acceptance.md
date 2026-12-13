# Official Alerts hosted staging acceptance

**Follow-up:** the [approved production release](official-alerts-production-release.md) is now live with MFA preserved and email/invitation sending disabled. This report retains the staging acceptance evidence and the release gates that applied at that time.

December 5, 2026. **Staging setup and acceptance checks passed. Email remains disabled and inaccessible. Production deployment and staff account changes remain on hold.**

## Deployment scope

Both applications run in separate, protected staging projects in the existing Vercel Pro team. Vercel calls their deployed slots `production`; these are the production slots of **staging-only projects**, not the live KRTR website/NRCS projects. No live KRTR domain, production database schema, production organization access or production staff account was changed.

| Application | Project | Verified deployment | Review URL |
|---|---|---|---|
| Website | `prj_ZXmTyMrKgqm4rd6CaAgpFDvujBxZ` | `dpl_3NLY48narM4HrdW2PuriaYwWNrxt` | https://krtr-official-alerts-staging-web.vercel.app/alerts |
| NRCS | `prj_wi2Y44KbURpZOV7h5HbmvtQCRjZ3` | `dpl_FfYehM5hnWwtbUTVoWVzWMfkvJri` | https://krtr-official-alerts-staging-nrcs.vercel.app/official-alerts |

Website database: `leyqwjzyyigmzwfqpvba`. NRCS database: `vamcuawytekcczntilgz`. Both started without production data. All notices and accounts used in acceptance were synthetic. Test headlines explicitly identify acceptance tests and say no real emergency.

The tested source is the frozen workspace snapshot in `.vercel/official-alerts-staging-verified`, with source hashes in the ignored `.codex-alert-staging-snapshot-release.json`. It contains application source and the required shared libraries, excludes credentials/dependencies/build output and the unrelated apps, and omits the website's unrelated membership cron. The two review aliases are explicitly assigned to these deployments; repoint them deliberately after a later redeploy.

## Isolation and access checks

- Vercel Authentication protects all deployments/aliases of both staging projects. Unauthenticated HTTP requests were denied; authenticated browser and short-lived development OIDC requests succeeded.
- Only staging database credentials and staging-specific bridge/cron secrets were configured. No Resend, Mux or Cloudinary provider keys were installed.
- The staging website trusts only its own configured acceptance access and the staging NRCS project for the website bridge. The NRCS project has its own scoped acceptance access. No live project was added to or modified by these rules.
- Server requests use the optional `OFFICIAL_ALERTS_TRUSTED_SOURCE_ENABLED=true` integration and short-lived Vercel identity tokens, in addition to the application's dedicated bridge authorization. Ordinary deployments leave the integration off by default. [Vercel Trusted Sources documentation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/trusted-sources).
- The CLI initially created an automation bypass while testing a protected URL. It was revoked; final website verification confirmed zero automation bypasses. Final HTTP tests used short-lived identity tokens instead.
- Five disposable Auth identities were revoked and banned after acceptance, and the browser session was signed out. They cannot be used as ongoing staging staff accounts. Public staging content remains available to the Vercel team for review.

## Publication and permissions checks

The following passed through the hosted applications, using real Supabase Auth and MFA:

| Boundary | Evidence |
|---|---|
| Human, AI and external API sessions | HTTP 200 scoped contexts; AI mutation HTTP 403 |
| Password and MFA browser flow | Sign-in showed the MFA gate; a valid authenticator challenge unlocked authoring |
| External Critical authoring | Scoped organization/type/priority selection, saved draft and publication preview |
| Confirmation gate | Unchecked preview confirmation prevented form submission |
| Direct Critical publication | Extra Critical confirmation and reason produced an active revision without waiting for newsroom review |
| Automatic website delivery | Post-response outbox processing reached the OIDC-protected CMS; public feed and browser showed the new notice |
| Delivery acknowledgement | Source portal subsequently displayed `Website delivery: received` |
| AI browser access | A disposable fixture classified AI displayed `AI account · read-only`, history and public snapshot, with no authoring or publication controls |
| Public presentation | Critical notices remained prominent while navigating the carousel; organization attribution, Central times and published history displayed |
| Keyboard/mobile | Enter activated the carousel control; position changed while Critical links remained visible. Desktop and 390-pixel mobile layouts were visually inspected without horizontal overflow; viewport override was reset |
| Category filter | Browser form navigation selected school activities and showed only the approved public activity versions, not the pending material revision |

Earlier real database tests also passed school review, current authority/session checks, single-use invitation redemption without email, suspension/isolation and immutable revision behavior. These remain recorded in the [database resolution report](official-alerts-staging-resolution.md). The browser check is a practical interaction/layout/accessibility inspection, not a complete assistive-technology certification.

## Platform cron and recovery checks

The NRCS staging project has a verified `* * * * *` platform cron for `/api/official-alerts/cron`. Anonymous application requests returned 401. An authorized recovery call returned `state: processed` and zero failures.

After that manual check, the cron harness created one notice scheduled twenty seconds into the future and one notice expiring at the same instant. No manual tick or recovery endpoint was called while waiting. The actual platform cron produced:

- Scheduled notice `5f8deec1-0b50-4be1-9656-97b34700a975`: `active`, public revision 3, matching CMS revision 3, outbox `received` on its first attempt.
- Expiring notice `7db2a792-11cb-4fbb-8617-31fff1fd577b`: `expired`, public revision 3, matching CMS revision 3, initial and expiration outbox entries `received` on their first attempts.

Expiration remains distinct from a confirmed resolution. Earlier replay/lease/retry tests and real cross-database identical replay checks passed; no claim is made of a live provider email burst test.

## Email remains inaccessible

Both project configurations explicitly have `OFFICIAL_ALERTS_EMAIL_ENABLED=false` and `OFFICIAL_ALERTS_INVITATIONS_ENABLED=false`. Persistent CMS enrollment and delivery switches are false.

- Hosted `/my-krtr/alerts` visibly showed 404 in the browser.
- Hosted enrollment/preferences and delivery endpoints returned 404. Local integration also verified supported GET/POST unsubscribe and enrollment methods return 404.
- Invitation-sending API returned 404.
- Final database checks found zero Official Alerts email jobs and zero email batches.
- No alert/invitation provider sending was activated or called. Email capacity/provider/burst tests remain gates for the separately authorized **email activation release**, not for a website-only release while email stays off.

## Fixes and build verification

The historical CMS replay defects and timestamp mismatch were resolved in the prior pass. Hosted integration additionally exposed Supabase's safe-update protection rejecting the directory's unqualified bulk update; the function now updates only `where active`, and the HTTP recovery/directory check passed afterward. The canonical migration and isolated staging database both contain that fix.

Dependency acceptance found pre-existing advisories. NRCS now uses Next.js 16.4.6, Tiptap 3.30.5 with matching core/PM and optional-menu version pins, and sharp 0.35.6. Both applications use sanitize-html 2.18.2. The optional server identity integration pins @vercel/oidc 5.0.1. No forced/legacy peer-dependency installation was used; a fresh, consistent lockfile resolved the existing Tiptap peer conflict.

- Both final hosted builds: READY.
- Both local optimized builds, including TypeScript: passed.
- Full `node scripts/test-official-alerts.cjs`: passed, including identity-header gating and the microsecond timestamp regression.
- `npm audit`: zero reported vulnerabilities in both application dependency trees at verification time.
- `git diff --check`: passed, with line-ending normalization warnings.

Zero npm advisories is not a blanket security certification. Previously recorded legacy database warning-level findings remain outside a clean-security claim; Official Alerts' actual authorization checks and critical-severity database advisor checks passed.

## Production release gates

The technical staging blockers identified for Official Alerts are resolved. The following user-controlled production steps remain:

1. Completed after this acceptance run: standalone MFA was deployed to production; Dan personally enrolled and confirmed sign-in works. Subsequent read-only inspection found one verified factor. Preserve that MFA release in the integrated Official Alerts candidate.
2. Review and explicitly authorize the exact [production classifications and publishing grant](official-alerts-production-classification-walkthrough.md). Dan remains stored Admin, AI Agents remains stored Producer, and the production classification schema is still absent. No classification/grant has been applied.
3. Review the production change set and authorize the coordinated website/NRCS migrations, audited publisher bootstrap and application release. Keep email and invitation sending off.

Staging projects/databases remain online for review under the existing plans; no paid upgrade was performed. Automatic branch initialization still needs the documented historical bootstrap procedure; do not merge the staging historical replay records into production. Production receives the reviewed additive changes rather than a historical schema replay.
