import { NextResponse } from "next/server";
import { createNrcsServerClient } from "@/lib/server";
import { safeNrcsNext } from '@/lib/mfa';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = safeNrcsNext(requestUrl.searchParams.get("next"));

  if (code) {
    const supabase = await createNrcsServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL('/login?error=callback', requestUrl.origin));
  }

  return NextResponse.redirect(new URL('/auth/mfa?next=' + encodeURIComponent(next), requestUrl.origin));
}
