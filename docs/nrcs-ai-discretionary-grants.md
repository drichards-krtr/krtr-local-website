# Discretionary AI NRCS permissions — December 8, 2026

AI accounts keep Contributor defaults and their existing stored roles. Human Admins with verified MFA may grant or remove individual additional NRCS permissions through Users → Manage permissions. No existing account receives additional access from this release.

For edition preparation, grant Programs read and Editions read/create/edit as needed. Own records limits work to editions created by that AI; All accessible records permits assigned-district work on other users' editions. Publishing, scheduling, deleting and archiving remain separate choices. Revoke the task-specific overrides when finished; changes apply to existing sessions immediately.

Account/security administration stays Human Admin only. AI Official Alerts remains read-only, even with explicit overrides or an underlying Admin role. Unclassified identities remain capped at Contributor defaults. MFA, protected-owner and last-full-access-Admin locks, district restrictions, immutable audit, email/invitation switches, and authentic system-job credentials are unchanged.

The follow-up migration replaces only the permission resolver and the audited administration RPC validation. Existing role defaults, profiles, grants, Auth factors and sessions are not rewritten. Client resolver and Users editor/overview match the database rules.

Validation: TypeScript; database regression tests including owner/full-Admin locks, own/all/district isolation and above-role grants; editor interaction checks for enabled AI edition choices and retained Alerts/admin restrictions; real staging Human/Admin TOTP grant → existing AI session edits an edition → immediate revoke. Hosted staging Programs, edition and permission-editor pages return successfully. Synthetic edition/program rows were deleted and original synthetic AI permissions restored; sessions created by this acceptance check were signed out. Official Alerts and standalone MFA regression suites pass.

Release source is assembled from the verified live deployment dpl_8LqNoRffjModB11He5xJTodZc7V9, with only the model, user editor and user overview overlaid. Staging deployment: dpl_FYHZX3EzbvHihHfaPDB2sxq8LG59. Production release status is recorded after verification below.

Production migration applied and deployment dpl_BVzTHb9dCSuauw9jvYzB391TomrR promoted on December 8, 2026. Read-only production resolver verification returns edition default 0, explicit edition-edit grant 2, attempted AI Alerts publishing 0 and attempted AI account administration 0. Existing staff roles/classifications/overrides are unchanged, one full-access Human Admin remains, and the verified owner MFA factor remains present.
