// 배포 데모 모드 — 미디어 서버/API 없는 환경(Vercel)에서 mock 데이터로 UI만 미리보기
// Vercel 환경변수 NEXT_PUBLIC_DEMO_MODE=1 로 활성화. 로컬 개발은 실서버 경로 그대로

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

export type DemoChannel = {
  slug: string;
  title: string;
  description: string | null;
  owner: string;
  live: boolean;
  viewers: number;
};

export const DEMO_CHANNELS: DemoChannel[] = [
  {
    slug: "demo",
    title: "데모 채널",
    description: "로컬 랩 테스트용 채널",
    owner: "데모 스트리머",
    live: true,
    viewers: 42,
  },
  {
    slug: "coding",
    title: "새벽 코딩 방송",
    description: "NestJS + MediaMTX로 라이브 플랫폼 만들기",
    owner: "개발자 위",
    live: true,
    viewers: 17,
  },
  {
    slug: "music",
    title: "로파이 음악 스테이션",
    description: "24시간 로파이 (준비 중)",
    owner: "음악봇",
    live: false,
    viewers: 0,
  },
];

export type DemoVideo = {
  id: string;
  title: string;
  status: "READY";
  hlsUrl: string | null;
  thumbUrl: string | null;
  createdAt: string;
  channel: { slug: string; title: string };
};

export const DEMO_VIDEOS: DemoVideo[] = [
  {
    id: "demo-vod-1",
    title: "방송 녹화 2026. 7. 8. 오후 8:30",
    status: "READY",
    hlsUrl: null,
    thumbUrl: null,
    createdAt: "2026-07-08T11:30:00.000Z",
    channel: { slug: "demo", title: "데모 채널" },
  },
  {
    id: "demo-vod-2",
    title: "NestJS 라이브 플랫폼 만들기 1편",
    status: "READY",
    hlsUrl: null,
    thumbUrl: null,
    createdAt: "2026-07-07T14:00:00.000Z",
    channel: { slug: "coding", title: "새벽 코딩 방송" },
  },
];

export const DEMO_CHAT_MESSAGES = [
  { nickname: "익명1024", message: "화질 좋네요", at: 0 },
  { nickname: "익명7777", message: "WebRTC라 지연이 진짜 없다", at: 0 },
  { nickname: "익명3141", message: "채팅 도배하면 막히나요?", at: 0 },
  {
    nickname: "시스템",
    message: "도배 방지: 잠시 후 다시 보내주세요",
    at: 0,
    system: true,
  },
  { nickname: "익명3141", message: "막히네 ㅋㅋ", at: 0 },
];
