"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { DEMO_CHAT_MESSAGES } from "@/lib/demo";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

type ChatMsg = {
  nickname: string;
  message: string;
  at: number;
  system?: boolean;
};

// 채널 룸 채팅 + 실시간 시청자수 (Socket.IO /chat 네임스페이스)
// demo: 배포 데모 모드 — 소켓 연결 없이 mock 메시지 표시
export function ChatPanel({
  channel,
  demo = false,
  demoViewers = 0,
}: {
  channel: string;
  demo?: boolean;
  demoViewers?: number;
}) {
  const [nickname, setNickname] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>(
    demo ? DEMO_CHAT_MESSAGES : [],
  );
  const [viewers, setViewers] = useState(demo ? demoViewers : 0);
  const [input, setInput] = useState("");
  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // 닉네임은 클라이언트에서만 생성 (SSR 하이드레이션 불일치 방지)
  useEffect(() => {
    setNickname(`익명${Math.floor(1000 + Math.random() * 9000)}`);
  }, []);

  useEffect(() => {
    if (!nickname || demo) return;
    const socket = io(`${API_BASE}/chat`, { transports: ["websocket"] });
    socketRef.current = socket;

    socket.emit("join", { channel, nickname });
    socket.on("chat", (m: ChatMsg) =>
      setMessages((prev) => [...prev.slice(-199), m]),
    );
    socket.on("viewers", (n: number) => setViewers(n));
    socket.on("system", (text: string) =>
      setMessages((prev) => [
        ...prev,
        { nickname: "시스템", message: text, at: Date.now(), system: true },
      ]),
    );

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [channel, nickname, demo]);

  // 새 메시지 도착 시 맨 아래로
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const message = input.trim();
    if (!message) return;
    socketRef.current?.emit("chat", { message });
    setInput("");
  };

  return (
    <aside className="flex h-[480px] flex-col rounded-xl border border-neutral-200 dark:border-neutral-800">
      <header className="flex items-center justify-between border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
        <span className="text-sm font-semibold">채팅</span>
        <span className="text-xs text-neutral-500">시청자 {viewers}명</span>
      </header>

      <div ref={listRef} className="flex-1 space-y-1.5 overflow-y-auto p-3">
        {messages.length === 0 && (
          <p className="text-xs text-neutral-400">첫 메시지를 보내보세요</p>
        )}
        {messages.map((m, i) => (
          <p key={i} className="text-sm leading-snug break-words">
            <span
              className={
                m.system
                  ? "font-medium text-amber-600"
                  : "font-medium text-neutral-500"
              }
            >
              {m.nickname}
            </span>{" "}
            <span className={m.system ? "text-amber-600" : ""}>
              {m.message}
            </span>
          </p>
        ))}
      </div>

      <form
        onSubmit={send}
        className="flex gap-2 border-t border-neutral-200 p-2.5 dark:border-neutral-800"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!nickname || demo}
          placeholder={
            demo
              ? "데모 모드 — 채팅 서버 미연결"
              : nickname
                ? `${nickname}(으)로 채팅`
                : "연결 중…"
          }
          maxLength={200}
          className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-sm outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900"
        />
        <button
          type="submit"
          disabled={!nickname || !input.trim() || demo}
          className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-black"
        >
          전송
        </button>
      </form>
    </aside>
  );
}
