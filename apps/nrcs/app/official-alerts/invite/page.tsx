import {notFound} from 'next/navigation';
import OfficialAlertInvite from '@/components/OfficialAlertInvite';
export const metadata={title:'Accept Official Alerts invitation',referrer:'no-referrer' as const};
export const dynamic='force-dynamic';
export default function InvitePage(){if(process.env.OFFICIAL_ALERTS_ENABLED!=='true')notFound();return <main className="mx-auto max-w-lg p-6"><h1 className="text-2xl font-bold">Accept Official Alerts invitation</h1><OfficialAlertInvite/></main>;}
