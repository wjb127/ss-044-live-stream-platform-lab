"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DEMO_MODE } from "@/lib/demo";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type Phase = "idle" | "signing" | "uploading" | "processing" | "error";

// 유튜브식 직접 업로드 — presigned PUT → MinIO → 트랜스코딩 잡
export default function UploadPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setError("");

    try {
      // 1) presigned URL 발급
      setPhase("signing");
      const res = await fetch(`${API_BASE}/videos/upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelSlug: "demo", title: title.trim() }),
      });
      if (!res.ok) throw new Error(`업로드 URL 발급 실패 (${res.status})`);
      const { videoId, uploadUrl } = (await res.json()) as {
        videoId: string;
        uploadUrl: string;
      };

      // 2) MinIO에 직접 PUT
      setPhase("uploading");
      const put = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "video/mp4" },
        body: file,
      });
      if (!put.ok) throw new Error(`스토리지 업로드 실패 (${put.status})`);

      // 3) 완료 통지 → 트랜스코딩 잡 등록
      setPhase("processing");
      const done = await fetch(`${API_BASE}/videos/${videoId}/complete`, {
        method: "POST",
      });
      if (!done.ok) throw new Error(`완료 처리 실패 (${done.status})`);

      router.push(`/vod/${videoId}`);
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "알 수 없는 오류");
    }
  };

  const busy = phase === "signing" || phase === "uploading" || phase === "processing";

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <Link
        href="/"
        className="mb-4 inline-block text-sm text-neutral-500 hover:underline"
      >
        ← 방송 목록
      </Link>
      <h1 className="text-2xl font-bold">영상 업로드</h1>
      <p className="mt-1 mb-8 text-sm text-neutral-500">
        mp4 파일을 업로드하면 트랜스코딩 후 VOD로 게시돼요
        {DEMO_MODE && " (데모 모드에선 비활성)"}
      </p>

      <form onSubmit={submit} className="space-y-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="영상 제목"
          maxLength={100}
          disabled={busy || DEMO_MODE}
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900"
        />
        <input
          type="file"
          accept="video/mp4"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          disabled={busy || DEMO_MODE}
          className="w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-200 file:px-3 file:py-2 file:text-sm file:font-medium dark:file:bg-neutral-800"
        />
        <button
          type="submit"
          disabled={!file || !title.trim() || busy || DEMO_MODE}
          className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-black"
        >
          {phase === "signing" && "업로드 준비 중…"}
          {phase === "uploading" && "업로드 중…"}
          {phase === "processing" && "트랜스코딩 등록 중…"}
          {(phase === "idle" || phase === "error") && "업로드"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </main>
  );
}
