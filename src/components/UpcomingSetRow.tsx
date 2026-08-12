import { t, tn } from '../i18n'
import { fmtWeight } from '../lib/weight'

interface Props {
  index: number
  weighted: boolean
  /** 이 세트의 계획값(체크 전 draft). drops가 있으면 드롭세트로 계획됨. */
  draft: { weight: number; reps: number; drops?: { weight: number; reps: number }[] }
}

/** 아직 안 한(예정) 세트의 미리보기 한 줄. 계획한 무게·횟수를 흐리게 보여줘 전체 세트를 한눈에. */
export default function UpcomingSetRow({ index, weighted, draft }: Props) {
  const isDrop = !!draft.drops && draft.drops.length > 0
  const label = isDrop
    ? draft.drops!.map((d) => `${fmtWeight(d.weight)}×${d.reps}`).join(' → ')
    : weighted
      ? `${fmtWeight(draft.weight)} × ${tn('unit.repsN', draft.reps)}`
      : tn('unit.repsN', draft.reps)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
      <span aria-hidden style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--surface-50)', color: 'var(--slate-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, flex: '0 0 auto', fontFamily: 'var(--font-num)' }}>{index + 1}</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-400)' }}>{label}{isDrop && t('set.dropSuffix')}</span>
    </div>
  )
}
