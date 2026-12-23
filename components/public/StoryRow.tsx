import Link from "next/link";
import { formatDateInTimeZone } from "@/lib/dates";
import { storyHref } from "@/lib/stories";
import { thumbnailImage } from "@/lib/thumbnailImage";

type Story = {
  id: string;
  slug?: string | null;
  title: string;
  tease: string | null;
  image_url: string | null;
  published_at: string | null;
};

export default function StoryRow({ story }: { story: Story }) {
  return (
    <article className="grid gap-4 rounded-lg border border-black/5 bg-white p-4 md:grid-cols-[180px_1fr]">
      {story.image_url ? (
        <Link
          href={storyHref(story)}
          className="block aspect-video overflow-hidden rounded"
        >
          <img
            {...thumbnailImage(story.image_url, "(min-width: 768px) 180px, calc(100vw - 64px)")}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </Link>
      ) : (
        <div className="block aspect-video rounded bg-neutral-100" />
      )}
      <div className="grid content-start gap-2">
        <h3 className="text-lg font-semibold">
          <Link href={storyHref(story)} className="hover:underline">
            {story.title || "(Untitled)"}
          </Link>
        </h3>
        {story.published_at && (
          <time
            className="text-sm text-muted"
            dateTime={story.published_at}
          >
            {formatDateInTimeZone(story.published_at)}
          </time>
        )}
        {story.tease && <p className="text-sm text-neutral-700">{story.tease}</p>}
        <Link
          href={storyHref(story)}
          className="text-sm font-semibold text-krtrRed hover:underline"
        >
          Read more
        </Link>
      </div>
    </article>
  );
}
