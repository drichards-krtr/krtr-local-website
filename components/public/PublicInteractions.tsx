"use client";

import { useEffect } from "react";

export function trackPublicEvent(name: string, details: Record<string, string> = {}) {
  const analytics = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  analytics?.("event", name, details);
}

// One delegated listener per document; it never emits synthetic page views.
export default function PublicInteractions() {
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-track]") : null;
      if (target?.dataset.track) trackPublicEvent(target.dataset.track, { label: target.dataset.trackLabel || target.textContent?.trim().slice(0, 100) || "" });
    };
    const submit = (event: SubmitEvent) => {
      const form = event.target;
      if (form instanceof HTMLFormElement && form.dataset.trackSubmit) trackPublicEvent(form.dataset.trackSubmit);
    };
    document.addEventListener("click", click);
    document.addEventListener("submit", submit);
    return () => { document.removeEventListener("click", click); document.removeEventListener("submit", submit); };
  }, []);
  return null;
}
