import { useId, useState, type FormEvent } from 'react'
import { t } from '../i18n'
import { fmtNum, stepFor, visibleFields } from './format'
import type { EntryValue, Tracker, TrackerField } from './types'

type Draft = Record<string, string | boolean>
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const roundTo = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d

function initDraft(fields: TrackerField[], initial?: Record<string, EntryValue>, last?: Record<string, EntryValue>): Draft {
  const out: Draft = {}
  for (const f of fields) {
    const v = initial?.[f.key] ?? (f.type === 'number' ? last?.[f.key] : undefined)
    out[f.key] = f.type === 'check' ? v === true : f.type === 'time' && v === undefined ? nowHHMM() : v === undefined ? '' : String(v)
  }
  return out
}

/**
 * 공용 입력기(스펙 17.5): 칸 종류별 — 숫자 스테퍼·선택 칩·체크·시간·별점·글.
 * 숫자는 사용자가 적은 값만 저장한다(앱이 채우지 않음). compact = 시트를 짧게 — 글 칸은 눌러서 펼친다.
 */
export function EntryForm({ tracker, initial, last, submitLabel, compact = false, onSubmit, onDelete }: {
  tracker: Tracker
  initial?: Record<string, EntryValue>
  last?: Record<string, EntryValue>
  submitLabel: string
  compact?: boolean
  onSubmit: (values: Record<string, EntryValue>) => Promise<void> | void
  onDelete?: () => void
}) {
  const fields = visibleFields(tracker)
  const base = useId()
  const [draft, setDraft] = useState<Draft>(() => initDraft(fields, initial, last))
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (key: string, v: string | boolean) => { setErr(''); setDraft((d) => ({ ...d, [key]: v })) }

  function collect(): Record<string, EntryValue> | string {
    const values: Record<string, EntryValue> = {}
    for (const f of fields) {
      const v = draft[f.key]
      if (f.type === 'check') { values[f.key] = v === true; continue }
      const s = String(v ?? '').trim()
      if (!s) { if (f.required) return t('rdt.err.required', { name: f.name }); continue }
      if (f.type === 'number') {
        const n = Number(s.replace(',', '.'))
        if (!Number.isFinite(n)) return t('rdt.err.number', { name: f.name })
        if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) return t('rdt.err.range', { name: f.name, min: f.min ?? '', max: f.max ?? '' })
        values[f.key] = roundTo(n, f.decimals ?? 2)
      } else values[f.key] = f.type === 'rating' ? Number(s) : s.slice(0, f.type === 'text' ? 60 : 20)
    }
    return values
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const v = collect()
    if (typeof v === 'string') { setErr(v); return }
    setSaving(true)
    try { await onSubmit(v) } finally { setSaving(false) }
  }

  const bump = (f: TrackerField, dir: 1 | -1) => {
    const cur = Number(String(draft[f.key] || '0').replace(',', '.')) || 0
    const step = stepFor(f, cur || (typeof last?.[f.key] === 'number' ? (last[f.key] as number) : undefined))
    let n = roundTo(cur + dir * step, f.decimals ?? 2)
    if (f.min !== undefined) n = Math.max(f.min, n)
    else n = Math.max(0, n)
    if (f.max !== undefined) n = Math.min(f.max, n)
    set(f.key, String(n))
  }

  return (
    <form className="rdt-form" onSubmit={(e) => void submit(e)} noValidate>
      {fields.map((f) => {
        const id = `${base}-${f.key}`
        const label = <span className="rdt-fl nw">{f.name}{f.required && f.type !== 'check' && <span className="rdt-req" aria-label={t('rdt.req')}> *</span>}</span>
        if (f.type === 'number') {
          const step = stepFor(f, Number(draft[f.key]) || (typeof last?.[f.key] === 'number' ? (last[f.key] as number) : undefined))
          return (
            <div key={f.key} className="rdt-field">
              <label htmlFor={id}>{label}</label>
              <div className="rdt-step">
                <button type="button" className="rdt-stepbtn m-press" aria-label={t('rdt.minus', { step: fmtNum(step) })} onClick={() => bump(f, -1)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg></button>
                <span className="rdt-numbox"><input id={id} inputMode="decimal" autoComplete="off" style={{ width: `${Math.max(1, String(draft[f.key] ?? '').length) + 0.5}ch` }} value={String(draft[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value.replace(/[^0-9.,-]/g, ''))} />{f.unit && <span className="rdt-unit">{f.unit}</span>}</span>
                <button type="button" className="rdt-stepbtn m-press" aria-label={t('rdt.plus', { step: fmtNum(step) })} onClick={() => bump(f, 1)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg></button>
              </div>
            </div>
          )
        }
        if (f.type === 'text') {
          if (compact && !opened[f.key] && !draft[f.key]) return <button key={f.key} type="button" className="rdt-more m-press nw" onClick={() => setOpened((o) => ({ ...o, [f.key]: true }))}>{t('rdt.addText', { name: f.name })}</button>
          return (
            <div key={f.key} className="rdt-field">
              <label htmlFor={id}>{label}</label>
              <input id={id} className="rdt-in" maxLength={60} autoComplete="off" value={String(draft[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} autoFocus={compact && opened[f.key]} />
            </div>
          )
        }
        if (f.type === 'time') return (
          <div key={f.key} className="rdt-field">
            <label htmlFor={id}>{label}</label>
            <input id={id} type="time" className="rdt-in" value={String(draft[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} />
          </div>
        )
        if (f.type === 'check') return (
          <button key={f.key} type="button" className={`rdt-check m-press${draft[f.key] ? ' on' : ''}`} aria-pressed={draft[f.key] === true} onClick={() => set(f.key, !draft[f.key])}>
            <span className="rdt-check-box" aria-hidden="true">{draft[f.key] && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</span>
            <span className="ell">{f.name}</span>
            {draft[f.key] && <span className="rdt-check-on nw">{t('rdt.check.on')}</span>}
          </button>
        )
        const opts = f.type === 'rating' ? ['1', '2', '3', '4', '5'] : f.options ?? []
        return (
          <div key={f.key} className="rdt-field" role="group" aria-label={f.name}>
            {label}
            <div className={f.type === 'rating' ? 'rdt-stars' : 'rdt-chips'}>
              {opts.map((o) => {
                const on = f.type === 'rating' ? Number(draft[f.key]) >= Number(o) : draft[f.key] === o
                return f.type === 'rating'
                  ? <button key={o} type="button" className={`rdt-star m-press${on ? ' on' : ''}`} aria-label={t('rdt.rating', { n: o })} aria-pressed={draft[f.key] === o} onClick={() => set(f.key, draft[f.key] === o ? '' : o)}><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg></button>
                  : <button key={o} type="button" className={`rdt-chip m-press nw${on ? ' on' : ''}`} aria-pressed={on} onClick={() => set(f.key, on ? '' : o)}>{o}</button>
              })}
            </div>
          </div>
        )
      })}
      {err && <span className="rdt-err" role="alert">{err}</span>}
      <div className={onDelete ? 'rdt-acts two' : 'rdt-acts'}>
        {onDelete && <button type="button" className="rdt-btn danger m-press" onClick={onDelete}>{t('rdt.edit.delete')}</button>}
        <button type="submit" className="rdt-btn blue m-press" disabled={saving}>{submitLabel}</button>
      </div>
    </form>
  )
}
