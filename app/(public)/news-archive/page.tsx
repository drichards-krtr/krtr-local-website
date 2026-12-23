import { createPublicClient } from "@/lib/supabase/public";
import { getCurrentDistrictKey } from "@/lib/districtServer";
import { getTopLevelTags, getTagBySlug, getDescendantSlugs } from "@/lib/tags";
import { navigationStoryFilter } from "@/lib/navigationStoryFilter";
import { buildPageMetadata } from "@/lib/metadata";
import StoryRow from "@/components/public/StoryRow";

export const dynamic = "force-dynamic";
export function generateMetadata() { return buildPageMetadata({ title: "News Archive | KRTR Local", description: "Past reporting and occasional original coverage from our communities. Search the KRTR Local news archive or browse by category.", path: "/news-archive" }); }

export default async function NewsArchive({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  const [params, district] = await Promise.all([searchParams, getCurrentDistrictKey()]);
  const input = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const category = typeof params.category === "string" && getTagBySlug(district, params.category) ? params.category : "";
  const page = Math.max(1, Math.min(100000, Math.floor(Number(params.page) || 1)));
  const pageSize = 30;
  let query = createPublicClient().from("stories").select("id,slug,title,tease,image_url,published_at")
    .eq("district_key", district).eq("status", "published")
    .or(`published_at.is.null,published_at.lte.${new Date().toISOString()}`);
  if (category) query = query.or(navigationStoryFilter(getDescendantSlugs(district, category)));
  if (input) {
    const escaped = input.replace(/[\\%_*]/g, "\\$&").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const pattern = `"%${escaped}%"`;
    query = query.or(`title.ilike.${pattern},tease.ilike.${pattern},body_markdown.ilike.${pattern}`);
  }
  const { data, error } = await query.order("published_at", { ascending: false, nullsFirst: false }).order("id").range((page - 1) * pageSize, page * pageSize);
  const pageHref = (next: number) => `/news-archive?${new URLSearchParams({ q: input, category, page: String(next) })}`;
  return <main className="mx-auto max-w-site space-y-5 px-4 py-6">
    <header><h1 className="text-3xl font-semibold text-krtrNavy">News Archive</h1><p className="mt-2 text-neutral-700">Past reporting and occasional original coverage from our communities.</p></header>
    <form action="/news-archive" role="search" data-track-submit="news_archive_search" className="grid gap-3 rounded-lg border bg-white p-4 sm:grid-cols-[2fr_1fr_auto]">
      <label className="grid gap-1 text-sm font-semibold">Search articles<input type="search" name="q" maxLength={100} defaultValue={input} className="min-w-0 rounded border p-2" /></label>
      <label className="grid gap-1 text-sm font-semibold">Category<select name="category" defaultValue={category} className="min-w-0 rounded border p-2"><option value="">All categories</option>{getTopLevelTags(district).map(tag => <option key={tag.slug} value={tag.slug}>{tag.label}</option>)}</select></label>
      <button className="self-end rounded bg-krtrNavy px-4 py-2 font-semibold text-white">Search archive</button>
    </form>
    <a href="/discover?kind=story" className="inline-block text-sm underline">More classification filters</a>
    {error ? <p role="alert">The archive is temporarily unavailable. Please try again.</p> : data?.length ? <div className="grid gap-4">{data.slice(0, pageSize).map(story => <StoryRow key={story.id} story={story} />)}</div> : <p>No articles match your search.</p>}
    <nav aria-label="Archive pages" className="flex gap-4">{page > 1 && <a href={pageHref(page - 1)} className="rounded border bg-white px-4 py-2">Previous articles</a>}{!error && data && data.length > pageSize && <a href={pageHref(page + 1)} className="rounded border bg-white px-4 py-2">Older articles</a>}</nav>
  </main>;
}
