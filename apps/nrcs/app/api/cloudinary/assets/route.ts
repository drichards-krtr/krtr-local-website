import {withNrcsPermissionErrors} from '@/lib/permissionErrors';
import { NextResponse } from "next/server";
import { requireNrcsStaff } from "@/lib/auth";
import { cloudinaryTaxonomyTags, getCloudinaryCredentials } from "@/lib/cloudinary";
import { getNrcsDistrictContext } from "@/lib/districts";
import { requireNrcsOperation } from "@/lib/permissionServer";

export const dynamic = "force-dynamic";

type CloudinaryResource = {
  asset_id?: string;
  public_id?: string;
  secure_url?: string;
  width?: number;
  height?: number;
  format?: string;
  created_at?: string;
  display_name?: string;
  filename?: string;
  tags?: string[];
  type?: string;
  resource_type?: string;
  asset_folder?: string;
};

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DISTRICT = /^[a-z0-9_-]{1,40}$/;
const CATEGORY_PREFIX = "nrcs-category-";
const TAG_PREFIX = "nrcs-tag-";

function searchTerms(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9/_ -]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 5);
}

 async function nrcsGET(request: Request) {
  await requireNrcsStaff("contributor", 'assets.read', 'api');
  try {
    const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
    const params = new URL(request.url).searchParams;
    const terms = searchTerms(params.get("q") || "");
    const cursor = (params.get("cursor") || "").trim();
    const district = params.get("district") || "";
    const category = params.get("category") || "";
    const tag = params.get("tag") || "";
    if ((category && (!UUID.test(category) || !DISTRICT.test(district))) || (tag && !UUID.test(tag))) {
      return NextResponse.json({ error: "Invalid taxonomy filter." }, { status: 400 });
    }
    const filters = ["resource_type:image"];
    if (params.has("district")) filters.push("(public_id:krtr/* OR asset_folder:krtr/* OR asset_folder=krtr)");
    else if (!terms.length) filters.push("public_id:krtr/*");
    if (params.has("district")) filters.push("type:upload");
    if (category) filters.push(`tags=${CATEGORY_PREFIX}${district}-${category}`);
    if (tag) filters.push(`tags=${TAG_PREFIX}${tag}`);
    const expression = [...filters, ...terms].join(" AND ");
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/resources/search`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expression, with_field: ["tags"], max_results: 30, next_cursor: cursor || undefined, sort_by: [{ created_at: "desc" }] }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => null) as { resources?: CloudinaryResource[]; next_cursor?: string; error?: { message?: string } } | null;
    if (!response.ok || !payload) throw new Error(payload?.error?.message || "Cloudinary library search failed.");
    return NextResponse.json({
      assets: (payload.resources || []).flatMap((asset) => asset.public_id && asset.secure_url ? [{
        id: asset.asset_id || asset.public_id,
        public_id: asset.public_id,
        secure_url: asset.secure_url,
        width: asset.width || null,
        height: asset.height || null,
        format: asset.format || null,
        created_at: asset.created_at || null,
        display_name: asset.display_name || null,
        filename: asset.filename || null,
        categoryIds: district ? (asset.tags || []).filter((tag) => tag.startsWith(`${CATEGORY_PREFIX}${district}-`)).map((tag) => tag.slice(CATEGORY_PREFIX.length + district.length + 1)) : [],
        tagIds: (asset.tags || []).filter((tag) => tag.startsWith(TAG_PREFIX)).map((tag) => tag.slice(TAG_PREFIX.length)),
      }] : []),
      nextCursor: payload.next_cursor || null,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Cloudinary library search failed." }, { status: 500 });
  }
}

export const GET=withNrcsPermissionErrors(nrcsGET);

async function nrcsPATCH(request: Request) {
  await requireNrcsStaff("editor", "graphics.manage", "api");
  const db = await requireNrcsOperation("graphics.manage");
  const payload = await request.json().catch(() => null);
  const assetId = payload?.assetId;
  const district = payload?.district;
  const title = typeof payload?.title === "string" ? payload.title.trim() : "";
  const categoryId = payload?.categoryId;
  const tagIds: unknown = payload?.tagIds;
  if (typeof assetId !== "string" || !/^[a-z0-9_-]{1,100}$/i.test(assetId)
      || typeof district !== "string" || !DISTRICT.test(district) || !title || title.length > 180 || title.includes("/")
      || (categoryId !== null && (typeof categoryId !== "string" || !UUID.test(categoryId)))
      || !Array.isArray(tagIds) || tagIds.length > 50 || tagIds.some((id) => typeof id !== "string" || !UUID.test(id))) {
    return NextResponse.json({ error: "Enter a title without slashes and choose valid taxonomy." }, { status: 400 });
  }
  const { allowedDistricts } = await getNrcsDistrictContext();
  if (!allowedDistricts.some((entry) => entry.district_key === district)) {
    return NextResponse.json({ error: "District is unavailable." }, { status: 403 });
  }
  const selectedTags = [...new Set<string>(tagIds)];
  const [category, tags] = await Promise.all([
    categoryId ? db.from("nrcs_categories").select("id").eq("district_key", district).eq("enabled", true).eq("id", categoryId).maybeSingle() : null,
    selectedTags.length ? db.from("nrcs_tags").select("id").in("id", selectedTags) : null,
  ]);
  if (category?.error || tags?.error || (categoryId && !category?.data) || (selectedTags.length && tags?.data?.length !== selectedTags.length)) {
    return NextResponse.json({ error: "One or more taxonomy choices are unavailable." }, { status: 400 });
  }

  try {
    const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
    const url = `https://api.cloudinary.com/v1_1/${cloudName}/resources/${encodeURIComponent(assetId)}`;
    const authorization = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
    const current = await fetch(url, { headers: { Authorization: authorization }, cache: "no-store", signal: AbortSignal.timeout(15000) });
    const asset = await current.json().catch(() => null) as CloudinaryResource | null;
    const inLibrary = asset?.public_id?.startsWith("krtr/") || asset?.asset_folder === "krtr" || asset?.asset_folder?.startsWith("krtr/");
    if (!current.ok || asset?.resource_type !== "image" || asset.type !== "upload" || !inLibrary) {
      return NextResponse.json({ error: "Image is unavailable in the shared library." }, { status: current.status === 429 ? 429 : 404 });
    }
    const districtCategory = `${CATEGORY_PREFIX}${district}-`;
    const nextTags = (asset.tags || []).filter((tag) => !tag.startsWith(districtCategory) && !tag.startsWith(TAG_PREFIX));
    nextTags.push(...cloudinaryTaxonomyTags(district, categoryId, selectedTags));
    const updated = await fetch(url, {
      method: "PUT",
      headers: { Authorization: authorization },
      body: new URLSearchParams({ display_name: title, tags: nextTags.join(",") }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await updated.json().catch(() => null);
    if (!updated.ok) throw new Error(result?.error?.message || "Cloudinary could not save the image.");
    return NextResponse.json({ display_name: result?.display_name || title, categoryIds: categoryId ? [categoryId] : [], tagIds: selectedTags });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to save image metadata." }, { status: 502 });
  }
}

export const PATCH = withNrcsPermissionErrors(nrcsPATCH);
