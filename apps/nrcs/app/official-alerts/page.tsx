import {notFound} from 'next/navigation';
import {officialAlertsEnabled} from '@/lib/officialAlerts';
import OfficialAlertsPortal from '@/components/OfficialAlertsPortal';
import {createNrcsServerClient} from '@/lib/server';
export const dynamic='force-dynamic';
export default async function OfficialAlertsPage() {
  if(!officialAlertsEnabled()) notFound();
  const db=await createNrcsServerClient();const {data:{user}}=await db.auth.getUser();
  const context=user?await db.rpc('official_alert_context'):{data:null};
  return <main className="mx-auto max-w-5xl p-4 sm:p-8"><h1 className="text-3xl font-bold">KRTR Local Official Alerts</h1><p className="my-3">Publish information for your organization and manage its alerts.</p><OfficialAlertsPortal initialContext={context.data}/></main>;
}
