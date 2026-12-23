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

The corrected production build, homepage/calendar regression tests, private-access/database tests, and Chamber integration tests pass locally. Production verification is in progress; the final deployment identity and results will be recorded here before delivery is marked complete.
