import { getDistrictConfig, type DistrictKey } from "@/lib/districts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createPublicClient } from "@/lib/supabase/public";
import StoryRow from "@/components/public/StoryRow";
import {
  getTagBySlug,
  isTopLevelTag,
  getChildTags,
  getDescendantSlugs,
} from "@/lib/tags";
import { findPublicTag } from "@/lib/publicTaxonomy";
import { storyListSize } from "@/lib/storyListSize";
import { navigationStoryFilter } from "@/lib/navigationStoryFilter";


type Story = {
  id: string;
  slug?: string | null;
  title: string;
  tease: string | null;
  image_url: string | null;
  published_at: string | null;
};

export default async function TagPage({ params, districtKey, storyCount }: { params: Promise<{ slug: string }>; districtKey: DistrictKey; storyCount?: string | string[] }) {
  const { slug } = await params;
  const count = storyListSize(storyCount, 30);

  const districtUcsdTag = districtKey === "dlpc" ? "ucsd" : districtKey === "vs" ? "vscsd" : "bcsd";
  const districtSchoolChildren =
    districtKey === "dlpc"
      ? ["lpc-elementary", "dg-elementary", "ums", "uhs"]
      : districtKey === "vs"
        ? ["tilford-elementary", "shellsburg-elementary", "vs-middle-school", "vs-high-school"]
        : [
            "atkins-elementary",
            "keystone-elementary",
            "norway-intermediate",
            "bc-middle-school",
            "bc-high-school",
          ];
  let tag = getTagBySlug(districtKey, slug);
  const isDistrictSchoolChildTag = districtSchoolChildren.includes(slug);

  const supabase = createPublicClient();
  const publishVisibilityFilter = `published_at.is.null,published_at.lte.${new Date().toISOString()}`;
  if (!tag) {
    const { data: definitions, error: definitionError } = await supabase.from("stories")
      .select("nrcs_tags").eq("district_key", districtKey).eq("status", "published")
      .or(publishVisibilityFilter).contains("tags", [slug]).order("published_at", { ascending: false }).limit(1);
    if (definitionError) throw new Error(`[TagPage] ${definitionError.message}`);
    const canonical = findPublicTag(definitions?.[0]?.nrcs_tags, slug);
    if (!canonical) notFound();
    tag = { slug, label: canonical.name };
  }
  const tagFilters = isTopLevelTag(districtKey, slug)
    ? getDescendantSlugs(districtKey, slug)
    : [slug];

  const { data, error } = await supabase
    .from("stories")
    .select("id, slug, title, tease, image_url, published_at")
    .eq("district_key", districtKey)
    .eq("status", "published")
    .or(publishVisibilityFilter)
    .or(navigationStoryFilter(tagFilters))
    .order("published_at", { ascending: false })
    .order("id")
    .limit(count + 1);

  if (error) {
    console.error("[TagPage] story query failed", { tag: slug, error });
    throw new Error(`[TagPage] ${error.message}`);
  }

  const stories = (data || []) as Story[];
  const childTags = districtKey === "dlpc" && (slug === districtUcsdTag || isDistrictSchoolChildTag)
    ? []
    : isTopLevelTag(districtKey, slug)
    ? getChildTags(districtKey, slug)
    : isDistrictSchoolChildTag
      ? getChildTags(districtKey, districtUcsdTag)
      : [];

  return (
    <main className="mx-auto max-w-site px-4 py-6">
      <Link href="/discover?kind=story" className="mb-4 inline-block font-semibold underline">Explore news by topic, community, school, and organization</Link>
      {childTags.length > 0 && (
        <section className="mb-6 rounded-lg bg-white p-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-600">
            {slug === districtUcsdTag
              ? "Dive into YOUR school..."
              : isDistrictSchoolChildTag
                ? "Switch Schools..."
                : `${tag.label} Sections`}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {childTags.map((child) => (
              <Link
                key={child.slug}
                href={`/tags/${child.slug}`}
                className="rounded-full border border-neutral-300 px-3 py-1 text-sm font-medium text-neutral-700 hover:border-krtrRed hover:text-krtrRed"
              >
                {child.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mb-8">
        <h1 className="mb-3 text-2xl font-semibold">{tag.label}</h1>
        {stories.length > 0 ? (
          <div className="grid gap-4">
            {stories.slice(0, count).map((story, index) => (
              <div key={story.id} id={`category-story-${index}`} className="scroll-mt-6"><StoryRow story={story} /></div>
            ))}
          </div>
        ) : (
          <p className="rounded bg-white p-4 text-sm text-neutral-600">
            No published stories found for this tag yet.
          </p>
        )}
        {stories.length > count && count < 900 && (
          <a href={`/tags/${encodeURIComponent(slug)}?stories=${count + 30}#category-story-${count}`} className="mt-4 inline-block rounded border bg-white px-4 py-2 text-sm font-semibold">Load more stories</a>
        )}
      </section>
    </main>
  );
}
