import { useMemo, useState } from 'react'
import type { Exercise, Muscle } from '../types'
import { MUSCLES, EQUIPMENT_LABELS } from '../types'

interface Props {
  catalog: Exercise[]
  /** 후보에서 뺄 운동 id들(이미 담긴 운동 등) */
  excludeIds: Set<number>
  onPick: (exercise: Exercise) => void
  onClose: () => void
  title?: string
}

/** 검색바 + 부위 칩으로 운동을 찾아 고르는 카드. 추가·종목 변경에 공용으로 쓴다. */
export default function ExercisePicker({ catalog, excludeIds, onPick, onClose, title = '운동 고르기' }: Props) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(null)

  const results = useMemo(() => {
    const q = query.trim()
    return catalog.filter((e) =>
      !excludeIds.has(e.id!)
      && (muscle === null || e.muscle === muscle)
      && (q === '' || e.name.includes(q)),
    )
  }, [catalog, excludeIds, query, muscle])

  return (
    <div className="card">
      <div className="between" style={{ marginBottom: 10 }}>
        <span className="title-lg">{title}</span>
        <button className="small" onClick={onClose}>닫기</button>
      </div>
      <input
        aria-label="운동 검색"
        placeholder="운동 이름 검색 (예: 벤치, 컬)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="chips" role="group" aria-label="부위 필터">
        <button type="button" className={`chip${muscle === null ? ' on' : ''}`}
          aria-pressed={muscle === null} onClick={() => setMuscle(null)}>전체</button>
        {MUSCLES.map((m) => (
          <button key={m} type="button" className={`chip${muscle === m ? ' on' : ''}`}
            aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{m}</button>
        ))}
      </div>
      {results.length > 0 ? (
        <ul className="picker-list">
          {results.map((e) => (
            <li key={e.id}>
              <button type="button" className="picker-item" onClick={() => onPick(e)}>
                <span className="picker-name">{e.name}</span>
                <span className="small-muted">{e.muscle} · {EQUIPMENT_LABELS[e.equipment]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small-muted" style={{ margin: '12px 0 0' }}>
          검색 결과가 없어요. 다른 말이나 부위로 찾아보세요.
        </p>
      )}
    </div>
  )
}
