"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// 라이브 플레이어 — WebRTC(WHEP, 저지연) 기본 + LL-HLS 폴백
// MediaMTX 기준: WHEP = http://host:8889/<path>/whep, HLS = http://host:8888/<path>/index.m3u8
// (OvenPlayer는 OME 전용 시그널링이라 MediaMTX 단계에선 표준 WHEP 직접 구현 — Phase 4에서 교체 검토)

const WHEP_BASE =
  process.env.NEXT_PUBLIC_MEDIA_WHEP_URL ?? "http://localhost:8889";
const HLS_BASE =
  process.env.NEXT_PUBLIC_MEDIA_HLS_URL ?? "http://localhost:8888";

type Protocol = "webrtc" | "hls";
type Status = "connecting" | "playing" | "offline" | "error";

const STATUS_LABEL: Record<Status, string> = {
  connecting: "연결 중…",
  playing: "LIVE",
  offline: "방송 준비 중 — 송출을 기다리는 중",
  error: "재생 오류 — 잠시 후 자동 재시도",
};

// ICE 후보 수집 완료까지 대기 (트리클 미사용 단순화, 최대 2초)
function waitIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 2000);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}

export function LivePlayer({ streamPath }: { streamPath: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [protocol, setProtocol] = useState<Protocol>("webrtc");
  const [status, setStatus] = useState<Status>("connecting");

  // WHEP 연결. 반환값 = 정리 함수
  const connectWebrtc = useCallback(
    (video: HTMLVideoElement, onOffline: () => void) => {
      const pc = new RTCPeerConnection();
      let closed = false;

      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.ontrack = (e) => {
        video.srcObject = e.streams[0];
      };
      pc.onconnectionstatechange = () => {
        if (closed) return;
        if (pc.connectionState === "connected") setStatus("playing");
        if (["failed", "disconnected"].includes(pc.connectionState))
          onOffline();
      };

      (async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await waitIceGathering(pc);

          const res = await fetch(`${WHEP_BASE}/${streamPath}/whep`, {
            method: "POST",
            headers: { "Content-Type": "application/sdp" },
            body: pc.localDescription?.sdp,
          });
          if (closed) return;
          // 404 = 해당 경로에 송출 없음 → 대기 후 재시도
          if (res.status === 404) {
            setStatus("offline");
            onOffline();
            return;
          }
          if (!res.ok) throw new Error(`WHEP ${res.status}`);

          const answer = await res.text();
          await pc.setRemoteDescription({ type: "answer", sdp: answer });
        } catch {
          if (!closed) {
            setStatus("error");
            onOffline();
          }
        }
      })();

      return () => {
        closed = true;
        pc.close();
        video.srcObject = null;
      };
    },
    [streamPath],
  );

  // HLS 연결 (hls.js, 사파리는 native 위임). 반환값 = 정리 함수
  const connectHls = useCallback(
    (video: HTMLVideoElement, onOffline: () => void) => {
      const src = `${HLS_BASE}/${streamPath}/index.m3u8`;
      let destroyed = false;
      let destroyHls: (() => void) | null = null;

      (async () => {
        // iOS/사파리: native HLS 우선 (GAPS 문서 5번 — hls.js보다 안정적)
        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = src;
          video.addEventListener("playing", () => setStatus("playing"), {
            once: true,
          });
          video.addEventListener("error", onOffline, { once: true });
          return;
        }
        const { default: Hls } = await import("hls.js");
        if (destroyed || !Hls.isSupported()) return;
        const hls = new Hls({ lowLatencyMode: true });
        destroyHls = () => hls.destroy();
        hls.loadSource(src);
        hls.attachMedia(video);
        hls.on(Hls.Events.FRAG_BUFFERED, () => setStatus("playing"));
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (data.fatal) {
            setStatus("offline");
            onOffline();
          }
        });
      })();

      return () => {
        destroyed = true;
        destroyHls?.();
        video.removeAttribute("src");
        video.load();
      };
    },
    [streamPath],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cleanup: (() => void) | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const start = () => {
      if (unmounted) return;
      setStatus((s) => (s === "playing" ? s : "connecting"));
      const onOffline = () => {
        // 송출 전/끊김 → 3초 후 재연결 (라이브 대기 루프)
        if (unmounted) return;
        cleanup?.();
        cleanup = null;
        setStatus((s) => (s === "error" ? s : "offline"));
        retryTimer = setTimeout(start, 3000);
      };
      cleanup =
        protocol === "webrtc"
          ? connectWebrtc(video, onOffline)
          : connectHls(video, onOffline);
    };

    start();
    return () => {
      unmounted = true;
      if (retryTimer) clearTimeout(retryTimer);
      cleanup?.();
    };
  }, [protocol, connectWebrtc, connectHls]);

  return (
    <div className="w-full">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        {/* iOS 자동재생 정책: muted + playsInline 필수 */}
        <video
          ref={videoRef}
          className="h-full w-full"
          autoPlay
          muted
          playsInline
          controls
        />
        <span
          className={`absolute left-3 top-3 rounded-md px-2 py-0.5 text-xs font-bold text-white ${
            status === "playing" ? "bg-red-600" : "bg-neutral-600"
          }`}
        >
          {STATUS_LABEL[status]}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2">
        {(["webrtc", "hls"] as const).map((p) => (
          <button
            key={p}
            onClick={() => setProtocol(p)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              protocol === p
                ? "bg-neutral-900 text-white dark:bg-white dark:text-black"
                : "bg-neutral-200 text-neutral-600 hover:bg-neutral-300 dark:bg-neutral-800 dark:text-neutral-300"
            }`}
          >
            {p === "webrtc" ? "WebRTC (저지연)" : "LL-HLS (폴백)"}
          </button>
        ))}
        <span className="ml-auto text-xs text-neutral-500">
          경로: {streamPath}
        </span>
      </div>
    </div>
  );
}
