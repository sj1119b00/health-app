import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { t, type MsgKey } from '../i18n'
import { monthDayLabel } from '../lib/dateFmt'
import { dateKey } from '../logic/calendar'
import { forgetMemory, listChats, listMemory, restoreMemory, MEMORY_LIMIT } from './store'
import { chatTag } from './labels'
import type { AIChatRecord, AIMemoryItem } from './types'
import './chat.css'

const dms = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties
const Back = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" className="rdc-iconbtn m-press" aria-label={label} onClick={onClick}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  </button>
)
const day = (iso: string) => monthDayLabel(dateKey(new Date(iso)))

/** 지난 상담(요약만, 스펙 9.1). page = 나 › AI에서 연 단독 화면. 채팅 안에선 대화를 덮는 판(대화는 그대로) */
export function PastPanel({ onBack, page, exceptUid }: { onBack: () => void; page?: boolean; exceptUid?: string }) {
  const chats = useLiveQuery(listChats, [], [] as AIChatRecord[]).filter((c) => c.uid !== exceptUid && c.lines.length + c.applied.length + c.trackers.length > 0)
  return (
    <section className={`rdc-panel${page ? ' page' : ''}`} {...(page ? {} : { role: 'dialog', 'aria-modal': true })} aria-label={t('rdc.past')}>
      <div className="rdc-panel-h"><Back onClick={onBack} label={t('common.back')} /><b className="ell">{t('rdc.past')}</b></div>
      <div className="rdc-panel-b">
        <span className="rdc-note">{t('rdc.past.note')}</span>
        {!chats.length && <div className="rdc-emptybox">{t('rdc.past.empty')}</div>}
        {chats.map((c, i) => { const tag = chatTag(c); return (
          <div key={c.uid} className="rdc-pc" style={dms(60 + i * 70)}>
            <div className="rdc-pc-h"><b>{c.title || t('rdc.title')}</b><span>{day(c.startedAt)}</span></div>
            {c.lines.map((l, j) => <span key={j} className="rdc-li">{l}</span>)}
            <span className={`rdc-pc-tag${tag.ok ? ' ok' : ''}`}>{tag.text}</span>
          </div>
        ) })}
      </div>
    </section>
  )
}

/** AI가 기억하는 것(스펙 9.3): 종류·글·출처 날짜·[지우기](확인창 없이, 되돌리기 토스트) */
export function MemoryPanel({ onBack, page, freshUids = [] }: { onBack: () => void; page?: boolean; freshUids?: string[] }) {
  const mem = useLiveQuery(listMemory, [], [] as AIMemoryItem[])
  const chats = useLiveQuery(listChats, [], [] as AIChatRecord[])
  const [toast, setToast] = useState<AIMemoryItem | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const del = async (m: AIMemoryItem) => {
    const gone = await forgetMemory(m.uid)
    if (!gone) return
    setToast(gone)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), 4200)
  }
  const from = (m: AIMemoryItem) => { const c = chats.find((x) => x.uid === m.sourceChatUid); return t('rdc.mem.from', { date: day(c?.startedAt ?? m.createdAt) }) }
  return (
    <section className={`rdc-panel${page ? ' page' : ''}`} {...(page ? {} : { role: 'dialog', 'aria-modal': true })} aria-label={t('rdc.mem.title')}>
      <div className="rdc-panel-h"><Back onClick={onBack} label={t('common.back')} /><b className="ell">{t('rdc.mem.title')}</b></div>
      <div className="rdc-panel-b">
        <span className="rdc-note">{t('rdc.mem.note')}</span>
        {mem.length >= MEMORY_LIMIT && <span className="rdc-drow-note">{t('rdc.mem.full', { n: MEMORY_LIMIT })}</span>}
        {!mem.length && <div className="rdc-emptybox">{t('rdc.mem.empty')}</div>}
        {mem.map((m, i) => { const kind = t(`rdc.mk.${m.kind}` as MsgKey); return (
          <div key={m.uid} className={`rdc-mem${freshUids.includes(m.uid) ? ' new' : ''}`} style={dms(60 + i * 60)}>
            <span>
              <span className={`rdc-mem-k ${m.kind}`}>{kind}</span>
              <span className="rdc-mem-t">{m.text}</span>
              <span className="rdc-mem-f">{from(m)}</span>
            </span>
            <button type="button" className="rdc-del m-press" aria-label={t('rdc.mem.delAria', { kind, text: m.text })} onClick={() => void del(m)}>{t('rdc.mem.del')}</button>
          </div>
        ) })}
      </div>
      {toast && (
        <div className="rdc-toast" role="status">
          <span>{t('rdc.mem.deleted')}</span>
          <button type="button" onClick={() => { void restoreMemory(toast); setToast(null) }}>{t('rdc.undoToast')}</button>
        </div>
      )}
    </section>
  )
}

/** 나 › AI에서 여는 단독 화면(AI를 꺼도 보고 지울 수 있다) */
export function PastChatsPage() { const navigate = useNavigate(); return <div className="rdc"><PastPanel page onBack={() => navigate(-1)} /></div> }
export function MemoryPage() { const navigate = useNavigate(); return <div className="rdc"><MemoryPanel page onBack={() => navigate(-1)} /></div> }
