import { Global, Module } from "@nestjs/common";
import { Queue } from "bullmq";

// 트랜스코딩 잡 큐 (BullMQ) — 소비는 apps/worker
export const TRANSCODE_QUEUE = "TRANSCODE_QUEUE";

// ioredis 인스턴스 공유 대신 접속 옵션으로 전달 (BullMQ 내장 ioredis와 타입 충돌 방지)
function redisConnection() {
  const url = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
  return { host: url.hostname, port: Number(url.port || 6379) };
}

@Global()
@Module({
  providers: [
    {
      provide: TRANSCODE_QUEUE,
      useFactory: () =>
        new Queue("transcode", { connection: redisConnection() }),
    },
  ],
  exports: [TRANSCODE_QUEUE],
})
export class TranscodeModule {}
