# ss-044 라이브 방송 + VOD 플랫폼 — 기술 스택 문서

**목적**: 라이브 방송(저지연) + 유튜브식 영상(VOD) 사이트를 직접 구현·학습하기 위한 랩.
**전제**: 사이드 프로젝트(학습 우선), 인프라는 **AWS 대신 Vultr**, 오픈소스 우선(라이센스비 0).
**최종 갱신**: 2026-07-08

---

## 0. 핵심 개념 먼저 — 라이브와 VOD는 "다른 파이프라인"이다

한 사이트지만 내부적으로 **완전히 다른 두 흐름**이다. 이걸 섞어 생각하면 설계가 꼬인다.

| | 라이브 (Live) | VOD (유튜브식) |
|---|---|---|
| 핵심 지표 | **지연(latency)** | **저장·전송 비용, 화질** |
| 흐름 | 송출 → 실시간 재분배 | 업로드 → 트랜스코딩 → 저장 → 재생 |
| 프로토콜 | WebRTC(<1s) / LL-HLS | HLS/DASH (VOD) |
| 서버 부담 | 실시간 CPU/대역폭 | 트랜스코딩(1회) + 스토리지/CDN |
| 병목 | 미디어 서버 | 스토리지 + CDN egress |

**설계 원칙: 라이브 미디어 서버와 VOD 스토리지/CDN을 처음부터 분리한다.**

---

## 1. 전체 아키텍처

```
                            ┌───────────────────────────┐
  방송자(OBS/스마트폰)        │      Vultr (미디어 서버)    │
     │ SRT / RTMP 송출  ───▶ │  OvenMediaEngine (OME)     │
     │                       │  - WebRTC(저지연 시청)      │
     │                       │  - LL-HLS(폴백/모바일)      │
     │                       │  - 녹화 → mp4 (VOD 소스)    │
     └───────────────────────└──────────┬────────────────┘
                                         │ 방송 종료 시 녹화본
                                         ▼
                             ┌───────────────────────────┐
                             │  FFmpeg 트랜스코딩 워커     │
                             │  (720p/480p/360p HLS 렌더)  │
                             └──────────┬────────────────┘
                                        ▼
   업로드(유튜브식) ─────────▶ ┌───────────────────────────┐
                             │ Vultr Object Storage (S3호환)│  ◀── VOD 원본/HLS 저장
                             └──────────┬────────────────┘
                                        ▼
                             ┌───────────────────────────┐
                             │ Cloudflare (CDN + 웹 프록시) │  ◀── VOD 캐싱, 웹 보호
                             └───────────────────────────┘
                                        ▲
        시청자 ◀── Next.js 프론트(플레이어) ── NestJS API ── Postgres/Redis
```

- **웹/API**는 Cloudflare 뒤에 두고, **라이브 미디어 서버(OME)는 직접 노출**(WebRTC/UDP는 CF 일반 프록시로 못 실음 — 구조적 한계, 앞서 oncatv도 동일).
- **VOD는 Object Storage + Cloudflare CDN**으로 싸게 뿌린다.

---

## 2. 스택 상세

### 2-1. 프론트엔드
- **Next.js 16 (App Router) + TypeScript + Tailwind v4 + shadcn/ui**
- 영상 플레이어:
  - 라이브 WebRTC 재생: **OvenPlayer** (OME 공식, WebRTC/LL-HLS 자동 스위칭)
  - VOD HLS 재생: **hls.js** (또는 OvenPlayer 그대로 재활용)
- 상태관리: TanStack Query(서버상태) + Zustand(로컬)
- 실시간 채팅/시청자수: WebSocket (Socket.IO 또는 native ws)

### 2-2. 백엔드
- **NestJS + TypeScript** (데브원엘 표준)
- ORM: **Prisma** + **PostgreSQL**
- 캐시/실시간 카운터/세션: **Redis** (라이브 동시시청자, 채팅 rate limit)
- 인증: Auth.js(NextAuth) 또는 Lucia — 소셜로그인(구글/카카오) + 세션
- 큐(트랜스코딩 잡): **BullMQ** (Redis 기반) — 방송 녹화본 → FFmpeg 잡

### 2-3. 미디어 서버 (라이브 핵심) ★
- **OvenMediaEngine (OME)** — 무료 오픈소스, WebRTC 초저지연(<1s) + LL-HLS + SRT/RTMP 인제스트 올인원
  - Ant Media EE(유료)의 오픈소스 대체. 학습·자체호스팅에 최적
  - 대안: **MediaMTX**(더 경량, RTMP/WebRTC/HLS/SRT, 설정 간단) — 처음엔 이걸로 감 잡고 OME로 확장해도 됨
- 송출(ingest): **SRT** 권장(안정+저지연) 또는 RTMP(OBS 기본). 최신은 **WHIP**(WebRTC ingest)
- 녹화: OME가 방송을 mp4로 녹화 → VOD 파이프라인으로 전달

### 2-4. VOD 파이프라인
- **FFmpeg**: 원본 → 다중 화질(1080/720/480/360) HLS(.m3u8 + .ts/.fmp4) 렌더링, 썸네일 추출
- 잡 처리: BullMQ 워커가 업로드/녹화 감지 → FFmpeg 실행 → Object Storage 업로드
- 저장: **Vultr Object Storage**(S3 호환) 또는 **Cloudflare R2**(egress 무료라 CDN이랑 궁합 좋음 — 비용 최적화하려면 R2)

### 2-5. 인프라 (Vultr 중심)
| 역할 | Vultr 제품 | 비고 |
|---|---|---|
| 웹/API 서버 | Cloud Compute (2vCPU/4GB~) | Next.js + NestJS(Docker) |
| **미디어 서버** | **High Frequency 또는 Bare Metal** | WebRTC/트랜스코딩은 **CPU·대역폭**이 생명. 여기 돈 써야 함 |
| DB | Managed PostgreSQL 또는 Compute에 직접 | 학습이면 Docker Postgres로 시작 |
| VOD 스토리지 | **Vultr Object Storage** (S3호환) | 또는 Cloudflare R2 |
| CDN/웹 프록시 | **Cloudflare** (무료 플랜부터) | VOD 캐싱 + 웹 origin 은닉 |
| 컨테이너 | Docker + docker-compose | 학습은 compose, 커지면 k8s는 오버 |

> **대역폭 주의**: 라이브·VOD는 egress(전송량)가 비용의 핵심. Vultr는 인스턴스마다 월 대역폭 쿼터 포함 → 초과 과금. VOD는 Cloudflare(캐시)로 origin egress를 줄이는 게 포인트.

---

## 3. 왜 이 선택 (트레이드오프)

- **OME(무료) vs Ant Media EE(유료)**: 학습·사이드엔 라이센스비 0인 OME/MediaMTX가 정답. 기능은 저지연 라이브에 충분.
- **Vultr vs AWS IVS**: IVS는 관리형이라 편하지만 "직접 굴려보며 배우는" 목적엔 Vultr에 OME 올려 손으로 구성하는 게 학습가치 큼. (운영 편의만 원하면 IVS/Mux지만 이건 랩이니까)
- **WebRTC vs HLS**: 라이브 상호작용 원하면 WebRTC, 단순 시청·대규모면 LL-HLS. OME는 둘 다 줘서 상황별 스위칭 가능.
- **R2 vs Vultr Object Storage**: 순수 Vultr 통일성 → Vultr OS. egress 비용 최적화 → R2(전송 무료). 둘 다 S3 호환이라 나중에 갈아타기 쉬움.

---

## 4. 단계별 구현 로드맵 (학습용 — MVP부터)

> ★ 시작 전에 **`GAPS-AND-PITFALLS.md`의 Phase 0**(로컬 https dev + TURN + HLS 캐시)을 먼저 세팅할 것. 이걸 건너뛰면 Phase 1에서 "검은 화면·라이브 멈춤·느린 dev루프" 함정에 빠진다.

**Phase 0 — 판 깔기 (구현 전 필수, 상세는 GAPS-AND-PITFALLS.md)**
- mkcert 로컬 https, Vultr 방화벽 포트(UDP 범위 포함), coturn(TURN), HLS 캐시 규칙

**Phase 1 — 라이브 1채널 뚫기 (제일 먼저 손맛)**
1. Vultr Compute 1대에 Docker로 **MediaMTX** 올리기
2. OBS → RTMP로 송출 → 브라우저에서 WebRTC/HLS로 시청 확인
3. Next.js에 OvenPlayer 붙여 "내 방송" 페이지 1개

**Phase 2 — 웹앱 뼈대**
4. NestJS API + Postgres(Prisma): 유저/채널/방송 모델
5. Auth.js 소셜로그인, 방송 목록/상세 페이지
6. Redis로 실시간 시청자 수, WebSocket 채팅

**Phase 3 — VOD 파이프라인**
7. 방송 녹화(mp4) → BullMQ 잡 → FFmpeg로 HLS 트랜스코딩
8. Vultr Object Storage(또는 R2) 업로드 → Cloudflare CDN 재생
9. 유튜브식 업로드(직접 파일 업로드)도 같은 파이프라인 재사용

**Phase 4 — 다듬기**
10. 적응형 비트레이트(ABR), 썸네일/미리보기, 조회수/좋아요
11. OME로 교체(멀티채널·확장), SRT/WHIP 송출 실험
12. 부하 테스트(동시시청자), 대역폭 모니터링

> 처음부터 다 짓지 말고 **Phase 1에서 "송출→시청" 한 줄기를 먼저 관통**시키는 게 학습 동기부여에 최고. 나머진 살 붙이기.

---

## 5. 예상 비용 감 (사이드/학습 규모)

| 항목 | 월 대략 |
|---|---|
| Vultr 미디어 서버(HF 2~4vCPU) | $12~48 |
| Vultr 웹/API + DB(작게) | $12~24 |
| Object Storage(수십 GB) | $5~ |
| Cloudflare | 무료 플랜 시작 |
| **합계(학습 규모)** | **월 $30~80 선** |

> 대역폭·동시시청자 늘면 미디어 서버·egress가 급증. 학습 단계는 시청자 몇 명이라 위 선에서 충분.

---

## 6. 함정 / 주의 (미리 알면 덜 헤맴)

- **WebRTC는 Cloudflare 프록시 못 태움** → 미디어 서버는 공인 IP 직접 노출 + 방화벽/포트(UDP) 직접 열어야. 웹만 CF 뒤로.
- **포트**: OME/MediaMTX는 RTMP(1935), SRT(8890/udp), WebRTC(TCP/UDP 범위), HLS(8080/8443) 등 여러 포트 필요 → Vultr 방화벽 규칙 꼼꼼히.
- **SSL**: WebRTC 재생은 HTTPS 필수(브라우저 보안). 미디어 서버에도 인증서 필요(Let's Encrypt).
- **트랜스코딩 = CPU 폭식**: 실시간 다중화질은 무거움. 학습 단계는 원본 1화질 패스스루로 시작, ABR은 나중.
- **egress 폭탄**: VOD 인기 영상은 전송량이 훅 뜬다 → 반드시 CDN 캐시. (데브원엘 image-opt/전송량 교훈과 동일 원리)
- **저작권/콘텐츠**: 학습용 자기 영상만. (남의 방송 재송출·불법 콘텐츠는 별개 문제)

---

## 7. 한 줄 요약 스택

```
프론트: Next.js + TS + Tailwind + OvenPlayer/hls.js
백엔드: NestJS + Prisma + PostgreSQL + Redis + BullMQ
미디어: OvenMediaEngine(또는 MediaMTX) · SRT/RTMP 인제스트 · WebRTC+LL-HLS 재생 · FFmpeg 트랜스코딩
인프라: Vultr(미디어=HF/베어메탈, 웹·DB=Compute, VOD=Object Storage) + Cloudflare(CDN/웹프록시)
송출: OBS → SRT/RTMP (→ 나중에 WHIP 실험)
```
