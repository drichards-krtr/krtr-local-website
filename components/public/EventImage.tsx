"use client";

import { useRef, useState } from "react";
import { trackPublicEvent } from "./PublicInteractions";
import { thumbnailImage } from "@/lib/thumbnailImage";

export default function EventImage({ src, title, compact = false }: { src: string; title: string; compact?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expandedSrc, setExpandedSrc] = useState<string | null>(null);
  const thumbnail = thumbnailImage(src, compact ? "(min-width: 1024px) 160px, 224px" : "112px", [224, 448]);
  return <>
    <button type="button" aria-label={`Expand event image: ${title}`} className={`${compact ? "block w-full bg-neutral-50" : "w-fit"} max-w-full overflow-hidden rounded focus-visible:outline-2 focus-visible:outline-offset-4`} onClick={() => { setExpandedSrc(src); dialog.current?.showModal(); trackPublicEvent("event_image_expand", { event_title: title }); }}>
      <img {...thumbnail} alt={`Event artwork for ${title}`} loading="lazy" decoding="async" className={compact ? "h-24 w-full object-contain" : "max-h-40 w-28 max-w-full rounded border object-contain"} />
    </button>
    <dialog ref={dialog} aria-label={`Event image: ${title}`} className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-4xl rounded-lg bg-white p-4 backdrop:bg-black/70" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <form method="dialog" className="mb-3 flex justify-end"><button autoFocus className="rounded bg-krtrNavy px-4 py-2 font-semibold text-white">Close image</button></form>
      {expandedSrc && <img src={expandedSrc} alt={`Original event artwork for ${title}`} className="mx-auto max-h-[75dvh] max-w-full object-contain" />}
    </dialog>
  </>;
}
