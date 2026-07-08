import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { VideosService } from "../videos/videos.service";

// MediaMTX authMethod: http 콜백 페이로드 (필요한 필드만)
interface MtxAuthPayload {
  action?: string;
  path?: string;
  query?: string;
  protocol?: string;
  ip?: string;
}

@Controller("internal/mediamtx")
export class MediamtxController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly videos: VideosService,
  ) {}

  // 송출(publish)만 스트림키 검증 — 시청(read)·기타는 허용
  // OBS: rtmp://host:1935/live + 스트림키 "demo?key=<키>" → path=live/demo, query=key=<키>
  @Post("auth")
  @HttpCode(200)
  async auth(@Body() body: MtxAuthPayload) {
    if (body.action !== "publish") return { ok: true };

    const slug = this.slugOf(body.path);
    const key = new URLSearchParams(body.query ?? "").get("key");
    if (!slug || !key) throw new UnauthorizedException("스트림키 없음");

    const found = await this.prisma.streamKey.findFirst({
      where: { key, channel: { slug } },
    });
    if (!found) throw new UnauthorizedException("스트림키 불일치");
    return { ok: true };
  }

  // runOnReady / runOnNotReady / runOnRecordSegmentComplete 훅
  @Get("events")
  async events(
    @Query("event") event: string,
    @Query("path") path: string,
    @Query("segment") segment?: string,
  ) {
    const slug = this.slugOf(path);
    if (!slug) return { ok: false, reason: "채널 경로 아님" };

    const channel = await this.prisma.channel.findUnique({ where: { slug } });
    if (!channel) return { ok: false, reason: "채널 없음" };

    // 녹화 세그먼트 완료 → VOD 트랜스코딩 잡
    if (event === "segment") {
      if (!segment) return { ok: false, reason: "세그먼트 경로 없음" };
      const video = await this.videos.enqueueRecording(channel.id, segment);
      return { ok: true, videoId: video.id };
    }

    // ready든 notready든 열린 세션 먼저 정리 (유령 세션 방지)
    await this.prisma.stream.updateMany({
      where: { channelId: channel.id, endedAt: null },
      data: { endedAt: new Date() },
    });
    if (event === "ready") {
      await this.prisma.stream.create({ data: { channelId: channel.id } });
    }
    return { ok: true };
  }

  private slugOf(path?: string): string | null {
    // "live/<slug>" 형태만 채널로 취급
    const m = /^live\/([\w-]+)$/.exec(path ?? "");
    return m?.[1] ?? null;
  }
}
