# ss-044 라이브 방송 + VOD 플랫폼 랩

라이브 방송(저지연 WebRTC) + 유튜브식 VOD 사이트를 직접 구현하며 배우는 학습용 사이드 프로젝트.
스택 선정 배경과 전체 아키텍처는 [TECH-STACK.md](./TECH-STACK.md) 참고.

**UI 데모 (mock 데이터)**: https://ss-044-live-stream-lab.vercel.app
— 미디어 서버·API는 로컬 랩에서 구동하므로 배포본은 `NEXT_PUBLIC_DEMO_MODE=1`로 UI만 미리보기.
실제 송출·시청·채팅은 로컬 환경에서 동작한다 (아래 시작하기).

## 스택 한 줄 요약

```
프론트: Next.js 16 + TS + Tailwind v4 (+ WHEP 플레이어 / hls.js)
백엔드: NestJS + Prisma + PostgreSQL + Redis + BullMQ
미디어: MediaMTX (RTMP/SRT 인제스트 · WebRTC/LL-HLS 재생) → Phase 4에서 OME 실험
스토리지: MinIO (S3 호환 — 프로덕션에선 Vultr Object Storage / R2)
```

## 시작하기

```bash
pnpm install

# 인프라 기동 (postgres, redis, minio, mediamtx)
pnpm infra:up

# DB 마이그레이션 + 데모 채널 시드
cp apps/api/.env.example apps/api/.env
pnpm --filter api exec prisma migrate dev
pnpm --filter api exec prisma db seed   # 데모 채널 + 스트림키 출력

# 앱 실행 (각각 별도 터미널)
pnpm dev:api      # http://localhost:4000  ← 미디어 서버 인증이 API를 보므로 먼저
pnpm dev:web      # http://localhost:3000
pnpm dev:worker   # 트랜스코딩 워커 (Phase 3)
```

### OBS 송출 테스트

- 서버: `rtmp://localhost:1935/live`
- 스트림 키: `demo?key=<시드가 출력한 키>` — 키가 틀리면 송출이 거부된다 (401)
- 시청: http://localhost:3000/live/demo (WebRTC 저지연 + LL-HLS 폴백 + 채팅)

> 참고: 송출/시청 인가를 API(4000)에 위임하므로 **API가 꺼져 있으면 송출·재생이 안 된다.**

### VOD (Phase 3)

- 방송을 끝내면 녹화본이 자동으로 트랜스코딩되어 홈 VOD 섹션에 올라온다 (worker 실행 필요)
- 파일 직접 업로드: http://localhost:3000/upload (mp4 → presigned PUT → MinIO → HLS)
- 재생 주소: `http://localhost:9000/vod/videos/<id>/index.m3u8` (MinIO 공개 버킷)

## 구조

```
apps/
  web/      # Next.js 프론트 (플레이어, 방송 목록/상세)
  api/      # NestJS API (유저/채널/방송, 스트림키 인증, 채팅)
  worker/   # BullMQ + FFmpeg 트랜스코딩 워커
infra/
  docker-compose.yml   # postgres, redis, minio, mediamtx
  mediamtx.yml         # 미디어 서버 설정
```

## 로컬 포트

| 서비스 | 포트 |
|---|---|
| Next.js / NestJS | 3000 / 4000 |
| RTMP 인제스트 | 1935 |
| HLS 재생 | 8888 |
| WebRTC (WHEP + ICE) | 8889, 8189/udp |
| SRT 인제스트 | 8890/udp |
| MediaMTX 제어 API | 9997 |
| Postgres / Redis | 5433 / 6379 |
| MinIO API / 콘솔 | 9000 / 9001 |

## 로드맵

- [x] Phase 0 — 모노레포 + 인프라 스캐폴딩
- [x] Phase 1 — 라이브 1채널: RTMP 송출 → MediaMTX → 브라우저 (`/live/[stream]`, WebRTC WHEP + LL-HLS 폴백)
- [x] Phase 2 (1~5) — 유저/채널/방송 모델, 스트림키 송출 인증, 방송 세션 기록, 목록/상세, 채팅+시청자수(Redis rate limit)
- [ ] Phase 2 (6) — Auth.js 구글 로그인 (OAuth 클라이언트 발급 대기)
- [x] Phase 3 — VOD: 방송 녹화 → BullMQ → FFmpeg HLS(패스스루) + 썸네일 → MinIO → hls.js 재생, presigned 직접 업로드(/upload)
- [ ] Phase 4 — ABR 다중화질, 썸네일, OME 전환, SRT/WHIP
