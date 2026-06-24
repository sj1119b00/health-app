import { useEffect, useRef, useState } from 'react'
import type { Session, SessionEntry } from '../types'
import CompletedSetRow from './CompletedSetRow'
import ExerciseMemo from './ExerciseMemo'

// 종료 후 기록 수정: 운동 화면과 같은 컴포넌트(CompletedSetRow·ExerciseMemo)로 세트·메모를 고친다.
// 운동 화면과 동일하게 입력 즉시 자동저장(저장 버튼 없음 → 고치고 나가도 유실 X). 일반 세트는 인라인 수정,
// 드롭·건너뜀 세트는 표시만.
export default function SessionEditor(props: {
  session: Session
  exName: (id: number) => string
  isWeighted: (id: number) => boolean
  onChange: (changes: { entries: SessionEntry[]; note: string }) => void
  onDone: () => void
}) {
  const { session, exName, isWeighted, onChange, onDone } = props
  const [entries, setEntries] = useState<SessionEntry[]>(() => JSON.parse(JSON.stringify(session.entries)) as SessionEntry[])
  const [note, setNote] = useState(session.note ?? '')

  // 변경 즉시 자동저장(운동화면과 동일 모델). 첫 렌더(미변경)는 건너뛴다.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    onChange({ entries, note: note.trim() })
    // onChange는 id로 updateSession하는 안정 함수. entries·note 변경 때만 저장.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, note])

  const editSet = (ei: number, si: number, weight: number, reps: number) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((s, j) => (j !== si ? s : { ...s, weight, reps })) })))
  const setEntryNote = (ei: number, v: string) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, note: v })))

  return (
    <div className="card" style={{ border: '2px solid var(--accent)' }}>
      <div className="between" style={{ marginBottom: 12 }}>
        <span className="title-lg" style={{ fontSize: 15 }}>기록 수정 <span className="small-muted" style={{ fontWeight: 600 }}>· 자동 저장돼요</span></span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {entries.map((e, ei) => {
          const weighted = isWeighted(e.exerciseId)
          return (
            <div key={ei}>
              <div className="title-lg" style={{ fontSize: 14, marginBottom: 8 }}>{exName(e.exerciseId)}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 8 }}>
                {e.sets.map((s, si) => (
                  <CompletedSetRow key={si} index={si} set={s} weighted={weighted}
                    onEdit={(w, r) => editSet(ei, si, w, r)} />
                ))}
              </div>
              <ExerciseMemo value={e.note ?? ''} onChange={(v) => setEntryNote(ei, v)} />
            </div>
          )
        })}
        <div>
          <div className="small-muted" style={{ fontWeight: 600, marginBottom: 6 }}>오늘 전체 메모</div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="오늘 운동 전체 메모 (선택)" aria-label="기록 메모"
            style={{ width: '100%', minHeight: 56, fontSize: 14, padding: 11, borderRadius: 12, border: '1px solid var(--border)', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }} />
        </div>
      </div>
      <button className="dark block" style={{ marginTop: 14 }} onClick={onDone}>완료</button>
    </div>
  )
}
