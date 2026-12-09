import { publicTaxonomy, type ContentTaxonomy } from "../../../lib/contentTaxonomy";
import { createNrcsServiceClient } from "./server";
import { requireNrcsOperation } from './permissionServer';
import { syncEventToCms, type CmsSyncResult } from "./cmsSync";
import type { EventClassificationKind } from "./eventClassifications";

import type { ChamberAssignment } from "./chamberHighlights";

type EventWithTerm = ChamberAssignment & {
  id: string;
  content_taxonomy?: ContentTaxonomy | null;
  cms_event_id: string | null;
  district_key: string;
  title: string | null;
  body_html: string | null;
  location_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  location: string | null;
  start_at: string | null;
  end_at: string | null;
  image_url: string | null;
  status: "draft" | "published" | "archived";
  nrcs_event_classification_terms?:
    | {
    kind: EventClassificationKind;
    name: string;
    enabled: boolean;
  }
    | Array<{
        kind: EventClassificationKind;
        name: string;
        enabled: boolean;
      }>
    | null;
};

export async function syncNrcsEventById(id: string): Promise<CmsSyncResult> {
  const service = createNrcsServiceClient();
  const { data, error } = await service
    .from("nrcs_events")
    .select(
      "id, cms_event_id, district_key, title, body_html, location_name, address, city, state, zip, location, start_at, end_at, image_url, status, chamber_id, chamber_highlight_type, content_taxonomy, nrcs_event_classification_terms(kind, name, enabled)"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, skipped: false, error: error?.message || "Event not found" };
  }

  const event = data as unknown as EventWithTerm;
  if(event.status==='draft'&&!event.cms_event_id)return {ok:true,skipped:true,error:null,cmsEventId:null,cmsSupabaseHost:null,cmsStatus:'draft',nrcsSourceId:event.id,cmsApiUrl:'',cmsTable:null};
  await requireNrcsOperation(event.status==='published'?'events.publish':'events.unpublish','nrcs_events',id);
  const term = Array.isArray(event.nrcs_event_classification_terms)
    ? event.nrcs_event_classification_terms[0] || null
    : event.nrcs_event_classification_terms || null;
  const {data:taxonomyDocument,error:taxonomyError}=await service.rpc("taxonomy_content_document",{p_kind:"event",p_id:event.id});
  if(taxonomyError||!taxonomyDocument)return {ok:false,skipped:false,error:"Current event classifications are unavailable."};
  return syncEventToCms({
    id: event.id,
    content_taxonomy: publicTaxonomy(taxonomyDocument.metadata || null),
    content_taxonomy_revision: taxonomyDocument.revision,
    cms_event_id: event.cms_event_id,
    district_key: event.district_key,
    title: event.title,
    body_html: event.body_html,
    location_name: event.location_name,
    address: event.address,
    city: event.city,
    state: event.state,
    zip: event.zip,
    location: event.location,
    start_at: event.start_at,
    end_at: event.end_at,
    image_url: event.image_url,
    status: event.status,
    chamber_id: event.chamber_id,
    chamber_highlight_type: event.chamber_highlight_type,
    classification: term
      ? {
          kind: term.kind,
          name: term.name,
          enabled: term.enabled,
        }
      : null,
  });
}
