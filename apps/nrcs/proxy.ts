import {NextResponse,type NextRequest} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import {needsNrcsMfa} from './lib/mfa';

/** NRCS owns its session refresh boundary. Never inherit the parent CMS proxy.
 * Page/API guards and database policies remain responsible for authorization;
 * external Official Alerts users must not be turned into NRCS staff here.
 */
export async function proxy(request:NextRequest){
 let response=NextResponse.next({request});
 const url=process.env.NEXT_PUBLIC_NRCS_SUPABASE_URL,key=process.env.NEXT_PUBLIC_NRCS_SUPABASE_ANON_KEY;
 if(!url||!key)return response;
 const db=createServerClient(url,key,{cookies:{
  getAll:()=>request.cookies.getAll(),
  setAll(values){for(const cookie of values)request.cookies.set(cookie.name,cookie.value);response=NextResponse.next({request});for(const cookie of values)response.cookies.set(cookie.name,cookie.value,cookie.options);},
 }});
 const bearer=request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
 const {data:{user}}=await db.auth.getUser(bearer);
 if(user){
  const {data:claims,error}=await db.auth.getClaims(bearer);
  if(needsNrcsMfa(user,error?null:claims?.claims.aal as string|undefined)){
   const path=request.nextUrl.pathname;
   const exempt=path==='/account/security'||path==='/auth/mfa'||path==='/login'||path==='/api/auth/callback';
   if(!exempt){
    const blocked=path.startsWith('/api/')?NextResponse.json({error:'Authenticator verification required',code:'mfa_required'},{status:403}):NextResponse.redirect(new URL('/auth/mfa?next='+encodeURIComponent(path+request.nextUrl.search),request.url));
    for(const cookie of response.cookies.getAll())blocked.cookies.set(cookie);
    blocked.headers.set('Cache-Control','private, no-store');return blocked;
   }
  }
 }
 response.headers.set('Cache-Control','private, no-store');return response;
}
export const config={matcher:['/((?!_next(?:/|$)|[^/]+\\.[^/]+$).*)']};
