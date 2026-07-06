import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { gritTier, GRIT_DURATION_FROM } from '../logic/grit'
import { dateKey } from '../logic/calendar'

interface Props {
  /** 완료 전 그릿(화면 정중앙에 먼저 보여줄 기존 점수) */
  from: number
  /** 완료 후 그릿(카운트업 도착값) */
  to: number
  /** 이번 운동 시간(초). 시간제 적립이 켜진 날 여운 문구에 근거로 보여준다. */
  durationSec?: number
  /** 연출이 끝나거나 탭/키로 건너뛰면 호출(완료 화면으로 진행) */
  onDone: () => void
}

// 연출 타임라인(ms): 칩이 날아든 뒤 카운트업 → 여운 → 자동 진행
const MERGE_AT = 850      // "+N" 칩이 숫자로 빨려 들어가는 시점 = 카운트업 시작
const COUNT_MS = 900      // 카운트업 길이
const AUTO_DONE = 3400    // 자동으로 완료 화면 진행

/** 운동 종료 직후 전체 화면 그릿 상승 연출: 기존 점수 정중앙 → "+N" 날아듦 → 숫자 카운트업. 탭하면 건너뜀. */
export default function GritCelebration({ from, to, durationSec, onDone }: Props) {
  const gain = to - from
  const tier = gritTier(to)
  const tierUp = gritTier(from).name !== tier.name

  const [shown, setShown] = useState(from)
  const [merged, setMerged] = useState(false)
  const [settled, setSettled] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef(false)
  const fire = () => { if (!doneRef.current) { doneRef.current = true; onDone() } }

  // reduced-motion 존중: 연출 없이 바로 완료 화면으로. (부모도 같은 조건으로 마운트를 건너뛰지만,
  // 다른 곳에서 재사용될 때를 대비해 여기서도 지킨다. jsdom엔 matchMedia가 없을 수 있어 가드)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  // paint 전에 넘어가야 빈 프레임이 안 보인다 → layout effect.
  useLayoutEffect(() => { if (reduced) fire() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (reduced) return
    rootRef.current?.focus() // 키보드/스크린리더 사용자도 건너뛸 수 있게 오버레이로 포커스 이동
    let raf = 0
    const tick = (t0: number) => (now: number) => {
      const k = Math.min(1, (now - t0) / COUNT_MS)
      setShown(Math.round(from + gain * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(tick(t0))
      else setSettled(true)
    }
    const t1 = setTimeout(() => {
      setMerged(true)
      raf = requestAnimationFrame((now) => tick(now)(now))
    }, MERGE_AT)
    const t2 = setTimeout(fire, AUTO_DONE)
    return () => { clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(raf) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 불티(단련로 연출과 같은 관용구): 숫자 뒤에서 위로 떠오르는 잉걸불
  const cvRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (reduced) return
    const cv = cvRef.current; if (!cv) return
    const ctx = cv.getContext('2d'); if (!ctx) return
    cv.width = cv.clientWidth; cv.height = cv.clientHeight
    let raf = 0
    const embers: { x: number; y: number; vy: number; vx: number; life: number; size: number }[] = []
    const draw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height)
      if (Math.random() < 0.6) embers.push({ x: cv.width / 2 + (Math.random() - 0.5) * 180, y: cv.height / 2 + 60, vy: -(0.5 + Math.random() * 1.1), vx: (Math.random() - 0.5) * 0.4, life: 1, size: 1 + Math.random() * 2.4 })
      for (const e of embers) { e.x += e.vx; e.y += e.vy; e.vy -= 0.005; e.life -= 0.011; ctx.globalAlpha = Math.max(0, e.life) * 0.85; ctx.fillStyle = `rgb(255,${(120 + 80 * Math.random()) | 0},40)`; ctx.beginPath(); ctx.arc(e.x, e.y, e.size, 0, 7); ctx.fill() }
      for (let i = embers.length - 1; i >= 0; i--) if (embers[i].life <= 0 || embers[i].y < -10) embers.splice(i, 1)
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (reduced) return null

  // 여운 문구: 칭호가 올랐으면 그걸 최우선으로. 아니면 시간제가 켜진 날엔
  // "몇 분 운동해서 올랐는지"를 보여줘 새 규칙을 그 순간에 자연스럽게 알린다.
  const durationRuleActive = dateKey(new Date()) >= GRIT_DURATION_FROM
  const afterLine = tierUp
    ? `칭호 상승! ${tier.name} 🎉`
    : durationRuleActive && durationSec != null
      ? `${Math.max(1, Math.round(durationSec / 60))}분 운동 · 운동 시간에 따라 올라요`
      : `오늘도 단단해졌어요 · ${tier.name}`

  return createPortal(
    // document.body로 포털 → 화면 전환 transform의 영향 없이 항상 뷰포트 전체를 덮는다(코치마크와 동일 이유).
    <div
      ref={rootRef}
      className="grit-celebrate"
      role="dialog"
      aria-modal="true"
      aria-label={`그릿 ${from.toLocaleString()}에서 ${to.toLocaleString()}으로 상승`}
      tabIndex={-1}
      onClick={fire}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') fire() }}
    >
      <canvas ref={cvRef} className="grit-celebrate-embers" aria-hidden />
      <div className="grit-celebrate-body">
        <div className="grit-celebrate-label">GRIT</div>
        <div className={'grit-celebrate-num num-font' + (merged ? ' hot' : '')}>{shown.toLocaleString()}</div>
        <div className={'grit-celebrate-chip num-font' + (merged ? ' merged' : '')} aria-hidden={merged}>+{gain} GRIT</div>
        <div className={'grit-celebrate-after' + (settled ? ' show' : '')}>{afterLine}</div>
      </div>
      <div className={'grit-celebrate-hint' + (settled ? ' show' : '')}>탭해서 계속</div>
    </div>,
    document.body,
  )
}
