import { Global, Module } from "@nestjs/common";
import IORedis from "ioredis";

// 시청자수 카운터 + 채팅 rate limit 용 Redis 클라이언트
export const REDIS = "REDIS";

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: () =>
        new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379"),
    },
  ],
  exports: [REDIS],
})
export class RedisModule {}
