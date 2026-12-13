"use client";

import React from "react";
import Script from "next/script";

type Props = {
  playbackId: string;
  poster?: string | null;
  orientation?: "vertical" | "horizontal";
};

export default function MuxPlayer({ playbackId, poster, orientation = "vertical" }: Props) {
  const muxProps = {
    "stream-type": "on-demand",
    "playback-id": playbackId,
    poster: poster || undefined,
    "thumbnail-time": "0",
    "prefer-playback": "mse",
    "accent-color": "#d71e1f",
    style: { borderRadius: "8px", overflow: "hidden" },
  };

  if (orientation === "horizontal") {
    return (
      <div className="videoWrap">
        <Script
          src="https://cdn.jsdelivr.net/npm/@mux/mux-player@2/dist/mux-player.js"
          strategy="afterInteractive"
        />
        {React.createElement("mux-player", {
          ...muxProps,
          style: {
            ...muxProps.style,
            width: "100%",
          },
        })}
      </div>
    );
  }

  return (
    <div className="mb-4 flex justify-center">
      <Script
        src="https://cdn.jsdelivr.net/npm/@mux/mux-player@2/dist/mux-player.js"
        strategy="afterInteractive"
      />
      <div className="w-full lg:aspect-[9/16] lg:w-[min(100%,36dvh)]">
        {React.createElement("mux-player", {
          ...muxProps,
          className: "lg:block lg:h-full",
          style: {
            ...muxProps.style,
            width: "100%",
            maxHeight: "72vh",
          },
        })}
      </div>
    </div>
  );
}
