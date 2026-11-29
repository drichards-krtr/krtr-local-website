# Chunk 6B verification — November 29, 2026

## Release record

- Main/CMS `dpl_2iyZW1NL4ohjHa3ahRmLRm8rqFyS`: READY, existing canonical
  www and district domains retained. Source snapshot: 188 files.
- Sales `dpl_4XxmjNZXaheG1TfxLqRsCECiKN4v`: READY at
  https://sales.krtrlocal.tv. Source snapshot: 95 files.
- Based on local checkout `be69bedac04801556ae3ea00331e9656ac937d5e` plus
  uncommitted Chunk 6/6B changes. No Git push; deployment-only ignore override.
  Repository path filters unchanged. NRCS not deployed.

## Passed verification

- Full Sales suite: 123 tests passed, including real PostgreSQL owner, assigned
  district manager, regional manager, salesperson, customer, producer, inactive
  user and anonymous permission cases. Sales production build/typecheck passed.
- New CMS suite: 2 tests passed. Actual migrations exercise identity preservation,
  duplicate names, checked saves, retry receipts, stale-revision conflict, legacy
  NRCS changes invalidating stale Sales edits, out-of-scope rejection and rollback
  on unknown districts. API tests verify auth, checked Sales versus legacy NRCS
  dispatch, error status and affected cache scopes.
- Positive isolated journey uses the Sales save contract and fetch wrapper, actual
  CMS API handler and SQL migrations, NRCS catalog GET and event-receiving SQL, and
  the actual React Calendar page rendered as HTML. It verifies both hosted/member
  labels; list/grid/selected-event detail gold treatment; rename; independent
  district activation; account deactivation/reactivation; event highlight removal;
  preserved CMS projection identity; and no contacts/notes in catalog/public HTML.
  Fixtures simulate PostgREST's naive timestamp serialization.
- Existing Phase 9 PostgreSQL suite passed: Chamber eligibility, district moves,
  retained coverage, rename, removal and permissions plus editorial publication
  identity/retry/rollback/regression checks.
- Public-cache suite passed: DLPC invalidation expires DLPC and global fallback
  tags; failed saves do not invalidate; successful CMS saves refresh scopes.
  Retired advertising endpoint assertions were updated to the Chunk 6 behavior.
- Main production build passed. `git diff --check` passed.

## Hosted checks

- Authenticated dedicated CMS bridge GET: 200/no-store, one existing account,
  all three CMS district keys, revision present and original account UUID intact.
  Only counts and identity verification were printed, not private contacts/notes.
- Owner permission RPC returned owner=true and mapped Sales district dlpc.
- Real service-role checked save succeeded inside a transaction that was rolled
  back; no test account, coverage, mutation receipt or public event persisted.
- CMS account/coverage counts remain one each. Anonymous catalog execution denied;
  private mutation receipt table has RLS and no public/client grants.
- All three new Sales paths redirect signed-out requests to login (307).
- Both deployments' error/fatal runtime-log scans returned no records.
- Security advisors retain existing guarded definer/Auth password warnings. New
  private receipt storage is RLS-protected and service-only; no new anonymous
  admin function access. The new guarded authenticated scope RPC is intentionally
  callable by signed-in users and returns only current authority.

## Remaining acceptance and cutover

Windows browser inspection was stopped by the Computer Use URL policy because
the open Firefox browser is unsupported. No authenticated live browser form save
was performed, no live event was published and NRCS administration was not retired.
The isolated end-to-end journey is evidence of the implementation, not a claim
that Dan's live owner UI session has been accepted.

Dan should confirm the existing Chamber opens in Sales and review an authorized
edit. Then obtain explicit retirement approval and perform the coordinated flag
cutover described in `chunk-6b-setup.md`. Final event-editor and calendar regression
remains part of Chunk 10 as well. No Stripe, invoice or commission changes.


## Owner acceptance and added commercial scope

Dan confirmed the existing Chamber opens and displays correctly in Sales on
November 29, 2026. This satisfies the existing-account display acceptance check;
it is not approval to retire NRCS administration.

Dan requires Chamber Highlights to be integrated into the overall sales pipeline
before Chunk 7. The administration-only release did not include a priced product,
quote/agreement/invoice flow or payment/term-controlled coverage. See
`chamber-commercial-integration-plan.md`. Commercial rules are awaiting Dan
confirmation; no price, commission, paid status or legacy term is inferred.
