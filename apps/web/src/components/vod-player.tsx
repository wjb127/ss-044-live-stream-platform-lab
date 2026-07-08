"use client";

import { useEffect, useRef } from "react";

// VOD HLS 플레이어 — hls.js, 사파리는 native 위임
export function VodPlayer({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let destroyed = false;
    let destroyHls: (() => void) | null = null;

    (async () => {
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = src;
        return;
      }
      const { default: Hls } = await import("hls.js");
      if (destroyed || !Hls.isSupported()) return;
      const hls = new Hls();
      destroyHls = () => hls.destroy();
      hls.loadSource(src);
      hls.attachMedia(video);
    })();

    return () => {
      destroyed = true;
      destroyHls?.();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      className="aspect-video w-full rounded-xl bg-black"
      controls
      playsInline
    />
  );
}
