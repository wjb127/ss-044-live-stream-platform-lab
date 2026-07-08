import Link from "next/link";
import { DEMO_CHANNELS, DEMO_MODE, DEMO_VIDEOS } from "@/lib/demo";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type ChannelItem = {
  slug: string;
  title: string;
  description: string | null;
  live: boolean;
  viewers: number;
};

type VideoItem = {
  id: string;
  title: string;
  thumbUrl: string | null;
  createdAt: string;
  channel: { slug: string; title: string };
};

async function getChannels(): Promise<ChannelItem[] | null> {
  if (DEMO_MODE) return DEMO_CHANNELS;
  try {
    const res = await fetch(`${API_BASE}/channels`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as ChannelItem[];
  } catch {
    // API 서버 미기동 등
    return null;
  }
}

async function getVideos(): Promise<VideoItem[]> {
  if (DEMO_MODE) return DEMO_VIDEOS;
  try {
    const res = await fetch(`${API_BASE}/videos`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as VideoItem[];
  } catch {
    return [];
  }
}

export default async function Home() {
  const [channels, videos] = await Promise.all([getChannels(), getVideos()]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-bold">방송 목록</h1>
      <p className="mt-1 mb-8 text-sm text-neutral-500">
        ss-044 라이브 방송 + VOD 랩
        {DEMO_MODE && (
          <span className="ml-2 rounded-md bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
            데모 모드 — mock 데이터
          </span>
        )}
      </p>

      {channels === null && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          API 서버에 연결할 수 없어요. <code>pnpm dev:api</code> 실행 여부를
          확인해주세요.
        </p>
      )}

      {channels?.length === 0 && (
        <p className="text-sm text-neutral-500">아직 채널이 없어요.</p>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {channels?.map((ch) => (
          <Link
            key={ch.slug}
            href={`/live/${ch.slug}`}
            className="group rounded-xl border border-neutral-200 p-5 transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:hover:border-neutral-500"
          >
            <div className="mb-3 flex items-center gap-2">
              {ch.live ? (
                <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                  LIVE
                </span>
              ) : (
                <span className="rounded-md bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
                  오프라인
                </span>
              )}
              {ch.live && (
                <span className="text-xs text-neutral-500">
                  시청자 {ch.viewers}명
                </span>
              )}
            </div>
            <h2 className="font-semibold group-hover:underline">{ch.title}</h2>
            {ch.description && (
              <p className="mt-1 line-clamp-2 text-sm text-neutral-500">
                {ch.description}
              </p>
            )}
          </Link>
        ))}
      </div>

      <div className="mt-12 mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold">VOD</h2>
        <Link
          href="/upload"
          className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-black"
        >
          영상 업로드
        </Link>
      </div>

      {videos.length === 0 ? (
        <p className="text-sm text-neutral-500">
          아직 영상이 없어요. 방송을 하면 녹화본이 자동으로 올라와요.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <Link
              key={v.id}
              href={`/vod/${v.id}`}
              className="group overflow-hidden rounded-xl border border-neutral-200 transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:hover:border-neutral-500"
            >
              <div className="aspect-video w-full bg-neutral-900">
                {v.thumbUrl && (
                  // 트랜스코딩 산출 썸네일 (외부 스토리지 직접 서빙 — next/image 최적화 미사용)
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={v.thumbUrl}
                    alt={v.title}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-4">
                <h3 className="line-clamp-1 font-semibold group-hover:underline">
                  {v.title}
                </h3>
                <p className="mt-1 text-xs text-neutral-500">
                  {v.channel.title} ·{" "}
                  {new Date(v.createdAt).toLocaleDateString("ko-KR")}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
