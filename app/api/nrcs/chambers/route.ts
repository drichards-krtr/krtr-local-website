import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isSiteScopeKey } from "@/lib/districts";
import { authorizeNrcsService } from "@/lib/nrcsPublication";
import { invalidatePublicScope } from "@/lib/publicCache";
import { createServiceClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function authorizeSales(request: Request) {
  const secret = process.env.CMS_SALES_CHAMBER_API_SECRET;
  const supplied = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!secret || !supplied) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(secret), digest(supplied));
}

function authorizeAdmin(request: Request) {
  return authorizeSales(request) ||
    (process.env.NRCS_CHAMBER_ADMIN_ENABLED !== "false" && authorizeNrcsService(request));
}

function json(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const catalog = new URL(request.url).searchParams.get("view") === "catalog";
  if (!(catalog ? authorizeNrcsService(request) || authorizeSales(request) : authorizeAdmin(request))) {
    return json({ error: "Unauthorized" }, 401);
  }

  const service = createServiceClient();
  if (catalog) {
    const {data,error}=await service.rpc("chamber_public_catalog");
    return error ? json({error:"Unable to load Chamber catalog."},500) : json(data);
  }
  const { data, error } = await service.rpc("chamber_admin_catalog");
  if (error) return json({ error: "Unable to load Chamber accounts." }, 500);
  return json(data);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export async function POST(request: Request) {
  if (!authorizeAdmin(request)) return json({ error: "Unauthorized" }, 401);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 32000) return json({ error: "Chamber request is too large." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  if (isObject(body) && body.op === 'entitlement') {
    if (!authorizeSales(request)) return json({error:'Unauthorized'},401);
    if (typeof body.chamber_id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.chamber_id)||typeof body.district_key!=='string'||!/^[a-z0-9][a-z0-9-]*$/.test(body.district_key)||typeof body.enabled!=='boolean'||typeof body.valid_from!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.valid_from)||!(body.valid_until===null||typeof body.valid_until==='string'&&Number.isFinite(Date.parse(body.valid_until)))||!Number.isSafeInteger(body.version)||Number(body.version)<1) return json({error:'Invalid entitlement.'},400);
    const {data,error}=await createServiceClient().rpc('apply_chamber_entitlement',{p_chamber:body.chamber_id,p_district:body.district_key,p_enabled:body.enabled,p_from:body.valid_from,p_until:body.valid_until,p_version:body.version});
    if(error)return json({error:'Unable to update Chamber entitlement.'},500);
    if(data.changed&&isSiteScopeKey(body.district_key))invalidatePublicScope(body.district_key);
    return json(data);
  }
  if (!isObject(body) || !isObject(body.account) || !isObject(body.coverage)) {
    return json({ error: "An account and district coverage are required." }, 400);
  }

  const { id, name, city, active } = body.account;
  if (
    typeof id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ||
    typeof name !== "string" || !name.trim() || name.trim().length > 200 ||
    typeof city !== "string" || !city.trim() || city.trim().length > 200 ||
    typeof active !== "boolean" ||
    Object.entries(body.coverage).some(([key, enabled]) => !/^[a-z0-9][a-z0-9-]*$/.test(key) || typeof enabled !== "boolean")
  ) return json({ error: "Invalid Chamber account or district coverage." }, 400);

  const account: Record<string, string | boolean | null> = { id, name: name.trim(), city: city.trim(), active };
  for (const field of ["contact_name", "contact_email", "contact_phone", "notes"] as const) {
    const value = body.account[field];
    if (value != null && (typeof value !== "string" || value.length > (field === "notes" ? 4000 : 320))) {
      return json({ error: "Invalid Chamber contact information or notes." }, 400);
    }
    account[field] = typeof value === "string" ? value.trim() || null : null;
  }

  const checked = authorizeSales(request);
  if (checked && (
    !(body.expected_revision === null || (Number.isSafeInteger(body.expected_revision) && Number(body.expected_revision) > 0)) ||
    typeof body.request_id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.request_id) ||
    !(body.allowed_districts === null || (Array.isArray(body.allowed_districts) && body.allowed_districts.every(k => typeof k === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(k))))
  )) return json({ error: "A revision, save identity and authorized district scope are required." }, 400);
  const { data, error } = await createServiceClient().rpc(checked ? "save_chamber_account_checked" : "save_chamber_account", {
    p_account: account,
    p_coverage: body.coverage,
    ...(checked ? { p_expected: body.expected_revision, p_request: body.request_id, p_allowed: body.allowed_districts } : {}),
  });
  if (error) {
    console.error("[chambers] save failed", { code: error.code });
    if (error.code === "40001") return json({ error: "This Chamber changed or this save identity was already used. Reload the account before making another change." }, 409);
    if (error.code === "42501") return json({ error: "Your Chamber authority does not cover every requested change." }, 403);
    return error.code === "23503"
      ? json({ error: "One or more district keys are unknown." }, 400)
      : json({ error: "Unable to save the Chamber account." }, 500);
  }
  for (const district of data.affected_districts as string[]) {
    if (isSiteScopeKey(district)) invalidatePublicScope(district);
  }
  return json(data);
}
