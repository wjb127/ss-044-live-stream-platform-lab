import "dotenv/config";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Worker, type Job } from "bullmq";

// 트랜스코딩 워커 (Phase 3)
// 잡 수신(녹화 세그먼트/직접 업로드) → ffprobe 검증 → FFmpeg HLS 렌더(단일 화질 패스스루)
// → 썸네일 추출 → MinIO 업로드 → API에 상태 콜백

const exec = promisify(execFile);

const REDIS_URL = new URL(process.env.REDIS_URL ?? "redis://localhost:6379");
const API_URL = process.env.API_URL ?? "http://localhost:4000";
const S3_BUCKET = process.env.S3_BUCKET ?? "vod";
// 공개 재생 URL (브라우저가 접근하는 주소)
const PUBLIC_S3_URL =
  process.env.PUBLIC_S3_URL ?? `http://localhost:9000/${S3_BUCKET}`;
// MediaMTX 컨테이너의 /recordings ↔ 호스트 경로 매핑
const RECORDINGS_HOST_DIR =
  process.env.RECORDINGS_HOST_DIR ??
  path.resolve(__dirname, "../../../infra/recordings");

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
  region: process.env.S3_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? "minioadmin",
    secretAccessKey: process.env.S3_SECRET_KEY ?? "minioadmin",
  },
  forcePathStyle: true,
});

type TranscodeJob = {
  videoId: string;
  kind: "recording" | "upload";
  segmentPath?: string; // 녹화: 컨테이너 경로 (/recordings/...)
  s3Key?: string; // 업로드: MinIO 키 (uploads/<id>.mp4)
};

const CONTENT_TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
};

async function reportStatus(
  videoId: string,
  body: { status: string; hlsUrl?: string; thumbUrl?: string },
) {
  await fetch(`${API_URL}/videos/internal/${videoId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// 소스 확보: 녹화는 로컬 파일 경로 매핑, 업로드는 MinIO에서 내려받기
async function resolveSource(data: TranscodeJob, workDir: string) {
  if (data.kind === "recording") {
    if (!data.segmentPath) throw new Error("segmentPath 없음");
    const rel = data.segmentPath.replace(/^\/recordings\//, "");
    const hostPath = path.join(RECORDINGS_HOST_DIR, rel);
    await fs.access(hostPath);
    return hostPath;
  }
  if (!data.s3Key) throw new Error("s3Key 없음");
  const out = path.join(workDir, "source.mp4");
  const res = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: data.s3Key }),
  );
  await fs.writeFile(out, await res.Body!.transformToByteArray());
  return out;
}

async function transcode(job: Job<TranscodeJob>) {
  const { videoId } = job.data;
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), `ss044-${videoId}-`));
  const outDir = path.join(workDir, "hls");
  await fs.mkdir(outDir);

  try {
    const source = await resolveSource(job.data, workDir);

    // 무결성 검증 (깨진 녹화/업로드 조기 실패)
    const probe = await exec("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "csv=p=0",
      source,
    ]);
    const duration = parseFloat(probe.stdout.trim());
    if (!Number.isFinite(duration) || duration <= 0)
      throw new Error("ffprobe: 재생 길이 확인 실패 (손상 파일?)");

    // 단일 화질 패스스루 HLS (ABR은 Phase 4)
    await exec("ffmpeg", [
      "-y", "-i", source,
      "-c", "copy",
      "-hls_time", "4",
      "-hls_playlist_type", "vod",
      "-hls_segment_filename", path.join(outDir, "seg_%03d.ts"),
      path.join(outDir, "index.m3u8"),
    ]);

    // 썸네일 (1초 지점 1프레임)
    await exec("ffmpeg", [
      "-y", "-ss", "1", "-i", source,
      "-frames:v", "1", "-vf", "scale=640:-1",
      path.join(outDir, "thumb.jpg"),
    ]);

    // MinIO 업로드
    const files = await fs.readdir(outDir);
    for (const file of files) {
      const ext = path.extname(file);
      await s3.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: `videos/${videoId}/${file}`,
          Body: await fs.readFile(path.join(outDir, file)),
          ContentType: CONTENT_TYPES[ext] ?? "application/octet-stream",
        }),
      );
    }

    await reportStatus(videoId, {
      status: "READY",
      hlsUrl: `${PUBLIC_S3_URL}/videos/${videoId}/index.m3u8`,
      thumbUrl: `${PUBLIC_S3_URL}/videos/${videoId}/thumb.jpg`,
    });
    console.log(`[transcode] READY: ${videoId} (${duration.toFixed(1)}s, 파일 ${files.length}개)`);
    return { ok: true, duration };
  } catch (err) {
    await reportStatus(videoId, { status: "FAILED" }).catch(() => undefined);
    throw err;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
}

const worker = new Worker<TranscodeJob>("transcode", transcode, {
  connection: {
    host: REDIS_URL.hostname,
    port: Number(REDIS_URL.port || 6379),
    // BullMQ 블로킹 커넥션 요구사항
    maxRetriesPerRequest: null,
  },
});

worker.on("completed", (job) => console.log(`[transcode] 완료: ${job.id}`));
worker.on("failed", (job, err) =>
  console.error(`[transcode] 실패: ${job?.id} (${job?.data?.videoId})`, err.message),
);

console.log("트랜스코딩 워커 대기 중 (queue: transcode)");
