# Chunk 6B — Chamber administration

Implemented and deployed November 29, 2026. Sales → Chamber Event Highlights
(`/chambers`) lists, creates and edits the existing CMS Chamber accounts. CMS
remains authoritative; no Chamber account or coverage copy is stored in Sales.
Existing account UUIDs and coverage identities remain unchanged. No Chamber
catalogue SKU, billing, invoice or commission policy was added.

## Authorization approved by Dan

Owner plus scoped district/regional Sales Managers only. Every page read and
server action checks current database permissions using `sales_chamber_admin_scope`.
Salespeople, customers and production-only identities get no Chamber authority.

The explicit mapping uses identical known district keys in both systems. CMS has
`dlpc`, `vs`, `bc`; Sales currently configures only `dlpc`. Managers can administer
only mapped active Sales districts they manage. Owner can handle CMS-only districts;
no missing Sales districts or regional assignments are manufactured.

A manager sees accounts associated with their districts, with only their coverage
rows. Private contacts/notes and shared account edits require management authority
over every associated district, including inactive retained coverage. Partial
managers can update their coverage while hidden districts and account details are
preserved server-side. Account-level name/city/status/contact changes on cross-scope
accounts require complete authority or owner handling.

## CMS contract extension

All Sales reads/writes use the canonical server-to-server CMS API
`https://www.krtrlocal.tv/api/nrcs/chambers`. Private administration responses are
no-store. Fetches use a ten-second timeout and refuse redirects.

GET admin catalog now uses one SQL snapshot and includes numeric account `revision`.
Sales POST sends the existing full account/coverage shape plus:

- `expected_revision`: revision read when editing; null for a new account.
- `request_id`: stable UUID for this save intent, retained across failed responses.
- `allowed_districts`: freshly checked manager scope; null only for owner.

CMS checks revisions and scope atomically under a per-account lock shared with
legacy NRCS saves. Account and coverage changes increment the revision. Conflicts
return 409 rather than overwrite another administrator's work. Successful save
receipts are retained privately by request ID so a lost response can be retried
without duplicate creation. Reusing a successful ID for different changes fails.

Sales merges only authorized coverage changes into a fresh complete map. Existing
out-of-scope coverage cannot be omitted or altered. A false option for a district
never previously associated does not create a new association. Previous inactive
rows remain retained. Duplicate display names are allowed. New account identity
and save identity are generated once per mounted form and retained for retries.

NRCS uses its unchanged legacy admin POST and public-only catalog GET contract.
Existing event assignments, publishing and public gold labels/borders remain in
place. CMS save receipts continue invalidating all associated district caches;
DLPC invalidation also expires root/global fallback caches.

## Production setup

Already configured; Dan does not need to add settings for this release.

- Sales: Sensitive Production `SALES_CMS_CHAMBER_API_SECRET`; non-secret
  `SALES_CMS_CHAMBER_BASE_URL=https://www.krtrlocal.tv`.
- Main/CMS: matching Sensitive Production `CMS_SALES_CHAMBER_API_SECRET`.
- Dedicated random credential, independent from NRCS publication and website-ad
  credentials. It stays server-only and is not written to source or browser data.
- Sales migration: `20261129165023_chamber_admin_scope.sql`.
- CMS migration: `20261129165020_chamber_concurrency.sql`.
- Both applied; hosted migration versions aligned with local CLI-generated names.

CMS original account `8ace17ca-1f2c-4b77-a8e5-b2279a857253` remains present with
active DLPC coverage. No existing account details or event assignments were
modified for automated testing. A service-role save verification was rolled back.

## Review and retirement

NRCS administration is still enabled; NRCS was not redeployed. Sign in as owner,
open `/chambers`, and confirm the existing La Porte City account and coverage load.
Review an ordinary authorized edit before approving the final retirement. No
production fixture account needs to be created just to prove the feature.

After authenticated UI acceptance, request Dan's explicit approval to set
`NRCS_CHAMBER_ADMIN_ENABLED=false` on both NRCS and main/CMS and redeploy those
projects. Then verify NRCS navigation/admin page/action/admin GET/POST are disabled;
Sales admin still works; NRCS catalog GET still works; and event highlights can
still be assigned, removed and published. Retain the original IDs and all data.
Rollback is flag=true on both projects plus coordinated redeploys.

The staged retirement gate is retained from the approved handoff plan. This release
does not constitute retirement approval. Ordinary monorepo deployment filters
remain unchanged; the affected Sales and main/CMS deployments are intentional.
