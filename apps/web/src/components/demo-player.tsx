// 데모 모드 플레이어 자리 — 미디어 서버 미연결 환경에서 UI 미리보기용
export function DemoPlayer() {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-br from-neutral-900 via-neutral-800 to-black">
      <span className="absolute left-3 top-3 rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
        LIVE
      </span>
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center">
        <p className="text-sm font-medium text-white">
          배포 데모 모드 — UI 미리보기
        </p>
        <p className="max-w-xs text-xs text-neutral-400">
          라이브 미디어 서버(MediaMTX)는 로컬 랩에서 구동 중이라 배포 환경에선
          영상이 나오지 않아요
        </p>
      </div>
    </div>
  );
}
