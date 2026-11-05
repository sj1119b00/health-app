import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { isTourSeen, markTourSeen } from '../lib/tour'
import { t } from '../i18n'

export interface CoachStep {
  /** 강조할 요소의 data-tour 속성값. 없으면 화면 중앙 환영 카드. */
  target?: string
  title: string
  body: string
}

interface Rect { top: number; left: number; width: number; height: number }

const PAD = 6 // 스포트라이트가 대상보다 살짝 크게 보이도록

interface Props {
  tourId: string
  steps: CoachStep[]
  /** true면 본 기록과 무관하게 항상 표시하고, 닫아도 기록을 남기지 않는다(체험 모드용). */
  always?: boolean
  /** 안내가 닫힐 때(완료/안내 닫기) 호출 */
  onFinish?: () => void
}

/**
 * 처음 한 번만 나오는 화면 사용 안내(코치마크).
 * 대상 요소를 스포트라이트로 강조하고 말풍선으로 설명한다.
 * 완료/건너뛰기 후에는 localStorage에 기록되어 다시 나오지 않는다.
 * 대상 요소가 화면에 없는 단계는 자동으로 건너뛴다.
 */
export default function CoachMarks({ tourId, steps, always = false, onFinish }: Props) {
  const [visible, setVisible] = useState(() => always || !isTourSeen(tourId))
  const [idx, setIdx] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const nextBtnRef = useRef<HTMLButtonElement>(null)

  // 키보드/스크린리더 사용자도 안내를 조작할 수 있게 단계마다 다음 버튼에 포커스
  useEffect(() => {
    if (visible) nextBtnRef.current?.focus()
  }, [visible, idx])

  const finish = useCallback(() => {
    if (!always) markTourSeen(tourId)
    setVisible(false)
    onFinish?.()
  }, [tourId, always, onFinish])

  // 현재 단계의 대상 요소를 찾아 위치를 잰다. 리사이즈/스크롤에도 따라간다.
  // 대상이 없으면(화면에 해당 요소가 안 보이면) 그 단계는 건너뛴다.
  useEffect(() => {
    if (!visible) return
    const s = steps[idx]
    if (!s?.target) return // 중앙 카드 단계는 측정 불필요
    const target = s.target
    const measure = () => {
      const el = document.querySelector(`[data-tour="${target}"]`)
      if (el) {
        const r = el.getBoundingClientRect()
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height })
      }
    }
    const raf = requestAnimationFrame(() => {
      const el = document.querySelector(`[data-tour="${target}"]`)
      if (!el) {
        if (idx >= steps.length - 1) finish()
        else setIdx(idx + 1)
        return
      }
      el.scrollIntoView?.({ block: 'center' })
      measure()
    })
    // 화면 전환 애니메이션(slide/fade)이 끝나면 변형이 풀리므로 대상 위치를 다시 잰다.
    // 전환 중에 잰 값이 어긋난 채 고정되는 것을 막는다.
    const onAnimEnd = (e: AnimationEvent) => {
      if (['mInR', 'mInL', 'mPushIn', 'mUnderBack'].includes(e.animationName)) measure()
    }
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    window.addEventListener('animationend', onAnimEnd)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('animationend', onAnimEnd)
    }
  }, [visible, idx, steps, finish])

  const step = visible ? steps[idx] : undefined
  if (!step) return null

  const next = () => { if (idx >= steps.length - 1) finish(); else setIdx(idx + 1) }
  const isLast = idx === steps.length - 1

  const vw = window.innerWidth
  const vh = window.innerHeight
  const spot = step.target && rect
    ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : null
  // 말풍선: 대상 아래 공간이 충분하면 아래, 위 공간이 충분하면 위,
  // 둘 다 부족하면(달력처럼 큰 대상) 화면 하단에 고정 (높이를 몰라도 되게 top/bottom으로 고정)
  const below = spot ? spot.top + spot.height + 190 < vh : true
  const above = spot ? !below && spot.top > 210 : false
  const tipW = Math.min(320, vw - 32)
  const cx = spot ? spot.left + spot.width / 2 : vw / 2
  const tipLeft = Math.min(Math.max(cx - tipW / 2, 16), vw - 16 - tipW)
  const arrowLeft = Math.min(Math.max(cx - tipLeft - 9, 14), tipW - 32)
  const tipStyle: CSSProperties | undefined = spot
    ? below
      ? { top: spot.top + spot.height + 14, left: tipLeft, width: tipW }
      : above
        ? { bottom: vh - spot.top + 14, left: tipLeft, width: tipW }
        : { bottom: 16, left: tipLeft, width: tipW }
    : undefined
  const tipClass = spot ? (below ? 'below' : above ? 'above' : 'pinned') : 'center'

  // document.body로 포털 → 화면 전환 중 변형된 조상의 영향 없이 항상 뷰포트 기준으로 고정된다.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('coach.aria')}>
      <div className={`coach-dim${spot ? '' : ' shade'}`} onClick={next} />
      {spot && <div className="coach-spot" style={spot} />}
      <div className={`coach-tip ${tipClass}`} style={tipStyle}>
        {spot && (below || above) && <span className="coach-arrow" style={{ left: arrowLeft }} />}
        <div className="coach-title">{step.title}</div>
        <div className="coach-body">{step.body}</div>
        <div className="coach-foot">
          <span className="coach-count">{idx + 1}/{steps.length}</span>
          <button className="ghost" onClick={finish}>{t('common.dismissGuide')}</button>
          <button className="primary" ref={nextBtnRef} onClick={next}>{isLast ? t('coach.done') : t('coach.next')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
