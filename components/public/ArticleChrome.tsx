"use client";

import { publicNavigation } from "@/lib/publicNavigation";
import { useEffect, useState, type ReactNode } from "react";
import HeaderView, { type HeaderData } from "@/components/public/HeaderView";
import { getDistrictConfig, getFallbackDistrictKey, type SiteScopeKey } from "@/lib/districts";
import type { ArticleChromeData } from "@/lib/articleChrome";
import OfficialAlertCarousel from './OfficialAlertCarousel';

export default function ArticleChrome({ scope, children, placement = "story" }: { scope: string; children: ReactNode; placement?: "story" | "homepage" | "none" }) {
  const district = getDistrictConfig(getFallbackDistrictKey(scope as SiteScopeKey));
  const [chrome, setChrome] = useState<ArticleChromeData | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch(`/api/public/article-chrome/${scope}`, { signal: controller.signal });
        if (response.ok) setChrome(await response.json());
      } catch { /* Keep the last successful display during a transient outage. */ }
    };
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [scope]);
  const fallback: HeaderData = {
    siteName: district.metadata.siteName, activeLogo: null,
    socialLinks: { facebook_url: district.socialNav.facebookUrl, instagram_url: district.socialNav.instagramUrl,
      youtube_url: district.socialNav.youtubeUrl, watch_live_enabled: district.socialNav.watchLiveEnabled },
    navItems: publicNavigation,
  };
  const footer = chrome?.footer || { legal_name: district.footer.legalName, address_line: district.footer.addressLine, phone: district.footer.phone };
  return <>
    <HeaderView {...chrome?.header || fallback} />
    {chrome?.officialAlertsEnabled&&<OfficialAlertCarousel scope={scope}/>}
    {chrome?.alert && <div className="bg-krtrRed px-4 py-2 text-center text-sm text-white">{chrome.alert.link_url ? <a className="font-semibold underline" href={chrome.alert.link_url}>{chrome.alert.message}</a> : chrome.alert.message}</div>}
    {children}
    <footer className="mt-10 border-t border-black/10 bg-white"><div className="mx-auto max-w-site px-4 py-6 text-sm">
      <p className="mb-3"><a href="/calendar/submit" className="underline">Submit an Event</a> | <a href="/news-archive">News Archive</a> | <a href="mailto:hello@krtrlocal.tv">Contact</a> | <a href="/about">About Us</a> | <a href="/termsprivacy">Terms of Use</a> | <a href="/advertise">Advertise With KRTR Local</a></p>
      <p>{footer.legal_name} - {footer.address_line} - {footer.phone}</p>
    </div></footer>
  </>;
}
