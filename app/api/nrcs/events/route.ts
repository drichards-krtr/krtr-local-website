import { parseTaxonomy, publicTaxonomy } from "@/lib/contentTaxonomy";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/admin";
import { authorizeNrcsService, sanitizePublicationHtml } from "@/lib/nrcsPublication";
import sanitizeHtml from "sanitize-html";
import { invalidatePublicScope } from "@/lib/publicCache";
import { isSiteScopeKey } from "@/lib/districts";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!authorizeNrcsService(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 1000000) throw new Error("Event exceeds size limit.");
    const payload = JSON.parse(raw);
    if (payload?.cms_event_id != null && (typeof payload.cms_event_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.cms_event_id))) throw new Error("Invalid CMS Event ID.");
    if (!payload || !/^[0-9a-f-]{36}$/i.test(payload.id) || !/^[a-z0-9][a-z0-9-]*$/.test(payload.district_key) || !["draft", "published", "archived"].includes(payload.status)) throw new Error("Invalid required event fields.");
    if (payload.status !== "published") {
      const { data: hidden, error } = await createServiceClient().rpc("hide_nrcs_event", { p_id: payload.id, p_district: payload.district_key, p_status: payload.status, p_cms_event_id: payload.cms_event_id || null });
      if (error) throw new Error(error.message);
      if (hidden?.nrcs_source_id !== payload.id || hidden?.status !== payload.status || hidden?.district_key !== payload.district_key) throw new Error("CMS visibility receipt could not be verified.");
      if (hidden.previous_district_key && hidden.previous_district_key !== payload.district_key && isSiteScopeKey(hidden.previous_district_key)) {
        invalidatePublicScope(hidden.previous_district_key);
      }
      if (isSiteScopeKey(payload.district_key)) invalidatePublicScope(payload.district_key);
      return NextResponse.json({ ok: true, table: "events", cms_event_id: hidden.id, nrcs_source_id: hidden.nrcs_source_id, status: hidden.status, no_public_projection: !hidden.id }, { headers: { "Cache-Control": "no-store" } });
    }
    if (typeof payload.title !== "string" || !payload.title.trim() || typeof payload.start_at !== "string" || !Number.isFinite(Date.parse(payload.start_at))) throw new Error("Published Events require title and start time.");
    if (payload.classification && (!["sport", "extra_curricular", "event_type"].includes(payload.classification.kind) || typeof payload.classification.name !== "string" || !payload.classification.name.trim() || typeof payload.classification.enabled !== "boolean")) throw new Error("Invalid event classification.");
    if (payload.body_html !== null && typeof payload.body_html !== "string") throw new Error("Invalid event description.");
    if (Object.hasOwn(payload, "content_taxonomy")) payload.content_taxonomy = publicTaxonomy(parseTaxonomy(payload.content_taxonomy));
    const bodyHtml = payload.body_html ? sanitizePublicationHtml(payload.body_html) : null;
    const plain = bodyHtml ? sanitizeHtml(bodyHtml.replace(/<br\s*\/?>|<\/(p|h1|h2|li|blockquote|ol|ul)>/gi, "\n"), { allowedTags: [], allowedAttributes: {} }).replace(/\n{3,}/g, "\n\n").trim() : null;
    const service = createServiceClient();
    const { data: event, error } = await service.rpc("receive_nrcs_event", { p_event: { ...payload, body_html: bodyHtml, description: plain || null } });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!event?.id || event.nrcs_source_id !== payload.id || event.district_key !== payload.district_key || event.status !== payload.status) throw new Error("CMS event receipt could not be verified.");
    if (event.previous_district_key && event.previous_district_key !== payload.district_key && isSiteScopeKey(event.previous_district_key)) {
      invalidatePublicScope(event.previous_district_key);
    }
    if (isSiteScopeKey(payload.district_key)) invalidatePublicScope(payload.district_key);
    return NextResponse.json({ ok: true, table: "events", cms_event_id: event.id, event_id: event.id, nrcs_source_id: event.nrcs_source_id, district_key: event.district_key, status: event.status, cms_supabase_host: process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Event receiving failed." }, { status: 400 });
  }
}
