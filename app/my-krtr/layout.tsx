import type { ReactNode } from "react";
import { currentMember } from "@/lib/mykrtr/server";
import MyKrtrAccount from "@/components/MyKrtrAccount";

export const metadata = { robots: { index: false, follow: false } };
export default async function PrivateMembershipLayout({ children }: { children: ReactNode }) {
  const { user } = await currentMember();
  if (!user) return <main className="mx-auto max-w-xl space-y-4 p-6"><h1 className="text-2xl font-semibold">MyKRTR Local private access</h1><p>Access is limited to invited participants. Sign in with your authorized email address.</p><MyKrtrAccount email={null} member={null} terms={[]} /></main>;
  return children;
}
