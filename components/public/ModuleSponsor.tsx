import { createPublicClient } from "@/lib/supabase/public";
import type { DistrictKey } from "@/lib/districts";

export default async function ModuleSponsor({ districtKey, module }: { districtKey: DistrictKey; module: "morning-kickstart" }) {
  const { data, error } = await createPublicClient().from("homepage_module_sponsors")
    .select("sponsor_name,logo_url,destination_url").eq("district_key", districtKey).eq("module", module).eq("active", true).maybeSingle();
  if (error || !data) return null;
  const content = <><span className="block text-xs text-neutral-600">Supported by</span>{data.logo_url && <img src={data.logo_url} alt="" className="mt-2 max-h-16 max-w-full object-contain" />}<span className="mt-1 block font-semibold">{data.sponsor_name}</span></>;
  return <div className="my-3 border-y border-black/10 py-3 text-sm">{data.destination_url ? <a href={data.destination_url} rel="sponsored noopener" data-track="sponsor_click" data-track-label={`Morning Kickstart: ${data.sponsor_name}`}>{content}</a> : content}</div>;
}
