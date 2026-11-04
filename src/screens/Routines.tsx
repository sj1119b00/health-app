import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines } from '../repo'
import { getDemoRoutineId } from '../lib/demo'
import { StarIcon, CameraIcon, ClipboardIcon } from '../components/icons'
import { t, tn } from '../i18n'
import type { RoutineFx } from '../routineChange/plan'
import { DUR, enter, exit, measure, playFlip, pop, type Rects } from '../lib/motion'
import '../routineChange/routine-change.css'
import { useAIStatus } from '../home/useAIReady'

// 루틴 탭: 루틴 목록을 보고 만들거나 추천을 가져오고, 골라서 편집(이름·운동·무게 변경·삭제)한다.
export default function Routines() {
  const navigate = useNavigate()
  // AI를 못 쓰는 환경(웹 등)에선 "루틴 변경"이 갈 곳 없는 화면이 되므로 버튼을 숨긴다
  const aiStatus = useAIStatus()
  const routinesQ = useLiveQuery(listRoutines, [])
  const loaded = routinesQ !== undefined
  const demoId = getDemoRoutineId()
  const myRoutines = (routinesQ ?? []).filter((r) => r.id !== demoId)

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
    root.querySelectorAll<HTMLElement>('.rc-pill').forEach((el, i) => void pop(el, { delay: settle + DUR.arrive / 2 + i * 70 }))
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

  return (
    <div>
      <h1 style={{ marginBottom: 6 }}>{t('routine.pageTitle')}</h1>
      <p className="muted" style={{ fontSize: 13, lineHeight: 1.6, margin: '0 0 16px' }}>
        {myRoutines.length > 0
          ? t('routine.desc.hasRoutines')
          : t('routine.desc.empty')}
      </p>

      {/* AI 운동 상담(/ai-coach)은 화면·경로는 두고 진입 버튼만 숨김(사용자 결정 2026-11-04) */}

      {/* 만들기 · 추천 가져오기 */}
      <div className="row" style={{ gap: 11, marginBottom: 22 }}>
        <button className="primary" onClick={() => navigate('/routine/new')}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 86, fontSize: 15, fontWeight: 800 }}>
          <span style={{ fontSize: 22, lineHeight: 1 }}>＋</span>
          {t('routine.create')}
        </button>
        <button className="tint" onClick={() => navigate('/recommended')}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 86, fontSize: 15, fontWeight: 800 }}>
          <StarIcon size={20} />
          {t('routine.importRecommended')}
        </button>
      </div>

      {/* 다른 앱 루틴을 사진으로 가져오기 */}
      <button className="block" style={{ marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: '#fff', border: '1px solid var(--border)', color: 'var(--slate-600)', fontWeight: 700 }}
        onClick={() => navigate('/import')}>
        <CameraIcon size={17} /> {t('routine.importPhotoCta')}
      </button>

      {/* 목업 05-0: 루틴 변경은 사진 가져오기 아래, 강조 테두리 + ⇄ */}
      {aiStatus !== 'unsupported' && (
        <button className="block" style={{ marginTop: -10, marginBottom: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: '#fff', border: '1.5px solid var(--accent)', color: 'var(--ink)', fontWeight: 800 }}
          onClick={() => navigate('/ai-routines')}>
          <span aria-hidden="true" style={{ color: 'var(--accent)' }}>⇄</span>{t('rc.title')}
        </button>
      )}

      {myRoutines.length === 0 && ghosts.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '28px 18px' }}>
          <div style={{ color: 'var(--slate-400)', marginBottom: 8, display: 'flex', justifyContent: 'center' }}><ClipboardIcon size={28} /></div>
          <p className="small-muted" style={{ margin: 0, lineHeight: 1.6 }}>
            {t('routine.empty')}
          </p>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)', margin: '0 2px 10px' }}>{t('routine.myRoutines')}</div>
          <div ref={listRef} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rows.map(({ r, g }) => {
              const id = r ? r.id! : g!.id, isNew = !!fx && !prevIds.has(id), updated = !!fx?.updated.includes(id)
              return (
                <button className="card between block" key={id} data-key={id} data-ghost={g ? '' : undefined} data-new={isNew ? '' : undefined} disabled={!!g} aria-hidden={g ? true : undefined}
                  style={{ textAlign: 'left', marginBottom: 0, padding: '15px 16px' }}
                  onClick={() => navigate(`/routine/${id}`)}>
                  <div className="row" style={{ gap: 13, minWidth: 0 }}>
                    <div style={{ width: 6, height: 40, borderRadius: 99, background: 'var(--accent)', flexShrink: 0 }} />
                    <div style={{ minWidth: 0 }}>
                      <div className="title-lg">{r ? r.name : g!.name}{(isNew || updated) && <span className={`rc-pill ${isNew ? 'create' : 'update'}`} style={{ marginLeft: 8, verticalAlign: 3 }}>{t(isNew ? 'rc.fx.new' : 'rc.fx.updated')}</span>}</div>
                      <div className="small-muted">{tn('workout.start.exerciseCount', r ? r.exercises.length : g!.n)}</div>
                    </div>
                  </div>
                  <span className="rr-go" style={{ flexShrink: 0 }}>{t('routine.editArrow')}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
      {/* 이전 기록에서 루틴 다시 만들기(되돌리기 겸용, AI 불필요) */}
      <button className="ghost block" style={{ marginTop: 10, color: 'var(--slate-600)', fontSize: 13 }} onClick={() => navigate('/routines/from-history')}>{t('fh.entry')}</button>
      {toast && fx && <div className="rc-toast" role="status"><b>{t('rc.done', { n: fx.n })}</b><span>{t('rc.doneSub')}</span></div>}
    </div>
  )
}
