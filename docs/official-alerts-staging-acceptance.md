# Official Alerts staging acceptance — December 5, 2026

**Follow-up:** the historical CMS baseline has now been repaired and replayed. See [staging blocker resolution](official-alerts-staging-resolution.md) for current evidence and the remaining Vercel sign-in requirement. The original findings below are retained as history.

**Result: partial acceptance; production deployment blocked. Email remains disabled and inaccessible.**

## Environment and migration checks

The connected Supabase inventory initially contained CMS, NRCS and Sales production projects, with no development branches for CMS or NRCS. Temporary `official-alerts-acceptance` branches were created with **no production data**. Both automatic branch replays reported `MIGRATIONS_FAILED` and contained no public tables. Local migrations were then replayed through the management connector only against the new branch references.

- NRCS branch `voejwuwleokrjhykkoyz`: all 40 repository migrations applied successfully, including Official Alerts authority and the restrictive live-session policies.
- CMS branch `ascunafqqkjgjaxbzkbs`: replay stopped at `20260219000700_stream_schedule.sql` with `42P01: relation "stream_config" does not exist`. Production has that table, but its creation is missing from the repository's preceding migration baseline. No guessed replacement table was installed to manufacture a passing result.
- Both temporary branches were deleted after testing. The local test servers were stopped and the synthetic credentials/session file removed. No production migration, classification, publication, enrollment, invitation, email, deployment or configuration change was performed.

## Authentication and permissions checks

These exercised real Supabase Auth and PostgREST against the isolated NRCS database, rather than simulated sessions:

| Check | Result |
|---|---|
| Synthetic human, AI and external password sign-in | Passed |
| Real TOTP enrollment, challenge and verification | Passed |
| JWT and stored-session AAL2 accepted; AAL1 mutation rejected | Passed |
| AI with underlying Admin role reads context, cannot mutate alerts or retain legacy Admin authority | Passed |
| Authorized external Critical publication requires extra confirmation and becomes active without staff review | Passed |
| School activity publication enters pending review; human review publishes it | Passed |
| Authenticated local API and server-rendered portal for Human, AI and external accounts | Passed: HTTP 200 |
| Existing JWT after identity revocation | Passed: API 403, direct RLS returns no alert records, legacy Admin role becomes null |
| External account has no automatic NRCS staff profile | Confirmed by fixture creation and successful external-only flow |

Synthetic users were provisioned directly in the disposable Auth database with confirmed test-only addresses; no signup or invitation email was sent. School review used an explicitly synthetic no-match decision. This validates review authorization, not the unavailable CMS event-search integration.

## Disabled email checks

Both local application processes explicitly used `OFFICIAL_ALERTS_EMAIL_ENABLED=false`; NRCS also used `OFFICIAL_ALERTS_INVITATIONS_ENABLED=false`. Provider credentials were not supplied.

- `/my-krtr/alerts`: HTTP 404; browser visibly showed the not-found page.
- Enrollment/preferences and unsubscribe endpoints: GET and POST returned 404.
- Email delivery cron: supported GET returned 404. Unsupported POST returned framework 405 and performed no delivery.
- NRCS invitation sending: POST returned 404.
- No provider calls, subscriber enrollment, delivery activation or email backlog were exercised.

The browser also displayed the NRCS individual-account sign-in form. Authenticated portal checks used real-session HTTP/SSR requests. Full authenticated browser interaction, mobile/accessibility inspection and public carousel rendering against hosted staging remain uncompleted. The website local shell lacked CMS environment configuration, so unrelated shell/favicon requests logged missing-environment errors; these are not counted as successful website rendering checks.

## Production blockers

1. **Reproducible CMS baseline.** Recover/reconcile the historical schema so an isolated CMS database can replay successfully. Then apply the additive Official Alerts CMS migration and verify the real NRCS outbox → CMS receipt → public page/carousel path, replay handling and recovery. Current notices were canonical/queued only; website delivery was not attempted against production.
2. **Isolated hosted configuration.** Existing Vercel preview variables share entries with production, including database/service credentials and bridge origins. No branch-scoped acceptance configuration or Official Alerts bridge secret was present in the inspected inventory. Create dedicated preview scopes for both databases, canonical preview origins and a staging-only bridge secret; keep email/invitation flags explicitly false and omit provider credentials. Do not use the current shared preview values for acceptance writes. Hosted cron/runtime entitlement and recovery must also be verified; the inspected NRCS variables had no `CRON_SECRET`.
3. **Verified production account bootstrap.** Confirm exact human/AI account classifications and the verified human publisher UUID with its explicit publishing grant before the authority migration. Unclassified accounts lose elevated NRCS access by design. No production identity was inferred or changed during testing.
4. **Hosted end-to-end acceptance.** After the first two blockers are fixed, complete real browser authoring/review, public Critical prominence, expiration, outbox retries and schedule recovery. Test invitation redemption without sending mail before approving external onboarding. Production clearance depends on these checks passing.

Email-provider delivery and 5,000-recipient burst tests are deferred to the separate email activation release. They are **not blockers for a website-only release while email stays disabled**.

## Security advisory review

The NRCS branch security checks completed. They reported legacy anonymous SECURITY DEFINER helper exposure (11 findings), authenticated SECURITY DEFINER APIs (32 findings, including intentionally authorized APIs), and two legacy location helpers with mutable search paths. No blanket “clean” security assessment is claimed. Official Alerts mutation/context APIs revoke anonymous execution and the real authorization checks above passed. Triage the legacy findings alongside the release review; a finding count alone does not prove exploitability. [Anonymous function advisory](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [search-path advisory](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable).

## Test harnesses

`scripts/official-alerts-staging-acceptance.mjs` and `scripts/official-alerts-staging-flow.mjs` preserve the live Auth/API checks. They require an ignored `.codex-alert-acceptance-release.json` fixture containing the new isolated `project`, `publishableKey`, random `password`, and synthetic human/AI/external UUIDs. The Auth harness records sessions for the flow harness. Set `OFFICIAL_ALERTS_ACCEPTANCE_PROJECT` to the exact isolated reference; both scripts reject the known production projects. Provision fresh fixtures and the synthetic organization/membership before rerunning. No credential fixture is committed or retained from this run.
