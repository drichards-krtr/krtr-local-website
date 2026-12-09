import {stripEventStatePrefix} from '../../../lib/eventPresentation';
import { taxonomyFromForm } from "../../../lib/contentTaxonomy";
import catalog from "../../../lib/content-taxonomy-v1.json";
import { sanitizeEventHtml } from "./richText";

export function getEventAddressFields(formData: FormData, required = true) {
  const locationName = String(formData.get("location_name") || "").trim();
  const address = String(formData.get("address") || "").trim();
  const city = String(formData.get("city") || "").trim().replace(/\s+/g, " ");
  const state = String(formData.get("state") || "").trim().toUpperCase();
  const zip = String(formData.get("zip") || "").trim();

  if (required && (!locationName || !address || !city || !state || !zip)) {
    return { error: "Location name, address, city, state, and zip are required.", fields: null };
  }

  return {
    error: null,
    fields: {
      location_name: locationName || null,
      address: address || null,
      city: city || null,
      state: state || null,
      zip: zip || null,
      location: [locationName, address, city, [state, zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null,
    },
  };
}

export function getEventPayloadFromForm(formData: FormData, fallbackDistrictKey: string, originalSchedule?:{start_at:string|null;end_at:string|null}) {
  const title = String(formData.get("title") || "").trim();
  const selection = String(formData.get("status") || "draft");
  const startAt=selection==='postponed'&&originalSchedule?originalSchedule.start_at:String(formData.get("start_at")||" ").trim();
  const endAt=selection==='postponed'&&originalSchedule?originalSchedule.end_at:String(formData.get("end_at")||" ").trim();
  const changedState=["cancelled","postponed","rescheduled"].includes(selection);
  const restoring=selection==='published'&&(['cancelled','postponed','rescheduled'].includes(String(formData.get('initial_event_state')))||formData.get('initial_event_cancelled')==='true');
  const status = changedState ? "published" : selection;
  if (!["draft", "published", "archived"].includes(status)) return { error: "Invalid Event status.", payload: null };
  const { error, fields } = getEventAddressFields(formData, status === "published");

  if (status === "published" && (!title || !startAt)) {
    return { error: "Title and start time are required for publication.", payload: null };
  }

  if (error || !fields) {
    return { error: error || "Event address is required.", payload: null };
  }

  let metadata;
  try { metadata = formData.has("content_taxonomy") ? taxonomyFromForm(formData) : undefined; }
  catch (e) { return { error: e instanceof Error ? e.message : "Invalid classification metadata.", payload: null }; }
  if (changedState || restoring) {
    const slug=selection === "cancelled" ? "canceled" : changedState?selection:"scheduled";
    const term=catalog.terms.find(t=>t.dimension==='event_status'&&t.slug===slug)!;
    metadata={...(metadata||{version:1 as const,dimensions:{},details:{}}),dimensions:{...metadata?.dimensions,event_status:{state:'known' as const,terms:[{id:term.id,dimension:term.dimension,slug:term.slug,name:term.name}]}}};
  }
  return {
    error: null,
    payload: {
      district_key: String(formData.get("district_key") || fallbackDistrictKey).trim().toLowerCase(),
      title: (changedState||restoring?stripEventStatePrefix(title):title) || null,
      body_html: sanitizeEventHtml(String(formData.get("body_html") || "")) || null,
      notes: String(formData.get("notes") || "").trim().slice(0, 10000) || null,
      ...fields,
      start_at: startAt || null,
      end_at: endAt || null,
      image_url: String(formData.get("image_url") || "").trim() || null,
      status,
      ...(metadata !== undefined ? { content_taxonomy: metadata } : {}),
      classification_term_id: String(formData.get("classification_term_id") || "").trim() || null,
    },
  };
}
