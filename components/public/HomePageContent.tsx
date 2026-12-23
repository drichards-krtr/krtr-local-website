import type { ReactNode } from "react";
import { thumbnailImage } from "@/lib/thumbnailImage";
import Link from "next/link";
import { createPublicClient } from "@/lib/supabase/public";
import CalendarPage from "@/components/public/pages/CalendarPage";
import WeatherSummary from "@/components/public/WeatherSummary";
import MuxPlayer from "@/components/public/MuxPlayer";
import { getWeatherPageData } from "@/lib/weather";
import ModuleSponsor from "@/components/public/ModuleSponsor";
import { dailyHref, getLatestPublishedDaily } from "@/lib/dailys";
import { formatDateInTimeZone } from "@/lib/dates";
import { getNominationBannerText } from "@/lib/nominations";
import { getCurrentOpenNomination } from "@/lib/nominationsServer";
import { getVotingBannerText } from "@/lib/nominationVoting";
import { getCurrentOpenVotingSession } from "@/lib/nominationVotingServer";
import { storyHref } from "@/lib/stories";
import type { DistrictKey, SiteScopeKey } from "@/lib/districts";
import { getPublicPriorityAlert } from "@/lib/publicEditorial";

type Story = {
  id: string;
  slug?: string | null;
  title: string;
  tease: string | null;
  image_url: string | null;
  article_media?: Array<{ url?: string | null }> | null;
  published_at: string | null;
};

const HOMEPAGE_STORY_SELECT = "id, slug, title, tease, image_url, article_media, published_at";

function withResolvedStoryImage(story: Story): Story {
  const articleImage = Array.isArray(story.article_media)
    ? story.article_media.find((asset) => typeof asset?.url === "string" && asset.url.trim())?.url?.trim() || null
    : null;
  return { ...story, image_url: story.image_url || articleImage };
}


type HomePageContentProps = {
  storyCount?: string | string[];
  siteScopeKey: SiteScopeKey;
  debug?: boolean;
  showDistrictBanners?: boolean;
  trackAds?: boolean;
  deferAds?: boolean;
  previewBanner?: ReactNode;
};

async function getSlotStories(siteScopeKey: string) {
  const supabase = createPublicClient();
  const publishVisibilityFilter = `published_at.is.null,published_at.lte.${new Date().toISOString()}`;
  const { data: slots, error: slotsError } = await supabase
    .from("story_slots")
    .select("slot, story_id")
    .eq("district_key", siteScopeKey);

  if (slotsError) {
    console.error("[HomePageContent:getSlotStories] story_slots query failed", slotsError);
    throw new Error(`[HomePageContent:getSlotStories:story_slots] ${slotsError.message}`);
  }

  const slotIds = (slots || [])
    .map((slot) => slot.story_id)
    .filter(Boolean) as string[];

  if (!slotIds.length) return { storiesById: new Map<string, Story>(), slots: [] };

  const { data: stories, error: storiesError } = await supabase
    .from("stories")
    .select(HOMEPAGE_STORY_SELECT)
    .eq("district_key", siteScopeKey)
    .eq("status", "published")
    .or(publishVisibilityFilter)
    .in("id", slotIds);

  if (storiesError) {
    console.error("[HomePageContent:getSlotStories] stories query failed", storiesError);
    throw new Error(`[HomePageContent:getSlotStories:stories] ${storiesError.message}`);
  }

  const storiesById = new Map<string, Story>();
  (stories || []).forEach((story) => {
    const resolved = withResolvedStoryImage(story as unknown as Story);
    storiesById.set(resolved.id, resolved);
  });
  return { storiesById, slots: slots || [] };
}

export default async function HomePageContent({
  siteScopeKey,
  debug = false,
  showDistrictBanners = true,
  trackAds = true,
  deferAds = false,
  previewBanner,
  storyCount,
}: HomePageContentProps) {
  const [{ storiesById, slots }, activeNomination, activeVotingSession, latestDaily, priorityAlert] =
    await Promise.all([
      getSlotStories(siteScopeKey),
      showDistrictBanners
        ? getCurrentOpenNomination(siteScopeKey as DistrictKey)
        : Promise.resolve(null),
      showDistrictBanners
        ? getCurrentOpenVotingSession(siteScopeKey as DistrictKey)
        : Promise.resolve(null),
      getLatestPublishedDaily(siteScopeKey as DistrictKey).catch((error) => {
        console.error("[HomePageContent:getLatestPublishedDaily] Failed to load Daily", error);
        return null;
      }),
      getPublicPriorityAlert(siteScopeKey),
    ]);

  const slotMap = new Map(slots.map((slot) => [slot.slot, slot.story_id]));
  const heroStory = slotMap.get("hero")
    ? storiesById.get(slotMap.get("hero") as string)
    : null;

  const weather = await getWeatherPageData(siteScopeKey as DistrictKey).catch(() => null);
  const communities = siteScopeKey === "vs" ? "Vinton, Shellsburg, and Vinton-Shellsburg Schools"
    : siteScopeKey === "bc" ? "Benton Community and its schools"
    : "La Porte City, Dysart, and Union Community Schools";

  return (
    <main className="mx-auto max-w-site px-4 py-6">
      {previewBanner}
      {priorityAlert && <section role="alert" className="mb-6 border-l-4 border-yellow-500 bg-yellow-100 p-5 text-black"><h2 className="break-words text-xl font-semibold">{priorityAlert.headline}</h2><p className="mt-3 whitespace-pre-wrap break-words">{priorityAlert.message}</p>{priorityAlert.link_url && <a href={priorityAlert.link_url} className="mt-4 inline-block font-semibold underline">More Information</a>}</section>}
      <div className="mb-6 grid items-center gap-5 md:grid-cols-[1.5fr_1fr]">
        <section>
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-krtrRed">KRTR Local</p>
          <h1 className="text-3xl font-bold text-krtrNavy sm:text-4xl">Your Community. Connected.</h1>
          <p className="mt-3 max-w-xl text-neutral-700">Your connection to events and useful community information for {communities}.</p>
          <a href="/calendar/submit" data-track="event_submission_start" className="mt-4 inline-block rounded bg-krtrRed px-4 py-2 text-sm font-semibold text-white">Submit an Event</a>
        </section>
        <WeatherSummary weather={weather} />
      </div>
      {heroStory && <section aria-label="Featured coverage" className="mb-6 overflow-hidden rounded-lg border border-black/10 bg-white">
        <a href={storyHref(heroStory)} className={heroStory.image_url ? "grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_2fr]" : "block p-5"}>
          {heroStory.image_url && <img {...thumbnailImage(heroStory.image_url, "(min-width: 640px) 320px, calc(100vw - 64px)")} alt="" decoding="async" className="aspect-video w-full rounded object-cover" />}
          <div><p className="text-xs font-semibold uppercase tracking-widest text-krtrRed">Featured coverage</p><h2 className="mt-2 text-2xl font-semibold text-krtrNavy">{heroStory.title}</h2>{heroStory.tease && <p className="mt-2 text-neutral-700">{heroStory.tease}</p>}{heroStory.published_at && <time dateTime={heroStory.published_at} className="mt-2 block text-sm text-muted">{formatDateInTimeZone(heroStory.published_at)}</time>}</div>
        </a>
      </section>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)]">
        <CalendarPage districtKey={siteScopeKey as DistrictKey} embedded trackAds={trackAds} />
        <aside aria-label="Community information" className="grid min-w-0 gap-5">
          {latestDaily && <section aria-labelledby="kickstart-heading" className="rounded-lg border border-black/10 bg-white p-4">
            <h2 id="kickstart-heading" className="text-xl font-semibold text-krtrNavy">Morning Kickstart</h2>
            <ModuleSponsor districtKey={siteScopeKey as DistrictKey} module="morning-kickstart" />
            <a href={dailyHref(latestDaily)} data-track="morning_kickstart_open" className="my-3 block font-semibold underline">{latestDaily.title}</a>
            {latestDaily.mux_playback_id ? <MuxPlayer analyticsEvent="morning_kickstart_play" playbackId={latestDaily.mux_playback_id} poster={latestDaily.image_url} orientation={latestDaily.video_orientation} /> : latestDaily.image_url && <a href={dailyHref(latestDaily)} data-track="morning_kickstart_open"><img src={latestDaily.image_url} alt={latestDaily.title} className="aspect-video w-full rounded object-cover" /></a>}
          </section>}
          {activeNomination && <section className="rounded-lg border bg-amber-50 p-4"><h2 className="font-semibold">Nominations open</h2><Link href="/nominations" className="mt-2 block underline">{getNominationBannerText(activeNomination.category)}</Link></section>}
          {activeVotingSession && <section className="rounded-lg border bg-white p-4"><h2 className="font-semibold">Community voting</h2><Link href={`/nominations/vote/${activeVotingSession.slug}`} className="mt-2 block underline">{getVotingBannerText(activeVotingSession.category)}</Link></section>}
          <section className="rounded-lg border border-black/10 bg-white p-4"><h2 className="font-semibold text-krtrNavy">Community coverage</h2><p className="mt-2 text-sm text-neutral-700">Read past reporting and occasional original stories from our communities.</p><Link href="/news-archive" className="mt-3 inline-block text-sm font-semibold underline">Browse the News Archive</Link></section>
        </aside>
      </div>
    </main>
  );
}
