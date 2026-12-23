# Community-first production release

The owner approved production deployment on December 23, 2026, after reviewing the homepage, calendar grid, and seasonal logo presentation.

Target: Vercel project `krtr-local-website` (`prj_vi6qnxnYxZIPfDdo0AR0FinX8fNh`), team `team_UQveg9jP53fvHVeENIfaBtOo`, GitHub `drichards-krtr/krtr-local-website`, branch `main`. The starting production deployment was `dpl_8qCCXf7T5Bx9EzssPZd7VhTZUvsX`, at commit `4ede51987e488d15f48bcf47b9e0615c441dc311`, matching the workspace baseline.

Database: KRTR Local CMS, `ewvmrjohrjsoyqogeowv`. These migrations were applied and verified:

| Migration | Hosted migration version |
| --- | --- |
| `homepage_module_sponsors` | `20261223145237` |
| `mykrtr_private_enrollment` | `20261223145251` |
| `restrict_homepage_module_sponsor_public_privileges` | `20261223145514` |

Public sponsor access is SELECT-only for active rows. Insert, update, delete, and truncate privileges are explicitly revoked from both public roles, including inherited Supabase default privileges. Service-role administration remains available. The table was created without sponsor records. The existing member count remains one, and delivery switches and trial dates were not changed. Authenticated/anonymous trial-enrollment RPC access is revoked; service-role access remains.

The first website deployment (`dpl_7rbzQ4KJ7iZhGzF1HuvGbsNzS8WT`, commit `6d71a30`) passed its build but failed the live homepage check because PostgREST returned a classification relationship as a single object rather than an array. The previous deployment was restored and its homepage verified as HTTP 200. The correction normalizes both relationship forms for category mapping and detailed classification display. The full homepage/calendar tests now exercise the production relationship shape. Sponsor tests also reproduce inherited Supabase privileges and verify that truncate is denied.

The corrected production build, homepage/calendar regression tests, private-access/database tests, and Chamber integration tests passed. The corrected candidate was tested with authenticated Vercel fetches against production data before promotion.

Final application deployment: `dpl_4m141hev7wX7RWU6RnVLsveQDDwb`, application commit `00dce9fb24c51e747d596f032ae86bca606b901e`, state READY. It was explicitly promoted after candidate validation. All five production domains map to it; the apex continues to redirect to `www.krtrlocal.tv`. There are no failed alias assignments.

Live verification passed:

- Homepage, calendar grid, Athletics/Union Schools filtering, News Archive, event submission form, an existing historical article, and the public La Porte City calendar API return HTTP 200.
- Legacy Share and Weather URLs redirect to the event form and homepage weather section respectively.
- MyKRTR trial entry displays the private participant sign-in screen. Anonymous CMS sponsor access redirects to CMS login.
- Existing Google Analytics remains enabled. No synthetic preview events or fixture content appear on the production pages.
- Root, DLPC, Vinton-Shellsburg, and Benton Community homepages respond correctly, preserving host-specific content.
- Browser checks confirmed working official weather alert details, all three source links in the current alert dialog, event artwork expansion, Escape dismissal, calendar-before-sidebar mobile ordering, no horizontal page overflow at 390px, and the current Christmas logo's original 4:1 proportions.
- No unhandled failures were found for the corrected homepage or tested routes. Subsequent checks of the VS/BC hosts logged handled Daily timezone lookup failures for their existing district configuration; their homepages still return HTTP 200 and hide the unavailable Daily module. The unchanged Daily eligibility logic was retained, and no district configuration or production rules were altered.

No real event submissions, email notifications, sponsor purchases, or editorial records were created for testing. Existing delivery schedules, newsroom operations, sponsor contracts, and logo records were not modified. Actual sponsor details and future invitation emails remain owner-managed through the reviewed controls/configuration.

The earlier preview report contains the existing lint-script and historical Phase 7 harness limitations. Those unrelated tooling issues did not prevent the validated production build or live release checks.

Weather status refresh follow-up: the tracker recovered from a partial retrieval, but the homepage weather module retained its initial server-rendered health for the lifetime of an open page. The module now reads the existing district-scoped tracker through an uncached public endpoint on mount, every minute while visible, and when returning to the foreground. Official alert details refresh with the status; genuine partial, stale, and unavailable states remain visible. This does not change NWS ingestion, leases, schedules, coverage approval, or database records. The production build, TypeScript check, public-refresh, weather-alerts, weather-pipeline, and community homepage regressions passed.
