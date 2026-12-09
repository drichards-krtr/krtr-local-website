import {hasNrcsPermission} from '@/lib/permissions';
import {eventEditorState,eventStateLabel} from '../../../../../../lib/eventPresentation';
import { loadChamberCatalog, validateChamberAssignment } from "@/lib/chambersServer";
import { loadTaxonomyRegistry } from "@/lib/contentTaxonomy";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Link from "next/link";
import NrcsEventForm, { type NrcsEventFormValue } from "@/components/NrcsEventForm";
import { requireNrcsStaff } from "@/lib/auth";
import { getNrcsDistrictContext } from "@/lib/districts";
import { getEventPayloadFromForm } from "@/lib/eventForms";
import type { EventClassificationTerm } from "@/lib/eventClassifications";
import { syncNrcsEventById } from "@/lib/eventSyncServer";
import { createNrcsServerClient, createNrcsServiceClient } from "@/lib/server";
import { FollowUpCreateForm, FollowUpList, type FollowUpRow } from "@/components/NrcsWorkflowPanels";
import { recordRecentItem } from "@/lib/workflow";
import { canPublishNrcsContent, hasNrcsRoleAtLeast } from "@/lib/roles";
import { resolveEventLocation } from "@/lib/eventLocations";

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

async function updateEvent(formData: FormData) {
  "use server";
  const { profile } = await requireNrcsStaff("contributor", 'events.edit');

  const id = String(formData.get("id") || "");
  const fallbackDistrictKey = String(formData.get("district_key") || "dlpc");
  const client = await createNrcsServerClient();
  const { data: existing } = await client.from("nrcs_events")
    .select("district_key, chamber_id, chamber_highlight_type, start_at, end_at").eq("id", id).maybeSingle();
  if (!existing) redirect("/events?error=Event%20not%20found");
  const { error: payloadError, payload } = getEventPayloadFromForm(formData, fallbackDistrictKey, existing);

  if (payloadError || !payload) {
    redirect(`/events/${id}?district=${fallbackDistrictKey}&error=${encodeURIComponent(payloadError || "Invalid event")}`);
  }
  if (payload.status === "published" && !hasNrcsPermission(profile, 'events.publish', canPublishNrcsContent(profile.role))) {
    redirect(`/events/${id}?district=${fallbackDistrictKey}&error=${encodeURIComponent("Only producers, editors, or admins can publish an Event.")}`);
  }
  if (payload.status === "archived" && !hasNrcsPermission(profile, 'events.archive', hasNrcsRoleAtLeast(profile.role, "editor"))) {
    redirect(`/events/${id}?district=${fallbackDistrictKey}&error=${encodeURIComponent("Only editors or admins can archive an Event.")}`);
  }

  const chamber = await validateChamberAssignment(formData, payload.district_key, existing);
  if (chamber.error) redirect(`/events/${id}?district=${payload.district_key}&error=${encodeURIComponent(chamber.error)}`);

  const resolvedLocation = await resolveEventLocation(payload);
  if (resolvedLocation.error) redirect(`/events/${id}?district=${payload.district_key}&error=${encodeURIComponent(resolvedLocation.error)}`);
  const service = await createNrcsServerClient();
  const { error } = await service.from("nrcs_events").update({ ...payload, ...chamber.assignment, location_id: resolvedLocation.locationId }).eq("id", id).select("id").single();

  if (error) {
    redirect(`/events/${id}?district=${payload.district_key}&error=${encodeURIComponent(error.message)}`);
  }

  const syncResult = await syncNrcsEventById(id);
  revalidatePath("/events");
  redirect(`/events/${id}?district=${payload.district_key}&success=updated&${syncSearchParams(syncResult)}`);
}

export default async function EditEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    district?: string;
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
  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const { profile } = await requireNrcsStaff("contributor", 'events.read');
  const { allowedDistricts } = await getNrcsDistrictContext();
  const service = createNrcsServiceClient();
  const supabase = await createNrcsServerClient();
  const { data, error } = await supabase
    .from("nrcs_events")
    .select(
      "id, district_key, title, body_html, notes, location_id, location_name, address, city, state, zip, start_at, end_at, image_url, status, classification_term_id, chamber_id, chamber_highlight_type, content_taxonomy"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load event: ${error.message}`);
  }

  if (!data || !allowedDistricts.some((district) => district.district_key === data.district_key)) {
    return <p>Event not found.</p>;
  }

  const event = data as NrcsEventFormValue;
  const [{ data: terms }, { data: followUps }] = await Promise.all([
    service
      .from("nrcs_event_classification_terms")
      .select("id, district_key, kind, name, enabled")
      .eq("district_key", event.district_key),
    supabase
      .from("nrcs_follow_ups")
      .select("id, district_key, title, description, due_at, status, context_label, context_type, context_id")
      .eq("context_type", "event")
      .eq("context_id", id)
      .order("due_at", { ascending: true }),
  ]);
  const eventFollowUps = (followUps || []) as FollowUpRow[];
  await recordRecentItem({
    districtKey: event.district_key,
    href: `/events/${id}?district=${event.district_key}`,
    objectId: id,
    objectType: "event",
    title: event.title || "Untitled draft",
  });

  const chamberCatalog = await loadChamberCatalog();

  return (
    <div className="grid gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Edit Event</h1>
        <p className="text-sm text-neutral-500">Update event details, classification, and publication status.</p>
        {profile.role !== "contributor" && <Link className="mt-2 inline-block text-sm underline" href={`/homepage?district=${event.district_key}&event=${id}`}>Create Priority Alert</Link>}
      </header>
      {resolvedSearchParams?.error && <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{resolvedSearchParams.error}</p>}
      {resolvedSearchParams?.success && (
        <div className="rounded border border-green-300 bg-green-50 p-4 text-sm text-green-800">
          <p className="text-base font-semibold">NRCS save successful.</p>
          <p className="mt-1 capitalize">Event state: {eventStateLabel(eventEditorState(event))}.</p>
        </div>
      )}
      {resolvedSearchParams?.sync === "success" && (
        <div className="rounded border border-green-300 bg-green-50 p-4 text-sm text-green-800">
          <p className="text-base font-semibold">CMS sync successful.</p>
          <p className="mt-1">CMS received this event.</p>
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
          <p className="mt-1">{resolvedSearchParams.syncMessage || "The event was saved in NRCS, but CMS did not confirm receipt."}</p>
        </div>
      )}
      <NrcsEventForm
        taxonomyRegistry={await loadTaxonomyRegistry(event.district_key)}
        action={async (formData) => {
          "use server";
          formData.set("id", id);
          await updateEvent(formData);
        }}
        event={event}
        districtOptions={allowedDistricts.map((district) => ({
          district_key: district.district_key,
          display_name: district.display_name,
        }))}
        selectedDistrictKey={event.district_key}
        terms={(terms || []) as EventClassificationTerm[]}
        chamberCatalog={chamberCatalog}
        submitLabel="Save Changes"
        canPublish={hasNrcsPermission(profile, 'events.publish', canPublishNrcsContent(profile.role))}
        canArchive={hasNrcsPermission(profile, 'events.archive', hasNrcsRoleAtLeast(profile.role, "editor"))}
      />
      <section className="grid gap-4">
        <h2 className="text-lg font-semibold">Workflow</h2>
        <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
          <FollowUpCreateForm
            contextId={id}
            contextLabel={event.title || "Untitled draft"}
            contextType="event"
            districtKey={event.district_key}
            returnTo={`/events/${id}?district=${event.district_key}`}
          />
          <FollowUpList
            followUps={eventFollowUps}
            profile={profile}
            returnTo={`/events/${id}?district=${event.district_key}`}
          />
        </div>
      </section>
    </div>
  );
}
