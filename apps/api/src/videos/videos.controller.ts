import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { VideosService } from "./videos.service";
import type { VideoStatus } from "../generated/prisma/enums";

@Controller("videos")
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  @Get()
  list() {
    return this.videos.list();
  }

  @Get(":id")
  detail(@Param("id") id: string) {
    return this.videos.detail(id);
  }

  // TODO(Phase 2-6): Auth 붙으면 채널 소유자만
  @Post("upload-url")
  createUploadUrl(@Body() body: { channelSlug?: string; title?: string }) {
    return this.videos.createUploadUrl(
      body.channelSlug ?? "demo",
      body.title ?? "",
    );
  }

  @Post(":id/complete")
  complete(@Param("id") id: string) {
    return this.videos.completeUpload(id);
  }

  // 워커 전용 상태 갱신 (로컬 랩 — 프로덕션에선 내부망/토큰 보호 필요)
  @Patch("internal/:id/status")
  updateStatus(
    @Param("id") id: string,
    @Body()
    body: { status: VideoStatus; hlsUrl?: string; thumbUrl?: string },
  ) {
    return this.videos.updateStatus(id, body);
  }
}
