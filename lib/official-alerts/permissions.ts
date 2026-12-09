/** Mirrored by database authorization. Browser decisions are presentation only. */
export type ActorKind = 'human' | 'ai' | 'unclassified';
export type StaffRole = 'admin' | 'editor' | 'producer' | 'contributor';
export type OrganizationRole = 'manager' | 'authorized_representative';
export type OfficialAlertPermission = 'read' | 'draft' | 'publish_krtr' | 'edit_external' | 'resolve' | 'retract' | 'schedule' | 'archive' | 'review' | 'suspend' | 'administer' | 'diagnostics';

export function staffAlertPermission(kind: ActorKind, role: StaffRole, permission: OfficialAlertPermission, grants: readonly string[] = []): boolean {
  if (kind === 'unclassified') return false;
  if (permission === 'read') return true;
  if (kind !== 'human') return false;
  if (permission === 'draft') return true;
  if (permission === 'publish_krtr') return (role === 'admin' || role === 'editor') && grants.includes('publish_krtr');
  if (permission === 'administer') return role === 'admin';
  if (permission === 'review') return role === 'admin' || role === 'editor' && grants.includes('review');
  if (permission === 'diagnostics') return role !== 'contributor';
  return role === 'admin' || role === 'editor';
}
