import {hasNrcsPermission} from '@/lib/permissions';
import {eventEditorState,eventStateLabel} from '../../../../../lib/eventPresentation';
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNrcsStaff } from "@/lib/auth";
import { hasNrcsRoleAtLeast } from "@/lib/roles";
import { getNrcsDistrictContext } from "@/lib/districts";
import { formatNaiveDateTime, getDateTextInTimeZone } from "@/lib/localDates";
import { createNrcsServiceClient } from "@/lib/server";
import { syncNrcsEventById } from "@/lib/eventSyncServer";

type EventRow = {
  id: string;
  district_key: string;
  title: string;
  start_at: string;
  end_at: string | null;
  status: string;
  content_taxonomy?: {dimensions?:{event_status?:{state?:string;terms?:Array<{slug:string}>}}};
  city: string;
  created_by: string | null;
  nrcs_event_classification_terms: { name: string; kind: string } | Array<{ name: string; kind: string }> | null;
};

const EVENTS_PAGE_SIZE = 100;

function validDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

function nextDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function syncSearchParams(syncResult: Awaited<ReturnType<typeof syncNrcsEventById>>) {
  if (syncResult.ok) {
    const params = new URLSearchParams({ sync: "success" });
    if (syncResult.cmsEventId) params.set("cmsEventId", syncResult.cmsEventId);
    if (syncResult.cmsSupabaseHost) params.set("cmsSupabaseHost", syncResult.cmsSupabaseHost);
    if (syncResult.cmsStatus) params.set("cmsStatus", syncResult.cmsStatus);
    if (syncResult.nrcsSourceId) params.set("nrcsSourceId", syncResult.nrcsSourceId);
    params.set("cmsApiUrl", syncResult.cmsApiUrl);
    if (syncResult.cmsTable) params.set("cmsTable", syncResult.cmsTable);
    return params.toString();
  }

  const params = new URLSearchParams({
    sync: syncResult.skipped ? "skipped" : "failed",
    syncMessage: syncResult.error || "CMS sync failed",
  });
  return params.toString();
}

async function duplicateEvent(formData: FormData) {
  "use server";
  await requireNrcsStaff("contributor", 'events.create');

  const id = String(formData.get("id") || "");
  const service = createNrcsServiceClient();
  const { data: event, error } = await service
    .from("nrcs_events")
    .select(
      "district_key, title, body_html, notes, location_name, address, city, state, zip, location, start_at, end_at, image_url, classification_term_id"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !event) {
    redirect(`/events?error=${encodeURIComponent(error?.message || "Event not found")}`);
  }

  const { data: copy, error: copyError } = await service
    .from("nrcs_events")
    .insert({
      ...event,
      title: event.title ? `${event.title} Copy` : null,
      status: "draft",
    })
    .select("id, district_key")
    .single();

  if (copyError) {
    redirect(`/events?error=${encodeURIComponent(copyError.message)}`);
  }

  revalidatePath("/events");
  const syncResult = await syncNrcsEventById(copy.id);
  redirect(`/events/${copy.id}?district=${copy.district_key}&success=duplicated&${syncSearchParams(syncResult)}`);
}

async function archiveEvent(formData: FormData) {
  "use server";
  await requireNrcsStaff("editor", 'events.archive');

  const id = String(formData.get("id") || "");
  const districtKey = String(formData.get("district_key") || "dlpc");
  const service = createNrcsServiceClient();
  const { error } = await service.from("nrcs_events").update({ status: "archived" }).eq("id", id);

  if (error) {
    redirect(`/events?district=${districtKey}&error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/events");
  const syncResult = await syncNrcsEventById(id);
  redirect(`/events?district=${districtKey}&success=archived&${syncSearchParams(syncResult)}`);
}

export default async function NrcsEventsPage({
  searchParams,
}: {
  searchParams?: Promise<{
    district?: string;
    status?: string;
    start?: string;
    end?: string;
    page?: string;
    error?: string;
    success?: string;
    sync?: "success" | "failed" | "skipped";
    syncMessage?: string;
    cmsEventId?: string;
    cmsSupabaseHost?: string;
    cmsStatus?: string;
    nrcsSourceId?: string;
    cmsApiUrl?: string;
    cmsTable?: string;
  }>;
}) {
  const resolvedSearchParams = await searchParams;
  const staff = await requireNrcsStaff("contributor", 'events.read');
  const { activeDistrict, allowedDistricts } = await getNrcsDistrictContext();
  const districtKey =
    resolvedSearchParams?.district && allowedDistricts.some((district) => district.district_key === resolvedSearchParams.district)
      ? resolvedSearchParams.district
      : activeDistrict?.district_key || "dlpc";
  const status = resolvedSearchParams?.status || "draft";
  const startDate = validDate(resolvedSearchParams?.start);
  const endDate = validDate(resolvedSearchParams?.end);
  const dateError = startDate && endDate && startDate > endDate ? "Start Date must be on or before End Date." : "";
  const requestedPage = Number(resolvedSearchParams?.page || "0");
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 0 ? requestedPage : 0;
  const rangeStart = page * EVENTS_PAGE_SIZE;

  const service = createNrcsServiceClient();
  let query = service
    .from("nrcs_events")
    .select("id, district_key, title, start_at, end_at, status, content_taxonomy, city, created_by, nrcs_event_classification_terms(name, kind)", { count: "exact" })
    .eq("district_key", districtKey)
    .order("start_at", { ascending: true })
    .order("id", { ascending: true });

  if (status !== "all") {
    query = query.eq("status", status === "upcoming" || ["cancelled","postponed","rescheduled"].includes(status) ? "published" : status);
  }
  if (["cancelled","postponed","rescheduled"].includes(status)) query=query.eq("content_taxonomy->dimensions->event_status->terms->0->>slug",status==='cancelled'?'canceled':status);
  if (startDate) query = query.gte("start_at", `${startDate}T00:00:00`);
  if ((status === "published" || status === "upcoming") && !startDate && !endDate) {
    const timezone = allowedDistricts.find((district) => district.district_key === districtKey)?.timezone;
    const today = getDateTextInTimeZone(new Date(), timezone);
    query = query.or(`start_at.gte.${today}T00:00:00,end_at.gte.${today}T00:00:00`);
  }
  if (endDate) query = query.lt("start_at", `${nextDate(endDate)}T00:00:00`);

  const { data, error, count } = dateError
    ? { data: [], error: null, count: 0 }
    : await query.range(rangeStart, rangeStart + EVENTS_PAGE_SIZE - 1);
  if (error) {
    throw new Error(`Unable to load events: ${error.message}`);
  }

  const events = (data || []) as unknown as EventRow[];
  const totalEvents = count || 0;
  const pageParams = (targetPage: number) => new URLSearchParams({
    district: districtKey,
    status,
    ...(startDate ? { start: startDate } : {}),
    ...(endDate ? { end: endDate } : {}),
    page: String(targetPage),
  }).toString();
  const ownerIds = [...new Set(events.map((event) => event.created_by).filter((id): id is string => Boolean(id)))];
  const [{ data: owners }, { data: submissionIntakes }] = await Promise.all([
    ownerIds.length
      ? service.from("nrcs_staff_profiles").select("id, display_name, email").in("id", ownerIds)
      : Promise.resolve({ data: [] }),
    service
      .from("nrcs_intake_items")
      .select("payload")
      .eq("district_key", districtKey)
      .eq("intake_type", "calendar_submission")
      .eq("status", "converted"),
  ]);
  const ownerNames = new Map(
    (owners || []).map((owner) => [owner.id, owner.display_name?.trim() || owner.email || "Unknown user"])
  );
  const submissionEventIds = new Set(
    (submissionIntakes || [])
      .map((intake) => String((intake.payload as Record<string, unknown> | null)?.converted_id || ""))
      .filter(Boolean)
  );

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Events</h1>
          <p className="text-sm text-neutral-500">Create, edit, duplicate, and publish Community Calendar events.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {hasNrcsPermission(staff.profile, 'events.read', hasNrcsRoleAtLeast(staff.profile.role, "editor")) && (
            <Link href={`/school-activity-manager?district=${encodeURIComponent(districtKey)}`} className="rounded border border-neutral-300 px-4 py-2 text-sm font-semibold">
              Event Class Manager
            </Link>
          )}
          <Link href={`/events/new?district=${districtKey}`} className="rounded bg-neutral-900 px-4 py-2 text-sm font-semibold text-white">
            New Event
          </Link>
        </div>
      </header>

      {resolvedSearchParams?.error && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{resolvedSearchParams.error}</p>}
      {resolvedSearchParams?.success && (
        <div className="rounded border border-green-300 bg-green-50 p-4 text-sm text-green-800">
          <p className="text-base font-semibold">NRCS update successful.</p>
        </div>
      )}
      {resolvedSearchParams?.sync === "success" && (
        <div className="rounded border border-green-300 bg-green-50 p-4 text-sm text-green-800">
          <p className="text-base font-semibold">CMS sync successful.</p>
          <p className="mt-1">CMS received the latest event state.</p>
          <dl className="mt-3 grid gap-1 text-xs text-green-900 md:grid-cols-2">
            {resolvedSearchParams.cmsEventId && (
              <>
                <dt className="font-semibold">CMS Event ID</dt>
                <dd>{resolvedSearchParams.cmsEventId}</dd>
              </>
            )}
            {resolvedSearchParams.cmsApiUrl && (
              <>
                <dt className="font-semibold">CMS API URL</dt>
                <dd>{resolvedSearchParams.cmsApiUrl}</dd>
              </>
            )}
            {resolvedSearchParams.cmsTable && (
              <>
                <dt className="font-semibold">CMS Table</dt>
                <dd>{resolvedSearchParams.cmsTable}</dd>
              </>
            )}
            {resolvedSearchParams.cmsSupabaseHost && (
              <>
                <dt className="font-semibold">CMS Supabase Host</dt>
                <dd>{resolvedSearchParams.cmsSupabaseHost}</dd>
              </>
            )}
            {resolvedSearchParams.cmsStatus && (
              <>
                <dt className="font-semibold">CMS Status</dt>
                <dd>{resolvedSearchParams.cmsStatus}</dd>
              </>
            )}
            {resolvedSearchParams.nrcsSourceId && (
              <>
                <dt className="font-semibold">NRCS Source ID</dt>
                <dd>{resolvedSearchParams.nrcsSourceId}</dd>
              </>
            )}
          </dl>
          {resolvedSearchParams.cmsTable && resolvedSearchParams.cmsTable !== "events" && (
            <p className="mt-3 rounded border border-amber-300 bg-amber-100 p-2 text-xs text-amber-900">
              CMS did not report writing to the events table.
            </p>
          )}
        </div>
      )}
      {(resolvedSearchParams?.sync === "failed" || resolvedSearchParams?.sync === "skipped") && (
        <div className="rounded border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="text-base font-semibold">
            CMS sync {resolvedSearchParams.sync === "skipped" ? "skipped" : "failed"}.
          </p>
          <p className="mt-1">{resolvedSearchParams.syncMessage || "NRCS updated the event, but CMS did not confirm receipt."}</p>
        </div>
      )}

      <form className="flex flex-wrap items-end gap-3 rounded border border-neutral-200 bg-white p-4">
        <label className="grid gap-1 text-sm">
          <span className="font-medium">District</span>
          <select name="district" defaultValue={districtKey} className="rounded border border-neutral-300 px-3 py-2 text-sm">
          {allowedDistricts.map((district) => (
            <option key={district.district_key} value={district.district_key}>
              {district.display_name}
            </option>
          ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Status</span>
          <select name="status" defaultValue={status} className="rounded border border-neutral-300 px-3 py-2 text-sm">
            <option value="all">All</option>
            <option value="upcoming">Published</option>
              <option value="cancelled">Cancelled</option>
              <option value="postponed">Postponed - No New Date/Time</option>
              <option value="rescheduled">Rescheduled</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Start Date</span>
          <input type="date" name="start" defaultValue={startDate} className="rounded border border-neutral-300 px-3 py-2 text-sm" />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">End Date</span>
          <input type="date" name="end" defaultValue={endDate} className="rounded border border-neutral-300 px-3 py-2 text-sm" />
        </label>
        <button className="rounded bg-neutral-900 px-3 py-2 text-sm font-semibold text-white">Apply</button>
        {(startDate || endDate) && <Link href={`/events?${new URLSearchParams({ district: districtKey, status }).toString()}`} className="rounded border border-neutral-300 px-3 py-2 text-sm font-semibold">Clear Dates</Link>}
      </form>

      {dateError && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{dateError}</p>}

      <section className="rounded border border-neutral-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 text-sm text-neutral-600">
          <span>{totalEvents === 0 ? "No matching events" : `Showing ${rangeStart + 1}-${rangeStart + events.length} of ${totalEvents}`}</span>
          <div className="flex gap-2">
            {page > 0 && <Link href={`/events?${pageParams(page - 1)}`} className="rounded border border-neutral-300 px-3 py-1.5 font-semibold text-neutral-900">Previous</Link>}
            {rangeStart + events.length < totalEvents && <Link href={`/events?${pageParams(page + 1)}`} className="rounded border border-neutral-300 px-3 py-1.5 font-semibold text-neutral-900">Next</Link>}
          </div>
        </div>
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-3 border-b border-neutral-200 px-4 py-3 text-xs font-semibold uppercase text-neutral-500">
          <div>Title</div>
          <div>When</div>
          <div>City</div>
          <div>Classification</div>
          <div>Owner</div>
          <div>Actions</div>
        </div>
        {events.map((event) => (
          <div key={event.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-3 border-b border-neutral-100 px-4 py-3 text-sm">
            <div>
              <Link href={`/events/${event.id}?district=${districtKey}`} className="font-medium underline">
                {event.title || "Untitled draft"}
              </Link>
              <div className="text-xs capitalize text-neutral-500">{eventStateLabel(eventEditorState(event))}</div>
            </div>
            <div>{formatNaiveDateTime(event.start_at)}</div>
            <div>{event.city}</div>
            <div>
              {Array.isArray(event.nrcs_event_classification_terms)
                ? event.nrcs_event_classification_terms[0]?.name || "-"
                : event.nrcs_event_classification_terms?.name || "-"}
            </div>
            <div className="truncate text-neutral-600">
              {submissionEventIds.has(event.id)
                ? "Submission"
                : event.created_by
                  ? ownerNames.get(event.created_by) || "Unknown user"
                  : "-"}
            </div>
            <div className="flex flex-wrap gap-3">
              <form action={duplicateEvent}>
                <input type="hidden" name="id" value={event.id} />
                <button className="underline">Duplicate</button>
              </form>
              {hasNrcsPermission(staff.profile, 'events.archive', hasNrcsRoleAtLeast(staff.profile.role, "editor")) && <form action={archiveEvent}>
                <input type="hidden" name="id" value={event.id} />
                <input type="hidden" name="district_key" value={districtKey} />
                <button className="underline">Archive</button>
              </form>}
            </div>
          </div>
        ))}
        {events.length === 0 && !dateError && <p className="px-4 py-6 text-sm text-neutral-500">No events match this view.</p>}
      </section>
    </div>
  );
}
