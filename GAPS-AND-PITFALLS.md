# ss-044 구현 함정 & 갭 매뉴얼 (TECH-STACK.md 보완)

**목적**: `TECH-STACK.md`가 "아키텍처 지도"라면, 이건 **실제로 짜다가 며칠 날리는 함정**을 미리 박아두는 문서.
구현 방해도 순으로 정리(Tier 1 = 바로 터짐 → Tier 3 = 무시 가능).
**전제**: Vultr 자체호스팅 + OvenMediaEngine/MediaMTX + Next.js/NestJS 사이드 랩.
**최종 갱신**: 2026-07-08

> 스니펫은 **개념 예시**다. 버전·제품별 옵션명은 실제 공식문서로 재확인할 것(OME/coturn/Cloudflare는 릴리즈마다 키가 바뀜).

---

## Phase 0 — 구현 전에 먼저 잡아야 할 것 (로드맵 맨 앞)

Phase 1(송출→시청) 손대기 전에 **이 세 개를 먼저** 세팅해두면 Tier 1 함정 절반이 사라진다.

### 0-1. 로컬 개발 루프 (WebRTC = HTTPS 강제 대응)
- 문제: WebRTC 재생은 브라우저가 **HTTPS(또는 localhost 예외)**를 요구. `http://내부IP`로는 카메라/자동재생/일부 기능 막힘.
- 세팅:
  ```bash
  # 로컬 신뢰 인증서
  brew install mkcert && mkcert -install
  mkcert localhost 127.0.0.1 ::1
  # Next.js dev를 https로 (또는 Caddy/mkcert 리버스프록시)
  ```
- 미디어 서버는 로컬에 다 못 띄우면 → **미디어 서버만 Vultr에 두고, 프론트는 로컬(https)에서 그 서버를 물기.** 피드백 루프 빨라짐.
- 체크: 아이폰 실기기도 같은 네트워크에서 접속 테스트할 수 있게(모바일이 진짜 시험장).

### 0-2. TURN 서버 (WebRTC 연결 실패 방지)
- 문제: 시청자가 대칭형 NAT/회사 방화벽 뒤면 P2P/서버 직결이 **실패** → 검은 화면(10~15%).
- 세팅: coturn 하나를 미디어 서버 옆(또는 같은 박스)에.
  ```bash
  # Vultr에 coturn (개념)
  docker run -d --network host coturn/coturn \
    -n --lt-cred-mech --realm=stream.example.com \
    --user=turnuser:turnpass --no-tls   # 실서비스는 TLS(turns) 붙일 것
  ```
- 플레이어/OME의 ICE 설정에 `turn:도메인:3478` + 계정 넣기.
- 랩 최소 대응: TURN 붙이기 귀찮으면 **LL-HLS를 기본 재생으로, WebRTC는 "저지연 옵션"**으로 두면 검은 화면 리스크 회피(대신 지연 늘어남).

### 0-3. HLS 캐시 정책 (조용한 킬러)
- 문제: 라이브 플레이리스트(`.m3u8`)를 CDN이 오래 캐싱 → 화면이 **과거에 멈춤**. 세그먼트 캐싱 안 하면 **origin 전송량 폭탄**.
- 규칙:
  - `*.m3u8` (특히 라이브) → **캐시 짧게/없음** (`Cache-Control: no-cache` 또는 1~2초)
  - `*.ts` / `*.m4s` (세그먼트, 불변) → **길게 캐시** (`public, max-age=31536000, immutable`)
  - VOD의 `.m3u8`은 불변이니 길게 캐시 OK (라이브만 짧게)
- Cloudflare: Cache Rules로 확장자별 TTL 분기. Nginx origin이면:
  ```nginx
  location ~ \.m3u8$ { add_header Cache-Control "no-cache"; }
  location ~ \.(ts|m4s)$ { add_header Cache-Control "public, max-age=31536000, immutable"; }
  ```

---

## Tier 1 — Phase 1~2에서 바로 발목 (필독)

### 1. TURN 없음 → "일부 시청자만 검은 화면"
- 증상: 내 PC·폰은 잘 나오는데 특정 시청자만 영상이 안 뜸. 콘솔에 ICE `failed`.
- 원인: WebRTC ICE 협상이 NAT/방화벽 뚫기 실패. STUN만으론 부족.
- 해결: **TURN 서버(coturn)** 필수(Phase 0-2). ICE에 turn 서버 등록.
- 검증: 회사 와이파이/LTE/다른 사람 폰 등 **여러 네트워크에서** 테스트해야 재현됨(집 와이파이만 보면 못 잡음).

### 2. 송출(publish) 인증 없음 → 방송 탈취
- 증상: 아무나 `rtmp://내서버/app/스트림키`로 밀어넣으면 내 채널 화면이 바뀜.
- 원인: 미디어 서버가 기본적으로 publish를 인증 안 함.
- 해결: **Admission/Publish Webhook**으로 스트림키 검증.
  - OME: `AdmissionWebhooks` — publish 요청 시 내 API(NestJS)로 콜백 → 스트림키 유효성 검사 → allow/deny 응답.
  - MediaMTX: `runOnPublish` 훅 또는 인증 옵션.
  - 흐름: 유저마다 랜덤 스트림키 DB 저장 → OBS에 그 키 → 서버가 webhook으로 우리 API에 확인.
- 랩 최소 대응: Phase 1은 **Vultr 방화벽으로 1935/RTMP를 내 IP만 허용**하고 혼자 테스트. 인증은 Phase 2에.

### 3. HLS 캐시 헤더 → 라이브가 과거에 멈춤 / 전송비 폭탄
- 증상: 라이브인데 화면이 30초 전에서 안 갱신 / 또는 Vultr 대역폭이 훅 뜸.
- 해결: Phase 0-3 캐시 규칙. **라이브 .m3u8은 짧게, 세그먼트는 길게.**

### 4. 로컬 dev SSL/포트 → 개발 루프가 느려터짐
- 증상: 매번 Vultr에 배포해야 테스트됨. WebRTC가 로컬 http에서 안 돎.
- 해결: Phase 0-1(mkcert https + 미디어서버는 원격 물기).
- 포트 열거(방화벽에 미리): RTMP `1935`, SRT `udp/8890`, WebRTC 시그널 `3333/3334`, WebRTC ICE `10000-10100/udp`(범위), LL-HLS `8080/8443`, TURN `3478 + relay 범위`. **UDP 포트 범위 여는 걸 자주 까먹음.**

### 5. iOS Safari → 아이폰에서만 안 나옴
- 증상: 데스크탑 다 되는데 아이폰에서 검은 화면/재생 안 됨.
- 원인: iOS는 (a) 자동재생을 **muted+playsinline** 아니면 차단, (b) native HLS를 선호(hls.js는 iOS에서 native로 위임), (c) WebRTC 지원이 까다로움, (d) 저전력모드 이슈.
- 해결:
  - `<video muted playsinline autoplay>` + "음소거 해제" 버튼 UX.
  - iOS는 **LL-HLS(native) 경로 우선**, WebRTC는 데스크탑 위주.
  - 처음부터 아이폰 실기기로 테스트(시뮬레이터 말고).

---

## Tier 2 — Phase 3+ 가면 터짐 (지금은 인지만)

### 6. 대용량 VOD 업로드 → 단일 POST 실패
- 2GB를 한 방에 올리면 타임아웃/메모리. **resumable 업로드(tus 프로토콜, 또는 S3 멀티파트 presigned)** 필요.
- 랩 대응: 처음엔 작은 파일만. 커지면 tus 서버(tusd) 또는 Object Storage 멀티파트.

### 7. 라이브 ABR 트랜스코딩 → CPU 폭식
- 다중화질(1080/720/480) 실시간 인코딩 켜면 CPU 폭발 → 방송 끊김.
- 랩 대응: **원본 1화질 패스스루로 시작.** ABR은 나중, 필요하면 GPU 인스턴스나 화질 수 축소.

### 8. 녹화→VOD 핸드오프 신뢰성
- 방송 녹화 mp4가 깨지거나 부분 저장되면 트랜스코딩 잡이 실패.
- 대응: 잡에 검증 단계(ffprobe로 길이/무결성 확인) + 실패 재시도(BullMQ retry).

### 9. 단일 노드 한계 → 시청자 늘면 못 버팀
- 아키텍처가 미디어 서버 1대. 동시시청 수백↑ 되면 **origin-edge 릴레이**(OME 클러스터) 필요.
- 랩(시청자 몇~수십)은 문제없음. 부하테스트로 한계 감 잡기.

### 10. 채팅 스케일/모더레이션
- WebSocket을 여러 노드로 늘리면 **Redis pub/sub**로 메시지 팬아웃.
- 스팸/도배는 rate limit(Redis) + 간단 금칙어. 공개 서비스 아니면 후순위.

---

## Tier 3 — 랩에선 무시, 상용 갈 때만 (아는척 목록)

- **DRM / 스트림 도난 방지**: 재생 토큰 서명 URL(짧은 만료), Referer 체크. 상용 콘텐츠 아니면 스킵.
- **관측성/모니터링**: 스트림 헬스, 실제 동시시청자 메트릭(Prometheus/Grafana). 있으면 디버깅 편하지만 학습 필수 아님.
- **미디어 서버 하드닝**: 공개 UDP 포트 스캔·DDoS 대비(fail2ban, rate limit, Vultr 방화벽 최소개방). 공개 노출 시 신경.
- **법적/콘텐츠**: 학습용 자기 영상만. 남의 방송 재송출·불법 콘텐츠는 완전 별개 문제.

---

## 구현 전 체크리스트 (Phase 0 완료 기준)

- [ ] mkcert로 로컬 https dev 됨 (WebRTC 로컬 재생 확인)
- [ ] Vultr 방화벽에 필요한 포트(특히 **UDP 범위**) 열림
- [ ] coturn(TURN) 떠 있고 ICE에 등록됨 — 또는 LL-HLS 폴백을 기본으로 결정
- [ ] CDN/Nginx에 `.m3u8`(짧게) vs `.ts`(길게) 캐시 규칙 적용
- [ ] 아이폰 실기기 테스트 경로 확보(같은 네트워크 https 접속)
- [ ] publish 인증 계획: Phase 1은 IP 화이트리스트, Phase 2는 webhook 스트림키

---

## 한 줄 요약

**진짜 방해되는 건 Tier 1 다섯 개** — 특히 **TURN(안 보이는 시청자)**, **로컬 dev SSL 루프**, **HLS 캐시 헤더**. 이 셋은 "아키텍처는 맞는데 실제로 안 돌아가서 며칠 헤매는" 종류라, Phase 0에서 미리 막고 시작하는 게 핵심이다. Tier 2~3은 진행하다 만나도 되는 것들.
