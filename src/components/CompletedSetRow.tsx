import type { SetRecord } from '../types'
import NumberField from './NumberField'

interface Props {
  index: number
  set: SetRecord
  weighted: boolean
  /** 무게·횟수를 그 자리에서 수정(되돌리기 대신). 드롭·건너뜀 세트는 수정 불가(표시만). */
  onEdit: (weight: number, reps: number) => void
}

/** 완료된 세트 한 줄. 일반 세트는 인라인 수정, 드롭세트는 체인 표시, 건너뜀은 라벨만. */
export default function CompletedSetRow({ index, set, weighted, onEdit }: Props) {
  if (set.status === 'skipped') {
    return (
      <div className="setrow-done skip">
        <span className="setdot skip">{index + 1}</span>
        <span className="setrow-label skip">건너뜀</span>
      </div>
    )
  }
  if (set.drops && set.drops.length > 0) {
    return (
      <div className="setrow-done">
        <span className="setdot done">✓</span>
        <span className="setrow-label" style={{ minWidth: 0 }}>
          <span className="badge" style={{ marginRight: 6, background: 'var(--accent-tint)', color: 'var(--accent)' }}>드롭</span>
          {set.drops.map((d) => `${d.weight}kg×${d.reps}`).join(' → ')}
        </span>
      </div>
    )
  }
  return (
    <div className="setrow-done">
      <span className="setdot done">✓</span>
      <div className="setrow-vals">
        {weighted && (
          <>
            <span className="setval"><NumberField decimal value={set.weight} onChange={(n) => onEdit(n, set.reps)} ariaLabel={`${index + 1}세트 무게`} /><span className="u">kg</span></span>
            <span className="setval-x">×</span>
          </>
        )}
        <span className="setval"><NumberField value={set.reps} onChange={(n) => onEdit(weighted ? set.weight : 0, n)} ariaLabel={`${index + 1}세트 횟수`} /><span className="u">회</span></span>
      </div>
    </div>
  )
}
