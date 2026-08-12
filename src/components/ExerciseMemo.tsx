import { useState } from 'react'
import { t } from '../i18n'

interface Props {
  value: string
  onChange: (v: string) => void
}

/**
 * 운동별 메모. 인라인 입력·자동저장(저장 버튼 없음).
 * - 펼치면 textarea, 입력 즉시 onChange로 영속.
 * - 접힘: 값 있으면 파란 박스(탭하면 수정), 없으면 "＋ 메모".
 */
export default function ExerciseMemo({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)

  if (open) {
    return (
      <textarea
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => { if (!value.trim()) setOpen(false) }}
        placeholder={t('memo.placeholder')}
        aria-label={t('memo.aria')}
        style={{
          width: '100%', minHeight: 52, fontSize: 13, padding: '10px 12px', borderRadius: 12,
          border: '1px solid var(--accent-tint-border)', background: 'var(--accent-tint)',
          color: 'var(--slate-600)', fontFamily: 'inherit', boxSizing: 'border-box', lineHeight: 1.5,
          marginBottom: 12,
        }}
      />
    )
  }

  if (value.trim()) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          display: 'block', width: '100%', textAlign: 'left',
          border: '1px solid var(--accent-tint-border)', borderRadius: 12, padding: '10px 12px',
          fontSize: 13, fontWeight: 500, color: 'var(--slate-600)', background: 'var(--accent-tint)',
          lineHeight: 1.5, marginBottom: 12, boxShadow: 'none',
        }}
      >📝 {value}</button>
    )
  }

  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      style={{
        display: 'block', textAlign: 'left', background: 'transparent', border: 'none',
        color: 'var(--accent)', fontSize: 13, fontWeight: 700, padding: 2, marginBottom: 8, boxShadow: 'none', minHeight: 0,
      }}
    >{t('memo.add')}</button>
  )
}
