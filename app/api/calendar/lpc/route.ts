import { getDateTextInTimeZone, getNaiveDateText } from "@/lib/dates";
import { eventDisplayTitle } from "@/lib/eventPresentation";
import { createPublicClient } from "@/lib/supabase/public";

const TIME_ZONE = "America/Chicago";
const PAGE_SIZE = 100;
const headers = { "Access-Control-Allow-Origin": "*" };

function validDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addDays(day: string, count: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const from = params.get("from") ?? getDateTextInTimeZone(new Date(), TIME_ZONE);
  const to = params.get("to") ?? (validDay(from) ? addDays(from, 89) : "");
  const offsetText = params.get("offset") ?? "0";
  const offset = Number(offsetText);
  if (!validDay(from) || !validDay(to) || from > to || to > addDays(from, 365)
      || !/^\d{1,5}$/.test(offsetText) || offset > 10000) {
    return Response.json({ error: "Use YYYY-MM-DD dates spanning at most 366 days and an offset from 0 to 10000." }, { status: 400, headers });
  }

  try {
    const { data, error } = await createPublicClient().from("events")
      .select("id,title,description,start_at,end_at,location,location_name,address,city,state,zip,image_url,real_world_status,chamber_event_label")
      .eq("district_key", "dlpc")
      .eq("status", "published")
      .ilike("city", "La Porte City")
      .or(`start_at.gte.${from}T00:00:00,end_at.gte.${from}T00:00:00`)
      .lt("start_at", `${addDays(to, 1)}T00:00:00`)
      .order("start_at").order("id")
      .range(offset, offset + PAGE_SIZE);
    if (error) throw error;

    const events = data.slice(0, PAGE_SIZE).map((event) => ({
      id: event.id,
      title: eventDisplayTitle(event),
      description: event.description,
      startsAt: event.start_at.replace(" ", "T"),
      endsAt: event.end_at?.replace(" ", "T") ?? null,
      status: event.real_world_status ?? "scheduled",
      location: {
        name: event.location_name || event.location,
        address: event.address,
        city: event.city,
        state: event.state,
        postalCode: event.zip,
      },
      imageUrl: event.image_url,
      chamberLabel: event.chamber_event_label,
      url: `https://www.krtrlocal.tv/calendar?${new URLSearchParams({
        view: "calendar",
        week_start: getNaiveDateText(event.start_at),
        selected_event: event.id,
      })}`,
    }));
    return Response.json({
      timeZone: TIME_ZONE, from, to, events,
      nextOffset: data.length > PAGE_SIZE && offset + PAGE_SIZE <= 10000 ? offset + PAGE_SIZE : null,
    }, { headers: { ...headers, "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } });
  } catch (error) {
    console.error("[LPC calendar feed]", error);
    return Response.json({ error: "Calendar feed temporarily unavailable." }, { status: 503, headers });
  }
}
