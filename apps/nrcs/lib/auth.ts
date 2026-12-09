import { redirect } from "next/navigation";
import { createNrcsServerClient } from "./server";
import type { NrcsRole, NrcsStaffProfile } from "./roles";
import { hasNrcsRoleAtLeast } from "./roles";
import { needsNrcsMfa } from './mfa';
import { hasNrcsPermission } from './permissions';
import {NrcsPermissionDenied} from './permissionErrors';

export async function getCurrentNrcsStaff() {
  const supabase = await createNrcsServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  if (needsNrcsMfa(user, claimsError ? null : claims?.claims.aal as string | undefined)) return null;

  const { data: profile, error } = await supabase
    .from("nrcs_staff_profiles")
    .select("id, email, display_name, role, active, created_at, updated_at, last_seen_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || !profile.active) {
    return null;
  }

  // Trusted administrator-controlled classification, never user_metadata.
  const { data: identity, error: identityError } = await supabase.from('nrcs_actor_identities').select('kind,enabled').eq('user_id',user.id).maybeSingle();
  if (identity && !identity.enabled) return null;
  // Before the additive migration exists, retain legacy behavior; the dedicated
  // Official Alerts RPCs separately require explicit classification and MFA.
  if (identityError && identityError.code !== 'PGRST205' && identityError.code !== '42P01') return null;
  const {data:permissionContext,error:permissionError}=await supabase.rpc('nrcs_permission_context');
  if(permissionError||!permissionContext)return null;
  return { user, profile: {...profile, stored_role:profile.role, identity_enabled:identity?.enabled!==false, permission_overrides:permissionContext.overrides,permissions:permissionContext.permissions,permission_revision:permissionContext.revision,actor_kind:identity?.kind || 'unclassified', role:identityError?profile.role:identity?.kind==='human'?profile.role:'contributor'} as NrcsStaffProfile };
}

export async function requireNrcsStaff(minimumRole: NrcsRole = "contributor",permission?:string,mode:'page'|'api'='page') {
  const staff = await getCurrentNrcsStaff();

  if (!staff) {
    if(mode==='api')throw new NrcsPermissionDenied('Sign in required',401);
    redirect("/login");
  }

  if (!(permission?hasNrcsPermission(staff.profile,permission,hasNrcsRoleAtLeast(staff.profile.role,minimumRole)):hasNrcsRoleAtLeast(staff.profile.role, minimumRole))) {
    if(mode==='api')throw new NrcsPermissionDenied('This account does not have '+permission);
    redirect("/dashboard");
  }

  return staff;
}
