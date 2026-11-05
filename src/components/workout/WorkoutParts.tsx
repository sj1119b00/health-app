import { useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import NumberField from '../NumberField'
import { t } from '../../i18n'
import { kgToDisplay, displayToKg, unitLabel } from '../../lib/weight'
import { burstPoints } from './useWorkoutMotion'
import '../../styles/rd-workout.css'

// 운동 중 화면(캔버스 WorkoutScreen.dc.html)의 조각들. 실제 운동(Workout)과 그 체험 모드(1분 체험)가 같이 쓴다.

type Vars = CSSProperties & Record<`--${string}`, string | number>
const asmVars = (d: number, ax: string, ay: string, ar = '0deg'): Vars => ({ '--d': `${d}ms`, '--ax': ax, '--ay': ay, '--ar': ar })

const RING_C = 194.8 // 2π·31

/** 상단: 뒤로 · 루틴 이름(+운동 수·자동 저장) · (⋯) · 끝내기 / 운동 시간 · 볼륨 · 남은 세트 · 진행 고리 */
export function WorkoutTop({ title, sub, backLabel, onBack, menu, onFinish, finishTour, clock, volume, volumeUnit, left, done, total, asm }: {
  title: string; sub: string; backLabel: string; onBack: () => void
  menu?: ReactNode; onFinish: () => void; finishTour?: string
  clock: string; volume: string; volumeUnit: string; left: number; done: number; total: number; asm: boolean
}) {
  const off = (RING_C * (1 - (total > 0 ? done / total : 0))).toFixed(1)
  return (
    <div className={`rdw-top${asm ? ' rdw-asm-down' : ''}`}>
      <div className="rdw-top-row">
        <button type="button" className="rdw-icon m-press" aria-label={backLabel} onClick={onBack}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <div className="rdw-titles">
          <b className="ell rdw-title">{title}</b>
          <span className="ell rdw-sub">{sub}</span>
        </div>
        {menu ?? <span />}
        <button type="button" className="rdw-finish m-press nw" data-tour={finishTour} onClick={onFinish}>{t('rdw.finish')}</button>
      </div>
      <div className="rdw-stats">
        <div className="rdw-stat">
          <span className="rdw-stat-l nw">{t('rdw.clock')}</span>
          <span className="rdw-clock num nw">{clock}</span>
        </div>
        <div className="rdw-meta">
          <span className="nw">{t('rdw.volume')} <b className="num">{volume}</b>{volumeUnit}</span>
          <span className="nw">{t('rdw.left')} <b className="num">{left}</b></span>
        </div>
        <div className="rdw-ring" role="progressbar" aria-label={t('workout.progressAria')}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={total > 0 ? Math.round((done / total) * 100) : 0}>
          <svg width="48" height="48" viewBox="0 0 74 74" aria-hidden>
            <circle cx="37" cy="37" r="31" fill="none" stroke="#eef2f7" strokeWidth="8" />
            <circle className={`rdw-ringp${asm ? ' rdw-ring-in' : ''}`} cx="37" cy="37" r="31" fill="none" stroke="#2563eb" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={RING_C} strokeDashoffset={off} transform="rotate(-90 37 37)" />
          </svg>
          <span className="rdw-ring-n num nw">{done}/{total}</span>
        </div>
      </div>
    </div>
  )
}

export interface TabItem { key: number; name: string; done: number; total: number; segs: ('done' | 'act' | '')[]; on: boolean; fin: boolean }

/** 운동 탭 카드: 지금 운동이 맨 앞, 그다음 남은 운동, 끝낸 운동은 뒤. 끝의 점선 ＋는 운동 추가. */
export function ExerciseTabs({ rowRef, items, onPick, onAdd, addDisabled, asm }: {
  rowRef?: Ref<HTMLDivElement>; items: TabItem[]; onPick: (key: number) => void
  onAdd?: () => void; addDisabled?: boolean; asm: boolean
}) {
  return (
    <div ref={rowRef} className="rdw-tabs" data-tour="ex-tabs">
      {items.map((it, k) => (
        <button key={it.key} type="button" data-k={it.key} aria-pressed={it.on} onClick={() => onPick(it.key)}
          className={`rdw-tab m-press${it.on ? ' on' : ''}${it.fin ? ' fin' : ''}${asm ? ' rdw-asm' : ''}`}
          style={asm ? asmVars(240 + Math.min(k, 5) * 110, '170px', '-12px', '7deg') : undefined}>
          <span className="rdw-tab-top">
            <b className="ell rdw-tab-name">{it.name}</b>
            <span className="rdw-tab-cnt num nw">{it.fin ? t('rdw.tabDone') : `${it.done}/${it.total}`}</span>
          </span>
          <span className="rdw-segs" aria-hidden>
            {it.segs.map((s, i) => <span key={i} className={`rdw-seg${s ? ` ${s}` : ''}`} />)}
          </span>
        </button>
      ))}
      {onAdd && (
        <button type="button" className={`rdw-tab-add m-press${asm ? ' rdw-asm' : ''}`} aria-label={t('workout.addExercise')}
          disabled={addDisabled} onClick={onAdd} style={asm ? asmVars(700, '170px', '0px') : undefined}>+</button>
      )}
    </div>
  )
}

/** 운동 이름(22/900) + 칩(지난번·최고·교체). 운동을 바꾸면 방향에 맞게 옆에서 밀려 들어온다. */
export function ExerciseHead({ name, menu, chips, anim, asm }: { name: string; menu?: ReactNode; chips: ReactNode; anim: '' | 'r' | 'l'; asm: boolean }) {
  const cls = asm ? ' rdw-asm' : anim === 'r' ? ' rdw-in-r' : anim === 'l' ? ' rdw-in-l' : ''
  return (
    <div className={`rdw-exhead${cls}`} style={asm ? asmVars(620, '0px', '-28px') : undefined}>
      <div className="rdw-exhead-row">
        <h2 className="ell rdw-exname">{name}</h2>
        {menu ?? <span />}
      </div>
      <div className="rdw-chips">{chips}</div>
    </div>
  )
}

/**
 * 무게·횟수 한 줄: 이름 · − · 큰 숫자(직접 입력 가능) · +.
 * −/+로 바뀌면 숫자가 위·아래로 굴러 바뀐다(올리면 위에서, 내리면 아래에서).
 */
export function ValueRow({ label, value, onChange, step, decimal, unit, ariaLabel, amount, light, tour }: {
  label: string; value: number; onChange: (n: number) => void; step: number; decimal?: boolean
  unit: string; ariaLabel: string; amount: string; light?: boolean
  /** 코치마크 대상(data-tour) */
  tour?: string
}) {
  const [roll, setRoll] = useState({ n: 0, dir: 'u' as 'u' | 'd' })
  const round = (n: number) => Math.round(n * 100) / 100
  const bump = (d: number) => {
    onChange(round(Math.max(0, value + d)))
    setRoll((r) => ({ n: r.n + 1, dir: d > 0 ? 'u' : 'd' }))
  }
  const len = Math.max(1, String(value === 0 ? '0' : value).length)
  return (
    <div className={`rdw-vrow${light ? ' light' : ''}`} data-tour={tour}>
      <span className="rdw-vrow-l nw">{label}</span>
      <button type="button" className="rdw-vbtn m-press" aria-label={t('rdw.aria.dec', { label: ariaLabel, amount })} onClick={() => bump(-step)}>−</button>
      <span className={`rdw-vval num nw${len >= 5 ? ' long' : ''}`} style={{ '--ch': len } as Vars}>
        <span key={roll.n} className={roll.n === 0 ? 'rdw-roll0' : roll.dir === 'u' ? 'rdw-roll' : 'rdw-rolld'}>
          <NumberField decimal={decimal} value={value} onChange={(n) => onChange(round(n))} ariaLabel={ariaLabel} />
        </span>
        <span className="unit">{unit}</span>
      </span>
      <button type="button" className="rdw-vbtn m-press" aria-label={t('rdw.aria.inc', { label: ariaLabel, amount })} onClick={() => bump(step)}>+</button>
    </div>
  )
}

/** 글자 폭에 맞춰 늘어나는 작은 숫자 입력(드롭 단계·끝낸 세트 제자리 수정) */
export function InlineNum({ value, onChange, decimal, ariaLabel }: { value: number; onChange: (n: number) => void; decimal?: boolean; ariaLabel: string }) {
  return (
    <span style={{ '--ch': Math.max(1, String(value === 0 ? '0' : value).length) } as Vars}>
      <NumberField decimal={decimal} value={value} onChange={onChange} ariaLabel={ariaLabel} />
    </span>
  )
}

/** 드롭세트 단계 편집(파란 카드 안): 시작/드롭N · 무게 × 횟수 · ✕(2단계 넘을 때) + 단계 추가. 값은 kg로 주고받는다. */
export function DropEditor({ drops, addLabel, onChange, onAdd, onRemove }: {
  drops: { weight: number; reps: number }[]; addLabel: string
  onChange: (di: number, weightKg: number, reps: number) => void; onAdd: () => void; onRemove: (di: number) => void
}) {
  return (
    <div className="rdw-drops">
      {drops.map((dr, di) => (
        <div key={di} className="rdw-drop">
          <span className="rdw-drop-l nw">{di === 0 ? t('set.dropStart') : t('set.dropN', { n: di })}</span>
          <span className="rdw-drop-v num nw">
            <InlineNum decimal value={kgToDisplay(dr.weight)} onChange={(n) => onChange(di, displayToKg(n), dr.reps)} ariaLabel={t('set.aria.dropWeight', { n: di + 1 })} />
            <span className="unit">{unitLabel()}</span>
            <span className="rdw-drop-x" aria-hidden>×</span>
            <InlineNum value={dr.reps} onChange={(n) => onChange(di, dr.weight, n)} ariaLabel={t('set.aria.dropReps', { n: di + 1 })} />
            <span className="unit">{t('unit.reps')}</span>
          </span>
          {drops.length > 1
            ? <button type="button" className="rdw-drop-del m-press" aria-label={t('set.aria.dropDelete', { n: di + 1 })} onClick={() => onRemove(di)}>✕</button>
            : <span />}
        </div>
      ))}
      <button type="button" className="rdw-drop-add m-press nw" onClick={onAdd}>{addLabel}</button>
    </div>
  )
}

/** 무게 칸이 맨몸일 때: 이름 · "맨몸" */
export function StaticValueRow({ label, text }: { label: string; text: string }) {
  return (
    <div className="rdw-vrow">
      <span className="rdw-vrow-l nw">{label}</span>
      <span className="rdw-vbody nw">{text}</span>
    </div>
  )
}

/** 이번 세트(파란 큰 카드): 머리줄(이번 세트·태그·목표·⋯) + 입력 줄들 + 최고 예고 칩 + 흰 완료 버튼(빛 지나감) */
export function ActiveSetCard({ tag, target, menu, children, willPr, onComplete, footer }: {
  tag?: string; target?: string; menu?: ReactNode; children: ReactNode; willPr?: boolean
  onComplete: (at: { x: number; y: number }) => void; footer?: ReactNode
}) {
  return (
    <div className="rdw-act">
      <div className="rdw-act-head">
        <span className="rdw-act-title"><b className="nw">{t('set.thisSet')}</b>{tag && <span className="rdw-act-tag nw">{tag}</span>}</span>
        {target ? <span className="rdw-act-target num ell">{target}</span> : <span />}
        {menu ?? <span />}
      </div>
      {children}
      {willPr && <span className="rdw-willpr rdw-up nw">{t('rdw.willPr')}</span>}
      <button type="button" data-tour="set-check" aria-label={t('set.aria.completeThis')} className="rdw-complete rdw-shine m-press nw"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onComplete({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) }}>
        {t('rdw.complete')}
      </button>
      {footer}
    </div>
  )
}

/** 남은 세트(흰 줄): ○ · 무게×횟수 · 탭해서 시작 · (⋯). onSelect가 없으면 보기만. */
export function PendingSetRow({ text, drop, onSelect, menu }: { text: string; drop?: boolean; onSelect?: () => void; menu?: ReactNode }) {
  if (!onSelect) {
    return (
      <div className="rdw-pen static">
        <span className="rdw-pen-dot" aria-hidden />
        <span className="rdw-pen-v num ell">{text}</span>
      </div>
    )
  }
  return (
    <div className="rdw-pen m-press" role="button" tabIndex={0} onClick={onSelect}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() } }}>
      <span className="rdw-pen-dot" aria-hidden />
      <span className="rdw-pen-v num ell">{text}</span>
      <span className="rdw-pen-hint ell">{drop ? <span className="rdw-badge nw">{t('set.dropBadge')}</span> : t('rdw.tapToStart')}</span>
      {menu ?? <span />}
    </div>
  )
}

/**
 * 끝낸 세트(초록 줄): 체크가 그려지고 초록 고리가 퍼진다(fresh) · 값 · 최고 태그 · 되돌리기 · (⋯).
 * fresh면 "+볼륨"이 위로 떠오르며 사라진다. skipped면 회색 "건너뜀" 줄.
 */
export function DoneSetRow({ value, drop, pr, fresh, floatText, onUndo, menu, skipped }: {
  value: ReactNode; drop?: boolean; pr?: boolean; fresh?: boolean; floatText?: string
  onUndo?: () => void; menu?: ReactNode; skipped?: boolean
}) {
  return (
    <div className={`rdw-done${skipped ? ' skip' : ''}`}>
      <span className="rdw-check" aria-hidden>
        {fresh && <span className="rdw-ring-burst" />}
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path className={fresh ? 'rdw-check-path' : undefined} d={skipped ? 'M7 12h10' : 'M5 12.5l4.5 4.5L19 7.5'} />
        </svg>
      </span>
      <span className="rdw-done-v">
        <span className="rdw-done-t num nw ell">{value}</span>
        {drop && <span className="rdw-badge nw">{t('set.dropBadge')}</span>}
        {pr && <span className="rdw-prtag rdw-pop nw">{t('rdw.prTag')}</span>}
      </span>
      {(onUndo || menu) ? (
        <span className="rdw-done-acts">
          {onUndo && (
            <button type="button" className="rdw-undo m-press" aria-label={t('set.undo')} onClick={onUndo}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#15803d" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
            </button>
          )}
          {menu}
        </span>
      ) : <span />}
      {fresh && floatText && <span className="rdw-float num nw" aria-hidden>{floatText}</span>}
    </div>
  )
}

/** 개인 최고기록 배너(주황): 별이 튀어나오고 조각이 퍼진다. */
export function PrBanner({ detail }: { detail: string }) {
  return (
    <div className="rdw-pr rdw-fly" role="status">
      <span className="rdw-pr-star rdw-pop" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z" /></svg>
      </span>
      <span className="rdw-col"><b className="ell rdw-pr-t">{t('rdw.prTitle')}</b><span className="ell num rdw-pr-d">{detail}</span></span>
      {burstPoints(10, 70).map((p, i) => <span key={i} className="rdw-burst-p" aria-hidden style={{ '--x': p.x, '--y': p.y, '--d': p.d, background: p.c } as Vars} />)}
    </div>
  )
}

/** 운동 하나를 다 끝냈을 때(초록): "X 끝!" · 다음은 Y · [다음 운동 ›] */
export function ExerciseDoneBanner({ name, nextName, onNext }: { name: string; nextName: string; onNext: () => void }) {
  return (
    <div className="rdw-exdone rdw-fly" role="status">
      <span className="rdw-col"><b className="ell rdw-exdone-t">{t('rdw.exDone', { name })}</b><span className="ell rdw-exdone-s">{t('rdw.nextIs', { name: nextName })}</span></span>
      <button type="button" className="rdw-next m-press nw" onClick={onNext}>{t('rdw.nextEx')}</button>
    </div>
  )
}

/** 세트 목록 한 칸(이동 모션 단위). k=운동:세트, kind=sel/idle/done/edit. 조립 중이면 좌우에서 날아와 맞춰진다. */
export function SetSlot({ k, kind, asmIdx, children }: { k: string; kind: string; asmIdx: number | null; children: ReactNode }) {
  const asm = asmIdx != null
  const i = Math.min(asmIdx ?? 0, 4)
  return (
    <div className={`rdw-slot${asm ? ' rdw-asm' : ''}`} data-k={k} data-kind={kind}
      style={asm ? asmVars(760 + i * 130, `${i % 2 ? -150 : 150}px`, '46px', `${i % 2 ? -5 : 5}deg`) : undefined}>
      {children}
    </div>
  )
}

/** 세트 추가(점선) */
export function AddSetButton({ onClick, asmCount }: { onClick: () => void; asmCount: number | null }) {
  return (
    <button type="button" className={`rdw-addset m-press nw${asmCount != null ? ' rdw-asm' : ''}`} onClick={onClick}
      style={asmCount != null ? asmVars(820 + Math.min(asmCount, 5) * 130, '0px', '40px') : undefined}>{t('rdw.addSet')}</button>
  )
}
