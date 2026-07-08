import type { Metadata } from "next";
import { LivePlayer } from "@/components/live-player";

// Next 16: params는 Promise — await 필수
type Props = { params: Promise<{ stream: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { stream } = await params;
  return { title: `${stream} — 라이브 | ss-044` };
}

export default async function LiveStreamPage({ params }: Props) {
  const { stream } = await params;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold">{stream}</h1>
      <p className="mb-6 text-sm text-neutral-500">
        OBS 송출: rtmp://localhost:1935/live (스트림 키: {stream})
      </p>
      <LivePlayer streamPath={`live/${stream}`} />
    </main>
  );
}
