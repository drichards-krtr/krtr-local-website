"use client";

import React, { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { trackPublicEvent } from "./PublicInteractions";

type Props = {
  playbackId: string;
  poster?: string | null;
  orientation?: "vertical" | "horizontal";
  analyticsEvent?: string;
};

type MuxElement = HTMLElement & { videoWidth?: number; videoHeight?: number };

export default function MuxPlayer(props: Props) {
  return <Video key={props.playbackId} {...props} />;
}

function Video({ playbackId, poster, orientation = "vertical", analyticsEvent }: Props) {
  const player = useRef<MuxElement>(null);
  const [nativeRatio, setNativeRatio] = useState<number>();
  const ratio = nativeRatio ?? (orientation === "vertical" ? 9 / 16 : 16 / 9);

  useEffect(() => {
    const element = player.current;
    if (!element || !analyticsEvent) return;
    const play = () => trackPublicEvent(analyticsEvent, { playback_id: playbackId });
    element.addEventListener("play", play);
    return () => element.removeEventListener("play", play);
  }, [analyticsEvent, playbackId]);

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    const readDimensions = () => {
      const { videoWidth, videoHeight } = element;
      if (videoWidth && videoHeight) setNativeRatio(videoWidth / videoHeight);
    };
    element.addEventListener("loadedmetadata", readDimensions);
    element.addEventListener("resize", readDimensions);
    readDimensions();
    return () => {
      element.removeEventListener("loadedmetadata", readDimensions);
      element.removeEventListener("resize", readDimensions);
    };
  }, []);

  return (
    <div className="mb-4 flex justify-center">
      <Script
        src="https://cdn.jsdelivr.net/npm/@mux/mux-player@2/dist/mux-player.js"
        strategy="afterInteractive"
      />
      <div className={`public-video-frame${ratio < 1 ? " public-video-portrait" : ""}`}
        style={{ "--video-ratio": ratio } as React.CSSProperties}>
        {React.createElement("mux-player", {
          ref: player,
          "stream-type": "on-demand",
          "playback-id": playbackId,
          poster: ratio >= 1 ? poster || undefined : undefined,
          preload: "metadata",
          "thumbnail-time": "0",
          "prefer-playback": "mse",
          "accent-color": "#d71e1f",
          className: "public-video-player",
        })}
      </div>
    </div>
  );
}
