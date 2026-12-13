# Official Alerts staging blocker resolution

**Completed follow-up:** [hosted staging acceptance](official-alerts-hosted-acceptance.md) now records passing hosted builds, the protected HTTP bridge, browser/MFA/Critical workflow, automatic platform cron and disabled email checks. The Vercel sign-in blocker below is historical. Production account changes remain on hold.

December 5, 2026. Supersedes the database-blocker findings in the first [acceptance report](official-alerts-staging-acceptance.md). **Database baseline repaired; hosted preview setup is awaiting Vercel authentication. No production accounts or configuration changed. Email remains disabled and inaccessible.**

## Resolved database baseline

Created isolated, data-free branches:

| Purpose | Branch reference | Parent production project |
|---|---|---|
| CMS staging | `leyqwjzyyigmzwfqpvba` | `ewvmrjohrjsoyqogeowv` |
| NRCS staging | `vamcuawytekcczntilgz` | `cwbgxwlulezkyjmdoccf` |

All repository CMS and NRCS migrations now replay successfully into these branches with the documented historical CMS supplements. No production content, analytics, subscribers, accounts or organization access was copied.

- Recovered the missing historical `stream_config` base definition using read-only production catalog inspection. `supabase/bootstrap/cms-stream-config.sql` runs immediately before the first stream-schedule migration. Later migrations add timezone/mode/district as originally intended.
- Recovered the unrecorded `analytics_sessions` schema, indexes and administrator policy in `supabase/bootstrap/cms-analytics-sessions.sql`. No analytics records copied.
- Fixed `20260826000100_fix_nrcs_event_upsert_constraint.sql` to drop a UNIQUE constraint before its owned index. This preserves the intended resulting unique constraint and fixes fresh replay. The historical fix was applied only in staging, not rerun on production.
- Compared all 69 existing CMS production tables against staging: **no missing tables or differences in existing column names, types, nullability or defaults**. Staging additionally has the ten new Official Alerts tables. This comparison does not claim every policy, function or index is byte-identical.

`node scripts/official-alerts-staging-plan.cjs cms` (or `nrcs`) emits the complete ordered file list and SHA256 hashes for another isolated replay. This is a staging reconstruction plan, **not an instruction to replay historical migrations against production**. Automatic Supabase branch initialization still reports its original migration-history replay failure; the successfully reconciled schema was applied explicitly through the management connector. Do not merge these historical replay records into production.

## Integration defect fixed

The first real public-page request failed because Postgres emits microsecond timestamp fractions, while the shared validator allowed at most three fractional digits. `alertInstant` now accepts up to six digits with an explicit timezone, retains strict calendar/clock validation, and compares at JavaScript millisecond precision. A regression fixture uses the exact timestamp shape returned by staging.

After the fix, the real local website against isolated CMS returned HTTP 200 for `/alerts`, an individual alert detail and `/api/official-alerts/active`. The alert list included the synthetic notices. The disabled email preference page, enrollment/unsubscribe endpoints and delivery cron returned HTTP 404.

## Acceptance evidence

- Real Supabase password sign-in and TOTP enrollment/challenge: passed again on the new NRCS branch.
- AAL1 mutation denial, classified Human/AI separation and underlying AI Admin denial: passed.
- External Critical confirmation and immediate canonical publication; school review and pending material revision retaining the public revision: passed.
- Real single-use invitation redemption with a verified synthetic recipient: passed without sending email. Resulting Representative had no staff profile, no Critical grant and no mutation authority without MFA.
- Actual source outbox claim → CMS receive → identical replay → source receipt acknowledgement: passed through the management connector. Critical was claimed before Urgent. This is database integration evidence, **not a completed HTTP bridge test**.
- Public REST projection/history access: passed; private review notes excluded and anonymous email-queue access denied.
- Real-session schedule followed by source tick: published when due. Expiring notice became `expired`; its system audit explicitly says expiration is not resolution.
- Local authenticated API and SSR returned HTTP 200 for Human, AI and external accounts. Invitation-sending API remained 404.
- CMS and NRCS critical-severity security advisor checks completed with no critical findings. Earlier warning-level legacy findings still require triage; this is not a blanket clean-security claim.
- Full local Official Alerts regression suite passed after the timestamp fix. Root and NRCS production builds passed sequentially, including TypeScript, using process-scoped `NODE_OPTIONS=--max-old-space-size=3072`. `git diff --check` passed with line-ending normalization warnings.

No providers were configured or called. Staging email enrollment and delivery switches are false; email jobs remained zero after the first cross-database publication/replay checks. Existing My KRTR sending is also disabled in the empty staging baseline.

## Remaining hosted setup

The Vercel connector returned HTTP 403 when creating dedicated staging projects. Its suggested authenticated CLI fallback was attempted; Vercel CLI 68.6.0 reports logged out. Browser sign-in via GitHub reports that the GitHub identity is not linked to the existing Vercel account. A browser handoff requests sign-in to the existing account owning **Daniel Richards' projects**. Do not create another account or accept a new paid plan.

After sign-in, create separate protected staging web/NRCS projects (or an equivalently isolated preview scope), use only the two staging databases, stage-only service/bridge/cron secrets and HTTPS staging origins, and omit provider credentials. Set both `OFFICIAL_ALERTS_EMAIL_ENABLED=false` and `OFFICIAL_ALERTS_INVITATIONS_ENABLED=false` explicitly. Verify the bridge authorization and website receipt end-to-end, browser/mobile/accessibility flows and scheduled recovery. Vercel deployment context confirmed the existing team is Pro; hosted cron behavior still needs acceptance verification.

The initial staging-key handoff read masked UI prefixes rather than complete keys. They failed authentication and were discarded; no such value is treated as a valid service credential. The local handoff helper now rejects truncated keys. Real server credentials must be verified against their exact staging projects before use. No production key was retrieved.

The two branches are retained temporarily to continue acceptance after authentication; they can incur normal branch compute charges. Local test servers and the local credential receiver were stopped before the browser handoff pause. Credential/session fixtures are ignored and must be removed or rotated when staging is retired.

## Production account hold

The publisher agrees with the two recommendations but requested application steps first. See the [production classification walkthrough](official-alerts-production-classification-walkthrough.md). Exact production account UUIDs have been read and recorded; neither classification nor grants have been applied. Dan must personally set up MFA, and an explicit approval to apply the exact bootstrap is still required before changing production accounts.
