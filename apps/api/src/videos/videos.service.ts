import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Queue } from "bullmq";
import { PrismaService } from "../prisma/prisma.service";
import { TRANSCODE_QUEUE } from "../transcode/transcode.module";
import type { VideoStatus } from "../generated/prisma/enums";

const S3_BUCKET = process.env.S3_BUCKET ?? "vod";

@Injectable()
export class VideosService {
  private readonly s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
    region: process.env.S3_REGION ?? "us-east-1",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "minioadmin",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "minioadmin",
    },
    forcePathStyle: true, // MinIO 필수
  });

  constructor(
    private readonly prisma: PrismaService,
    @Inject(TRANSCODE_QUEUE) private readonly queue: Queue,
  ) {}

  // 재생 가능(READY) 목록
  list() {
    return this.prisma.video.findMany({
      where: { status: "READY" },
      orderBy: { createdAt: "desc" },
      include: { channel: { select: { slug: true, title: true } } },
    });
  }

  async detail(id: string) {
    const video = await this.prisma.video.findUnique({
      where: { id },
      include: { channel: { select: { slug: true, title: true } } },
    });
    if (!video) throw new NotFoundException("영상 없음");
    return video;
  }

  // 유튜브식 직접 업로드 1단계: presigned PUT URL 발급
  async createUploadUrl(channelSlug: string, title: string) {
    if (!title?.trim()) throw new BadRequestException("제목 필요");
    const channel = await this.prisma.channel.findUnique({
      where: { slug: channelSlug },
    });
    if (!channel) throw new NotFoundException("채널 없음");

    const video = await this.prisma.video.create({
      data: {
        channelId: channel.id,
        title: title.trim().slice(0, 100),
        status: "PENDING",
        sourceUrl: "", // 아래에서 키 확정 후 갱신
      },
    });
    const key = `uploads/${video.id}.mp4`;
    await this.prisma.video.update({
      where: { id: video.id },
      data: { sourceUrl: key },
    });

    const uploadUrl = await getSignedUrl(
      this.s3,
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        ContentType: "video/mp4",
      }),
      { expiresIn: 600 },
    );
    return { videoId: video.id, uploadUrl };
  }

  // 업로드 2단계: 업로드 완료 → 트랜스코딩 잡 등록
  async completeUpload(id: string) {
    const video = await this.prisma.video.findUnique({ where: { id } });
    if (!video) throw new NotFoundException("영상 없음");
    if (video.status !== "PENDING")
      throw new BadRequestException("이미 처리 중이거나 완료된 영상");

    await this.prisma.video.update({
      where: { id },
      data: { status: "PROCESSING" },
    });
    await this.queue.add("transcode", {
      videoId: id,
      kind: "upload",
      s3Key: video.sourceUrl,
    });
    return { ok: true };
  }

  // 방송 녹화 세그먼트 → Video 생성 + 잡 등록 (MediaMTX 훅에서 호출)
  async enqueueRecording(channelId: string, segmentPath: string) {
    const video = await this.prisma.video.create({
      data: {
        channelId,
        title: `방송 녹화 ${new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}`,
        status: "PROCESSING",
        sourceUrl: segmentPath, // 컨테이너 경로 (/recordings/...)
      },
    });
    await this.queue.add("transcode", {
      videoId: video.id,
      kind: "recording",
      segmentPath,
    });
    return video;
  }

  // 워커 완료 콜백 (내부용)
  async updateStatus(
    id: string,
    data: { status: VideoStatus; hlsUrl?: string; thumbUrl?: string },
  ) {
    await this.prisma.video.update({
      where: { id },
      data: {
        status: data.status,
        hlsUrl: data.hlsUrl,
        thumbUrl: data.thumbUrl,
      },
    });
    return { ok: true };
  }
}
