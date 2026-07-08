import { Worker } from "bullmq";

// 트랜스코딩 워커 (Phase 0 스텁)
// Phase 3에서: 녹화 완료/업로드 잡 수신 → FFmpeg HLS 렌더 → 썸네일 → MinIO 업로드

// ioredis를 직접 의존하면 BullMQ 내장 버전과 타입 충돌 → URL 파싱 후 옵션 객체로 전달
const redisUrl = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");

const worker = new Worker(
  "transcode",
  async (job) => {
    console.log(`[transcode] 잡 수신: ${job.id}`, job.data);
    // TODO(Phase 3): FFmpeg 실행 → HLS 렌더 → MinIO 업로드
    return { ok: true };
  },
  {
    connection: {
      host: redisUrl.hostname,
      port: Number(redisUrl.port || 6379),
      // BullMQ 블로킹 커넥션 요구사항
      maxRetriesPerRequest: null,
    },
  },
);

worker.on("completed", (job) => console.log(`[transcode] 완료: ${job.id}`));
worker.on("failed", (job, err) =>
  console.error(`[transcode] 실패: ${job?.id}`, err.message),
);

console.log("트랜스코딩 워커 대기 중 (queue: transcode)");
