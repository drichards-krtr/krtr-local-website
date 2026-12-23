import "server-only";
import { createServiceClient } from "@/lib/supabase/admin";

// Assisted onboarding uses an explicit server-only invitation list. Existing
// participants retain access without requiring any account or preference changes.
export function invitedEmail(email: string | undefined | null) {
  return !!email && (process.env.MYKRTR_INVITED_EMAILS || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean).includes(email.trim().toLowerCase());
}

export async function emailHasPrivateAccess(email: string) {
  if (invitedEmail(email)) return true;
  const admin = createServiceClient();
  // Auth has no get-user-by-email operation. Read pages rather than creating an
  // account with generateLink before eligibility has been established.
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw Error("Private access verification unavailable.");
    const user = data.users.find(user => user.email?.toLowerCase() === email.toLowerCase());
    if (user) {
      const { data: member, error } = await admin.from("mykrtr_members").select("id").eq("user_id", user.id).maybeSingle();
      if (error) throw Error("Private access verification unavailable.");
      return !!member;
    }
    if (data.users.length < 200) return false;
  }
}
