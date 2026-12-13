# Infrastructure remediation — December 6, 2026

## 1. Security audit and remediation

Baseline: HEAD a60c10dec81ed9dc197138150ca4ef0385fd9929 with substantial pre-existing modified/untracked work. Website production baseline observed: dpl_BsDyY5KC3ES2GshjyZvGTLFTgEfE. No new Git branch created. Source work outside this assignment is preserved.

### Confirmed authorization defects

- CMS `purge_old_nomination_submissions()` was executable by anonymous and ordinary signed-in users with no internal authorization, allowing unauthorized invocation of the 365-day retention deletion. No exploit against production data was attempted. Added an admin/service-role check, removed anonymous execution, retained authenticated admin and server callers. The retention period and deletion target are unchanged.
- CMS legacy `increment_ad_daily_impressions(date,uuid[])` had anonymous/authenticated execution despite its original migration specifying service-only access. It could accept arbitrary valid ad IDs and dates. Restored service-only execution; current Sales signed-bridge measurement and historical records are unchanged.

### Unnecessary exposure and hardening

- Removed direct client execution on four CMS trigger functions and the NRCS invitation-backed signup trigger. Trigger invocation remains operational without direct execution grants, demonstrated in isolated Postgres.
- Pinned empty search paths on two pure NRCS location-normalization functions; verified output is unchanged.
- Replaced the Official Alerts subscription ownership predicate with an equivalent statement-level `auth.uid()` subquery. No enrollment/delivery activation.

### Intentional protected functionality retained

- CMS `is_admin()` and Chamber computed labels remain callable where required by public RLS/computed fields. Membership enrollment/preferences validate verified identity, ownership, consent, accepted fields and server-owned entitlements.
- NRCS role/profile/district helpers support RLS; user administration enforces human Admin, current MFA, explicit permissions, protected owner/last-admin constraints, and AI hard caps. Official Alerts retain human/MFA/organization/type/Critical/review authority.
- Sales invitation lookup requires a valid expiring token hash and valid inviter; public tracking functions require a server credential. Authenticated Sales APIs use permission helpers and wrapper-delegated authorization. No broad permission revocation was performed.
- Inspected CMS client-accessible tables all have RLS; consumer profiles default to non-admin and admin writes remain protected. CMS consumer identity and NRCS/Sales identity systems are separate.

### Remaining recommendations, not confirmed vulnerabilities

- Leaked-password protection is disabled in all three projects. It applies to staff/Sales password creation or changes, not the consumer email-code flow. Enabling changes authentication behavior and potentially plan availability: left unchanged pending publisher approval and account entitlement verification.
- Multiple permissive policies reflect intentional public reads plus protected admin/other access paths. Do not merge/remove indiscriminately. CMS and NRCS still have these performance warnings; NRCS/Sales also have statement-level auth evaluation opportunities. They are not demonstrated escalation defects.
- This was a targeted audit, not an exhaustive penetration test of every application route or authenticated browser workflow.

### Verification and production status

Both narrow migrations were applied successfully through Supabase to CMS and NRCS, with five-second lock timeouts. Production function grants, search paths, policy and unchanged membership/official-email gates were read back. A read-only transaction using an ordinary authenticated-role context was denied cleanup with SQLSTATE 42501; no records were deleted.

Isolated tests passed: new infrastructure-security test (anonymous/member denial, admin/server retention, trigger execution without direct grants, normalization), existing membership database and billing integration tests, NRCS granular permissions and MFA, Official Alerts authority and disabled-email API gates, and eight Sales website/bridge tests. No real emails, warnings, payments or user accounts were created by these tests.

Post-migration advisor coverage: security/performance/health complete. CMS anonymous-definer warnings decreased 8→2; authenticated-definer 11→6; subscription initplan warning removed. NRCS anonymous-definer 4→3; authenticated-definer 47→46; mutable-search-path warnings removed. Remaining guarded warnings are documented, not claimed eliminated.

Files: `supabase/migrations/20261206200000_targeted_function_security.sql`, `supabase/nrcs/migrations/20261206200100_targeted_function_security.sql`, `tests/infrastructure-security.mjs`. Provider migration versions may differ from local filename timestamps; migration names identify the applied changes. No application deployment was required for this database-only item.

Rollback: retain the authorization fixes. If a legitimate cleanup caller fails, verify its identity and restore only its required grant/guard path; do not restore anonymous cleanup or client ad-counter access. Existing retention records, membership settings and permission tables were not migrated. Trigger execution can be checked without changing real account factors. Pure normalization search-path settings and the equivalent subscription predicate can be reverted independently if an unexpected compatibility issue is established.

Official-alert email enrollment/delivery remain false; January trial dates, eligibility/launch gates and sending configuration are unchanged. No new subscription, paid feature or recurring service was enabled.

Sources checked: https://supabase.com/docs/guides/observability/advisors and https://supabase.com/docs/guides/auth/password-security .

## 2. Weather alert geographic coverage

Confirmed: the old alert query used a single DLPC point (42.4928,-92.3426), which NWS identifies as Waterloo. Filtering county text after retrieval did not expand coverage. It could miss a warning over Dysart or another part of Union CSD and did not preserve complete descriptions/instructions or source-health distinctions.

Dan explicitly approved the union of the current Iowa Department of Education Union CSD boundary and incorporated La Porte City/Dysart city limits, with no radius or neighboring-county expansion. Snapshot provenance and retrieval time are in `lib/weather/coverage.json`; its DLPC entry is approved. Future VS/BC school geometries are candidates only, marked unapproved, and cannot silently become alert coverage.

The matcher uses actual polygon intersection, including multipolygons, holes and boundary contact; missing polygons use official NWS affected-zone geometry/UGC identifiers. An intersecting warning polygon takes precedence over broader county/zone labels. Repeated identifiers are deduplicated. Original NWS area text, description, severity and instructions are retained, with attribution. Unknown/missing geographic evidence results in partial health rather than a verified all-clear.

Sources: https://educate.iowa.gov/pk-12/district-maps ; https://services.arcgis.com/vPD5PVLI6sfkZ5E4/arcgis/rest/services/CurrentIowaSchoolDistricts/FeatureServer ; https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer/4 . Snapshot must be reviewed when published boundaries change; it is not silently redownloaded on each page view.

## 3. Observed current conditions

Confirmed: old temperature/condition used the first hourly forecast period, while humidity/feels-like used an unchecked first station. Current code ranks up to three NWS-listed stations within 80 km of each existing configured weather point, accepts temperature observations up to 90 minutes old with a five-minute future-clock tolerance, and tries alternatives on missing/stale values. Station name and observation timestamp are visible. Observation values are never mixed with forecast humidity/feels-like.

Existing configured forecast points are unchanged: DLPC is the Waterloo regional point (nearest listed KALO); VS is near Vinton; BC also currently maps near Vinton (nearest listed KVTI). The site explicitly calls these regional station observations, not exact measurements throughout a school district. NWS live checks showed KVTI temperature missing while KALO/KIIB had measured temperatures; missing-value fallback is necessary. Choosing a different forecast reference point is a separate publisher decision, not implied by the approved alert polygon.

If no reliable station is available, a currently applicable hourly forecast period is explicitly labeled forecast, with no observation timestamp; otherwise current conditions are unavailable. Forecast/observation requests use a shared Next Data Cache (five minutes), point/station discovery one day. All remote NWS URLs are HTTPS host-validated, with request timeouts.

## 4. Forecast truncation

The old ten-period cutoff corresponded to an explicit five-day presentation, so it was intentional rather than random. Live NWS returned 14 day/night periods. There is no technical/request-cost need to discard the final four: retain all unexpired source periods and label the existing card list “Extended Forecast.” Source daytime/nighttime labels and Central date formatting remain intact. This adds no new forecast request, radar, hourly dashboard or unrelated feature.

## 5. Durable NWS alert lifecycle foundation

Additive CMS migration `nws_alert_tracking` is installed **disabled**. Private RLS-enabled tables: `weather_ingestion`, `weather_alert_records`, `weather_alert_versions`. Service-only claim/finish RPCs enforce exclusive two-minute leases, minimum 60-second attempt spacing, bounded exponential outage backoff, validated atomic batches and a final enabled/lease check. The public read RPC returns only district-eligible public NWS content and sanitized health; raw tables are not client-readable.

One website cron polls Iowa active alerts plus overlapping recent official history. The same approved matcher prepares district applicability. Stable identifiers, canonical payload/material hashes, raw revisions/references, initial/update/correction/cancellation classification, original text and lifecycle timestamps are retained. References supersede/cancel predecessors; records missing from an active snapshot become unconfirmed, never implicitly cancelled. Outages retain previous records. Source expiration is distinct from explicit cancellation. Reads exclude known-ended records while reporting stale/incomplete source health.

Retention: inactive records and revision payloads older than 90 days are cleaned in bounded batches during successful ingestion. Active records remain available. Initial history lookback is six hours; recovery overlaps five minutes and caps lookback at six days. This does not promise reconstruction of alerts outside the source’s available history or preservation beyond 90 days.

The website reads the durable snapshot, not a per-user NWS alert poll. Weather bypasses cached HTML output so freshness is checked on page requests; forecast/observation data remain shared-cached. `/api/weather/cron` uses the existing `CRON_SECRET`, independently of the membership schedule. No push, email, AI worker or new paid service is present.

### Weather verification and rollout status

Local production build and TypeScript passed. Unit/integration checks passed for geometry/holes/zone fallback, complete source text, expired/exercise rejection, stale/partial status, fresh/missing/stale observations, alternate-station selection, explicit forecast fallback, all 14 periods, deterministic hashing/references, cron denial before work, lease exclusivity, duplicate revisions, invalid-batch rollback, kill switch, cancellation vs expiration, disappearance and outage preservation. Existing public-cache and membership/alert authority regressions also passed.

An isolated 280-file website candidate was reconstructed from the existing release snapshot. All 246 source files exposed by the provider’s partial production tree matched the baseline SHA1s; the remaining source comes from the retained exact release payload, not the dirty worktree. Twelve reviewed weather/routing/cron files differ. Root package/dependencies and all unrelated production files are retained.

First protected preview `dpl_FvvhBXehjwWSHz6sNzEftPxMi44c` is READY. Hosted checks showed measured KALO conditions and timestamp, full extended forecast, unavailable tracker messaging without false all-clear, weather cron 401, membership API 401, and disabled Official Alerts email cron 404. The final candidate adds tested normalization of reference URLs; its deployment is recorded in the release completion update below.

The user approved production release on December 6, 2026. The tested changes are now live and the shared tracker is enabled. No fake warnings or outbound notifications were generated.

Final candidate `dpl_6fyYYYfBGtPbuqSsGb7pqFwUUTJz` is READY: https://krtr-local-website-20lzb5xgz-daniel-richards-projects-90838bb6.vercel.app/weather . Exact-candidate hosted checks passed: weather 200 with observed conditions, Waterloo station, extended forecast and unavailable tracker status; unauthenticated weather cron 401; membership API 401; disabled Official Alerts email cron 404. Production baseline remains `dpl_BsDyY5KC3ES2GshjyZvGTLFTgEfE`. Final production-release approval requested after these checks, separate from the already approved geographic policy.

### Production release and live verification

Final production deployment: `dpl_6H3FJZRCSNgzGcQuAjavpJfnaEeT`, READY, Next.js, source baseline commit `a60c10d` plus the isolated twelve-file weather overlay. Live URL: https://dlpc.krtrlocal.tv/weather . No Git commit was created and unrelated dirty work was preserved.

A concurrent billing-runtime configuration deployment (`dpl_5dUMhfTFE8iQBouVmQVXraZWyBJZ`) superseded the initial weather deployment. Its 246 provider-visible source files matched the retained baseline without differences. The final weather release was rebuilt against the current project configuration to preserve that work. Public aliases were verified against the final deployment rather than assuming READY meant it was serving production.

The natural Vercel cron successfully claimed and completed ingestion at **10:46:30–31 AM CST, December 6, 2026**, with fresh source time 10:46:30, zero failures and no partial result. A subsequent scheduled ingestion succeeded at **10:48:30 AM CST**, again fresh with zero failures. The schedule runs each minute; the minimum 60-second claim interval can skip a tick when scheduler jitter makes it slightly early. The public page displayed the check time and the approved-area no-active-alert message. Independent NWS Iowa active-feed check returned zero alerts, consistent with zero stored records/revisions. Positive warning/update/cancellation cases were verified in isolated tests; no active production warning was available to exercise them live.

Live HTTP checks: DLPC, VS and BC weather pages 200 with observed conditions and extended forecasts; DLPC showed all 14 source forecast periods, including Saturday Night. KALO observation temperature 6.7°C (44°F) and timestamp 9:54 AM CST matched live NWS data. Forecast data is shared-cached; station observation revisions can differ within the five-minute cache window. VS/BC alert coverage remains unapproved and explicitly unavailable. Home, calendar, subscription page and public Official Alerts active API returned 200. Anonymous weather cron and membership API returned 401. Official Alerts email enrollment and cron routes remained 404; public Official Alerts active API remained no-store.

Full-row configuration fingerprints before/after match for both membership and Official Alerts email settings. January trial settings and paid-launch holds remain unchanged; email enrollment/delivery remain false. All three tracker tables have RLS enabled and no anon/authenticated SELECT privilege; anon cannot claim ingestion. Only the intentionally narrow public status RPC is client-executable.

Post-migration CMS advisors completed security/performance/health checks. The new public status reader adds one expected anonymous/authenticated SECURITY DEFINER warning (counts now 3/7), reviewed because it intentionally returns only public district content and health while hiding raw tables. Existing multiple-policy warnings (184) and leaked-password-protection recommendation remain documented above. Initial final-deployment error/fatal runtime-log scan found no entries; this is a short release-window check, not a long-term reliability claim.

Rollback: disable `weather_ingestion.enabled` first, then restore website deployment `dpl_5dUMhfTFE8iQBouVmQVXraZWyBJZ` after checking that it is still the appropriate baseline; this preserves the concurrent billing configuration release. Keep additive tables and source history. Do not touch membership/official-email gates or security fixes. The prior site's point-only alerts return if the old weather implementation is restored; disclose that limitation during rollback.
