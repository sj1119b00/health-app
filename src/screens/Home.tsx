import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, countSessions, listAllSessions } from '../repo'
import type { Session } from '../types'
import { nextRoutine } from '../logic/nextRoutine'
import { dateKey } from '../logic/calendar'
import { endDemo, getDemoRoutineId, cleanupOrphanDemos, DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN } from '../lib/demo'
import { loadActiveWorkout, clearActiveWorkout, activeWorkoutSummary, type ActiveWorkout } from '../lib/activeWorkout'
import { stopRestAlerts } from '../lib/restAlerts'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import { isTourSeen } from '../lib/tour'
import { t, tn, hasChosenLang } from '../i18n'
import { dowLabel, monthDayLabel } from '../lib/dateFmt'
import { GUIDE_TOUR_ID } from './Guide'
import GritCard from '../components/GritCard'
import BackupNudge from '../components/BackupNudge'
import { Sheet, StatusChip, type ChipKind } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'

import { AIHomeSection } from '../home/HomeGrid'
import { useAIStatus, type AIStatus } from '../home/useAIReady'
import { useHomeData } from '../home/useHomeData'
import AIFirstOffer from '../ai/AIFirstOffer'
import '../styles/rd-home.css'

// 홈 화면 안내는 종합 사용 설명서(Guide, /guide)로 일원화했다. 별도 홈 코치마크는 없다.

// 체험 마무리: 운동을 끝내고 돌아오면 기록 저장 원리를 정리하고 체험 데이터를 지운다.
function demoEndTour(): CoachStep[] {
  return [
    {
      target: 'history',
      title: t('home.demoEnd.savedTitle'),
      body: t('home.demoEnd.savedBody'),
    },
    {
      title: t('home.demoEnd.coreTitle'),
      body: t('home.demoEnd.coreBody'),
    },
    {
      title: t('home.demoEnd.doneTitle'),
      body: t('home.demoEnd.doneBody'),
    },
  ]
}

const AI_CHIP: Record<Exclude<AIStatus, 'checking' | 'unsupported'>, [ChipKind, 'rdh.ai.on' | 'rdh.ai.off' | 'rdh.ai.needLink' | 'rdh.ai.fail']> = {
  ready: ['ok', 'rdh.ai.on'], off: ['off', 'rdh.ai.off'], needLink: ['off', 'rdh.ai.needLink'], fail: ['fail', 'rdh.ai.fail'],
}

/** 마지막 운동(종류 무관) 뒤로 지난 날 수(오늘 = 0). 기록이 없으면 null. */
function daysSince(sessions: Session[], now: Date): number | null {
  const last = sessions.reduce<string | undefined>((a, s) => (!a || s.date > a ? s.date : a), undefined)
  if (!last) return null
  const day = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime() }
  return Math.max(0, Math.round((day(dateKey(now)) - day(dateKey(new Date(last)))) / 864e5))
}

export default function Home() {
  const [needLang] = useState(() => !hasChosenLang() && !isTourSeen(GUIDE_TOUR_ID))
  const [needGuide] = useState(() => !isTourSeen(GUIDE_TOUR_ID))
  if (needLang) return <Navigate to="/language" replace />
  if (needGuide) return <Navigate to="/guide" replace />
  // 홈은 항상 같은 뼈대(헤더·그릿·운동 시작). AI가 켜져 있으면 그 아래 카드만 AI 구성 홈으로 바뀐다.
  return <BasicHome />
}

export function BasicHome() {
  const routines = useLiveQuery(listRoutines, [], [])
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const navigate = useNavigate()
  const aiStatus = useAIStatus()
  const aiReady = aiStatus === 'ready'
  const homeData = useHomeData()

  // 진행 중인 운동(체크마다 저장됨). 운동 종료/삭제 전까지 유지된다. 홈 진입(재마운트) 때 읽는다.
  const [active] = useState<ActiveWorkout | null>(() => loadActiveWorkout())
  const hasActive = !!active && active.work.length > 0
  const resume = useClosable()
  const [resumeTo, setResumeTo] = useState<string | null>(null)
  // 진행 중인 운동이 있으면 새 시작을 막고 이어하기/삭제 후 새로 시작을 묻는다.
  function startGuarded(to: string) {
    if (hasActive) { setResumeTo(to); resume.show() }
    else navigate(to)
  }

  const demoId = getDemoRoutineId()
  const demoRoutine = demoId != null ? routines.find((r) => r.id === demoId) : undefined
  // 체험 시작 시 만든 어제 기록 1개 + 사용자가 끝낸 운동 1개 = 2개면 체험 완료
  const demoSessionCount = useLiveQuery(
    () => (demoId != null ? countSessions(demoId) : Promise.resolve(0)),
    [demoId],
    0,
  )
  const demoDone = demoRoutine != null && demoSessionCount >= 2
  // 체험 루틴(활성 플래그 + 이름 일치 떠돌이) id 집합. 내 루틴 목록·다음 차례 어디에도 안 보이게 한다.
  const demoRoutineIds = new Set(
    routines.filter((r) => r.id === demoId || [DEMO_ROUTINE_NAME, DEMO_ROUTINE_NAME_EN].includes(r.name)).map((r) => r.id),
  )

  // 기록에 영영 남은 떠돌이 체험 흔적(끝까지 안 한 체험 등)을 진입 시 한 번 자동 정리하고 알린다.
  const [demoCleaned, setDemoCleaned] = useState(false)
  useEffect(() => {
    void cleanupOrphanDemos()
      .then((n) => { if (n > 0) setDemoCleaned(true) })
      .catch(() => { /* 정리 실패는 조용히 무시 */ })
  }, [])

  // 첫 실행이면 언어를 먼저 고르게 하고(언어 게이트가 먼저), 그다음 사용법 안내를 한 번 보여준다(본 뒤로는 다시 안 뜬다).
  const [needLang] = useState(() => !hasChosenLang() && !isTourSeen(GUIDE_TOUR_ID))
  const [needGuide] = useState(() => !isTourSeen(GUIDE_TOUR_ID))
  if (needLang) return <Navigate to="/language" replace />
  if (needGuide) return <Navigate to="/guide" replace />

  const now = new Date()
  const mine = sessions.filter((s) => !demoRoutineIds.has(s.routineId))
  const myRoutineList = routines.filter((r) => !demoRoutineIds.has(r.id))
  const myRoutines = myRoutineList.length
  const next = nextRoutine(myRoutineList, mine)
  const since = daysSince(mine, now)
  const startSub = !next ? t('home.bigStart.sub') : since ? tn('rdh.start.nextAfter', since, { name: next.name }) : t('rdh.start.next', { name: next.name })
  const chip = aiStatus === 'checking' || aiStatus === 'unsupported' ? null : AI_CHIP[aiStatus]

  return (
    <div className="rdh-home">
      <AIFirstOffer workouts={mine.length} blocked={hasActive || resume.open} />
      {/* 헤더: 오늘 날짜 + AI 상태(앱에서 AI를 쓸 수 있을 때만) */}
      <div className="rdh-head m-rise" style={{ '--d': '0ms' } as CSSProperties}>
        <span className="ell rdh-date">{t('rdh.date', { md: monthDayLabel(dateKey(now)), dow: dowLabel(now.getDay()) })}</span>
        {chip && <Link to="/settings" className="rdh-ai-link m-press"><StatusChip kind={chip[0]} label={t(chip[1])} className={aiStatus === 'ready' ? 'rdh-ai-ok' : ''} /></Link>}
      </div>

      {/* 떠돌이 체험 기록 자동 정리 안내 */}
      {demoCleaned && (
        <div className="rdh-note-card m-rise">
          <span className="rdh-note-text">{t('home.demoCleaned.msg')}</span>
          <button type="button" className="rdh-btn-soft m-press nw" onClick={() => setDemoCleaned(false)}>{t('common.confirm')}</button>
        </div>
      )}

      {/* 백업 안내: 첫 자동저장 안내 또는 7일 경과 넛지 (조건 아닐 땐 안 뜸) */}
      <BackupNudge sessions={mine} now={now} />

      {/* 진행 중인 운동 (있을 때만) */}
      {hasActive && active && (() => {
        const s = activeWorkoutSummary(active)
        return (
          <button type="button" className="rdh-active m-rise m-press" onClick={() => navigate('/workout')}>
            <span className="rdh-active-txt">
              <b className="ell">{t('home.activeWorkout.title')}</b>
              <span className="ell">{t('home.activeWorkout.summary', { title: s.title, done: s.doneSets, total: s.totalSets })}</span>
            </span>
            <span className="rdh-active-go nw">{t('home.activeWorkout.resumeArrow')}</span>
          </button>
        )
      })()}

      {/* 그릿 지수(상시 노출) — 데모 제외 세션에서 파생 계산 */}
      <GritCard sessions={mine} now={now} onOpen={() => navigate('/grit')} />

      {/* 큰 시작 버튼: 항상 루틴 고르는 화면으로 간다(다음 차례 루틴이 거기서 미리 선택돼 있다) */}
      <button type="button" className="rdh-start m-sl-l m-press m-shine" style={{ '--d': '140ms' } as CSSProperties} data-tour="start-workout"
        onClick={() => startGuarded('/workout')}>
        <span className="rdh-start-txt">
          <b className="nw">{t('workout.start.title')}</b>
          <span className="ell">{startSub}</span>
        </span>
        <span className="rdh-start-go m-nudge" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M13 6l6 6-6 6" /></svg></span>
      </button>
      {/* 홈 메뉴: 루틴·기록(하단 바는 홈·식단·채팅·나 — 2026-11-22) */}
      <nav className="rdh-menu m-rise" style={{ '--d': '180ms' } as CSSProperties} aria-label={t('rdh.menu.aria')}>
        <Link to="/routines" className="rdh-menu-item m-press">
          <span className="rdh-menu-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h2M19 12h2M5 8v8M19 8v8M8 6v12M16 6v12M8 12h8" /></svg></span>
          <span className="rdh-menu-t"><b className="nw">{t('rdh.menu.routines')}</b><span className="ell">{myRoutines ? tn('rdh.menu.routinesSub', myRoutines) : t('rdh.menu.routinesNone')}</span></span>
        </Link>
        <Link to="/history" className="rdh-menu-item m-press" data-tour="history">
          <span className="rdh-menu-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg></span>
          <span className="rdh-menu-t"><b className="nw">{t('rdh.menu.history')}</b><span className="ell">{t('rdh.menu.historySub')}</span></span>
        </Link>
      </nav>

      {/* 위젯 25종(숨긴 카드만 빠짐). AI가 켜져 있으면 순서·채움을 AI가 고르고, 아니면 기본 순서로 */}
      <AIHomeSection data={homeData} ai={aiReady} />

      {/* 체험 진행 중 */}
      {demoRoutine && !demoDone && (
        <div className="rdh-demo m-rise">
          <b>{t('home.demo.title')}</b>
          <span>{t('home.demo.desc')}</span>
          <div className="rdh-demo-row">
            <button type="button" className="rdh-btn-blue m-press nw" onClick={() => navigate(`/session/${demoRoutine.id}`)}>{t('home.resume')}</button>
            <button type="button" className="rdh-btn-line m-press nw" onClick={() => void endDemo()}>{t('home.demo.quit')}</button>
          </div>
        </div>
      )}

      {/* 진행 중인 운동이 있을 때 새 시작을 누르면: 이어하기 / 삭제 후 새로 시작 */}
      {resume.open && (
        <Sheet closing={resume.closing} onClose={() => resume.hide(() => setResumeTo(null))} label={t('home.resumeSheet.title')}>
          <h2 className="rdh-sheet-title">{t('home.resumeSheet.title')}</h2>
          <p className="rdh-sheet-desc">{t('home.resumeSheet.desc')}</p>
          <button type="button" className="rdh-btn-blue big m-press nw" onClick={() => navigate('/workout')}>{t('home.resume')}</button>
          <button type="button" className="rdh-btn-ghost amber nw"
            onClick={() => { stopRestAlerts(); clearActiveWorkout(); if (resumeTo) navigate(resumeTo) }}>
            {t('home.resumeSheet.deleteAndStart')}
          </button>
        </Sheet>
      )}

      {/* 체험 완료 시에만 마무리 안내(항상 표시). 일반 홈 안내는 종합 설명서(/guide)가 담당. */}
      {demoDone && <CoachMarks key="demo-end" always tourId="demo-end" steps={demoEndTour()} onFinish={() => void endDemo()} />}
    </div>
  )
}
