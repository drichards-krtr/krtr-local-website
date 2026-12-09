import { redirect } from 'next/navigation';
import { createNrcsServerClient } from '@/lib/server';
import NrcsMfa from '@/components/NrcsMfa';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Account Security | KRTR NRCS', robots: { index: false, follow: false } };

export default async function AccountSecurityPage() {
  const db = await createNrcsServerClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');
  return <main className="mx-auto min-h-screen max-w-2xl p-6"><h1 className="text-2xl font-semibold">Account security</h1><p className="my-4">{user.email}</p><NrcsMfa /></main>;
}
