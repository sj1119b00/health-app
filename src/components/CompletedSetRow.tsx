import { useState, type CSSProperties } from 'react'
import type { SetRecord } from '../types'
import NumberField from './NumberField'
import { t } from '../i18n'
import { fmtWeight, kgToDisplay, displayToKg, unitLabel } from '../lib/weight'

interface Props {
  index: number
  set: SetRecord
  weighted: boolean
  /** 무게·횟수를 그 자리에서 수정(드롭·건너뜀은 표시만). */
  onEdit: (weight: number, reps: number) => void
  /** 체크(✓) 탭 → 완료 취소(되돌리기). 없으면 체크는 표시만. */
  onUndo?: () => void
  /** ⋯ 메뉴 → 세트 삭제. 없으면 메뉴 없음(마지막 1세트 보호 등). */
  onDelete?: () => void
}

const menuWrap: CSSProperties = {
  position: 'absolute', right: 0, top: '100%', zIndex: 30, marginTop: 4,
  background: '#fff', border: '1px solid var(--border)', borderRadius: 10,
  boxShadow: '0 6px 20px rgba(0,0,0,.12)', padding: 6, minWidth: 120,
}
const menuItem: CSSProperties = {
  width: '100%', textAlign: 'left', padding: '9px 11px', borderRadius: 8,
  background: 'transparent', border: 'none', fontSize: 13, fontWeight: 600,
  color: '#dc2626', cursor: 'pointer', minHeight: 0, boxShadow: 'none',
}
const dotsBtn: CSSProperties = {
  marginLeft: 'auto', border: 'none', background: 'transparent', cursor: 'pointer',
  color: 'var(--muted)', fontWeight: 800, padding: '2px 8px', lineHeight: 1, minHeight: 0, boxShadow: 'none',
}
const undoStyle: CSSProperties = { border: 'none', padding: 0, minHeight: 0, cursor: 'pointer', font: 'inherit' }

/** 완료된 세트 한 줄. 일반은 인라인 수정, 드롭은 체인 표시, 건너뜀은 라벨. 체크 탭=되돌리기, ⋯=삭제. */
export default function CompletedSetRow({ index, set, weighted, onEdit, onUndo, onDelete }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)

  const dot = (cls: string, content: string) =>
    onUndo
      ? <button className={cls} aria-label={t('set.undo')} onClick={onUndo} style={undoStyle}>{content}</button>
      : <span className={cls}>{content}</span>

  const menu = onDelete ? (
    <span style={{ position: 'relative' }}>
      <button aria-label={t('set.aria.more', { n: index + 1 })} onClick={() => setMenuOpen((o) => !o)} style={dotsBtn}>⋯</button>
      {menuOpen && (
        <div style={menuWrap}>
          <button style={menuItem} onClick={() => { setMenuOpen(false); onDelete() }}>{t('set.delete')}</button>
        </div>
      )}
    </span>
  ) : null

  if (set.status === 'skipped') {
    return (
      <div className="setrow-done skip">
        {dot('setdot skip', String(index + 1))}
        <span className="setrow-label skip">{t('set.skipped')}</span>
        {menu}
      </div>
    )
  }
  if (set.drops && set.drops.length > 0) {
    return (
      <div className="setrow-done">
        {dot('setdot done', '✓')}
        <span className="setrow-label" style={{ minWidth: 0 }}>
          <span className="badge" style={{ marginRight: 6, background: 'var(--accent-tint)', color: 'var(--accent)' }}>{t('set.dropBadge')}</span>
          {set.drops.map((d) => `${fmtWeight(d.weight)}×${d.reps}`).join(' → ')}
        </span>
        {menu}
      </div>
    )
  }
  return (
    <div className="setrow-done">
      {dot('setdot done', '✓')}
      <div className="setrow-vals">
        {weighted && (
          <>
            <span className="setval"><NumberField decimal value={kgToDisplay(set.weight)} onChange={(n) => onEdit(displayToKg(n), set.reps)} ariaLabel={t('set.aria.weight', { n: index + 1 })} /><span className="u">{unitLabel()}</span></span>
            <span className="setval-x">×</span>
          </>
        )}
        <span className="setval"><NumberField value={set.reps} onChange={(n) => onEdit(weighted ? set.weight : 0, n)} ariaLabel={t('set.aria.reps', { n: index + 1 })} /><span className="u">{t('unit.reps')}</span></span>
      </div>
      {menu}
    </div>
  )
}
