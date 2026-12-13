# Production staff classification walkthrough

**Applied after explicit publisher approval:** Dan is Human/Admin with `publish_krtr`; AI Agents is AI with no alert grants and effective NRCS Contributor access. Stored roles, passwords and district memberships are unchanged. MFA is preserved. See the [production release report](official-alerts-production-release.md). The review sequence below is retained as the pre-application walkthrough.

December 5, 2026. **Review only. No production accounts have been changed.** The publisher agrees with the recommendations and requested the application steps before any account changes.

## Exact accounts

Read-only inventory found two active NRCS staff profiles and no pending staff invitations. The production identity-classification table has not been installed.

| Account | Verified Auth UUID | Stored role | Proposed account type | Explicit alert grants |
|---|---|---|---|---|
| Dan Richards — drichards@krtrlocal.tv | `7336b2f6-bbfc-49a7-9f46-d5f23441a15e` | Admin | Human | `publish_krtr` |
| AI Agents — ai-agents@krtrlocal.tv | `5e544285-7025-4ca5-977a-2d8fc3cefb91` | Producer | AI | None |

These are recommendations, not applied classifications. Following the standalone MFA production release, read-only verification found one verified MFA factor for Dan and zero for AI Agents. Dan confirmed enrollment and fresh sign-in work. The classification table is still absent, and both stored roles remain unchanged. Display names and addresses identify the review rows; authorization/bootstrap must match the exact UUID as well.

## Resulting access

Dan retains Human/Admin NRCS access and receives the separate KRTR-originated alert publishing grant. Human Admins already have review, intervention and organization administration authority under the approved matrix; an additional Editor `review` grant is not required for this Admin account. Verified MFA is required for alert mutations. This creates no Publisher role and grants no subscriber email activation control.

AI Agents retains its stored Producer role, but its **effective broader NRCS role becomes Contributor**. It can use the authorized reporting/draft paths, loses privileged publishing/configuration authority and cannot independently mutate guarded live records. In Official Alerts it can read allowed information and cannot create, edit, approve, publish, schedule, resolve, retract or administer alerts. It receives no service/bridge credential and no external organization membership through classification.

## Proposed application sequence

1. Finish isolated staging and retain passing evidence. Verify the two UUID/email/stored-role combinations immediately before release; abort if the inventory changed.
2. Completed: Dan personally enrolled TOTP MFA and confirmed sign-in works. Preserve the standalone MFA setup/sign-in flow in the Official Alerts release, confirm a recovery/sign-in path and recheck verified-factor status before bootstrap. Do not enroll an authenticator on his behalf or change his password.
3. Obtain **explicit authorization to apply these exact classifications and the single publishing grant**. Agreement with this recommendation is not authorization to execute it; current work stops before account mutations.
4. During the coordinated release, install the authority schema and bootstrap both identities together through the privileged deployment path. Use an explicit transaction and record before/after values, actor, timestamp and approval reference in the immutable audit. Do not change either stored staff role, district assignment, password or organization memberships. Do not leave Dan unclassified between an authority migration and a later manual repair.
5. Verify Dan's real MFA session can administer and publish KRTR-originated alerts. Verify the AI account receives read-only Official Alerts and Contributor-level effective NRCS access; confirm its expected draft/reporting workflow still works. Verify anonymous, unclassified and revoked sessions fail closed. A known password is not sufficient evidence that an AI account is human.
6. Keep email and invitations disabled. Complete the website release separately from authorizing organizations or enabling email.

## Rollback boundaries

Capture a private pre-release schema/configuration snapshot and exact account baseline. If verification fails, stop website activation and revert the application release with a tested compatible database plan. Do not automatically relabel the AI account Human or restore its Producer powers to make a test pass. A classification rollback is itself an account/authority change and must follow the approved rollback authorization. Never delete audit/revision history.

Staging acceptance and personal MFA setup are complete. Exact account-change/release authorization and the reviewed integrated production candidate remain required before step 4. The accepted alert staging snapshot predates the standalone MFA release; reconcile against live NRCS `dpl_A6kmmQz2S9H46u4NXVyS1LiY7qhN` and website `dpl_DQDhKUF2un9GoZRs1E4PCkCPHCo5`, rechecking both immediately before release. Do not replace the live MFA flow with the older alert snapshot. No account changes were made during this review.
