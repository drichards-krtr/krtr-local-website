import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { CMS_SESSION_COOKIE, isCmsSessionExpired } from "@/lib/cmsSession";
import { isLegacyEditorialPath, legacyEditorialEnabled } from "@/lib/editorialFeatureFlag";
import { isExplicitDistrictHost, resolveDistrictFromHost } from "@/lib/districts";
import { publicCacheDestination } from "@/lib/publicCacheRouting";
import { createServerClient } from '@supabase/ssr';

async function refreshMembershipSession(request:NextRequest) {
    let response=NextResponse.next({request});
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if(url&&key){const db=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll:values=>{for(const v of values)request.cookies.set(v.name,v.value);response=NextResponse.next({request});for(const v of values)response.cookies.set(v.name,v.value,v.options);}}});await db.auth.getUser();}
    response.headers.set('Cache-Control','private, no-store');return response;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if(['/my-krtr','/my-krtr/trial','/my-krtr/alerts','/my-krtr/billing','/my-krtr/subscribe','/my-krtr/terms'].includes(pathname)) return refreshMembershipSession(request);

  // Scope is encoded into the internal path, so ISR never shares a district's
  // output with another host. Only trusted host routing selects this scope.
  if (/^\/(article-cache|public-cache)(\/|$)/.test(pathname)) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (request.method === "GET" || request.method === "HEAD") {
    const route = publicCacheDestination(pathname, request.nextUrl.searchParams);
    if (route) {
      const host = request.headers.get("host");
      const scope = isExplicitDistrictHost(host) ? resolveDistrictFromHost(host) : "global";
      const destination = request.nextUrl.clone();
      destination.pathname = `/public-cache/${scope}/${route.view}${route.parts.length ? "/" + route.parts.join("/") : ""}`;
      destination.search = "";
      return NextResponse.rewrite(destination);
    }
  }
  if (/^\/stories\/[^/]+\/?$/.test(pathname)) {
    const host = request.headers.get("host");
    const scope = isExplicitDistrictHost(host) ? resolveDistrictFromHost(host) : "global";
    const destination = request.nextUrl.clone();
    destination.pathname = `/article-cache/${scope}/${pathname.split("/")[2]}`;
    return NextResponse.rewrite(destination);
  }

  if (!pathname.startsWith("/cms") || pathname === "/cms/login") {
    return NextResponse.next();
  }

  const sessionValue = request.cookies.get(CMS_SESSION_COOKIE)?.value;
  if (!sessionValue || isCmsSessionExpired(sessionValue)) {
    const loginUrl = new URL("/cms/login", request.url);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete(CMS_SESSION_COOKIE);
    return response;
  }

  if (!legacyEditorialEnabled() && isLegacyEditorialPath(pathname)) {
    return NextResponse.redirect(new URL("/cms", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api(?:/|$)|_next(?:/|$)|[^/]+\\.[^/]+$).*)"],
};
