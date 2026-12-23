import EventDetailsDialog from "@/components/public/EventDetailsDialog";
import EventImage from "@/components/public/EventImage";
import { communityCategory, communityLocationMatches, COMMUNITY_CATEGORIES, COMMUNITY_LOCATIONS } from "@/lib/communityCalendar";
import type { ContentTaxonomy } from "@/lib/contentTaxonomy";
import {eventDisplayTitle,cancellationIsVisible} from '@/lib/eventPresentation';
import SalesPlacement from "@/components/public/SalesPlacement";
import { type DistrictKey } from "@/lib/districts";
import { createPublicClient } from "@/lib/supabase/public";
import {
  formatNaiveDateTime,
  getDateTextInTimeZone,
  getDateTimeTextInTimeZone,
  getNaiveDateText,
  getNaiveDateTimeText,
} from "@/lib/dates";
import { formatEventLocation, getEventTown } from "@/lib/events";


const PAGE_SIZE = 25;
const FILTER_LOOKAHEAD_LIMIT = 500;

type ClassificationKind = "sport" | "extra_curricular" | "event_type";

type ClassificationTerm = {
  id: string;
  kind: ClassificationKind;
  name: string;
  enabled: boolean;
};

type EventItem = {
  id: string;
  title: string;
  description: string | null;
  body_html: string | null;
  location: string | null;
  start_at: string;
  end_at: string | null;
  image_url: string | null;
  link_1_url: string | null;
  link_1_text: string | null;
  link_2_url: string | null;
  link_2_text: string | null;
  location_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  is_school_sports: boolean;
  content_taxonomy?: ContentTaxonomy | null;
  real_world_status?: string | null;
  cancellation_visible_until?: string | null;
  chamber_event_label?: string | null;
  event_classification_assignments?: Array<{
    event_classification_terms: ClassificationTerm | ClassificationTerm[] | null;
  }>;
};

function includeOnCalendar(event: EventItem, nowText: string, todayDate: string) {
  if (event.real_world_status === "canceled") return cancellationIsVisible(event,nowText);
  const startDay = getNaiveDateText(event.start_at);
  const endDay = getNaiveDateText(event.end_at);
  if (endDay && endDay > startDay) return endDay >= todayDate;
  if (event.end_at) return getNaiveDateTimeText(event.end_at) >= nowText;
  return startDay >= todayDate;
}

function getClassification(event: EventItem) {
  const term = event.event_classification_assignments?.[0]?.event_classification_terms || null;
  return Array.isArray(term) ? term[0] || null : term;
}

function getParamSet(value: string | string[] | undefined) {
  return new Set((Array.isArray(value) ? value : value ? [value] : []).map((item) => item.trim()).filter(Boolean));
}

function getLastParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[value.length - 1] : value;
}

function withParams(base: Record<string, string | string[] | undefined>, next: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(base)) {
    if (!value) continue;
    if (Array.isArray(value)) {
      for (const entry of value) params.append(key, entry);
    } else {
      params.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined) params.delete(key);
    else params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `/calendar?${query}` : "/calendar";
}

function formatEventWindow(startAt: string, endAt: string | null) {
  if (!endAt) return formatNaiveDateTime(startAt);
  return `${formatNaiveDateTime(startAt)} - ${formatNaiveDateTime(endAt)}`;
}

function eventDirections(event: EventItem) {
  const destination = [event.address, event.city, [event.state, event.zip].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ") || event.location?.trim() || "";
  if (!destination) return null;
  const encoded = encodeURIComponent(destination);
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encoded}`,
    apple: `https://maps.apple.com/?daddr=${encoded}&dirflg=d`,
  };
}

function startOfCurrentWeekSunday(dateText: string) {
  const [year, month, day] = dateText.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date.toISOString().slice(0, 10);
}

function addDays(dateText: string, days: number) {
  const [year, month, day] = dateText.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function validCalendarDate(value?: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return "";
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

function formatTime(value: string) {
  const match = value.replace(" ", "T").match(/T(\d{2}):(\d{2})/);
  if (!match) return "";
  const date = new Date(Date.UTC(2000, 0, 1, Number(match[1]), Number(match[2])));
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(date);
}

function eventMatchesFilters(
  event: EventItem,
  selectedTowns: Set<string>,
  selectedSports: Set<string>,
  selectedActivities: Set<string>,
  selectedEventType: string,
  includeSchoolSports: boolean
) {
  const term = getClassification(event);
  const isSchoolSport = event.is_school_sports || term?.kind === "sport";
  if (!includeSchoolSports && isSchoolSport) return false;
  if (selectedSports.size > 0 && (!term || term.kind !== "sport" || !selectedSports.has(term.name))) return false;
  if (selectedActivities.size > 0 && (!term || term.kind !== "extra_curricular" || !selectedActivities.has(term.name))) return false;
  if (selectedEventType && (!term || term.kind !== "event_type" || term.name !== selectedEventType)) return false;
  if (selectedTowns.size > 0 && !selectedTowns.has(getEventTown(event))) return false;
  return true;
}

function ChamberLabel({ event }: { event: EventItem }) {
  return event.chamber_event_label
    ? <p className="mb-1 text-sm font-semibold text-amber-900">{event.chamber_event_label}</p>
    : null;
}

function renderEventDetails(event: EventItem) {
  const links = [
    { url: event.link_1_url?.trim(), text: event.link_1_text?.trim() },
    { url: event.link_2_url?.trim(), text: event.link_2_text?.trim() },
  ].filter((link) => Boolean(link.url));
  const locationLines = formatEventLocation(event);
  const term = getClassification(event);
  const directions = eventDirections(event);

  return (
    <div className={`mt-3 grid gap-3 ${event.image_url ? "sm:grid-cols-[112px_minmax(0,1fr)]" : ""}`}>
      {event.image_url && (
        <EventImage src={event.image_url} title={event.title} />
      )}
      <div className="min-w-0 space-y-2">
      <div className="text-sm text-neutral-600">{formatEventWindow(event.start_at, event.end_at)}</div>
      {term && <div className="text-sm font-medium">{term.name}</div>}
      {locationLines.length > 0 && (
        <div className="text-sm text-neutral-700">
          {locationLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}
      <details className="mt-2 text-sm" data-track="calendar_event_details"><summary className="w-fit cursor-pointer font-semibold underline">Event details and directions</summary>
      {directions && (
        <section className="grid gap-2 border-t border-neutral-200 pt-3">
          <h3 className="text-sm font-semibold">Get Directions</h3>
          <div className="flex flex-wrap gap-2">
            <a href={directions.google} target="_blank" rel="noreferrer" className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">
              Google Maps
            </a>
            <a href={directions.apple} target="_blank" rel="noreferrer" className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">
              Apple Maps
            </a>
          </div>
        </section>
      )}
      {event.body_html ? (
        <div className="event-rich-text text-sm text-neutral-700" dangerouslySetInnerHTML={{ __html: event.body_html }} />
      ) : event.description ? (
        <p className="text-sm text-neutral-700">{event.description}</p>
      ) : null}
      {!event.body_html && links.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {links.map((link, index) => (
            <a key={`${event.id}-link-${index}`} href={link.url} target="_blank" rel="noreferrer" className="font-semibold underline">
              {link.text || link.url}
            </a>
          ))}
        </div>
      )}
      </details>
      </div>
    </div>
  );
}

export default async function CommunityCalendarPage({
  districtKey,
  searchParams,
  embedded = false,
  trackAds = true,
}: {
  districtKey: DistrictKey;
  embedded?: boolean;
  trackAds?: boolean;
  searchParams?: Promise<{
    category?: string;
    location?: string;
    towns?: string | string[];
    sports?: string | string[];
    activities?: string | string[];
    event_type?: string;
    view?: string;
    offset?: string;
    week_start?: string;
    from?: string;
    to?: string;
    weeks?: string;
    selected_event?: string;
    include_school_sports?: string | string[];
  }>;
}) {
  const resolvedSearchParams = (await searchParams) || {};
  const supabase = createPublicClient();

  const nowText = getDateTimeTextInTimeZone();
  const todayDate = getDateTextInTimeZone();
  const selectedTowns = getParamSet(resolvedSearchParams.towns);
  const selectedSports = getParamSet(resolvedSearchParams.sports);
  const selectedActivities = getParamSet(resolvedSearchParams.activities);
  const selectedEventType = String(resolvedSearchParams.event_type || "");
  const includeSchoolSports = getLastParam(resolvedSearchParams.include_school_sports) !== "0";
  const view = resolvedSearchParams.view === "calendar" ? "calendar" : "list";
  const category = COMMUNITY_CATEGORIES.find(value => value === resolvedSearchParams.category) || "All";
  const location = COMMUNITY_LOCATIONS.find(value => value === resolvedSearchParams.location) || "All locations";
  const offset = Math.max(0, Number(resolvedSearchParams.offset || "0") || 0);
  const weeks = resolvedSearchParams.weeks === "4" ? 4 : 1;
  let from = validCalendarDate(resolvedSearchParams.from);
  let to = validCalendarDate(resolvedSearchParams.to);
  if (from && to && from > to) [from, to] = [to, from];
  const firstWeek = from ? startOfCurrentWeekSunday(from) : "";
  const lastWeek = to ? startOfCurrentWeekSunday(to) : "";
  const requestedWeek = validCalendarDate(resolvedSearchParams.week_start);
  let calendarStart = requestedWeek ? startOfCurrentWeekSunday(requestedWeek) : firstWeek || startOfCurrentWeekSunday(todayDate);
  if (firstWeek && calendarStart < firstWeek) calendarStart = firstWeek;
  if (lastWeek && calendarStart > lastWeek) calendarStart = lastWeek;
  const rangeEnd = lastWeek ? addDays(lastWeek, 7) : "";
  const windowEnd = addDays(calendarStart, weeks * 7);
  const calendarEnd = rangeEnd && rangeEnd < windowEnd ? rangeEnd : windowEnd;
  const selectedEventId = String(resolvedSearchParams.selected_event || "");
  const selectColumns =
      "id, title, description, body_html, location, location_name, address, city, state, zip, start_at, end_at, image_url, link_1_url, link_1_text, link_2_url, link_2_text, is_school_sports, content_taxonomy, real_world_status, cancellation_visible_until, chamber_event_label, event_classification_assignments(event_classification_terms(id, kind, name, enabled))";

  const displayEvents: EventItem[] = [];
  {
    const start = view === "calendar" ? calendarStart : from || (to ? "" : todayDate);
    const end = view === "calendar" ? calendarEnd : to ? addDays(to, 1) : "";
    for (let index = 0; ; index += FILTER_LOOKAHEAD_LIMIT) {
      let query = supabase.from("events").select(selectColumns).eq("district_key", districtKey).eq("status", "published");
      if (start) query = query.or(`start_at.gte.${start},end_at.gte.${start},cancellation_visible_until.gte.${start}`);
      if (end) query = query.lt("start_at", end);
      const { data: rows, error: rangeError } = await query.order("start_at").order("id").range(index, index + FILTER_LOOKAHEAD_LIMIT - 1);
      if (rangeError) throw new Error(`[CommunityCalendarPage] ${rangeError.message}`);
      displayEvents.push(...((rows || []) as unknown as EventItem[]));
      if (!rows || rows.length < FILTER_LOOKAHEAD_LIMIT) break;
    }
  }
  const filteredEvents = displayEvents.filter((event) =>
    (category === "All" || communityCategory(event) === category) && communityLocationMatches(event, location) &&
    cancellationIsVisible(event,nowText) && (view !== "list" || Boolean(from || to) || includeOnCalendar(event, nowText, todayDate)) &&
    eventMatchesFilters(
      event,
      selectedTowns,
      selectedSports,
      selectedActivities,
      selectedEventType,
      includeSchoolSports
    )
  );
  const pageEvents = view === "list" ? filteredEvents.slice(0, offset + PAGE_SIZE) : filteredEvents;
  const hasMore = view === "list" && filteredEvents.length > offset + PAGE_SIZE;
  const calendarEvents = filteredEvents.filter((event) => {
    const startDay = getNaiveDateText(event.start_at);
    const endDay = getNaiveDateText(event.end_at) || startDay;
    return startDay < calendarEnd && endDay >= calendarStart;
  });
  const calendarDays = Array.from({ length: weeks * 7 }, (_value, index) => addDays(calendarStart, index))
    .filter((day) => day < calendarEnd);
  const selectedCalendarEvent =
    view === "calendar" && selectedEventId
      ? calendarEvents.find((event) => event.id === selectedEventId) || null
      : null;

  const Container = embedded ? "div" : "main";
  const Heading = embedded ? "h2" : "h1";
  const DateHeading = embedded ? "h3" : "h2";
  const EventHeading = embedded ? "h4" : "h3";
  const listStartDay = from || (to ? "" : todayDate);
  const groupDay = (event: EventItem) => {
    const startDay = getNaiveDateText(event.start_at);
    return listStartDay && startDay < listStartDay ? listStartDay : startDay;
  };
  return (
    <Container className={embedded ? "min-w-0" : "mx-auto max-w-site px-4 py-6"}>
      <section id="calendar" aria-label="Community Calendar" className="rounded-lg bg-white p-4 sm:p-6">
        <header className="mb-4">
          <Heading className="text-2xl font-semibold text-krtrNavy">Community Calendar</Heading>
          <p className="text-sm text-neutral-600">Upcoming community events, sorted by soonest start time.</p>
          <p className="mt-2 text-sm text-neutral-700">Have something coming up? <a href="/calendar/submit" data-track="event_submission_start" className="font-semibold underline">Submit an Event</a>.</p>
        </header>
        {trackAds && <SalesPlacement product="P06"/>}

        <form action="/calendar" data-track-submit="calendar_filter" className="mb-5 rounded border border-neutral-200 bg-neutral-50 p-4">
          <input type="hidden" name="view" value={view} />
          {view === "calendar" && <input type="hidden" name="weeks" value={weeks} />}
          <details className="mb-4 text-sm" open={Boolean(from || to)}>
          <summary className="w-fit cursor-pointer font-semibold">Date range (optional)</summary>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <label className="grid gap-1">Start date<input className="rounded border bg-white p-2" type="date" name="from" defaultValue={from} /></label>
            <label className="grid gap-1">End date<input className="rounded border bg-white p-2" type="date" name="to" defaultValue={to} /></label>
          </div>
          </details>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-semibold">Category<select name="category" defaultValue={category} className="min-w-0 rounded border bg-white p-2">{COMMUNITY_CATEGORIES.map(value => <option key={value}>{value}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold">Location<select name="location" defaultValue={location} className="min-w-0 rounded border bg-white p-2">{COMMUNITY_LOCATIONS.map(value => <option key={value}>{value}</option>)}</select></label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" className="rounded bg-neutral-900 px-3 py-2 text-sm font-semibold text-white">Apply</button>
            <a href="/calendar" className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">Clear</a>
          </div>
        </form>

        <nav aria-label="Choose an event date" className="mb-4 flex gap-2 overflow-x-auto pb-2">
          <a href={withParams(resolvedSearchParams, { from: undefined, to: undefined, offset: 0, view: "list" })} className="shrink-0 rounded border px-3 py-2 text-sm font-semibold">Upcoming</a>
          {Array.from({ length: 7 }, (_, index) => addDays(todayDate, index)).map(day => <a key={day} data-track="calendar_date" href={withParams(resolvedSearchParams, { from: day, to: day, offset: 0, view: "list" })} aria-current={from === day && to === day ? "date" : undefined} className={`shrink-0 rounded border px-3 py-2 text-center text-sm ${from === day && to === day ? "bg-krtrNavy text-white" : "bg-white"}`}>{new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" })}</a>)}
        </nav>
        <div className="mb-5 flex flex-wrap gap-3">
          <a href={withParams(resolvedSearchParams, { view: "list", offset: 0, selected_event: undefined })} className={`rounded px-3 py-2 text-sm font-semibold ${view === "list" ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}>List</a>
          <a href={withParams(resolvedSearchParams, { view: "calendar", offset: 0, week_start: calendarStart, selected_event: undefined })} className={`rounded px-3 py-2 text-sm font-semibold ${view === "calendar" ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}>Calendar</a>
          {view === "calendar" && (
            <>
              {(!firstWeek || calendarStart > firstWeek) && <a href={withParams(resolvedSearchParams, { week_start: addDays(calendarStart, -7), selected_event: undefined })} className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">Previous</a>}
              {(!rangeEnd || calendarEnd < rangeEnd) && <a href={withParams(resolvedSearchParams, { week_start: addDays(calendarStart, 7), selected_event: undefined })} className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">Next</a>}
              <a href={withParams(resolvedSearchParams, { weeks: 1, selected_event: undefined })} className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">1 Week</a>
              <a href={withParams(resolvedSearchParams, { weeks: 4, selected_event: undefined })} className="hidden rounded border border-neutral-300 px-3 py-2 text-sm font-semibold md:inline-block">4 Weeks</a>
            </>
          )}
        </div>

        {view === "list" ? (
          pageEvents.length > 0 ? (
            <div className="grid gap-4">
              {pageEvents.map((event, index) => (
                <div key={event.id}>
                {(index === 0 || groupDay(pageEvents[index - 1]) !== groupDay(event)) && <DateHeading className="mb-3 border-b pb-2 font-semibold text-krtrNavy">{new Date(groupDay(event) + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" })}</DateHeading>}
                <article key={event.id} id={`event-${index}`} className={`scroll-mt-6 rounded border p-4 ${event.chamber_event_label ? "border-2 border-amber-500" : "border-neutral-200"}`}>
                  <ChamberLabel event={event} />
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-600">{communityCategory(event)}</p>
                  <EventHeading className={`text-lg font-semibold ${event.real_world_status==='canceled'?'text-red-800':''}`}>{eventDisplayTitle(event)}</EventHeading>
                  {event.real_world_status && !["scheduled","canceled","postponed","rescheduled"].includes(event.real_world_status) && <p className="font-bold uppercase">{event.real_world_status}</p>}
                  {renderEventDetails(event)}
                </article>
                </div>
              ))}
              {hasMore && (
                <a href={`${withParams(resolvedSearchParams, { view: "list", offset: offset + PAGE_SIZE })}#event-${offset + PAGE_SIZE}`} className="w-fit rounded border border-neutral-300 px-4 py-2 text-sm font-semibold">Load more</a>
              )}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">No upcoming events are currently listed.</p>
          )
        ) : (
          <>
            <p className="mb-2 hidden text-xs text-neutral-500 sm:block">Scroll across to see the full week.</p>
            <div tabIndex={0} role="region" aria-label="Calendar week grid" className="calendar-week-scroll overflow-x-auto rounded-xl border border-neutral-200 bg-neutral-50/70">
            <div className="calendar-week-grid grid gap-px bg-neutral-200 sm:grid-cols-[repeat(7,minmax(160px,1fr))]">
              {calendarDays.map((day) => {
                const dayEvents = calendarEvents.filter((event) => {
                  const startDay = getNaiveDateText(event.start_at);
                  const endDay = getNaiveDateText(event.end_at) || startDay;
                  return startDay <= day && day <= endDay;
                });
                return (
                  <section key={day} aria-label={new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", dateStyle: "full" })} className={`min-w-0 p-3 sm:min-h-[240px] ${day === todayDate ? "bg-slate-50" : "bg-white"}`}>
                    <header className="mb-3 flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                      <h3 className="text-sm font-semibold text-krtrNavy">
                        <span className="block text-xs font-medium uppercase tracking-wider text-neutral-500">{new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" })}</span>
                        <time dateTime={day} className="mt-1 block">{new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })}</time>
                      </h3>
                      {day === todayDate && <span className="rounded-full bg-krtrNavy px-2 py-1 text-[10px] font-semibold text-white">Today</span>}
                    </header>
                    <div className="grid content-start gap-3">
                      {!dayEvents.length && <p className="py-2 text-xs text-neutral-500">No events listed</p>}
                      {dayEvents.map((event) => (
                        <article key={event.id} className={`min-w-0 overflow-hidden rounded-lg border bg-white p-2 shadow-sm ${event.chamber_event_label ? "border-2 border-amber-500" : "border-neutral-200"}`}>
                          {event.image_url && <EventImage src={event.image_url} title={event.title} compact />}
                        <a
                          href={withParams(resolvedSearchParams, {
                            view: "calendar",
                            week_start: calendarStart,
                            selected_event: event.id,
                          })}
                          style={event.real_world_status==='canceled'?{color:'#991b1b'}:undefined}
                          aria-label={`${formatTime(event.start_at)} ${eventDisplayTitle(event)}`}
                          className="block min-w-0 rounded px-1 py-2 text-sm transition hover:bg-neutral-50 focus-visible:outline-offset-2"
                        >
                          <span className="block text-xs font-semibold text-neutral-600">{formatTime(event.start_at)}</span>
                          <span className="mt-1 block break-words font-semibold leading-5 text-krtrNavy" style={event.real_world_status === "canceled" ? { color: "#991b1b" } : undefined}>{eventDisplayTitle(event)}</span>
                          {(event.location_name || event.city) && <span className="mt-2 block break-words text-xs leading-4 text-neutral-600">{event.location_name || event.city}</span>}
                          {event.chamber_event_label && <span title={event.chamber_event_label} className="mt-2 inline-block rounded bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900">Chamber</span>}
                        </a>
                        </article>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
            </div>
            {selectedCalendarEvent && (
              <EventDetailsDialog closeHref={withParams(resolvedSearchParams, { selected_event: undefined })}>
                <article className={`relative z-10 max-h-[85vh] w-full max-w-2xl overflow-auto rounded bg-white p-5 shadow-xl ${selectedCalendarEvent.chamber_event_label ? "border-2 border-amber-500" : ""}`}>
                  <ChamberLabel event={selectedCalendarEvent} />
                  <header className="mb-4 flex items-start justify-between gap-4">
                    <div>
                      <h2 className={`text-xl font-semibold ${selectedCalendarEvent.real_world_status==='canceled'?'text-red-800':''}`}>{eventDisplayTitle(selectedCalendarEvent)}</h2>
                      <p className="mt-1 text-sm text-neutral-600">
                        {formatTime(selectedCalendarEvent.start_at)} on {getNaiveDateText(selectedCalendarEvent.start_at)}
                      </p>
                    </div>
                    <a
                      href={withParams(resolvedSearchParams, { selected_event: undefined })}
                      className="rounded bg-neutral-900 px-3 py-2 text-sm font-semibold text-white"
                    >
                      Close
                    </a>
                  </header>
                  {renderEventDetails(selectedCalendarEvent)}
                </article>
              </EventDetailsDialog>
            )}
          </>
        )}
        <a href="/calendar" data-track="calendar_full" className="mt-5 inline-block font-semibold underline">Full calendar and additional dates</a>
        <a href="/discover?kind=event" className="mt-3 block text-sm underline">More event classification filters</a>
      </section>
    </Container>
  );
}
