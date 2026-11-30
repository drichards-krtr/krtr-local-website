# Chunk 8 implementation record

Authorized: operations, cancellation/refunds/make-goods, rescheduling, renewals,
source-aware metrics, reliable notices and actionable dashboards. Stripe stays
Chunk 9. NRCS Chamber administration retirement still needs separate approval.

Accepted November 29, 2026 (America/Chicago): renewal reminders seven days before
the end of terms of four weeks or less, thirty days for longer terms; configurable.
Chamber cancellation stops service, but signed annual installment obligations
remain unless a scoped manager explicitly releases them. No silent acceleration.
Automatic Publer reporting is the default; manual fallback stays available.

Implementation sequence:

1. Audited operation requests, manager decisions, customer amendments and retained
   original financial terms. Treat service stops, refund entitlements, executed
   refunds and commission allocations as separate facts.
2. Transactional inventory/date changes and cancellation synchronization with
   website, NRCS and Chamber. Preserve archived editorial/delivery evidence.
3. Refund/remedy decisions, recovered resale amounts, partial invoice treatment,
   fixed Chamber obligations and explicit releases. Stripe execution remains a
   separate adapter; manual refund records require actual execution references.
4. Publer account/post links, read-only imports, immutable metric observations,
   correction history and customer-safe reports. Post publication filters are
   distinct from the observation's measurement basis. No inferred unique reach.
5. Configurable renewal/summary schedules, deduplicated actionable notices,
   resolution cancellation, retries and role-scoped dashboards. Employees remain
   inactive until their existing payroll prerequisites are met.
6. Permission, concurrent inventory, idempotency, cancellation/refund/resale,
   reschedule, history, metric provenance and reminder acceptance checks; build
   and connected deployment verification.

The one requested external setup step is a Sensitive Production `PUBLER_API_KEY`
on the Sales Vercel project, with Workspaces/Accounts/Posts/Analytics access and
read-only permissions wherever offered. Do not store or print the key in source.

Completed implementation and connected checks November 30, 2026. Dan saved the
key; the live import verified all three KRTR Local channels and 82 published
posts. The live API's wrapped metric format is covered by regression tests.
See `chunk-8-setup.md` for operation/testing instructions and
`chunk-8-verification.md` for release evidence and acceptance boundaries.
