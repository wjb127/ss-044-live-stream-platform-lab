# ss-044 라이브 방송 + VOD 플랫폼 랩

라이브 방송(저지연 WebRTC) + 유튜브식 VOD 사이트를 직접 구현하며 배우는 학습용 사이드 프로젝트.
스택 선정 배경과 전체 아키텍처는 [TECH-STACK.md](./TECH-STACK.md) 참고.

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
cp .env.example .env

# 인프라 기동 (postgres, redis, minio, mediamtx)
pnpm infra:up

# 앱 실행 (각각 별도 터미널)
pnpm dev:web      # http://localhost:3000
pnpm dev:api      # http://localhost:4000
pnpm dev:worker   # 트랜스코딩 워커
```

### OBS 송출 테스트 (Phase 1)

- 서버: `rtmp://localhost:1935/live`
- 스트림 키: `test` (Phase 2에서 발급 키 검증으로 교체 예정)
- 시청 확인: http://localhost:8889/live/test (MediaMTX 내장 WHEP 페이지)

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
| Postgres / Redis | 5432 / 6379 |
| MinIO API / 콘솔 | 9000 / 9001 |

## 로드맵

- [x] Phase 0 — 모노레포 + 인프라 스캐폴딩
- [x] Phase 1 — 라이브 1채널: RTMP 송출 → MediaMTX → 브라우저 (`/live/[stream]`, WebRTC WHEP + LL-HLS 폴백)
- [ ] Phase 2 — 웹앱 뼈대: 유저/채널/방송, 스트림키 인증, 채팅, 시청자수
- [ ] Phase 3 — VOD: 녹화 → FFmpeg HLS → MinIO → 재생, 직접 업로드
- [ ] Phase 4 — ABR 다중화질, 썸네일, OME 전환, SRT/WHIP
