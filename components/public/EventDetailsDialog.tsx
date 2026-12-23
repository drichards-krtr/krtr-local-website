"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { trackPublicEvent } from "./PublicInteractions";

export default function EventDetailsDialog({ children, closeHref }: { children: ReactNode; closeHref: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    dialog.current?.showModal();
    trackPublicEvent("calendar_event_open");
  }, []);
  const close = () => { dialog.current?.close(); router.replace(closeHref, { scroll: false }); };
  return <dialog ref={dialog} aria-label="Event details" className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded-lg bg-white p-5 backdrop:bg-black/60" onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button type="button" autoFocus onClick={close} aria-label="Close event details" className="mb-4 rounded border px-3 py-2">Close event details</button>
    {children}
  </dialog>;
}
