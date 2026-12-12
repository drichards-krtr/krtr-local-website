import HomePageContent from "@/components/public/HomePageContent";
import { getCurrentDistrictKey, getCurrentSiteScopeKey } from "@/lib/districtServer";
import { buildPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const scope = await getCurrentSiteScopeKey();
  return buildPageMetadata({
    path: "/",
    image: scope === "global" ? "/social/krtr-local-square.png" : undefined,
  });
}

export default async function HomePage({
  searchParams: searchParamsPromise,
}: {
  searchParams?: Promise<{ debug?: string; stories?: string | string[] }>;
}) {
  const searchParams = await searchParamsPromise;
  const siteScopeKey = await getCurrentDistrictKey();
  return (
    <HomePageContent
      siteScopeKey={siteScopeKey}
      debug={searchParams?.debug === "1"}
      storyCount={searchParams?.stories}
    />
  );
}
