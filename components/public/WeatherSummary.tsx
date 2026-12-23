"use client";

import { useEffect, useRef, useState } from "react";
import type { WeatherPageData } from "@/lib/weather";
import { trackPublicEvent } from "./PublicInteractions";

const formatTime = (value: string | null) => value ? new Date(value).toLocaleString("en-US", { timeZone: "America/Chicago", timeZoneName: "short" }) : "Not provided";

export default function WeatherSummary({ weather }: { weather: WeatherPageData | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [alertStatus, setAlertStatus] = useState<Pick<WeatherPageData, "alerts" | "alertHealth"> | null>(
    weather ? { alerts: weather.alerts, alertHealth: weather.alertHealth } : null
  );

  useEffect(() => {
    let active = true, running = false;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden || running) return;
      running = true;
      try {
        const response = await fetch("/api/weather/alerts", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw Error("Alert status unavailable");
        const next: Pick<WeatherPageData, "alerts" | "alertHealth"> = await response.json();
        if (active) setAlertStatus(next);
      } catch {
        if (active && !controller.signal.aborted) setAlertStatus(previous => ({
          alerts: previous?.alerts || [],
          alertHealth: {
            state: "unavailable", asOf: previous?.alertHealth.asOf || null,
            message: "Weather alert status could not be refreshed. Previous alert information may be outdated.",
          },
        }));
      } finally { running = false; }
    };
    const start = setTimeout(() => void refresh(), 0);
    const interval = setInterval(() => void refresh(), 60_000);
    const foreground = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", foreground);
    return () => {
      active = false; controller.abort(); clearTimeout(start); clearInterval(interval);
      document.removeEventListener("visibilitychange", foreground);
    };
  }, []);

  return <section id="weather" aria-labelledby="weather-heading" className="scroll-mt-4 rounded-lg border border-black/10 bg-white p-4 text-sm">
    <h2 id="weather-heading" className="font-semibold text-krtrNavy">Local weather</h2>
    {weather?.current ? <><p className="mt-2"><strong className="text-xl">{weather.current.temperatureText}</strong> · {weather.current.condition}</p>
      <p className="mt-1 text-xs text-neutral-600">{weather.current.sourceKind === "observation" ? `Observed: ${formatTime(weather.current.observedAt)} · ${weather.current.station}` : "Forecast conditions; fresh observations unavailable."}</p></> : <p className="mt-2">Current conditions unavailable.</p>}
    {weather?.forecast.slice(0, 2).map(period => <p key={period.name} className="mt-2"><strong>{period.name}:</strong> {period.temperatureText} · {period.shortForecast}</p>)}
    {alertStatus && <p className="mt-2 text-xs text-neutral-600" role="status">{alertStatus.alertHealth.message}</p>}
    {!!alertStatus?.alerts.length && <button type="button" className="mt-3 rounded bg-krtrRed px-3 py-2 font-semibold text-white" onClick={() => { dialog.current?.showModal(); trackPublicEvent("weather_alert_open"); }}>Weather alerts ({alertStatus.alerts.length}) — read details</button>}
    <dialog ref={dialog} aria-labelledby="weather-alert-title" className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded-lg bg-white p-5 backdrop:bg-black/60">
      <div className="flex items-start justify-between gap-3"><h2 id="weather-alert-title" className="text-xl font-semibold">Official weather alerts</h2><form method="dialog"><button autoFocus className="rounded border px-3 py-2">Close</button></form></div>
      {alertStatus && <p className="mt-3 text-sm" role="status">{alertStatus.alertHealth.message}</p>}
      {alertStatus?.alerts.map(alert => <article key={alert.id} className="mt-4 border-t pt-4">
        <h3 className="text-lg font-semibold text-red-800">{alert.headline}</h3>
        {alert.severity && <p>Severity: {alert.severity}</p>}
        <p className="mt-2"><strong>Affected areas:</strong> {alert.area || "Not provided"}</p>
        <p><strong>Effective:</strong> {formatTime(alert.effective)} to {formatTime(alert.expires)}</p>
        <p className="mt-3 whitespace-pre-line">{alert.impacts || "See the official source for details."}</p>
        {alert.instructions && <p className="mt-3 whitespace-pre-line">{alert.instructions}</p>}
        <a href={alert.source || "https://www.weather.gov/"} className="mt-3 inline-block underline">Source: National Weather Service</a>
      </article>)}
      <p className="mt-4 text-xs">Supplemental information from the National Weather Service. Availability and timeliness are not guaranteed; use official emergency sources for urgent decisions.</p>
    </dialog>
  </section>;
}
