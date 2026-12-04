import Content from "@/components/public/pages/TagPage";
import { getCurrentDistrictKey } from "@/lib/districtServer";
export const dynamic = "force-dynamic";
export default async function Page(props: {params: Promise<{slug:string}>; searchParams: Promise<{stories?: string | string[]}>}) {
 const [districtKey, searchParams] = await Promise.all([getCurrentDistrictKey(), props.searchParams]);
 return <Content districtKey={districtKey} params={props.params} storyCount={searchParams.stories} />;
}
