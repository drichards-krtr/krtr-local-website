# Chunk 7: NRCS fulfillment

Status: layouts approved by Dan November 29, 2026; implementation deployed.
See chunk-7-setup.md and chunk-7-verification.md for operation, release evidence
and the first real-booking acceptance boundary.

Authority: Phase 1 specification sections 18 and 30–34, plus the accepted
clarification in build-plan.md requiring review of show/studio video layouts.

## Layout proposal for review

- Daily Specials: approved 1080 × 1160 display artwork and approved spoken
  copy, placed after additional stories and before Sports.
- Show sponsor: approved display artwork during Show Open, spoken sponsor
  credit plus a short business detail, and a separate persistent show sponsor
  logo in the top bar. Source logo: transparent 500 × 500. Include approved
  credit in accompanying post copy.
- Studio sponsor: a separate opening graphic and spoken studio naming before
  Headline Tease; include approved studio credit in accompanying post copy.
  Apply to explicitly linked shows from that studio.
- Coverage sponsors: separate transparent category logo during a qualifying
  story only. Preserve the persistent show sponsor logo independently.

The first two opening treatments must remain distinct when both are sold.
Review the existing video composition with Dan before choosing rendered logo
coordinates, scaling, or any new scene/template. These are production layouts,
not additional website banners.

## Recommended implementation sequence

1. Explicit Sales show/studio to NRCS program mapping and a dedicated,
   authenticated server integration. Keep both applications' privileged database
   credentials private to their own servers.
2. Retained placement instructions with stable booking, placement and approved
   asset-version identities. Support create/update/withdraw/reschedule,
   acknowledgements, retries and reconciliation. Exclude test customers from
   live fulfillment; never clear readiness merely because a request was sent.
3. Automatic Daily Specials insertion before or after edition creation;
   approved copy and graphics in the producer's existing workflows. Preserve
   unrelated editorial items. Store assigned episode ordering in Sales; advance
   the longest-since-first rotation only on publication, once per episode.
4. Persistent producer and Sales status, including never-received placements.
   Detect deleted items, missing copy/graphics and stale approved references.
   Restore retained material without duplicating intact components or erasing
   unrelated editorial edits. Keep recovery history.
5. Pre-publication reconciliation and immutable publication evidence. Report
   episode links and per-placement delivery to Sales idempotently. A placement
   present with required content in the published rundown counts as delivery
   under section 34; insertion alone does not. Report missing placements as
   delivery exceptions and notify salesperson/manager.
6. Verify permissions, test isolation, duplicate requests, arrivals before/after
   edition creation, ordering, deletion/restore, revised approvals, withdrawals,
   publication retries and historical evidence. Deploy Sales and NRCS changes
   with existing monorepo deployment isolation preserved.

## Existing integration points inspected

- NRCS programs, editions, rundown items and edition graphic attachments exist.
- Edition creation copies program template items; incoming Sales items must be
  reconciled after template creation and when placements arrive later.
- Rundown items already retain story/copy references and carry-forward ancestry.
  Sales placement identity needs its own protected binding; a copied unrelated
  item cannot establish paid delivery.
- Sales creative readiness currently blocks broadcast products on
  `nrcs_handoff`. Replace this with actual acknowledgement/status semantics.
- NRCS edition status includes aired, but changing a status by itself must not
  manufacture a published episode link or rewrite prior delivery evidence.

## Boundaries

Stripe remains Chunk 9. Cancellation/make-good policy remains Chunk 8, while
this chunk must record truthful missing-delivery evidence for that workflow.
Chamber admin retirement still requires its separate explicit cutover approval.
No live financial facts, approvals or sponsor deliveries may be fabricated for
testing.
