# Approved Official Alerts permissions

Approved December 5, 2026. Implemented in the local authority migration and server/API layer; production accounts have not been classified or granted access.

Account type (Human or AI) is separate from Admin / Editor / Producer / Contributor. There is no Publisher role. Only a classified, enabled Human with a current session and verified MFA can mutate Official Alerts. AI accounts are always read-only in this domain, including AI accounts configured with an Admin role. Unclassified accounts cannot enter the Official Alerts domain and receive Contributor-level effective permissions in the wider NRCS until classified.

## Internal human roles

All district-specific powers require the appropriate district scope. Explicit external membership is evaluated separately if a staff member also represents an organization.

| Action | Admin | Editor | Producer | Contributor |
|---|---|---|---|---|
| Read source alerts/history | Yes | Yes | Yes | Public history; own drafts |
| Create a KRTR-originated draft | Yes | Yes | Yes | Yes |
| Publish/schedule KRTR-originated alerts | Individual grant | Individual grant | No | No |
| Resolve/retract KRTR-originated alerts | Individual publishing grant | Individual publishing grant | No | No |
| Correct/update external alerts | Yes | Yes | Proposed revision only | No |
| Resolve/retract/archive external alerts | Yes | Yes | No | No |
| Manage external schedules | Yes | Yes | Proposed work only | No |
| Approve school activity alerts/material revisions | Yes | Individual review grant | No | No |
| Suspend external organization/user publishing | Yes, reason required | Yes, reason required | No | No |
| Restore KRTR-suspended access | Yes | No | No | No |
| Approve organizations, appoint/replace Managers | Yes | No | No | No |
| Configure types, Critical authority, agreements, Human/AI designation | Yes | No | No | No |
| Read aggregate delivery diagnostics | Yes | Yes | Yes | No |
| Read consumer recipient data through the organization portal | No | No | No | No |
| Permanently delete published alert history | No routine permission | No | No | No |
| Activate subscriber email | Separate infrastructure/publisher approval; not an application role toggle | No | No | No |

Assign `publish_krtr` initially only to the verified human publisher account, not all Admins. Future human Editors can be explicitly granted it. `review` is a separate grant for human Editors. Administrator identity changes cannot be self-issued through the portal. Initial publisher classification/grant is a verified deployment bootstrap, recorded in the audit.

Staff intervention retains the external issuer, records the actual actor and reason, and labels material KRTR intervention publicly. Staff cannot invent an external organization's initial announcement: an external authorized issuer publishes it, or an authorized reviewer approves a submitted review-required notice. A proposed draft does not change the public version.

## External roles

| Action | Manager | Authorized Representative |
|---|---|---|
| Read own organization history | Yes | Yes |
| Create drafts; submit review-required alerts | Yes | Yes |
| Publish permitted Advisory/Urgent alerts directly | Yes | Yes |
| Publish Critical alerts directly | Explicit organization AND individual grant | Explicit organization AND individual grant |
| Correct/update/resolve/retract organization alerts | Within current type/priority authority | Within current type/priority authority |
| Manage organization schedules | Within current authority | Within current authority |
| Act on another representative's organization alert | Yes | Yes |
| Invite Authorized Representatives | After current agreement; within own authority | No |
| Disable/reactivate organization-disabled Representatives | Yes | No |
| Appoint/replace Managers | KRTR authorization required | No |
| Grant Critical or expanded organization authority | No | No |
| Restore KRTR-suspended access | No | No |
| Archive published records or permanently delete history | No | No |
| Read subscriber emails/preferences | No | No |

Management does not automatically confer Critical privileges. Renewed agreement acceptance gates user management, not otherwise authorized publishing. Invitations are individual, scoped, expiring and single-use; acceptances recheck the inviter's current authority. Membership and organization revocation checks apply to already issued tokens; reactivation does not silently restore revoked sessions.

## Critical publication and review

An external Critical alert requires active participation/account, current organization and individual Critical grants, an authorized active type, verified MFA, a saved previewed revision, and the additional confirmation. It does not await KRTR approval for a directly publishable Public Safety type. KRTR administrator activity notification failure cannot block website publication. Subscriber email remains disabled.

Authority is checked against both the published record and the proposed change. Saving an Urgent draft over a Critical alert cannot authorize an otherwise forbidden downgrade, resolution or retraction. The extra confirmation also applies to distributing changes/resolutions/retractions of an existing Critical alert. Due schedules recheck authority, session assurance, suspensions and any required approval.

School activity cancellation/postponement/schedule-change types require human review and explicit event-notification coordination. Changing an existing school activity alert's type/priority does not bypass that review. An immediate public emergency is communicated through a separately authorized Public Safety notice; event changes can follow the reviewed workflow. Material revisions preserve the last approved public version while pending review.

## Broader NRCS Human/AI distinction

Human accounts retain their configured NRCS role after classification. AI accounts retain Contributor-level legacy role checks and defaults. As approved December 8, Human Admins with verified MFA may grant individual additional NRCS permissions, including program/edition work; named permissions and record/district restrictions enforce that authority without promoting the effective role. AI account/security administration and all Official Alerts mutations remain prohibited. No worker prompt or scheduled worker task was changed. Application service/bridge credentials must not be supplied to workers; those privileged infrastructure credentials are outside ordinary account authorization.

The pre-existing mismatch between some Producer story helpers and the main story table's owner/editor rules is not broadened by this rollout. These changes do not grant Producers blanket ownership of unrelated stories.
