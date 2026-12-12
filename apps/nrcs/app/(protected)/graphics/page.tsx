import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import NrcsGraphicsLibrary from "@/components/NrcsGraphicsLibrary";
import { requireNrcsStaff } from "@/lib/auth";
import { getNrcsDistrictContext } from "@/lib/districts";
import { hasNrcsPermission } from "@/lib/permissions";
import { hasNrcsRoleAtLeast } from "@/lib/roles";
import { createNrcsServerClient } from "@/lib/server";

export default async function GraphicsPage({ searchParams }: {
  searchParams: Promise<{ district?: string; builder?: string; story?: string; edition?: string; item?: string }>;
}) {
  const query = await searchParams;
  if (query.builder || query.story || query.edition || query.item) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string" && ["district", "builder", "story", "edition", "item"].includes(key)) params.set(key, value);
    }
    redirect(`/graphics/builders?${params}`);
  }
  const [{ profile }, { activeDistrict, allowedDistricts }, db] = await Promise.all([
    requireNrcsStaff(), getNrcsDistrictContext(), createNrcsServerClient(),
  ]);
  const district = query.district || activeDistrict?.district_key || "dlpc";
  if (!allowedDistricts.some((entry) => entry.district_key === district)) notFound();
  const [categories, tags] = await Promise.all([
    db.from("nrcs_categories").select("id,name").eq("district_key", district).eq("enabled", true).order("name"),
    db.from("nrcs_tags").select("id,name").order("name"),
  ]);
  if (categories.error || tags.error) throw new Error("Unable to load graphic taxonomy.");

  return <div className="grid gap-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">Graphics</h1>
      <Link href={`/graphics/builders?district=${encodeURIComponent(district)}`} className="rounded border px-4 py-2 font-semibold">Graphics Builders</Link>
    </header>
    <form className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm">Category district
        <select name="district" defaultValue={district} className="rounded border p-2">
          {allowedDistricts.map((entry) => <option key={entry.district_key} value={entry.district_key}>{entry.display_name}</option>)}
        </select>
      </label>
      <button className="rounded border p-2 text-sm">Apply</button>
    </form>
    <NrcsGraphicsLibrary key={district} district={district} categories={categories.data || []} tags={tags.data || []}
      canUpload={hasNrcsPermission(profile, "assets.create", true) && hasNrcsPermission(profile, "assets.upload", true)}
      canManage={hasNrcsPermission(profile, "graphics.manage", hasNrcsRoleAtLeast(profile.role, "editor"))} />
  </div>;
}
