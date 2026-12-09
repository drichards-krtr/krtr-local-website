import Link from 'next/link';
import MyKrtrShell from '@/components/MyKrtrShell';
import MyKrtrAccount from '@/components/MyKrtrAccount';
import MyKrtrBilling from '@/components/MyKrtrBilling';
import {currentMember} from '@/lib/mykrtr/server';
import {billingServiceFor,publicCheckoutOpen} from '@/lib/mykrtr/billingRuntime';
export const dynamic='force-dynamic';
export const metadata={title:'My KRTR Local account and billing',robots:{index:false,follow:false}};
export default async function Billing({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const [{user,member},params]=await Promise.all([currentMember(),searchParams]);
 const service=user&&member?await billingServiceFor(user.id,member.id):null;const open=await publicCheckoutOpen();const allowed=!!service;
 return <MyKrtrShell><h1 className="mb-4 text-3xl font-bold text-[#24263d]">Subscription and billing</h1><nav aria-label="Membership" className="mb-7 flex flex-wrap gap-x-5 gap-y-2"><Link className="py-2 underline" href="/my-krtr">Email preferences</Link><Link className="py-2 underline" href="/my-krtr/subscribe">Membership plan</Link><Link className="py-2 underline" href="/my-krtr/terms">Subscription terms</Link></nav>
 {!open&&!allowed&&<aside className="mb-7 rounded border-2 border-amber-700 bg-amber-50 p-5"><strong>Paid subscriptions are not open yet.</strong><p>Public launch is planned for February 1, 2027. Live payments remain disabled. Your January pilot is free, and you will not be charged automatically.</p></aside>}
 {!user?<><p className="mb-5">Sign in with the same email you use for My KRTR Local. You do not need a separate billing account.</p><MyKrtrAccount email={null} member={null} terms={[]}/></>:!member?<div className="grid gap-4"><p>Signed in as {user.email}. Save your delivery preferences and email consent before setting up a subscription.</p><Link className="underline" href="/my-krtr">Choose and save my preferences</Link></div>:allowed?<MyKrtrBilling key={user.id} setupReturn={params.setup==='complete'?'complete':params.setup==='cancelled'?'cancelled':undefined}/>:<div className="grid gap-4"><p>Signed in as {user.email}. Your account and preferences are saved.</p><p>When paid subscriptions open, this page will show your trial or paid-through date, invoices, payment options, and cancellation controls.</p><Link className="underline" href="/my-krtr">Manage my January pilot preferences</Link></div>}
 <p className="mt-8 text-base">Questions? <a className="underline" href="mailto:hello@krtrlocal.tv">hello@krtrlocal.tv</a></p></MyKrtrShell>;
}
