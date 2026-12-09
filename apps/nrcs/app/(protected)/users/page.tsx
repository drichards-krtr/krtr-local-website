import {hasNrcsPermission} from '@/lib/permissions';
import {requireNrcsOperation} from '@/lib/permissionServer';
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNrcsStaff } from "@/lib/auth";
import { getNrcsSiteUrl } from "@/lib/env";
import { createNrcsServiceClient } from "@/lib/server";
import { isNrcsRole, NRCS_ROLES, type NrcsRole } from "@/lib/roles";
import Link from "next/link";
import {permissionScope} from '../../../../../lib/nrcs-permissions/model';

type StaffRow = {
  id: string;
  email: string;
  display_name: string | null;
  role: NrcsRole;
  active: boolean;
  created_at: string;
  last_seen_at: string | null;
};

type DistrictRow = {
  district_key: string;
  display_name: string;
  enabled: boolean;
};

type StaffDistrictRow = {
  staff_id: string;
  district_key: string;
};

type InvitationRow = {
  id: string;
  email: string;
  role: NrcsRole;
  active: boolean;
  created_at: string;
  accepted_at: string | null;
};

type ActorIdentityRow = {
  user_id: string;
  kind: "human" | "ai";
  enabled: boolean;
  grants: string[];
};

function normalizeEmail(value: FormDataEntryValue | null) {
  return String(value || "").trim().toLowerCase();
}

function getRole(value: FormDataEntryValue | null): NrcsRole {
  const role = String(value || "contributor");
  return isNrcsRole(role) ? role : "contributor";
}

function authRedirectUrl() {
  return `${getNrcsSiteUrl().replace(/\/$/, "")}/set-password`;
}

async function inviteUser(formData: FormData) {
  "use server";
  await requireNrcsStaff("admin", 'users.manage');
  await requireNrcsOperation('users.manage');
  await requireNrcsOperation('users.create');

  const email = normalizeEmail(formData.get("email"));
  const role = getRole(formData.get("role"));
  const shouldSendInvite = formData.get("send_invite") === "on";
  if(shouldSendInvite&&process.env.OFFICIAL_ALERTS_INVITATIONS_ENABLED!=='true')redirect('/users?error='+encodeURIComponent('Invitation sending remains disabled.'));

  if (!email) {
    redirect("/users?error=Email is required");
  }

  const service = createNrcsServiceClient();
  const {data:existingStaff}=await service.from('nrcs_staff_profiles').select('id').eq('email',email).maybeSingle();
  if(existingStaff)redirect('/users?error='+encodeURIComponent('This account already exists. Use Manage permissions to change its access.'));
  const { error: invitationError } = await service.from("nrcs_staff_invitations").upsert(
    {
      email,
      role,
      active: true,
    },
    { onConflict: "email" }
  );

  if (invitationError) {
    redirect(`/users?error=${encodeURIComponent(invitationError.message)}`);
  }

  if (shouldSendInvite) {
    const { error } = await service.auth.admin.inviteUserByEmail(email, {
      data: { nrcs_role: role },
      redirectTo: authRedirectUrl(),
    });

    if (error) {
      redirect(`/users?error=${encodeURIComponent(error.message)}`);
    }
  }

  revalidatePath("/users");
  redirect("/users?success=invited");
}

async function sendPasswordReset(formData: FormData) {
  "use server";
  await requireNrcsStaff("admin", 'users.manage');
  await requireNrcsOperation('users.manage');
  await requireNrcsOperation('users.reset_password');

  const email = normalizeEmail(formData.get("email"));
  const service = createNrcsServiceClient();
  const { error } = await service.auth.resetPasswordForEmail(email, {
    redirectTo: authRedirectUrl(),
  });

  if (error) {
    redirect(`/users?error=${encodeURIComponent(error.message)}`);
  }

  redirect("/users?success=password-reset");
}

async function deactivateInvitation(formData: FormData) {
  "use server";
  await requireNrcsStaff("admin", 'users.manage');
  await requireNrcsOperation('users.manage');

  const id = String(formData.get("id") || "");
  const service = createNrcsServiceClient();
  const { error } = await service
    .from("nrcs_staff_invitations")
    .update({ active: false })
    .eq("id", id);

  if (error) {
    redirect(`/users?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/users");
  redirect("/users?success=invitation-disabled");
}

export default async function NrcsUsersPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; success?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const viewer=await requireNrcsStaff("admin", 'users.read');
  const canManage=viewer.profile.role==='admin'&&viewer.profile.actor_kind==='human'&&hasNrcsPermission(viewer.profile,'users.manage',true);
  const service = createNrcsServiceClient();
  const [{ data: staff }, { data: invitations }, { data: districts }, { data: staffDistricts }, { data: identities, error: identityError }, {data: permissionProfiles,error:permissionError}] =
    await Promise.all([
    service
      .from("nrcs_staff_profiles")
      .select("id, email, display_name, role, active, created_at, last_seen_at")
      .order("created_at", { ascending: false }),
    service
      .from("nrcs_staff_invitations")
      .select("id, email, role, active, created_at, accepted_at")
      .order("created_at", { ascending: false }),
    service
      .from("nrcs_districts")
      .select("district_key, display_name, enabled")
      .order("display_name", { ascending: true }),
    service.from("nrcs_staff_districts").select("staff_id, district_key"),
    service.from("nrcs_actor_identities").select("user_id, kind, enabled, grants"),
    service.from("nrcs_permission_profiles").select("user_id, overrides, revision"),
  ]);
  const permissionMap=new Map((permissionProfiles||[]).map((p:{user_id:string;overrides:Record<string,number>})=>[p.user_id,p]));
  const identityMap = new Map(((identities || []) as ActorIdentityRow[]).map(identity => [identity.user_id, identity]));

  const activeStaffEmails = new Set(((staff || []) as StaffRow[]).map((row) => row.email));
  const pendingInvitations = ((invitations || []) as InvitationRow[]).filter(
    (row) => !activeStaffEmails.has(row.email)
  );
  const districtRows = ((districts || []) as DistrictRow[]).sort((a, b) => {
    if (a.district_key === "dlpc") return -1;
    if (b.district_key === "dlpc") return 1;
    return a.display_name.localeCompare(b.display_name);
  });
  const staffDistrictMap = ((staffDistricts || []) as StaffDistrictRow[]).reduce(
    (map, row) => {
      const current = map.get(row.staff_id) || new Set<string>();
      current.add(row.district_key);
      map.set(row.staff_id, current);
      return map;
    },
    new Map<string, Set<string>>()
  );

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-2xl font-semibold">NRCS Users</h1>
        <p className="text-sm text-neutral-500">
          Manage staff roles and district access. Human/AI classification is separate from the stored role.
        </p>
        <p className="mt-2 text-sm text-neutral-600">AI accounts start with Contributor defaults and may receive individual NRCS grants from a Human Admin. Unclassified accounts remain limited to Contributor access. AI Official Alerts access is always read-only. Access also requires an active account and valid session; district restrictions still apply.</p>
        <p className="mt-2 text-sm">Use Manage permissions on an account to change its role, Human/AI classification, granular access and Official Alerts grants.</p>
      </header>

      {resolvedSearchParams?.error && (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {resolvedSearchParams.error}
        </p>
      )}
      {resolvedSearchParams?.success && (
        <p className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          Saved.
        </p>
      )}
      {(identityError||permissionError) && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">Classification data could not be loaded. Effective permissions are unavailable; stored roles alone do not establish access. Refresh this page to try again.</p>}

      {canManage&&<section className="rounded border border-neutral-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Invite User</h2>
        <p className="mt-2 text-sm text-neutral-500">An invitation assigns a stored role. New accounts must also be classified before receiving elevated NRCS or Official Alerts access.</p>
        <form action={inviteUser} className="mt-4 grid gap-3 md:grid-cols-[1fr_180px_auto]">
          <input
            name="email"
            type="email"
            placeholder="name@krtrlocal.tv"
            required
            className="rounded border border-neutral-300 px-3 py-2 text-sm"
          />
          <select name="role" defaultValue="contributor" className="rounded border border-neutral-300 px-3 py-2 text-sm">
            {NRCS_ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 rounded border border-neutral-200 px-3 py-2 text-sm">
            <input name="send_invite" type="checkbox" disabled={process.env.OFFICIAL_ALERTS_INVITATIONS_ENABLED!=='true'} />
            Send invite
          </label>
          <button className="rounded bg-neutral-900 px-4 py-2 text-sm font-semibold text-white md:col-span-3">
            Invite
          </button>
        </form>
      </section>}

      <section className="rounded border border-neutral-200 bg-white">
        <div className="grid grid-cols-[2fr_1fr_1fr_1.5fr_1fr_1fr] gap-2 border-b border-neutral-200 px-4 py-3 text-xs font-semibold uppercase text-neutral-500">
          <div>Email</div>
          <div>Name</div>
          <div>Stored role</div>
          <div>Districts</div>
          <div>Active</div>
          <div>Actions</div>
        </div>
        {((staff || []) as StaffRow[]).map((row) => {
          const assignedDistricts = staffDistrictMap.get(row.id) || new Set<string>();
          const identity = identityMap.get(row.id);
          const kind = identity?.kind || "unclassified";
          const accessEnabled = row.active && identity?.enabled !== false;
          const effectiveRole = identityError||permissionError ? "Unavailable" : !accessEnabled ? "No access" : kind === "human" ? row.role : "contributor";
          const alertAccess = identityError||permissionError ? "Unavailable" : !accessEnabled ? "No access" : kind === "unclassified" ? "No access until classified" : kind === "ai" ? "Read-only — no alert creation, changes, approval or publishing" : row.role === "admin" ? "Organization administration, review and intervention" : row.role === "editor" ? "External alert intervention" : row.role === "producer" ? "Drafts and proposed revisions; no publishing" : "Own drafts and public history; no publishing";
          const permissionSubject={role:row.role,actor_kind:kind,active:accessEnabled,permission_overrides:permissionMap.get(row.id)?.overrides as Record<string,0|1|2>};
          const canPublishAlerts=permissionScope(permissionSubject,'alerts.publish_krtr')>0;
          return (
          <div
            key={row.id}
            className="grid grid-cols-[2fr_1fr_1fr_1.5fr_1fr_1fr] gap-2 border-b border-neutral-100 px-4 py-3 text-sm"
          >
            <div>
              <div>{row.email}</div>
              <div className="text-xs text-neutral-500">Last seen: {row.last_seen_at || "-"}</div>
            </div>
            <div>{row.display_name||"—"}</div>
            <div className="capitalize">{row.role}{Object.keys(permissionMap.get(row.id)?.overrides||{}).length>0&&<span className="ml-2 font-semibold text-amber-800">Modified</span>}</div>
            <div className="grid gap-1">
              {districtRows.map((district) => (
                <label key={district.district_key} className="inline-flex items-center gap-2">
                  <input
                    name="district_key"
                    type="checkbox"
                    value={district.district_key}
                    checked={assignedDistricts.has(district.district_key)}
                    readOnly disabled
                  />
                  <span>
                    {district.display_name}
                    {!district.enabled ? " (disabled)" : ""}
                  </span>
                </label>
              ))}
            </div>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={row.active} readOnly disabled />
              Active
            </label>
            <div className="flex flex-wrap gap-3">{canManage&&<><Link href={`/users/${row.id}/permissions`} className="font-semibold underline">Manage permissions</Link><form action={sendPasswordReset}><button name="email" value={row.email} className="underline">Reset password</button></form></>}</div>
            <dl className="col-span-full grid gap-3 rounded border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-3">
              <div><dt className="font-semibold">Account type</dt><dd>{identityError ? "Unavailable" : kind === "ai" ? "AI" : kind === "human" ? "Human" : "Unclassified"}{!identityError && identity?.enabled === false && " · classification disabled"}</dd></div>
              <div><dt className="font-semibold">Effective NRCS role</dt><dd className="capitalize">{effectiveRole}{!permissionError&&Object.keys(permissionMap.get(row.id)?.overrides||{}).some(k=>!k.startsWith("alerts."))&&" · custom permissions"}</dd>{!identityError && accessEnabled && kind !== "human" && <dd className="mt-1 text-xs text-neutral-600">The stored {row.role} role does not override the {kind === "ai" ? "AI" : "unclassified account"} base; individual AI grants apply separately.</dd>}</div>
              <div><dt className="font-semibold">Official Alerts permissions</dt><dd>{!identityError&&!permissionError&&kind==='human'&&accessEnabled ? permissionScope(permissionSubject,'alerts.read')===0?'No access':[['alerts.administer','Administration'],['alerts.review','Review'],['alerts.edit_external','External intervention'],['alerts.draft','Drafts']].filter(([key])=>permissionScope(permissionSubject,key)>0).map(([,label])=>label).join(' · ')||'Read-only':alertAccess}</dd>{!identityError && kind === "human" && accessEnabled && <dd className="mt-1 text-xs text-neutral-600">{canPublishAlerts ? "KRTR publishing authorized. " : "KRTR publishing not authorized. "}{row.role === "editor" && identity?.grants.includes("review") && "School activity review authorized. "}MFA is required for changes.</dd>}<dd className="mt-1 text-xs text-neutral-600">Assigned individual grants: {identityError ? "Unavailable" : identity?.grants.length ? identity.grants.map(grant => grant === "publish_krtr" ? "KRTR publishing" : grant === "review" ? "School activity review" : grant).join(", ") : "None"}</dd></div>
            </dl>
          </div>
          );
        })}
      </section>

      <section className="rounded border border-neutral-200 bg-white">
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 border-b border-neutral-200 px-4 py-3 text-xs font-semibold uppercase text-neutral-500">
          <div>Pending Email</div>
          <div>Role</div>
          <div>Status</div>
          <div>Actions</div>
        </div>
        {pendingInvitations.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2 border-b border-neutral-100 px-4 py-3 text-sm"
          >
            <div>{row.email}</div>
            <div className="capitalize">{row.role}</div>
            <div>{row.active ? "Invited" : "Disabled"}</div>
            <form action={deactivateInvitation}>
              <input type="hidden" name="id" value={row.id} />
              <button className="underline" disabled={!row.active||!canManage}>
                Disable
              </button>
            </form>
          </div>
        ))}
      </section>
    </div>
  );
}
