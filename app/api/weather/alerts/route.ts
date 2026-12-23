import { getCurrentDistrictKey } from "@/lib/districtServer";
import { storedDistrictAlerts } from "@/lib/weather/read";

export const dynamic = "force-dynamic";

// Read the existing tracker only. This endpoint never polls NWS or changes
// alert lifecycle records, leases, or the ingestion schedule.
export async function GET() {
  const district = await getCurrentDistrictKey();
  const result = await storedDistrictAlerts(district);
  return Response.json({ alerts: result.alerts, alertHealth: result.health }, {
    headers: { "Cache-Control": "no-store" },
  });
}
