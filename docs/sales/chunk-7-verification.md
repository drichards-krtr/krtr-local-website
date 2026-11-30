# Chunk 7 verification — November 29, 2026

## Automated checks

- Sales test suite: 157 passing tests, including 16 broadcast tests.
- Two root website publication/classification checks pass, including consistent
  Sports Leagues sponsorship classification between website and NRCS.
- Sales, NRCS and root/main-site production builds pass locally.
- Broadcast fixtures cover exact-body/freshness authentication, malformed input,
  unpaid/test exclusion, stable IDs and episode order, private role boundaries,
  current acknowledgements, duplicate publication reports, first-position
  rotation, missing-copy/graphic detection, recovery, retained historical media,
  truthful publication exceptions, artwork-fetch failure feedback to Sales,
  manager notice deadlines, unchanged commission allocations, visual-only
  coverage, approved rundown ordering and frozen historical evidence.
- The optional pre-existing NRCS phase5 graphics browser script could not run
  because this checkout has no Playwright dependency. This script is not counted
  as a passing check. The existing graphic renderer was not changed.

## Applied database changes

Sales migrations `20261129183358_nrcs_fulfillment.sql` and
`20261129185704_broadcast_acknowledgement.sql` and
`20261130030054_broadcast_manager_notice_deadline.sql`; NRCS migration
`20261129183401_sales_fulfillment.sql`. Hosted migration versions are aligned with
these local filenames. The explicit DLPC show/program link is recorded with Dan's
owner identity. No studio, signature, payment, customer delivery or commission was
fabricated.

New public tables use RLS. Anonymous callers cannot prepare Sales production
instructions or restore NRCS material. Authenticated clients cannot forge
handoff acknowledgements or receive/replace trusted NRCS instructions. Private
service-only state has RLS and no client policies. Existing security advisories
remain; the new service-only private tables account for additional informational
no-client-policy entries.

## Connected release checks

Commit `0bc9fad7de24fbb01cc62660103a39ccb7b907f2` deployed successfully:

- Sales: `dpl_HH4F1wnYvP3NFVmeQsZefNMyNfYM`.
- NRCS initial release: `dpl_8Jr7omJL5tHxUt8bMDcDuGQN38sT`.
- Root/CMS: `dpl_ASoSRH6SY55mVEqTFVcRiqKn46Kg`.

Final source releases based on that commit plus the remaining local changes:

- NRCS dashboard queue and explicit exception labels:
  `dpl_7tZg6yVUQDpH3YQmFCuFaEMaLqBm`, READY on `nrcs.krtrlocal.tv`.
- Final NRCS artwork-failure feedback release:
  `dpl_Hdu9d9cEXyo7MzyrPqgSup3XBRKw`, READY on `nrcs.krtrlocal.tv`.
- Root episode pages plus Sports Leagues category consistency:
  `dpl_Bj1apf7DqyftLUFvoSabUHPacygW`, READY on the existing public domains.

The first explicit NRCS source build (`dpl_AMszSZjrfQ6aTy5Vo6xPxFf3gRAn`)
failed before compilation because its lockfile lacked an optional Floating UI DOM
dependency. The lockfile was repaired; `npm ci --dry-run` then passed and the
replacement builds succeeded. No existing pinned package version changed.
All 29 existing NRCS public graphics are included in the source snapshot.
Repository ignore commands remain unchanged; the explicit source releases
bypass the ignore step only for their intended builds.

Live checks:

- Authenticated Sales work-list request: 200, empty.
- Authenticated DLPC placement preparation: 200, mapped to the expected show/date,
  empty placements.
- Authenticated NRCS synchronization, including its own request back to Sales:
  200, one episode checked, zero failures.
- Repeated the signed synchronization against the existing published November 20
  edition. Full rundown row-count and content digest were identical before/after;
  unrelated editorial material was unchanged.
- Unsigned Sales/NRCS integration requests: 401.
- Sales Broadcast page redirects unauthenticated requests to login.
- Unsigned CMS episode-status request: 401.
- Existing published November 20 Morning Kickstart episode: public episode page
  200, expected title and Mux player markup.
- Unpublished November 23 episode: public episode page 404.
- Production Sales placements/deliveries and NRCS placements/bindings remain zero;
  test-customer broadcast count remains zero.
- Error/fatal runtime scan on all three initial releases returned no records.

## Limits

There is no eligible live paid broadcast campaign yet. Positive paid handoff,
recovery, publication and finance isolation were exercised in local database
fixtures; the live empty handshake confirms connectivity and access boundaries.
Authenticated producer/manager screens still need ordinary owner review and the
first real-booking acceptance described in chunk-7-setup.md. No customer email,
real charge, public test placement or editorial publication was created for these
checks. This is not a load test or final-video inspection.
