# Chunk 6 verification — November 29, 2026

## Released

- Sales: `dpl_5ByFeLZ3LNhRdzxuj4bCi9Saf2xu`, READY,
  https://sales.krtrlocal.tv. 88 source/config/package files.
- Main/CMS: `dpl_4kFWUUW95URxryDrV3m6GqgpjPNp`, READY,
  https://www.krtrlocal.tv and existing district aliases. 188 files, including
  the two existing NRCS utility imports required by the root application.
- Source snapshots based on `be69bedac04801556ae3ea00331e9656ac937d5e` plus
  the local Chunk 6 changes. Deployment-only ignore override; repository path
  filters unchanged. No Git push. No NRCS deployment.
- Sales website migrations and CMS original-publication ledger applied. Remote
  migration versions match the CLI-generated local filenames.

## Automated and browser evidence

- Sales complete suite: 119 tests passed; production build/typecheck passed.
  Final website suite rerun after report-period changes: 8/8 passed.
- CMS publication-ledger/classification suite: 2/2 passed. Original publication,
  scheduled metadata, cancellation, frozen category and non-ambiguous mapping.
- Root production build passed. Article-cache integration passed, including real
  scheduled 60-second ISR negative-cache regeneration, root/district isolation,
  spoofed headers, NRCS publish/correction/withdrawal/rename and signed website
  selection → media → visibility event → click redirect through isolated fixtures.
- Browser fixture: article credit before media, story banner after media, both
  homepage slots and Calendar slot. Banner measured 900 × 100 desktop and
  295.2 × 32.8 at a 375-pixel viewport; no horizontal overflow. Logo 64 × 64;
  mobile flex shrinking was corrected. No real campaign or user media exposed.
- Production Postgres concurrency algorithm checked in an isolated private schema:
  six distinct database connections made 90 selections evenly across three
  advertisers (difference zero). Six concurrent same-ID retries produced one
  additional row and identical delivery IDs. Verification schema dropped and
  absence confirmed. No financial, invoice or live advertising records created.
- Eligibility tests cover unpaid and TEST exclusion, no historical catch-up,
  idempotency, changed-intake/withdrawal invalidation, original archive credit first
  read after term, Central midnight transition, metrics deduplication and future
  periods marked unmeasured.
- Root dependencies patched to Next.js 16.4.6; root npm audit: zero vulnerabilities.

## Live smoke checks

- Sales login 200; signed-out website report redirects to login. Unsigned website
  bridge request 401. No owner password or session used for automated checks.
- Canonical root (`www`) and DLPC: P01/P02/P03/P06 return 200 with JSON null and
  private/no-store. VS/BC P01 return the same. The apex preserves its existing
  redirect to www; direct API clients must use the canonical host.
- Main homepage, DLPC Calendar and a real published article on both root and DLPC
  returned 200. Existing article ID-to-slug redirects still work.
- Root/DLPC original-credit request returned 200/null for the pre-migration story;
  no retroactive paid credit invented. Retired legacy ad endpoint returns empty
  allsite/story/homepage fields and no-store.
- New public tables have RLS. No client write grants and no anonymous serving-RPC
  execution grants. Test-customer delivery count remains zero.
- Post-deployment error/fatal log scan for both releases returned no records.

## Limits and next acceptance

There are no eligible live paid campaigns to display. Null results validate the
connection and exclusion rules, not a live customer impression or Cloudinary ad
render. The full positive media/redirect flow and layout were verified with
isolated fixtures, not by changing TEST records into production. Authenticated
report/manager actions are permission-tested locally; Dan's live sign-in was not
used this chunk. New live bookings should receive ordinary readiness checks
before public fulfillment. No test charge, customer email, editorial publication
or commission entry was created for this verification.

Existing Supabase advisories about guarded definer functions and Auth leaked
password protection remain. Intentional private RLS tables have no client policies.
This is not a load test, proof of bot filtering or evidence of unique reach.

Next work package is Chunk 6B. NRCS Chamber controls remain enabled until that
separate handoff is deployed, verified and explicitly approved for retirement.
