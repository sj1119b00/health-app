let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  return ctx
}

// iOS 사파리는 백그라운드 후 비표준 'interrupted' 상태가 되기도 한다 → running이 아니면 모두 resume
function ensureRunning(c: AudioContext): void {
  if (c.state !== 'running') void c.resume()
}

// 사용자 제스처(운동 시작 탭)에서 호출해 오디오를 언락한다.
export function unlockAudio(): void {
  const c = getCtx()
  if (c) ensureRunning(c)
}

export function playBeep(): void {
  const c = getCtx()
  if (!c) return
  ensureRunning(c)
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.frequency.value = 880
  gain.gain.value = 0.2
  osc.connect(gain).connect(c.destination)
  osc.start()
  osc.stop(c.currentTime + 0.25)
}

export function vibrate(ms = 400): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms)
}
