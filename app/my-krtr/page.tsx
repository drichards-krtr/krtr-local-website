import MyKrtrShell from '@/components/MyKrtrShell';
import MyKrtrAccount from '@/components/MyKrtrAccount';
import Link from 'next/link';
import {currentMember,memberRegistry} from '@/lib/mykrtr/server';
export const dynamic='force-dynamic';
export const metadata={title:'My KRTR Local',robots:{index:false,follow:false}};
export default async function MyKrtr(){const [{user,member},registry]=await Promise.all([currentMember(),memberRegistry()]);return <MyKrtrShell><h1 className="mb-4 text-3xl font-bold text-[#24263d]">Your local connection</h1><p className="mb-5 text-slate-600">Community information selected for you. Your local news and community calendar remain freely available.</p><nav aria-label="Membership" className="mb-8 flex flex-wrap gap-x-5 gap-y-2"><Link className="py-2 underline" href="/my-krtr/billing">Subscription and billing</Link><Link className="py-2 underline" href="/my-krtr/subscribe">Membership plan</Link></nav><MyKrtrAccount key={user?.id||'signed-out'} email={user?.email||null} member={member} terms={registry.terms}/></MyKrtrShell>;}
