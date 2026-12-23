import { publicNavigation } from "@/lib/publicNavigation";
import HeaderView from "@/components/public/HeaderView";
import { getDistrictConfig, type DistrictKey, type SiteScopeKey } from "@/lib/districts";
import { getPreferredLogo } from "@/lib/logos";
import { getCurrentDistrict, getCurrentSiteScopeKey } from "@/lib/districtServer";
import { getSocialLinkSettings } from "@/lib/socialLinks";

export async function getHeaderData(districtKey?: DistrictKey, scopeKey?: SiteScopeKey) {
  const district = districtKey ? getDistrictConfig(districtKey) : await getCurrentDistrict();
  const siteScopeKey = scopeKey || await getCurrentSiteScopeKey();
  const [socialLinks, activeLogo] = await Promise.all([
    getSocialLinkSettings(siteScopeKey),
    getPreferredLogo(district.key),
  ]);
  const navItems = publicNavigation;

  return { siteName: district.metadata.siteName, socialLinks, activeLogo, navItems };
}

export default async function Header() {
  return <HeaderView {...await getHeaderData()} />;
}
