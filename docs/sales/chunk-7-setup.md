# Chunk 7 operating notes

Layouts were approved by Dan on November 29, 2026. Implementation covers
authenticated Sales instructions, production preparation and publication evidence.
Stripe remains Chunk 9; no payment provider was added here.

## Connected configuration

- Sales and NRCS retain their separate Supabase projects and server credentials.
- A dedicated Sensitive Production `SALES_NRCS_BRIDGE_SECRET` is installed in
  both Vercel projects. It is separate from website, Chamber and CMS credentials.
- Sales Morning Kickstart (`5fd5b074-4cff-4a71-92d5-72d3d8e35b92`) is explicitly
  linked to DLPC NRCS Morning Kickstart
  (`e2a21da7-7218-492d-a4b9-a6a02d166baa`). A manager can review program links
  under Sales → Broadcast fulfillment. District mismatches fail synchronization.
- Sales has no configured studio yet. Configure the real studio and its shows
  through Districts & shows before selling studio fulfillment.
- The Sales broadcast job runs every five minutes. It prepares bounded batches,
  persists instructions before attempting transfer, and requests NRCS sync.
  Opening an edition, creating it, opening its prompter and preparing a Daily
  publication also reconcile the matching show/date directly.

## Producer workflow

The NRCS dashboard lists upcoming paid instructions, including placements waiting
for an edition. Matching editions have a persistent Paid placements section,
approved Sales artwork picker and Restore from Sales control. The prompter keeps
paid-placement status visible separately from the spoken script.

First arrival inserts eligible paid scripts and attaches retained approved
graphics. New instructions update production material. A same-version deletion
or copy change remains visible as missing until restored. Recovery affects the
bound paid components; editorial story copy is preserved. Stable bindings are
server-owned, so an unrelated copied item cannot satisfy the placement.

The paid ordering follows Studio Sponsor → Headline Tease → Show Open → Headline
Story → additional stories → Daily Specials → Sports → Events → Weather → Close
for the corresponding items present in the rundown. Editorial story selection
and copy remain editorial work. Daily Specials receive saved Sales ordering;
refreshes preserve it, and a confirmed publication advances the lead rotation once.

Show credit/display and persistent show logo are separate approved materials.
Studio naming/graphic precedes Headline Tease. Coverage logos attach only to
qualifying story items based on their primary category; they add no spoken script.
The producer uses these retained graphics and cues in video production.

## Publication and evidence

Preparing a published/scheduled Daily freezes its placement evidence for that
publication request. CMS transfer alone is preparation. The reporting worker
checks the published CMS Daily, matching source/revision and publicly available
video before sending the evidence to Sales. Repeated reports do not create
another delivery or advance rotation again. Later edits do not rewrite the
original evidence or remove access to its retained artwork.

Missing required material at publication becomes a delivery exception. Sales
alerts the seller and managers immediately and queues action email through the
existing Resend system. Before publication, missing-material email goes promptly
to the seller; manager email waits until the agreed approval deadline. Dashboard
status remains visible. Restoring missing material resolves the warning and removes its unsent
missing-material email; it does not send a separate restoration email. Financial
remedies are the next operations chunk.

Customers see delivered episode links on their campaign page. Published episode
pages live at `https://www.krtrlocal.tv/episodes/<edition-id>`. Draft, future and
unavailable episodes return 404. Phase 1 uses published-rundown evidence; final
video inspection is outside this acceptance definition.

## Acceptance boundary

Test customers never enter live NRCS fulfillment. Their commercial/asset workflow
remains available in Sales, including future Stripe testing. Automated isolated
fixtures exercise positive paid placement, recovery and publication scenarios.
Do not remove a test flag or manufacture a payment to test public production.

For the first actual live broadcast booking, check its signed agreement, cleared
payment, current approved materials, district, show and dates. Open/create the
matching edition and confirm the paid panel, copy, artwork and ordering. A normal
publication should then produce the customer's episode link and delivery status.
This first real-booking acceptance remains separate from the automated checks.

The existing Chamber administration retirement gate is unchanged. Dan has not
authorized disabling the NRCS Chamber administration surface.
