import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, listAllSessions } from '../repo'
import type { Session } from '../types'
import { getDemoRoutineId } from '../lib/demo'
import { loadActiveWorkout, clearActiveWorkout } from '../lib/activeWorkout'
import { sessionDateKey } from '../logic/calendar'
import { monthDayLabel } from '../lib/dateFmt'
import { RECOMMENDED_ROUTINES } from '../data/recommendedRoutines'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { ClipboardIcon } from '../components/icons'
import { Sheet } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'
import { ChevIcon, PlayIcon, PlusIcon } from '../routineChange/rdoParts'
import { t, tn } from '../i18n'
import type { RoutineFx } from '../routineChange/plan'
import { DUR, enter, exit, measure, playFlip, pop, type Rects } from '../lib/motion'
import '../routineChange/routine-change.css'
import '../styles/rd-routines.css'
import { useAIStatus } from '../home/useAIReady'

/** AI 기능이 이 빌드(기기)에서 되는지 — 설정의 AI 그룹과 같은 규칙(ChatGPT 네이티브 연결 지원 여부). 웹에선 숨긴다. */
function useAISupported(provider: Provider): boolean {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let alive = true
    provider.getChatGPTConnection().then((c) => { if (alive) setOk(c.supported) }).catch(() => {})
    return () => { alive = false }
  }, [provider])
  return ok
}

// 루틴 탭(캔버스 App.dc.html routines): 제목 + "루틴 추가"(만드는 길 다섯 개를 한 시트에) + AI 배너 + 루틴 카드(누르면 편집, ▶는 바로 시작).
export default function Routines({ provider = nativeProvider }: { provider?: Provider }) {
  const navigate = useNavigate()
  // AI를 못 쓰는 환경(웹 등)에선 "루틴 변경"이 갈 곳 없는 화면이 되므로 버튼을 숨긴다
  const aiStatus = useAIStatus()
  const routinesQ = useLiveQuery(listRoutines, [])
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const loaded = routinesQ !== undefined
  const demoId = getDemoRoutineId()
  const myRoutines = (routinesQ ?? []).filter((r) => r.id !== demoId)
  const aiOK = useAISupported(provider)
  const sheet = useClosable()
  const resume = useClosable()
  const [resumeTo, setResumeTo] = useState('')
  // 루틴별 마지막 운동 날짜
  const last = useMemo(() => {
    const m = new Map<number, string>()
    for (const s of sessions) if (!m.has(s.routineId) || s.date > m.get(s.routineId)!) m.set(s.routineId, s.date)
    return m
  }, [sessions])

  // 루틴 변경 적용 직후(목업 08 ④): 지운 루틴이 사라지며 목록이 닫히고 → 새 루틴이 맨 아래 내려앉고 → 칩이 살짝 튀고 → 토스트
  const location = useLocation()
  const [fx] = useState<RoutineFx | null>(() => (location.state as { rcApplied?: RoutineFx } | null)?.rcApplied ?? null)
  const [ghosts, setGhosts] = useState(() => (fx ? fx.prev.filter((p) => fx.deleted.includes(p.id)) : []))
  const [toast, setToast] = useState(!!fx)
  const listRef = useRef<HTMLDivElement>(null)
  const before = useRef<Rects | null>(null)
  const played = useRef(false)
  useEffect(() => {
    if (!fx) return
    navigate('/routines', { replace: true, state: null }) // 뒤로 가기로 다시 돌아와도 되풀이하지 않게
    const timer = setTimeout(() => setToast(false), 2900)
    return () => clearTimeout(timer)
    // 진입 때 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useLayoutEffect(() => {
    const root = listRef.current
    if (!fx || !loaded || played.current || !root) return
    played.current = true
    const gone = [...root.querySelectorAll<HTMLElement>('[data-ghost]')]
    const settle = 250 + (gone.length ? DUR.exit + DUR.move : 0)
    root.querySelectorAll<HTMLElement>('[data-new]').forEach((el, i) => void enter(el, { delay: settle + i * 70 }))
    root.querySelectorAll<HTMLElement>('.rdo-badge').forEach((el, i) => void pop(el, { delay: settle + DUR.arrive / 2 + i * 70 }))
    if (gone.length) setTimeout(() => {
      void Promise.all(gone.map((el) => exit(el))).then(() => { if (!listRef.current) return; before.current = measure(listRef.current); setGhosts([]) })
    }, 250)
  }, [fx, loaded])
  useLayoutEffect(() => { if (listRef.current && before.current) { playFlip(listRef.current, before.current, { enterNew: false }); before.current = null } }, [ghosts])
  const prevIds = new Set(fx?.prev.map((p) => p.id))
  type Row = { r: (typeof myRoutines)[number]; g?: undefined } | { g: RoutineFx['prev'][number]; r?: undefined }
  const rows: Row[] = fx
    ? [...fx.prev.flatMap((p): Row[] => { const r = myRoutines.find((x) => x.id === p.id); if (r) return [{ r }]; const g = ghosts.find((x) => x.id === p.id); return g ? [{ g }] : [] }),
      ...myRoutines.filter((r) => !prevIds.has(r.id!)).map((r) => ({ r }))]
    : myRoutines.map((r) => ({ r }))

  // 만드는 길은 전부 여기 한 곳(캔버스 Main.dc.html: 루틴 › 추가). 시트가 내려간 뒤 그 화면으로 간다.
  const go = (to: string) => sheet.hide(() => navigate(to))
  const sources: { title: string; sub: string; to: string; ai?: boolean }[] = [
    ...(aiOK ? [{ title: t('rdo.src.ai'), sub: t('rdo.src.aiSub'), to: '/ai-routines', ai: true }] : []),
    { title: t('rdo.src.manual'), sub: t('rdo.src.manualSub'), to: '/routine/new' },
    { title: t('rdo.src.rec'), sub: t('rdo.src.recSub', { n: RECOMMENDED_ROUTINES.length }), to: '/recommended' },
    { title: t('rdo.src.photo'), sub: t('rdo.src.photoSub'), to: '/import' },
    { title: t('rdo.src.history'), sub: t('rdo.src.historySub'), to: '/routines/from-history' },
  ]
  // ▶ 시작: 홈과 같은 길(/workout?routine=id → 시작 제안). 진행 중인 운동이 있으면 이어하기/지우고 새로 시작을 먼저 묻는다.
  function start(id: number) {
    const to = `/workout?routine=${id}`
    const active = loadActiveWorkout()
    if (active && active.work.length > 0) { setResumeTo(to); resume.show() } else navigate(to)
  }
  const metaOf = (id: number, n: number) => {
    const date = last.get(id)
    const count = tn('workout.start.exerciseCount', n)
    return date ? `${count} · ${t('rdo.meta.last', { date: monthDayLabel(sessionDateKey(date)) })}` : count
  }

  return (
    <div className="rdo-page">
      <div className="rdo-head m-rise">
        <h1 className="nw">{t('routine.pageTitle')}</h1>
        <button type="button" className="rdo-addbtn nw m-press" onClick={sheet.show}><PlusIcon />{t('rdo.add')}</button>
      </div>

      {aiOK && (
        <button type="button" className="rdo-banner m-rise m-press" style={{ ['--d' as string]: '60ms' }} onClick={() => navigate('/ai-routines')}>
          <span className="rdo-ai nw" aria-hidden>AI</span>
          <span className="rdo-banner-t"><b className="ell">{t('rdo.banner.title')}</b><span className="ell">{t('rdo.banner.sub')}</span></span>
          <span className="m-nudge rdo-banner-go"><ChevIcon size={18} w={2.6} /></span>
        </button>
      )}

      {/* 목업 05-0: 루틴 변경은 사진 가져오기 아래, 강조 테두리 + ⇄ */}
      {aiStatus !== 'unsupported' && (
        <button className="block" style={{ marginTop: -10, marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: '#fff', border: '1.5px solid var(--accent)', color: 'var(--ink)', fontWeight: 800 }}
          onClick={() => navigate('/ai-routines')}>
          <span aria-hidden="true" style={{ color: 'var(--accent)' }}>⇄</span>{t('rc.title')}
        </button>
      )}

      {myRoutines.length === 0 && ghosts.length === 0 ? (
        <div className="rdo-empty m-rise" style={{ ['--d' as string]: '120ms' }}>
          <div className="ic"><ClipboardIcon size={28} /></div>
          <p>{t('routine.empty')}</p>
        </div>
      ) : (
        <div ref={listRef} className="rdo-list">
          {rows.map(({ r, g }, i) => {
            const id = r ? r.id! : g!.id, isNew = !!fx && !prevIds.has(id), updated = !!fx?.updated.includes(id)
            const nm = r ? r.name : g!.name
            return (
              <div className="rdo-row m-rise" key={id} style={{ ['--d' as string]: `${120 + Math.min(i, 8) * 60}ms` }}
                data-key={id} data-ghost={g ? '' : undefined} data-new={isNew ? '' : undefined} aria-hidden={g ? true : undefined}>
                <button type="button" className="rdo-row-main" disabled={!!g} onClick={() => navigate(`/routine/${id}`)}>
                  <span className="rdo-row-name">
                    <b className="ell">{nm}</b>
                    {(isNew || updated) && <span className={`rdo-badge nw${isNew ? '' : ' update'}`}>{t(isNew ? 'rc.fx.new' : 'rc.fx.updated')}</span>}
                  </span>
                  <span className="ell rdo-row-meta">{metaOf(id, r ? r.exercises.length : g!.n)}</span>
                </button>
                <button type="button" className="rdo-play m-press" disabled={!!g} aria-label={t('rdo.start', { name: nm })} onClick={() => start(id)}><PlayIcon /></button>
              </div>
            )
          })}
        </div>
      )}

      {sheet.open && (
        <Sheet closing={sheet.closing} onClose={() => sheet.hide()} label={t('rdo.add')}>
          <h2 className="nw rdo-sheet-h">{t('rdo.sheet.title')}</h2>
          {sources.map((s, i) => (
            <button type="button" key={s.to} className={`rdo-src m-rise m-press${s.ai ? ' ai' : ''}`} style={{ ['--d' as string]: `${80 + i * 45}ms` }} onClick={() => go(s.to)}>
              <span className="rdo-src-t"><b className="ell">{s.title}</b><span className="ell">{s.sub}</span></span>
              <ChevIcon />
            </button>
          ))}
        </Sheet>
      )}

      {resume.open && (
        <Sheet closing={resume.closing} onClose={() => resume.hide()} label={t('home.resumeSheet.title')}>
          <h2 className="rdo-sheet-h">{t('home.resumeSheet.title')}</h2>
          <p className="rdo-sheet-p">{t('home.resumeSheet.desc')}</p>
          <button type="button" className="rdo-btn blue lg nw m-press" onClick={() => navigate('/workout')}>{t('home.resume')}</button>
          <button type="button" className="rdo-btn danger nw" onClick={() => { clearActiveWorkout(); navigate(resumeTo) }}>{t('rdo.resume.delete')}</button>
        </Sheet>
      )}

      {toast && fx && <div className="rc-toast" role="status"><b>{t('rc.done', { n: fx.n })}</b><span>{t('rc.doneSub')}</span></div>}
    </div>
  )
}
