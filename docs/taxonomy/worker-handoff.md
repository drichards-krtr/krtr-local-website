# Content taxonomy handoff for KRTR workers

This document is for Bruno, Ops Jack, Story Leads Jack, Newsroom Jack, Events Jack, specialized event workers, and other production workers. It does not modify any external prompt, worker configuration, or Make.com scenario. Bruno and Ops Jack should coordinate those changes after rollout verification.

## Normal editorial workflow

1. Work in the assigned district and existing canonical story/event. Do not create another record to add a classification or match another interest.
2. Open Content classification on the story or event creation/edit page. Choose one approved primary category, then additional news topics or event activities independently.
3. Choose geographic relevance from verified subject matter, not merely the event venue. Away Union competitions can remain relevant to Union communities. Do not guess specific town associations from a district alone.
4. Record multiple audiences when verified. Intended audience is separate from attendance eligibility: intended for seniors does not mean restricted to seniors.
5. Explicitly select admission and audience for events. Missing means unreviewed; Unknown means reviewed but unavailable; Not applicable is a distinct state and cannot replace mandatory admission/audience selections. Unknown admission is never Free.
6. Determine school, building, sport, and competition-level applicability independently. District-wide activities need no artificial building assignment. Choose Unknown with a review warning when an applicable fact cannot be established. Separate Basketball from Boys/Girls and Varsity/JV rather than creating compound sport identities.
7. Select canonical organizations and verified optional metadata. A church organizing a meal does not make it a religious activity. Reviewed organization defaults are suggestions: confirm each before saving. Do not infer age, accessibility, admission, or eligibility from an organizer or venue.
8. Record accessibility attributes independently as verified available, verified unavailable, unknown, or not applicable. Explanatory assessment notes are part of public event metadata; private contact information belongs in the editorial-only contact field, and internal reporting belongs in existing private notes/source areas.
9. Save and confirm success. Drafts may remain incomplete. Required errors apply to publication, while review warnings do not block otherwise valid publication. Never invent metadata to clear a warning.
10. Publication remains a separate authorized action. Verify the event CMS receipt or story publication delivery/status. The metadata inventory reports CMS discrepancies; a save alone is not evidence that the public projection is current.

For an already prepared/delivered story Web Output, save the Web Output again after classification changes to create a new publication revision before sending. The sender rejects reuse of an old immutable delivery snapshot when its metadata differs from the current story. This prevents a successful-looking retry from silently sending the previous classifications. This is not automatic publication.

## Event changes

Keep the occurrence's existing event ID when a time, venue, or real-world status changes. Real-world Scheduled/Tentative/Postponed/Rescheduled/Canceled/Completed is separate from editorial draft/published/archived. Preserve the event and use Canceled for confirmed cancellation; do not silently archive it or infer cancellation from disappearance at a source. Schedule/status history records previous/revised values. Never restore an archived event without the existing human approval. These fields do not send subscriber alerts.

## Supported technical contract

The content row's `content_taxonomy` uses version 1:

```json
{
  "version": 1,
  "dimensions": {
    "admission": {"state": "unknown", "terms": []}
  },
  "details": {},
  "accessibility": {}
}
```

Known selections require canonical term objects (`id`, `dimension`, `slug`, `name`) from the live registry; do not generate UUIDs or labels. Unknown/not-applicable selections have no terms. The server normalizes known references against the registry, enforces dimension/cardinality/availability, and preserves historical inactive associations. The registry is not the static seed JSON: admins may maintain names, aliases, relationships, and availability without code changes.

Use existing authorized NRCS forms or the existing authenticated database content workflows; public consumers must not receive service-role keys. Calendar ingestion may propose `fields.content_taxonomy` under its existing authenticated run contract. Candidate metadata remains proposed until reviewed; approval creates a draft only. Existing-event changes stay staged. Do not place publication state or private notes inside the metadata document.

Use `/metadata-quality` for completeness and synchronization reporting. It includes all stories and future/ongoing events; it does not unpublish incomplete historical content. Canonical classifications, editorial text, status, and URLs must be preserved during any reviewed backfill. My KRTR Local accounts, billing, delivery, scheduling, and alerts remain out of scope.
