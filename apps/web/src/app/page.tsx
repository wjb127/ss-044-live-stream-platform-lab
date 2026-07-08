import Link from "next/link";
import { DEMO_CHANNELS, DEMO_MODE } from "@/lib/demo";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type ChannelItem = {
  slug: string;
  title: string;
  description: string | null;
  live: boolean;
  viewers: number;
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

export default async function Home() {
  const channels = await getChannels();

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
    </main>
  );
}
