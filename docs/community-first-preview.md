# KRTR Local community-first preview

Implemented and reviewed on `codex/community-first-preview`. This document records the preview; see [the production release record](community-first-production.md) for the subsequent owner-approved deployment and database changes.

Review the running [local preview](http://localhost:3000). It uses clearly labeled synthetic events, reporting, weather, notices, and sponsorship. Restart the built preview with `node scripts/preview-community.mjs --production`, or omit `--production` for development with hot reload. `--minimal` starts without featured coverage, notices, Kickstart, or sponsorship. The preview uses a loopback PostgREST fixture, blocks external server requests, disables Google Analytics, and has no live submission or email connection. It is intended for presentation and interaction review, not for submitting real events.

The existing application now leads with community information and one shared agenda calendar. Desktop uses a roughly 71/29 calendar/sidebar split; mobile places the calendar before supporting modules. The navy/red palette, Montserrat typography, existing logo selection, and article presentation remain in use. No dependencies were added.

| Area reviewed | Existing architecture and resulting behavior |
| --- | --- |
| Public routing and chrome | Both `(public)` layouts and the host-scoped `public-cache`/`ArticleChrome` path were updated. Calendar query keys remain encoded in cache paths; new category/location keys are included. |
| Branding/navigation | “Your Community. Connected.” appears in the header, introduction, and DLPC default metadata, including inherited social/manifest/structured metadata. Navigation is Calendar, News Archive, Submit an Event, with the existing search utility retained. The logo returns home. |
| Official notices | Existing `publicOfficialAlerts`, carousel, legacy start/end handling, and `getPublicPriorityAlert` eligibility remain authoritative. Applicable notices appear below the header; missing notices add no section. No new expiration system was introduced. |
| Calendar | `CalendarPage` is shared by the homepage and `/calendar`; the embedded variant avoids nested main landmarks. Agenda is the default. Existing date ranges, grid/weeks, pagination, directions, classifications, event artwork, rich text, links, cancellation states, and deep links remain available. |
| Taxonomy | The legacy classification enum is `sport`, `extra_curricular`, `event_type`. The newer versioned taxonomy remains untouched. Athletics includes legacy sports flags/terms and School Athletics/Youth & Community Sports. School & Arts includes extracurricular terms and School Activities/Arts & Culture/Education & Learning. Other and unclassified events appear in Community. All includes every group. |
| Location | City matching supports La Porte City/Dysart. Union Schools matches existing school/geography/building metadata and legacy school-sports flags. Events with missing school metadata remain visible under All locations; no metadata was invented or rewritten. |
| Chamber | Existing `chamber_event_label`, amber borders, hosted/member text, associations, eligibility, Sales entitlements, expiration, and administration were preserved. The shared calendar displays these distinctions in both placements. No Dysart Chamber integration was added. |
| Event submissions | Existing `/calendar/submit` validation, image upload, NRCS `calendar_submission` intake, moderation, notification, and confirmation remain in place. `/submit-story` and its thanks URL redirect to the event equivalents. Historical records, administrative tooling, and internal story submission code were retained. |
| Weather | Homepage uses existing `getWeatherPageData`, observation/forecast sources, and stored official alerts. Native dialogs show source, area, effective period, description, and instructions. `/weather` redirects to `/#weather`. Weather processing and schedules were not changed. |
| Featured reporting | Only the existing manually selected `hero` story slot is displayed, after published-status/time checks. There is no recent-news fallback. Select or clear it through the existing NRCS Homepage lineup manager and deliver the lineup as before. Legacy CMS slot controls remain unchanged where enabled. |
| Kickstart | The existing `getLatestPublishedDaily` visibility query is unchanged: current district-local publication day, published NRCS source, and elapsed publication time. Existing Mux orientation/player behavior is reused. No older-edition fallback or operational change was added. |
| Sponsorship | Calendar retains Sales product P06, its serving/impression/click flow, and contract management. The owner-approved Kickstart setting is available at `/cms/module-sponsors`, guarded on page load and every save by `requireAdmin`. Inactive/missing sponsors render nothing. |
| Archive/publishing | `/news-archive` provides newest-first articles, search, category filters, advanced classification access, and pagination. Historical `/stories/...` URLs and tag routes remain. NRCS publishing, revisions, permissions, Assignment Desk, and newsroom infrastructure were not changed. |
| MyKRTR | Public trial recruitment was removed. Existing member accounts retain sign-in; new participants must be listed in server-only `MYKRTR_INVITED_EMAILS`. Eligibility is checked before generating or verifying a sign-in code. Protected invitation metadata permits assisted enrollment with existing consent validation. New database guards also close direct RPC self-enrollment. Existing entitlements, billing, preferences, records, and delivery schedules remain unchanged. |
| Analytics | The existing GA property/configuration remains the default. One delegated listener measures filters, event detail interactions, submission attempts, archive searches, and sponsor links; image expansion, weather opens, and Kickstart playback use explicit events. No synthetic page views were added. Fixture previews explicitly disable GA. Existing Sales measurement remains authoritative for its placements. |

Two database changes are included:

- `20261223000100_homepage_module_sponsors.sql`: one small district/module sponsor table, with name, optional HTTPS logo/link, and active status. Public roles can read active rows only; writes use the existing admin/service path. This implements the sponsor setting approved during the assignment.
- `20261223000200_mykrtr_private_enrollment.sql`: preserves the preference function’s validator/consent/audit behavior while requiring an existing member or protected invitation metadata. Removes public/authenticated execution of the historical trial-enrollment RPC, retaining service-role access. It changes no operational delivery switches, dates, schedules, or entitlements.

These migrations must be exercised in a nonproduction database before any approved release. Apply them before enabling the corresponding production code. There are no destructive migrations or changes to calendar, Chamber, newsroom, weather, or article schemas.

Validation completed:

| Check | Result |
| --- | --- |
| Production build and TypeScript | Passed. Next.js reports the repository’s existing React 18 deprecation warning. |
| `tests/community-first.cjs` | Passed: shared calendar, categories/locations, Chamber/member distinction, image/dialog markup, featured/empty states, notices, video placement, sponsored/unsponsored states, cache keys, event intake validation and confirmation. |
| `tests/community-kickstart.cjs` | Passed against the existing visibility function: current-day NRCS publication only; no draft, future, manual, or historical fallback. |
| `tests/community-private-auth.cjs` | Passed: outsiders are denied before account creation or OTP verification, unrelated Auth accounts are denied, existing participants retain access, invitations preserve metadata, and origin checks remain. |
| `tests/community-private-database.mjs` | Passed in isolated PostgreSQL/PGlite: direct enrollment is denied, explicit consent still applies, existing preferences/entitlements are preserved, operational settings are unchanged, sponsor RLS and URL constraints hold. |
| `tests/chamber-admin.mjs` | Both integration tests passed, including real Sales/CMS/NRCS database projection, hosted/member display, membership changes, contract expiry, scope protection, and retry behavior. Test component mocks were updated for the extracted image/dialog components. |
| `tests/article-cache.cjs` | Passed against a production Next server and isolated HTTP fixtures: HTML/RSC/metadata, host isolation, publishing/correction, root/district invalidation, rename/ID redirects, withdrawal, sponsor selection/media/impression/click, and scheduled publication becoming visible after the real ISR boundary. Its homepage fixture now explicitly assigns a hero instead of assuming automatic recent-news promotion. |
| Existing targeted regressions | Passed: `public-cache.cjs`, `navigation-story-filter.cjs`, `event-cancellation.mjs`, `content-taxonomy.mjs`, `content-taxonomy-ui.mjs`, `weather-alerts.cjs`, `weather-observations.cjs`, `official-alerts-core.mjs`, `official-alerts-ui.mjs`, `official-alerts-authority.mjs`, and `official-alerts-public-database.mjs`. |
| Browser review | Desktop and 390px mobile; calendar precedes sidebar, no horizontal page overflow, mobile navigation, date/category/location filters, preserved calendar grid/event dialogs, native weather/image dialogs and Escape dismissal, active and absent modules, archive/article navigation, private trial entry, and Share/weather redirects. Preview GA scripts were confirmed absent. |
| Lint | Blocked by the existing `npm run lint` script calling `next lint`, which the installed Next.js no longer provides. No ESLint dependency/configuration exists in this package. |
| Historical Phase 7 harness | `phase7-publications.cjs` stops in its existing TypeScript loader with `Cannot find module './sharedContentTaxonomy'`. The production-server publishing/cache integration above passes. The unrelated harness was left unchanged. |

Review limits and owner decisions:

- Provide the approved replacement logo with the new tagline, plus an updated square social-sharing asset if desired. No existing logo was redrawn, cropped, or modified. The old tagline inside existing artwork remains until replacement assets are supplied through the existing logo workflow.
- Confirm or clear the existing NRCS hero selection before release. There is no existing featured-story expiration field, so automatic expiration was deferred; manual clearing and withdrawal work through the existing workflow.
- Enter actual Kickstart sponsor information and confirm active Calendar P06 agreements in Sales. No live sponsor records were changed.
- Supply the private assisted-onboarding email list through server-only configuration. Existing member records are treated as existing participants; review that list if historical public signups should lose access. Public launch remains a separate decision.
- Live database-managed About/Advertise copy and logo records still need owner review for any old positioning or recruitment text; the fixture preview does not inspect production CMS content.
- Live uploads, notification delivery, authenticated CMS sponsor saves, and actual Mux playback were not exercised against production services. Submission routing/validation, publishing, sponsor policies, and access checks were tested with isolated fixtures. No misleading public content was created.
- Legacy library/event records without Union school metadata may require the All locations filter. This is preserved missing data, not a schema reduction.
- Lint modernization and repair of the historical Phase 7 test loader are separately deferred tooling work.
- Newsroom shutdown, worker changes, Kickstart production changes, new services, billing/advertising infrastructure, and future Chamber integrations remain out of scope.

Owner approval was received on December 23, 2026. Production release verification is tracked in the separate release record.

Files added or modified for this delivery:

- `.env.example`
- `app/(public)/calendar/submit/page.tsx`
- `app/(public)/layout.tsx`
- `app/(public)/news-archive/page.tsx`
- `app/(public)/submit-story/page.tsx`
- `app/(public)/submit-story/thanks/page.tsx`
- `app/(public)/weather/page.tsx`
- `app/api/mykrtr/auth/route.ts`
- `app/api/mykrtr/v1/route.ts`
- `app/cms/(protected)/module-sponsors/page.tsx`
- `app/globals.css`
- `app/layout.tsx`
- `app/my-krtr/layout.tsx`
- `app/my-krtr/trial/page.tsx`
- `app/sitemap.ts`
- `components/MyKrtrAccount.tsx`
- `components/cms/CmsShell.tsx`
- `components/public/AlertBanner.tsx`
- `components/public/ArticleChrome.tsx`
- `components/public/EventDetailsDialog.tsx`
- `components/public/EventImage.tsx`
- `components/public/Footer.tsx`
- `components/public/Header.tsx`
- `components/public/HeaderView.tsx`
- `components/public/HomePageContent.tsx`
- `components/public/ModuleSponsor.tsx`
- `components/public/MuxPlayer.tsx`
- `components/public/PublicInteractions.tsx`
- `components/public/SalesPlacement.tsx`
- `components/public/WeatherSummary.tsx`
- `components/public/pages/CalendarPage.tsx`
- `docs/community-first-preview.md`
- `lib/communityCalendar.ts`
- `lib/dailys.ts`
- `lib/districts.ts`
- `lib/mykrtr/privateAccess.ts`
- `lib/mykrtr/server.ts`
- `lib/publicCacheRouting.ts`
- `lib/publicNavigation.ts`
- `scripts/community-preview-preload.cjs`
- `scripts/preview-community.mjs`
- `supabase/migrations/20261223000100_homepage_module_sponsors.sql`
- `supabase/migrations/20261223000200_mykrtr_private_enrollment.sql`
- `tests/article-cache.cjs`
- `tests/chamber-admin.mjs`
- `tests/community-first.cjs`
- `tests/community-kickstart.cjs`
- `tests/community-private-auth.cjs`
- `tests/community-private-database.mjs`
- `tests/fixtures/community-preview.cjs`

Owner review follow-up (December 23):

- Reworked the calendar grid into consistently bordered event cards, with separate time/title/location lines, readable date headers, a Today marker, clear empty days, and compact artwork. Fixed the inline event-link rendering that fragmented Chamber borders across wrapped text. Desktop weeks scroll within their own keyboard-focusable region; mobile days stack at full width.
- Confirmed the current public CMS header selection is the Merry Christmas asset. The preview now shows that header artwork instead of a square social graphic. Production continues to resolve active scheduled/default logos through the existing CMS controls at `/cms/logos`; no logo records or management behavior were changed. Header images retain their original aspect ratio with automatic width/height, bounded by the existing recommended 480 by 120 format and the available mobile width. Assets are not cropped or transformed.
- Re-ran the production build/type check, shared-calendar regression suite, and Chamber integration tests successfully after these changes.

Browser verification for the follow-up confirmed full-width stacked cards at 390px, accessible image expansion and Escape dismissal, keyboard horizontal scrolling on desktop, and no page overflow. The current Christmas artwork is 960 by 240 pixels; the desktop header displays it at 480 by 120 and mobile scales it proportionally, preserving the original 4:1 aspect ratio. The source asset and CMS logo selection/scheduling logic are unchanged.
