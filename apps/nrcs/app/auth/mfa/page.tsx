import { redirect } from 'next/navigation';
import { createNrcsServerClient } from '@/lib/server';
import NrcsMfa from '@/components/NrcsMfa';
import { safeNrcsNext } from '@/lib/mfa';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verify authenticator | KRTR NRCS', robots: { index: false, follow: false } };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const db = await createNrcsServerClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');
  const next = safeNrcsNext((await searchParams).next);
  return <main className="mx-auto min-h-screen max-w-lg p-6"><h1 className="mb-4 text-2xl font-semibold">Verify your authenticator</h1><NrcsMfa challenge next={next} /></main>;
}
