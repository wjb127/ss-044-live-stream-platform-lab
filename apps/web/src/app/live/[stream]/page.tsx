import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChatPanel } from "@/components/chat-panel";
import { DemoPlayer } from "@/components/demo-player";
import { LivePlayer } from "@/components/live-player";
import { DEMO_CHANNELS, DEMO_MODE } from "@/lib/demo";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

// Next 16: params는 Promise — await 필수
type Props = { params: Promise<{ stream: string }> };

type ChannelDetail = {
  slug: string;
  title: string;
  description: string | null;
  owner: string;
  live: boolean;
  viewers: number;
};

async function getChannel(slug: string): Promise<ChannelDetail | null> {
  if (DEMO_MODE) return DEMO_CHANNELS.find((c) => c.slug === slug) ?? null;
  try {
    const res = await fetch(`${API_BASE}/channels/${slug}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as ChannelDetail;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { stream } = await params;
  const channel = await getChannel(stream);
  return { title: `${channel?.title ?? stream} — 라이브 | ss-044` };
}

export default async function LiveStreamPage({ params }: Props) {
  const { stream } = await params;
  const channel = await getChannel(stream);
  if (!channel) notFound();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <Link
        href="/"
        className="mb-4 inline-block text-sm text-neutral-500 hover:underline"
      >
        ← 방송 목록
      </Link>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          {DEMO_MODE ? (
            <DemoPlayer />
          ) : (
            <LivePlayer streamPath={`live/${channel.slug}`} />
          )}
          <h1 className="mt-4 text-xl font-bold">{channel.title}</h1>
          <p className="mt-0.5 text-sm text-neutral-500">
            {channel.owner}
            {channel.description ? ` · ${channel.description}` : ""}
          </p>
        </div>
        <ChatPanel
          channel={channel.slug}
          demo={DEMO_MODE}
          demoViewers={channel.viewers}
        />
      </div>
    </main>
  );
}
