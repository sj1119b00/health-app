import { useMemo, useState, type ReactNode } from 'react'
import type { Exercise, Muscle, Equipment } from '../types'
import { MUSCLES, EQUIPMENTS } from '../types'
import { exInfo } from '../data/exerciseInfo'
import { exName } from '../data/exerciseNamesEn'
import { matchesQuery } from '../logic/chosung'
import { t } from '../i18n'
import { muscleLabel, equipLabel } from '../i18n/labels'

interface Props {
  catalog: Exercise[]
  /** 후보에서 뺄 운동 id들(이미 담긴 운동 등) */
  excludeIds: Set<number>
  onPick: (exercise: Exercise) => void
  onClose: () => void
  title?: string
  /** 있으면 검색 결과가 없을 때 "직접 추가"로 새 운동을 만들 수 있다. */
  onCreate?: (draft: { name: string; muscle: Muscle; equipment: Equipment }) => void
}

/**
 * 픽커를 감싸는 바텀시트. 운동이 199개라 인라인 패널(목록 340px)로는 한 번에 6개밖에
 * 못 보여줬고, 패널이 화면 어디서 시작하는지가 문맥마다 달라 높이만 키우면 목록 아래가
 * 화면 밖으로 밀려났다. 시트는 어디서 열든 항상 같은 크기로 뜬다.
 */
function PickerSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 480, margin: '0 auto', height: '92vh', display: 'flex', flexDirection: 'column', padding: '0 12px calc(12px + env(safe-area-inset-bottom))' }}>
        {children}
      </div>
    </div>
  )
}

/** 검색바 + 부위 칩으로 운동을 찾아 고르는 바텀시트. 없으면 그 자리에서 직접 추가까지. 추가·종목 변경 공용. */
export default function ExercisePicker({ catalog, excludeIds, onPick, onClose, title, onCreate }: Props) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(null)
  const [equip, setEquip] = useState<Equipment | null>(null)

  // 직접 추가 폼
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMuscle, setNewMuscle] = useState<Muscle>('가슴') // i18n-ok — canonical 기본값, 표시는 <option>의 muscleLabel()
  const [newEquip, setNewEquip] = useState<Equipment>('freeweight')

  const results = useMemo(() => {
    const q = query.trim()
    return catalog.filter((e) =>
      !excludeIds.has(e.id!)
      && (muscle === null || e.muscle === muscle)
      && (equip === null || e.equipment === equip)
      && (matchesQuery(e.name, q) || exName(e.name).toLowerCase().includes(q.trim().toLowerCase())),
    )
  }, [catalog, excludeIds, query, muscle, equip])

  /** 직접 추가 폼 열기: 검색어를 이름으로, 고른 칩을 부위로 미리 채운다. */
  function openCreate() {
    setNewName(query.trim())
    if (muscle) setNewMuscle(muscle)
    setCreating(true)
  }

  function submitCreate() {
    const name = newName.trim()
    if (!name) return
    onCreate?.({ name, muscle: newMuscle, equipment: newEquip })
  }

  // 카드가 시트 높이를 채우고 결과 영역만 늘어난다.
  // 검색 결과 수에 따라 카드 높이가 변하지 않으므로 검색바가 제자리에 고정된다.
  const cardStyle = { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, maxHeight: '100%', overflow: 'hidden', marginBottom: 0 } as const

  if (creating) {
    return (
      <PickerSheet onClose={onClose}>
      <div className="card" style={cardStyle}>
        <div className="between" style={{ marginBottom: 13 }}>
          <span className="title-lg">{t('picker.create.title')}</span>
          <button className="hchip muted-chip" onClick={() => setCreating(false)}>{t('common.back')}</button>
        </div>
        <label className="field">{t('picker.create.name')}
          <input autoFocus placeholder={t('picker.create.namePh')} value={newName}
            onChange={(e) => setNewName(e.target.value)} />
        </label>
        <div className="spacer" />
        <div className="row">
          <label className="field">{t('picker.create.muscle')}
            <select value={newMuscle} onChange={(e) => setNewMuscle(e.target.value as Muscle)}>
              {MUSCLES.map((m) => <option key={m} value={m}>{muscleLabel(m)}</option>)}
            </select>
          </label>
          <label className="field">{t('picker.create.equip')}
            <select value={newEquip} onChange={(e) => setNewEquip(e.target.value as Equipment)}>
              {EQUIPMENTS.map((eq) => <option key={eq} value={eq}>{equipLabel(eq)}</option>)}
            </select>
          </label>
        </div>
        <div className="spacer" />
        <button className="primary block" onClick={submitCreate}>{t('picker.create.submit')}</button>
      </div>
      </PickerSheet>
    )
  }

  return (
    <PickerSheet onClose={onClose}>
    <div className="card" style={cardStyle}>
      <div className="between" style={{ marginBottom: 13 }}>
        <span className="title-lg">{title ?? t('picker.title')}</span>
        <button className="hchip muted-chip" onClick={onClose}>{t('common.close')}</button>
      </div>
      <input
        aria-label={t('picker.aria.search')}
        placeholder={t('picker.search.placeholder')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: '100%', marginBottom: 2 }}
      />
      <div className="chips" role="group" aria-label={t('picker.aria.muscleFilter')}>
        <button type="button" className={`chip${muscle === null ? ' on' : ''}`}
          aria-pressed={muscle === null} onClick={() => setMuscle(null)}>{t('picker.all')}</button>
        {MUSCLES.map((m) => (
          <button key={m} type="button" className={`chip${muscle === m ? ' on' : ''}`}
            aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>{muscleLabel(m)}</button>
        ))}
      </div>
      <div className="chips" role="group" aria-label={t('picker.aria.equipFilter')}>
        <button type="button" className={`chip${equip === null ? ' on' : ''}`}
          aria-pressed={equip === null} onClick={() => setEquip(null)}>{t('picker.allEquip')}</button>
        {EQUIPMENTS.map((eq) => (
          <button key={eq} type="button" className={`chip${equip === eq ? ' on' : ''}`}
            aria-pressed={equip === eq} onClick={() => setEquip(equip === eq ? null : eq)}>{equipLabel(eq)}</button>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      {results.length > 0 ? (
        <ul className="picker-list" style={{ flex: 1, maxHeight: 'none' }}>
          {results.map((e) => (
            <li key={e.id}>
              <button type="button" className="picker-item" onClick={() => onPick(e)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
                  <span className="picker-name">{exName(e.name)}</span>
                  <span className="small-muted">{muscleLabel(e.muscle)} · {equipLabel(e.equipment)}</span>
                  {exInfo(e.name) && (
                    <span className="small-muted" style={{ color: 'var(--slate-400)', fontWeight: 500 }}>{exInfo(e.name)}</span>
                  )}
                </span>
                <span aria-hidden style={{ fontWeight: 700, fontSize: 19, color: 'var(--accent)', lineHeight: 1 }}>＋</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small-muted" style={{ margin: '12px 0 0' }}>
          {(muscle || equip)
            ? t('picker.empty.filtered')
            : query.trim()
              ? t('picker.empty.query')
              : t('picker.empty.initial')}
        </p>
      )}
      </div>
      {onCreate && (
        <button
          className="block tint"
          style={{
            marginTop: 11, textAlign: 'center', borderStyle: 'dashed',
            borderColor: 'var(--accent-soft)', fontWeight: 700,
          }}
          onClick={openCreate}
        >
          {query.trim() ? t('picker.create.cta', { q: query.trim() }) : t('picker.create.ctaEmpty')}
        </button>
      )}
    </div>
    </PickerSheet>
  )
}
