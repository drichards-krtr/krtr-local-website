import { requireAdmin } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/admin";
import { DISTRICT_KEYS, getDistrictConfig, isDistrictKey } from "@/lib/districts";
import { invalidatePublicScope } from "@/lib/publicCache";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

function optionalHttps(value: FormDataEntryValue | null) {
  const text = String(value || "").trim();
  if (!text) return null;
  const url = new URL(text);
  if (url.protocol !== "https:" || url.username || url.password) throw Error("Sponsor links must use HTTPS without credentials.");
  return url.href;
}

export default async function ModuleSponsorsPage() {
  await requireAdmin();
  const { data, error } = await createServiceClient().from("homepage_module_sponsors").select("*").order("district_key");
  async function save(form: FormData) {
    "use server";
    await requireAdmin();
    const district = String(form.get("district_key"));
    const name = String(form.get("sponsor_name") || "").trim();
    if (!isDistrictKey(district) || !name || name.length > 200) throw Error("Choose a district and a sponsor name of up to 200 characters.");
    const { error } = await createServiceClient().from("homepage_module_sponsors").upsert({ district_key: district, module: "morning-kickstart", sponsor_name: name, logo_url: optionalHttps(form.get("logo_url")), destination_url: optionalHttps(form.get("destination_url")), active: form.get("active") === "on" });
    if (error) throw Error("Unable to save sponsorship. Please try again.");
    invalidatePublicScope(district);
    redirect("/cms/module-sponsors?saved=1");
  }
  return <div className="grid max-w-3xl gap-5"><h1 className="text-2xl font-semibold">Morning Kickstart website sponsor</h1><p>Calendar sponsorship continues to use Sales product P06. These settings apply only to the Morning Kickstart homepage module. Inactive sponsors are hidden.</p>
    {error ? <p role="alert">Sponsor settings are unavailable. Apply the module sponsor migration before using this page.</p> : DISTRICT_KEYS.map(key => {
      const sponsor = data?.find(row => row.district_key === key);
      return <form action={save} key={key} className="grid gap-3 rounded border bg-white p-4"><h2 className="font-semibold">{getDistrictConfig(key).name}</h2><input type="hidden" name="district_key" value={key} />
        <label>Sponsor name<input name="sponsor_name" required maxLength={200} defaultValue={sponsor?.sponsor_name || ""} className="block w-full rounded border p-2" /></label>
        <label>Logo URL (optional)<input name="logo_url" type="url" defaultValue={sponsor?.logo_url || ""} className="block w-full rounded border p-2" /></label>
        <label>Destination URL (optional)<input name="destination_url" type="url" defaultValue={sponsor?.destination_url || ""} className="block w-full rounded border p-2" /></label>
        <label className="flex gap-2"><input type="checkbox" name="active" defaultChecked={sponsor?.active || false} />Show this sponsor</label><button className="w-fit rounded bg-krtrNavy px-4 py-2 text-white">Save sponsor</button>
      </form>;
    })}
  </div>;
}
