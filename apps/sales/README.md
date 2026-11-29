# KRTR Local Sales

Independent Next.js app at `sales.krtrlocal.tv`, with its own Supabase project.
Chunks 1–5 include setup-aware app shell, email/password sign-in and recovery,
owner administration, district/region/studio/show foundations, customer organizations,
secure invitations/member permissions, sales ownership/transfers, customer-specific
district expansion, district access approvals, pipeline and contact follow-ups.
Chunk 3 adds the approved catalogue, immutable quotes, scoped tax/exception controls,
and signed-inventory reservation foundation. Chunk 4 adds exact-version signing,
private paper evidence, invoices, received/deposited/cleared checks, normalized
payment facts, receipts and commission/owner ledgers. Live card checkout and
fulfillment remain later chunks. Chunk 5 adds asset intake, private Cloudinary
uploads, immutable versions, explicit customer approvals, separate work charges
and per-placement readiness.

## Local development without a Supabase project

From `apps/sales`:

```powershell
npm ci
npm run dev
```

Open `http://localhost:3002`. With no Sales Supabase variables, all protected
pages redirect to the setup screen. This is not a mock authenticated session;
no customer or financial records are shown. Builds do not require credentials.

```powershell
npm run typecheck
npm test
npm run build
```

With an unconfigured production server running (`npm run start`), run
`npm run test:smoke` in another terminal to check setup redirects.

The tests execute the real foundation migration and PostgreSQL RLS policies
using a disposable in-memory PGlite database with minimal Supabase Auth stubs.
They do not contact or alter any live project. Live Supabase Auth, email delivery,
Vercel and deployed database behavior must still be checked after setup.

See [test customer workspace](../../docs/sales/test-customer-workspace.md),
[Chunk 5 setup and acceptance](../../docs/sales/chunk-5-setup.md),
[Chunk 4 setup and operations](../../docs/sales/chunk-4-setup.md),
[Chunk 3 setup and operations](../../docs/sales/chunk-3-setup.md),
[Chunk 2 setup and operations](../../docs/sales/chunk-2-setup.md),
[foundation setup and operating instructions](../../docs/sales/chunk-1-setup.md),
[implementation plan](../../docs/sales/build-plan.md), and
[security boundaries](../../docs/sales/foundation-security.md).
