import {eventDisplayTitle} from '@/lib/eventPresentation';
import Link from "next/link";
import StoryRow from "@/components/public/StoryRow";
import { getNaiveDateText } from "@/lib/dates";
import { getCurrentDistrictKey } from "@/lib/districtServer";
import { createPublicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Search | KRTR Local" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [{ q }, districtKey] = await Promise.all([searchParams, getCurrentDistrictKey()]);
  const input = typeof q === "string" ? q.trim().slice(0, 100) : "";
  // Quote the pattern for PostgREST's OR syntax and escape literal LIKE wildcards.
  const escaped = input.replace(/[\\%_*]/g, "\\$&").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const pattern = `"%${escaped}%"`;
  const db = createPublicClient();
  const [stories, events] = input ? await Promise.all([
    db.from("stories").select("id, slug, title, tease, image_url, published_at")
      .eq("district_key", districtKey).eq("status", "published")
      .or(`published_at.is.null,published_at.lte.${new Date().toISOString()}`)
      .or(`title.ilike.${pattern},tease.ilike.${pattern},body_markdown.ilike.${pattern}`)
      .order("published_at", { ascending: false }).limit(25),
    db.from("events").select("id, title, start_at, real_world_status")
      .eq("district_key", districtKey).eq("status", "published")
      .or(`title.ilike.${pattern},description.ilike.${pattern},location_name.ilike.${pattern}`)
      .order("start_at").limit(25),
  ]) : [null, null];

  return (
    <main className="mx-auto max-w-site space-y-5 px-4 py-6">
      <h1 className="text-2xl font-semibold">Search KRTR Local</h1>
      <form action="/search" role="search" className="flex flex-wrap gap-2">
        <input aria-label="Search stories and events" name="q" type="search" required maxLength={100} defaultValue={input} className="min-w-0 flex-1 rounded border p-2" />
        <button className="rounded bg-krtrNavy px-4 py-2 font-semibold text-white">Search</button>
      </form>
      {(stories?.error || events?.error) && <p role="alert">Some search results could not be loaded. Please try again.</p>}
      {input && !stories?.error && !events?.error && !stories?.data?.length && !events?.data?.length && <p>No stories or events found.</p>}
      {!!stories?.data?.length && <section className="grid gap-4"><h2 className="text-xl font-semibold">Stories</h2>
        {stories.data.map((story) => <StoryRow key={story.id} story={story} />)}
      </section>}
      {!!events?.data?.length && <section className="grid gap-3"><h2 className="text-xl font-semibold">Events</h2>
        {events.data.map((event) => {
          const day = getNaiveDateText(event.start_at);
          const query = new URLSearchParams({ view: "calendar", week_start: day, selected_event: event.id });
          return <Link key={event.id} href={`/calendar?${query}`} className={`rounded border bg-white p-3 underline ${event.real_world_status==='canceled'?'text-red-800':''}`}>{eventDisplayTitle(event)} · {day}</Link>;
        })}
      </section>}
    </main>
  );
}
