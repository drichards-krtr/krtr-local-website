# Chamber Highlights — commercial integration before Chunk 7

Added by Dan November 29, 2026, after confirming the existing Chamber displays
correctly in Sales. This extends Chunk 6B beyond the original administration
handoff. Chunk 7 must wait for this integration.

## Current gap

Chamber administration works, but Chamber Highlights are not a dedicated
commercial product. Free-text proposed-product notes can mention anything; they
are not a Chamber quote, invoice, paid entitlement or renewal workflow. Existing
CMS active flags are manually administered.

## Required integration

- Connect authoritative CMS Chamber IDs to Sales customer organizations and their
  district opportunities, preserving CMS account/coverage identity. Never match
  accounts by display name or duplicate private account authority into Sales.
- Add the Chamber product to the existing catalogue, quote calculation/versioning,
  agreement signing, invoice, provider-neutral payment and commission paths using
  Dan's confirmed price, term, district scope and commission policy.
- Carry the Chamber identity and purchased district/term through immutable quote
  and agreement snapshots. Enforce current user scope for customer/opportunity
  selection, agreement changes and administrative fulfillment.
- Preserve ordinary sales staff's ability to sell within their existing authority
  without granting access to private Chamber administration. Owner/scoped managers
  retain the approved administrative boundary.
- If approved, derive coverage eligibility from signed, cleared, current-term
  agreements; make activation, expiration and retries reliable through the existing
  CMS API. Handle renewal and stale updates without erasing other districts.
- Record explicit legacy treatment for the existing active account. Do not assume
  a paid invoice, invent commission or deactivate existing coverage while terms
  are undecided.
- Keep test quotes/payments/agreements isolated: no TEST customer may activate
  production Chamber coverage, publish public highlights or create live payouts.
- Integrate pipeline status, next actions and renewal visibility with existing
  work lists. Signing/payment transitions must come from verified workflows, not
  a manual Won selector or a standalone Chamber activity checkbox.
- Preserve NRCS event assignment/publication and current public labels. Chamber
  highlighting remains distinct from Calendar banner and Events coverage products.

## Decisions requested

1. Price, term/renewal unit, per-district pricing and commission treatment.
2. Payment/term-controlled activation versus independent manager activation.
3. Existing La Porte City arrangement through its first Sales renewal.

These are business requirements, not deployment permission requests. No commercial
implementation should invent answers. Existing administration remains available
while this scope is completed. NRCS retirement still requires explicit approval
after the expanded integration is verified.

## Verification gates

Exercise an ordinary seller opportunity → Chamber quote → client signature →
invoice → cleared test payment. Verify correct pipeline transitions, tax/commission
treatment, multi-district behavior, test isolation, renewal/expiration, failure and
retry handling, legacy preservation and public calendar regressions. Use isolated
fixtures for positive public activation tests; never convert a TEST customer to
production. Deploy affected apps and record evidence before starting Chunk 7.


## Confirmed commercial requirements — November 29, 2026

Dan specified $50 per month with a one-year commitment comprising twelve full
calendar months. Start on the first day of any month; end on the last day of the
twelfth month, not 365 elapsed days. For example, December 1, 2026 through
November 30, 2027. Monthly advertising subtotal is 5000 cents; annual advertising
commitment is 60000 cents before configured tax for one priced coverage unit.
Whether the priced unit is one district or the Chamber's selected district bundle
awaits explicit clarification.

Use the existing product commission treatment: 30% of actual advertising
collections excluding tax/asset work and before processor fees, with the original
signed-sale seller retained. A $50 cleared monthly advertising payment earns $15;
no commission is earned solely by signature or a goodwill override. The existing
one-invoice/full-upfront foundation must be extended deliberately for recurring
monthly obligations and allocations; do not fake annual collection or mark the
entire commitment earned from the first payment.

Normal activation requires a signed agreement and cleared initial payment. Each
subsequent month requires that month's cleared payment ahead of its first day.
Unpaid coverage is disabled at the month boundary and resumes when payment clears
within the contracted term. Later clearance does not silently extend the annual
term, waive another month's obligation or create a new service period. Central
calendar boundaries apply. TEST mode must never drive CMS production coverage.

Dan authorized a goodwill exception for the existing La Porte City Chamber: verbal
agreement, start service December 1, 2026, paperwork and payment expected after
December 1 because the board meets later. Preserve truthful unsigned/unpaid facts;
record owner authorization and the reason rather than manufacture a signature,
receipt or commission. The exception needs an explicit expiry/coverage scope;
the expiry date is pending. Current legacy coverage must not be disabled while
these requirements are being implemented.

Remaining business questions are the $50 pricing unit across districts and the
goodwill expiry date. Initial implementation sequence: monthly obligation/receipt
foundation; catalogue/quote annual commitment; signing/customer invoices and
commission earned per collection; pipeline/customer links; paid eligibility and
owner exception; reliable CMS refresh/expiry; isolated verification and release.
Do not start Chunk 7 before this expanded integration is accepted.


## Implemented outcome

Dan confirmed per-district pricing and goodwill expiry January 1, 2027. The
commercial integration is deployed. See `chamber-commercial-setup.md` and
`chamber-commercial-verification.md`. The existing Chamber/customer/opportunity
are linked and an unsent annual draft is prepared. Owner goodwill is provisioned
with exact Central dates. Live tax setup and authenticated commercial acceptance
remain; NRCS administration has not been retired.
