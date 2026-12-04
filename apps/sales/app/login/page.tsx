import {getSalesIdentity} from "@/lib/auth";import {authDestination} from "@/lib/redirects.mjs";
import Link from "next/link";
import AuthForm from "@/components/AuthForm";
import { getSalesSupabaseEnv } from "@/lib/env";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: { searchParams: Promise<{ notice?: string;next?:string }> }) {
  if (!getSalesSupabaseEnv()) redirect("/setup");
  const { notice,next } = await searchParams;const destination=authDestination(next);if(await getSalesIdentity())redirect(destination);
  return <main className="auth"><section className="card"><p className="eyebrow">KRTR Local Sales</p><h1>Sign in</h1>
    {notice === "access" && <p className="notice">Sign in with an active Sales account. Access must be assigned by KRTR.</p>}
    {notice === "password" && <p className="success">Password saved. Sign in with your new password.</p>}
    {notice === "callback" && <p className="error">This sign-in link is invalid or expired. Request a new link.</p>}
    <AuthForm mode="login" next={destination} /><p><Link href="/reset-password">Forgot password?</Link></p><p className="muted">Access is by invitation. Open your organization invitation to create or join your account.</p>
  </section></main>;
}
