import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoPlayer } from "@/components/demo-player";
import { VodPlayer } from "@/components/vod-player";
import { DEMO_MODE, DEMO_VIDEOS } from "@/lib/demo";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Props = { params: Promise<{ id: string }> };

type VideoDetail = {
  id: string;
  title: string;
  status: string;
  hlsUrl: string | null;
  thumbUrl: string | null;
  createdAt: string;
  channel: { slug: string; title: string };
};

async function getVideo(id: string): Promise<VideoDetail | null> {
  if (DEMO_MODE) return DEMO_VIDEOS.find((v) => v.id === id) ?? null;
  try {
    const res = await fetch(`${API_BASE}/videos/${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as VideoDetail;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const video = await getVideo(id);
  return { title: `${video?.title ?? "VOD"} | ss-044` };
}

export default async function VodPage({ params }: Props) {
  const { id } = await params;
  const video = await getVideo(id);
  if (!video) notFound();

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link
        href="/"
        className="mb-4 inline-block text-sm text-neutral-500 hover:underline"
      >
        ← 방송 목록
      </Link>

      {DEMO_MODE ? (
        <DemoPlayer />
      ) : video.hlsUrl ? (
        <VodPlayer src={video.hlsUrl} />
      ) : (
        <div className="flex aspect-video w-full items-center justify-center rounded-xl bg-neutral-900">
          <p className="text-sm text-neutral-400">
            {video.status === "FAILED"
              ? "처리 실패 — 다시 업로드해주세요"
              : "트랜스코딩 처리 중… 잠시 후 새로고침해주세요"}
          </p>
        </div>
      )}

      <h1 className="mt-4 text-xl font-bold">{video.title}</h1>
      <p className="mt-0.5 text-sm text-neutral-500">
        {video.channel.title} ·{" "}
        {new Date(video.createdAt).toLocaleString("ko-KR")}
      </p>
    </main>
  );
}
