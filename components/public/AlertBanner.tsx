import { createPublicClient } from "@/lib/supabase/public";
import { unstable_noStore as noStore } from "next/cache";
import { getDateTimeTextInTimeZone, getNaiveDateTimeText } from "@/lib/dates";
import { getCurrentWeather } from "@/lib/weather";
import { getCurrentDistrict,getCurrentSiteScopeKey } from "@/lib/districtServer";
import OfficialAlertCarousel from './OfficialAlertCarousel';
import {publicOfficialAlerts} from '@/lib/official-alerts/public';

type AlertRow = {
  id: string;
  message: string;
  link_url: string | null;
  active: boolean;
  start_at: string | null;
  end_at: string | null;
  created_at: string;
};

function isActiveNowInChicago(alert: AlertRow) {
  const nowChicago = getDateTimeTextInTimeZone();
  const startOk = !alert.start_at || getNaiveDateTimeText(alert.start_at) <= nowChicago;
  const endOk = !alert.end_at || getNaiveDateTimeText(alert.end_at) >= nowChicago;
  return alert.active && startOk && endOk;
}

async function LegacyAlertBanner() {
  noStore();
  const district = await getCurrentDistrict();
  const weather = await getCurrentWeather(district.key).catch(() => null);
  if (weather && weather.alerts.length > 0) {
    return (
      <div className="bg-krtrRed text-white">
        <div className="mx-auto max-w-site px-4 py-2 text-center text-sm">
          <a href="/weather" className="font-semibold underline">
            Weather Alert{weather.alerts.length > 1 ? "s" : ""}: {weather.alerts.join(" | ")}
          </a>
        </div>
      </div>
    );
  }

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("alerts")
    .select("id, message, link_url, active, start_at, end_at, created_at")
    .eq("district_key", district.key)
    .is("nrcs_source_id", null)
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("[AlertBanner] alert query failed", error);
    return null;
  }

  const alert =
    (((data || []) as AlertRow[]).find((row) => isActiveNowInChicago(row)) || null);
  if (!alert) return null;

  return (
    <div className="bg-krtrRed text-white">
      <div className="mx-auto max-w-site px-4 py-2 text-center text-sm">
        {alert.link_url ? (
          <a href={alert.link_url} className="font-semibold underline">
            {alert.message}
          </a>
        ) : (
          <span className="font-semibold">{alert.message}</span>
        )}
      </div>
    </div>
  );
}

export default async function AlertBanner() {
  const scope=await getCurrentSiteScopeKey();
  const alerts=await publicOfficialAlerts(scope==='global'?undefined:scope,true).catch(()=>[]);
  return <>{process.env.OFFICIAL_ALERTS_ENABLED==='true'&&<OfficialAlertCarousel initial={alerts} scope={scope}/>}<LegacyAlertBanner/></>;
}
