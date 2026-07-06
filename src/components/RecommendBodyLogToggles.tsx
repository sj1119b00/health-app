import type { BodyField, Settings } from '../types'
import { DumbbellIcon, ScaleIcon } from './icons'

const FIELD_LABELS: Record<BodyField, string> = { weight: '몸무게', muscle: '골격근량', fat: '체지방' }
const ALL_FIELDS: BodyField[] = ['weight', 'muscle', 'fat']

interface Props {
  settings: Pick<Settings, 'suggestWeight' | 'bodyLogEnabled' | 'bodyLogFields'>
  /** 바뀐 필드만 부모로. 부모가 settings 단일 소스로 병합·저장한다(다른 필드 덮어쓰기 방지). */
  onPatch: (patch: Partial<Settings>) => void
}

/** 무게 추천 받기 + 운동 시작 시 체성분 입력(항목 선택) 토글. 설정·첫 실행 안내에서 공용. */
export default function RecommendBodyLogToggles({ settings, onPatch }: Props) {
  const suggestOn = settings.suggestWeight !== false // 미정의=켜짐
  const bodyOn = settings.bodyLogEnabled === true
  const fields = settings.bodyLogFields ?? ALL_FIELDS

  const toggleField = (f: BodyField) => {
    const next = fields.includes(f) ? fields.filter((x) => x !== f) : [...fields, f]
    if (next.length === 0) return // 최소 1개 유지(0개면 다음 운동에 전부 다시 묻는 모순 방지)
    onPatch({ bodyLogFields: next })
  }

  return (
    <>
      <button className="menurow" aria-pressed={suggestOn} onClick={() => onPatch({ suggestWeight: !suggestOn })}>
        <span className="mr-icon" style={{ background: 'var(--accent-tint)', color: 'var(--accent)' }}><DumbbellIcon /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="mr-label">무게·횟수 추천 받기</span>
          <span className="mr-sub" style={{ display: 'block' }}>기록을 보고 무게를 올릴지·횟수를 더 쌓을지 먼저 알려줘요</span>
        </span>
        <span className={`switch${suggestOn ? ' on' : ''}`} />
      </button>

      <button className="menurow" aria-pressed={bodyOn} onClick={() => onPatch({ bodyLogEnabled: !bodyOn })}>
        <span className="mr-icon" style={{ background: 'var(--green-bg)', color: 'var(--green-600)' }}><ScaleIcon /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="mr-label">운동 시작 시 체성분 입력</span>
          <span className="mr-sub" style={{ display: 'block' }}>시작할 때 몸무게·체지방 등을 한 번 물어봐요</span>
        </span>
        <span className={`switch${bodyOn ? ' on' : ''}`} />
      </button>

      {bodyOn && (
        <div className="chips" style={{ padding: '6px 2px 8px' }}>
          {ALL_FIELDS.map((f) => (
            <button
              key={f}
              type="button"
              className={`chip${fields.includes(f) ? ' on' : ''}`}
              aria-pressed={fields.includes(f)}
              onClick={() => toggleField(f)}
            >
              {FIELD_LABELS[f]}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
