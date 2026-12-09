import Link from "next/link";
import type { ReactNode } from "react";
import type { NrcsDistrictContext } from "@/lib/districts";
import { hasNrcsRoleAtLeast, type NrcsStaffProfile } from "@/lib/roles";
import NrcsLogoutButton from "./NrcsLogoutButton";
import {hasNrcsPermission,NRCS_ROUTE_PERMISSIONS} from '@/lib/permissions';

const NAV_ITEMS = [
  { label: "Account Security", href: "/account/security" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "Assignment Desk", href: "/assignment-desk" },
  { label: "Radar", href: "/radar" },
  { label: "Stories", href: "/stories" },
  { label: "Homepage & Alerts", href: "/homepage", minimumRole: "producer" },
  { label: "Official Alerts", href: "/official-alerts" },
  { label: "Programs", href: "/programs", minimumRole: "producer" },
  { label: "Events", href: "/events" },
  { label: "Graphics", href: "/graphics" },
  { label: "Follow-Ups", href: "/follow-ups" },
  { label: "Global Search", href: "/search" },
  { label: "Story/Tips Intake", href: "/intake", minimumRole: "editor" },
] as const;

const ADMIN_NAV_ITEMS = [
  { label: "Taxonomy Review", href: "/taxonomy-review", minimumRole: "admin" },
  { label: "CMS Deliveries", href: "/publishing", minimumRole: "editor" },
  { label: "Master Classifications", href: "/classifications", minimumRole: "admin" },
  { label: "Metadata Quality", href: "/metadata-quality", minimumRole: "editor" },
  { label: "Taxonomy", href: "/taxonomy", minimumRole: "editor" },
  { label: "Chamber Sponsorships", href: "/chambers", minimumRole: "admin" },
  { label: "Users", href: "/users", minimumRole: "admin" },
  { label: "Media Cleanup", href: "/media-cleanup", minimumRole: "admin" },
] as const;

export default function NrcsShell({
  children,
  districtContext,
  profile,
}: {
  children: ReactNode;
  districtContext: NrcsDistrictContext;
  profile: NrcsStaffProfile;
}) {
  const visibleItems = NAV_ITEMS.filter(
    (item) => (item.href!=="/official-alerts"||process.env.OFFICIAL_ALERTS_ENABLED==='true') && hasNrcsPermission(profile,NRCS_ROUTE_PERMISSIONS[item.href]||'alerts.read',!("minimumRole" in item)||hasNrcsRoleAtLeast(profile.role,item.minimumRole))
  );
  const visibleAdminItems = ADMIN_NAV_ITEMS.filter((item) =>
    hasNrcsPermission(profile,NRCS_ROUTE_PERMISSIONS[item.href],hasNrcsRoleAtLeast(profile.role, item.minimumRole)) &&
    (item.href !== "/chambers" || process.env.NRCS_CHAMBER_ADMIN_ENABLED !== "false")
  );

  return (
    <div className="min-h-screen bg-neutral-100 text-neutral-950">
      <div className="flex min-h-screen">
        <aside className="w-64 border-r border-neutral-200 bg-white">
          <div className="px-6 py-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">
              KRTR Local
            </p>
            <div className="mt-1 text-lg font-semibold">NRCS</div>
          </div>
          <nav className="grid gap-1 px-3 pb-6 text-sm">
            {visibleItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded px-3 py-2 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
              >
                {item.label}
              </Link>
            ))}
            {visibleAdminItems.length > 0 && (
              <details className="group">
                <summary className="cursor-pointer rounded px-3 py-2 font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950">Admin</summary>
                <div className="mt-1 grid gap-1 border-l border-neutral-200 pl-3">
                  {visibleAdminItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="rounded px-3 py-2 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </details>
            )}
          </nav>
        </aside>
        <div className="flex min-h-screen flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-8 py-4">
            <div>
              <div className="text-sm font-medium">Newsroom Console</div>
              <div className="text-xs text-neutral-500">
                <span className="capitalize">{profile.role}</span>
                {districtContext.activeDistrict ? ` - ${districtContext.activeDistrict.display_name}` : ""}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-sm text-neutral-500">{profile.email}</div>
              <NrcsLogoutButton />
            </div>
          </header>
          <main className="flex-1 px-8 py-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
