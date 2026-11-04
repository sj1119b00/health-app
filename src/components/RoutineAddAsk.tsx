import { useState } from 'react'
import type { Muscle, RoutineExercise } from '../types'
import { t, tn } from '../i18n'
import { muscleLabel } from '../i18n/labels'
import { exName } from '../data/exerciseNamesEn'
import { fmtWeight } from '../lib/weight'
import '../home/home-widgets.css'

export interface RoutineAddItem { exercise: RoutineExercise; name: string; muscle: Muscle; bodyweight: boolean }

/**
 * 운동 종료 · "오늘 넣은 새 운동, 루틴에도 넣을까요?"(목업 04 마지막 장면, 스펙 §5.2).
 * 루틴에 없던 운동을 오늘 했을 때만, 종료 시 한 번(그릿 연출이 끝난 뒤). 안 넣어도 오늘 기록은 남는다.
 */
export default function RoutineAddAsk({ routineName, items, onAdd, onSkip }: {
  routineName: string
  items: RoutineAddItem[]
  onAdd: (picked: RoutineExercise[]) => Promise<void> | void
  onSkip: () => void
}) {
  const [picked, setPicked] = useState<Set<number>>(() => new Set(items.map((i) => i.exercise.exerciseId)))
  const [busy, setBusy] = useState(false)
  const toggle = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const n = picked.size
  return (
    <div className="sheet-backdrop" style={{ zIndex: 1000 }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t('addAsk.title')}>
        <div className="sheet-handle" />
        <div className="title-lg" style={{ marginBottom: 4 }}>{t('addAsk.title')}</div>
        <p className="muted" style={{ margin: '0 0 14px', fontSize: '.81rem', lineHeight: 1.55 }}>{t('addAsk.sub', { name: routineName })}</p>
        <div style={{ display: 'grid', gap: 10, marginBottom: 16 }}>
          {items.map(({ exercise: e, name, muscle, bodyweight }) => {
            const on = picked.has(e.exerciseId)
            return (
              <div key={e.exerciseId} className={`ss-row${on ? ' sel blue' : ''}`}>
                <div className="ss-top">
                  <button type="button" role="checkbox" aria-checked={on} aria-label={exName(name)} className="ss-ckbtn" onClick={() => toggle(e.exerciseId)}>
                    <span className={`ss-ck${on ? ' on blue' : ''}`} aria-hidden="true">{on ? '✓' : ''}</span>
                  </button>
                  <span className="ss-name">{exName(name)}</span>
                  <span className="ss-pill new">{t('ss.pill.new')}</span>
                </div>
                <div className="ss-nums">
                  <span className="ss-chip">{muscleLabel(muscle)}</span>
                  <span className="ss-chip">{tn('addAsk.setsReps', e.targetSets, { reps: e.targetReps })}{bodyweight || e.targetWeight <= 0 ? '' : ` · ${fmtWeight(e.targetWeight)}`}</span>
                </div>
              </div>
            )
          })}
        </div>
        <button className="primary block" disabled={n === 0 || busy}
          onClick={async () => { setBusy(true); try { await onAdd(items.filter((i) => picked.has(i.exercise.exerciseId)).map((i) => i.exercise)) } finally { setBusy(false) } }}>
          {t('addAsk.add', { n })}
        </button>
        <button className="ghost block" style={{ marginTop: 2, color: 'var(--muted)', fontWeight: 700 }} disabled={busy} onClick={onSkip}>{t('addAsk.skip')}</button>
      </div>
    </div>
  )
}
