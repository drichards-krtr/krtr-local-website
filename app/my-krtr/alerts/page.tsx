import {notFound} from 'next/navigation';
import {officialAlertEmailSettings} from '@/lib/official-alerts/emailServer';
import {officialAlertEmailAccess} from '@/lib/official-alerts/emailAccess';
import {currentMember} from '@/lib/mykrtr/server';
import {createPublicClient} from '@/lib/supabase/public';
import SchoolCityAlertPreferences from '@/components/SchoolCityAlertPreferences';
import SchoolCityAlertSignIn from '@/components/SchoolCityAlertSignIn';
export const dynamic='force-dynamic';
export default async function AlertPreferencesPage(){
 if(process.env.OFFICIAL_ALERTS_EMAIL_ENABLED!=='true')notFound();
 if(!officialAlertEmailAccess(await officialAlertEmailSettings()).enrollment)notFound();
 const {user}=await currentMember();
 if(!user)return <main className="mx-auto max-w-xl p-6"><h1 className="text-2xl font-bold">School &amp; City Alerts</h1><p className="my-4">Free official alert emails. No paid membership or credit card is required.</p><SchoolCityAlertSignIn/></main>;
 const {data:directory,error}=await createPublicClient().from('official_alert_directory').select('id,name,categories').eq('active',true).order('name');if(error)throw new Error('Participating organizations are unavailable.');
 const organizations=(directory||[]).map(o=>({id:o.id,name:o.name,categories:(o.categories as Array<{id:string}>).map(c=>c.id)}));
 const categories=[...new Set(organizations.flatMap(o=>o.categories))];
 return <main className="mx-auto max-w-xl p-6"><h1 className="text-2xl font-bold">School &amp; City Alerts</h1><p className="my-4">Free official alert emails, independent of paid My KRTR Local membership.</p><SchoolCityAlertPreferences organizations={organizations} categories={categories}/></main>;
}
