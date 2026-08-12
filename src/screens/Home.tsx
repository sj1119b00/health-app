import { useEffect, useState } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, countSessions, listAllSessions, listExercises } from '../repo'
import { FREE_ROUTINE_ID, type Session } from '../types'
import { computeHomeStats } from '../logic/homeStats'
import { sessionDateKey } from '../logic/calendar'
import { endDemo, getDemoRoutineId, cleanupOrphanDemos, DEMO_ROUTINE_NAME } from '../lib/demo'
import { loadActiveWorkout, clearActiveWorkout, activeWorkoutSummary, type ActiveWorkout } from '../lib/activeWorkout'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'
import { isTourSeen } from '../lib/tour'
import { hasChosenLang } from '../i18n'
import { GUIDE_TOUR_ID } from './Guide'
import GritCard from '../components/GritCard'
import BackupNudge from '../components/BackupNudge'

// 홈 화면 안내는 종합 사용 설명서(Guide, /guide)로 일원화했다. 별도 홈 코치마크는 없다.

// 체험 마무리: 운동을 끝내고 돌아오면 기록 저장 원리를 정리하고 체험 데이터를 지운다.
const DEMO_END_TOUR: CoachStep[] = [
  {
    target: 'history',
    title: '기록이 저장됐어요 ✅',
    body: '방금 끝낸 운동이 기록 화면에 저장됐어요. 앞으로 모든 운동이 이렇게 자동으로 기록돼요.',
  },
  {
    title: '핵심은 기록이에요 📒',
    body: '운동할 때마다 이렇게 자동으로 기록돼요. 기록이 쌓이면, 다음에 운동을 시작할 때 앱이 알맞은 무게를 먼저 제안해줘요. 그대로 시작할지 원래 무게로 할지는 그때 고르면 돼요.',
  },
  {
    title: '체험 끝! 🎉',
    body: '완료를 누르면 체험용 루틴과 기록은 깨끗이 삭제돼요. 이제 진짜 내 루틴으로 시작해 보세요!',
  },
]

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const exercises = useLiveQuery(listExercises, [], [])
  const navigate = useNavigate()

  // 진행 중인 운동(체크마다 저장됨). 운동 종료/삭제 전까지 유지된다. 홈 진입(재마운트) 때 읽는다.
  const [active] = useState<ActiveWorkout | null>(() => loadActiveWorkout())
  const hasActive = !!active && active.work.length > 0
  const [resumeTo, setResumeTo] = useState<string | null>(null)
  // 진행 중인 운동이 있으면 새 시작을 막고 이어하기/삭제 후 새로 시작을 묻는다.
  function startGuarded(to: string) {
    if (hasActive) setResumeTo(to)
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
  // 체험 루틴(활성 플래그 + 이름 일치 떠돌이) id 집합. 내 루틴 목록·주간 요약 어디에도 안 보이게 한다.
  const demoRoutineIds = new Set(
    routines.filter((r) => r.id === demoId || r.name === DEMO_ROUTINE_NAME).map((r) => r.id),
  )

  // 기록에 영영 남은 떠돌이 체험 흔적(끝까지 안 한 체험 등)을 진입 시 한 번 자동 정리하고 알린다.
  const [demoCleaned, setDemoCleaned] = useState(false)
  useEffect(() => {
    void cleanupOrphanDemos()
      .then((n) => { if (n > 0) setDemoCleaned(true) })
      .catch(() => { /* 정리 실패는 조용히 무시 */ })
  }, [])

  const now = new Date()
  const exNameById = (eid: number) => exercises.find((e) => e.id === eid)?.name ?? '운동'
  const routineNameById = (rid: number) => (rid === FREE_ROUTINE_ID ? '자유 운동' : routines.find((r) => r.id === rid)?.name ?? '운동')
  const stats = computeHomeStats(sessions.filter((s) => !demoRoutineIds.has(s.routineId)), routineNameById, exNameById, now)
  const { daysWorked, sets, days } = stats
  const deltaLabel = (cur: number, prev: number) => (cur === prev ? '±0' : cur > prev ? `+${cur - prev}` : `${cur - prev}`)
  const hasPrev = stats.prevDaysWorked > 0 || stats.prevSets > 0

  // 첫 실행이면 언어를 먼저 고르게 하고(언어 게이트가 먼저), 그다음 사용법 안내를 한 번 보여준다(본 뒤로는 다시 안 뜬다).
  const [needLang] = useState(() => !hasChosenLang() && !isTourSeen(GUIDE_TOUR_ID))
  const [needGuide] = useState(() => !isTourSeen(GUIDE_TOUR_ID))
  if (needLang) return <Navigate to="/language" replace />
  if (needGuide) return <Navigate to="/guide" replace />

  const WD = ['일', '월', '화', '수', '목', '금', '토']
  const dateLabel = `${now.getMonth() + 1}월 ${now.getDate()}일`
  const todayWd = WD[now.getDay()]
  // 최근 기록: 데모 제외, 최신순 3개
  const recent = sessions
    .filter((s) => !demoRoutineIds.has(s.routineId))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
  const doneSetCount = (s: Session) =>
    s.entries.reduce((a, e) => a + e.sets.filter((x) => x.status !== 'skipped').length, 0)

  return (
    <div>
      {/* 헤더: 로고 + 오늘 날짜 */}
      <div className="between" style={{ marginBottom: 18 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
          <img src="/icon-192.png" alt="FitMate" width={30} height={30} style={{ borderRadius: 8, display: 'block', flex: '0 0 auto' }} />
          <span className="num-font" style={{ fontSize: 21, fontWeight: 900, letterSpacing: '-.01em', color: 'var(--ink)' }}>FitMate</span>
        </span>
        <div style={{ textAlign: 'right', lineHeight: 1.15 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>{dateLabel}</div>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--slate-400)' }}>{todayWd}</div>
        </div>
      </div>

      {/* 떠돌이 체험 기록 자동 정리 안내 */}
      {demoCleaned && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <span style={{ fontSize: 18 }}>🧪</span>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--slate-600)' }}>
            남아있던 체험용 루틴과 기록을 정리했어요.
          </span>
          <button className="hchip muted-chip" onClick={() => setDemoCleaned(false)}>확인</button>
        </div>
      )}

      {/* 백업 안내: 첫 자동저장 안내 또는 7일 경과 넛지 (조건 아닐 땐 안 뜸) */}
      <BackupNudge sessions={sessions.filter((s) => !demoRoutineIds.has(s.routineId))} now={now} />

      {/* 진행 중인 운동 (있을 때만) */}
      {hasActive && active && (() => {
        const s = activeWorkoutSummary(active)
        return (
          <button className="routine-row" onClick={() => navigate('/workout')}
            style={{ marginBottom: 14, borderColor: 'var(--accent)' }}>
            <span>
              <span className="rr-name" style={{ display: 'block' }}>진행 중인 운동</span>
              <span className="rr-sub" style={{ display: 'block' }}>{s.title} · {s.doneSets}/{s.totalSets} 세트</span>
            </span>
            <span className="rr-go">이어하기 ▶</span>
          </button>
        )
      })()}

      {/* 그릿 지수(홈 최상단·상시 노출) — 데모 제외 세션에서 파생 계산 */}
      <GritCard sessions={sessions.filter((s) => !demoRoutineIds.has(s.routineId))} now={now} onOpen={() => navigate('/grit')} />

      {/* 큰 시작 액션 (맨 위) */}
      <button className="bigstart" data-tour="start-workout" onClick={() => startGuarded('/workout')} style={{ marginBottom: 14 }}>
        <span className="play">
          <span style={{ width: 0, height: 0, borderLeft: '20px solid #fff', borderTop: '12px solid transparent', borderBottom: '12px solid transparent', marginLeft: 5 }} />
        </span>
        <span>
          <span className="bs-title" style={{ display: 'block' }}>운동 시작</span>
          <span className="bs-sub" style={{ display: 'block' }}>루틴을 고르거나 그때그때 기록해요</span>
        </span>
      </button>

      {/* 이번 주 요약(밝은 카드) */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="between">
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>이번 주</span>
          <Link to="/stats" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', padding: '12px 10px', margin: '-12px -10px', display: 'inline-block' }}>추이 보기 ›</Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28, margin: '12px 0 16px' }}>
          <div>
            <div className="num-font" style={{ fontSize: 34, fontWeight: 900, color: 'var(--ink)', lineHeight: 1 }}>{daysWorked}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginTop: 3 }}>운동한 날{hasPrev && <span className="faint"> · {deltaLabel(daysWorked, stats.prevDaysWorked)}</span>}</div>
          </div>
          <div>
            <div className="num-font" style={{ fontSize: 34, fontWeight: 900, color: 'var(--accent)', lineHeight: 1 }}>{sets}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginTop: 3 }}>기록 세트{hasPrev && <span className="faint"> · {deltaLabel(sets, stats.prevSets)}</span>}</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {days.map((d, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: d.worked ? 'var(--accent)' : '#fff', border: d.worked ? 'none' : '1.5px solid var(--border)' }} />
              <span style={{ fontSize: 10, fontWeight: d.isToday ? 700 : 600, color: d.isToday ? 'var(--accent)' : 'var(--slate-400)' }}>{d.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 최근 기록 */}
      {recent.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div className="between" style={{ margin: '4px 2px 10px' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-600)' }}>최근 기록</span>
            <Link to="/history" style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', padding: '12px 10px', margin: '-12px -10px', display: 'inline-block' }}>전체 보기 ›</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {recent.map((s) => {
              const dt = new Date(s.date)
              return (
                <button key={s.id} className="routine-row" onClick={() => navigate(`/history?date=${sessionDateKey(s.date)}`)}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                    <span style={{ textAlign: 'center', flex: '0 0 auto', width: 26 }}>
                      <span className="num-font" style={{ display: 'block', fontSize: 19, fontWeight: 800, color: 'var(--ink)', lineHeight: 1 }}>{dt.getDate()}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--slate-400)' }}>{WD[dt.getDay()]}</span>
                    </span>
                    <span style={{ minWidth: 0 }}>
                      <span className="rr-name" style={{ display: 'block' }}>{routineNameById(s.routineId)}</span>
                      <span className="rr-sub" style={{ display: 'block' }}>{s.entries.length}개 운동 · {doneSetCount(s)}세트</span>
                    </span>
                  </span>
                  <span style={{ color: 'var(--faint)', fontWeight: 700, fontSize: 18, flex: '0 0 auto' }}>›</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 지난주 대비 무게 변화(중립 데이터, 확정 기능이라 홈 유지) */}
      {exercises.length > 0 && stats.exerciseChanges.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--slate-600)', marginBottom: 8 }}>지난주 대비 무게 변화</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {stats.exerciseChanges.slice(0, 5).map((c, i) => (
              <div className="between" key={`${c.name}-${i}`}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--slate-700)' }}>{c.name}</span>
                <span className="num-font" style={{ fontSize: 13, fontWeight: 700, color: 'var(--slate-500)' }}>{c.prev}kg → {c.cur}kg</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 체험 진행 중 */}
      {demoRoutine && !demoDone && (
        <div className="card">
          <div className="title-lg">🧪 사용법 체험 진행 중</div>
          <div className="small-muted">체험 루틴으로 운동을 끝까지 진행해 보세요. 끝나면 자동으로 정리돼요.</div>
          <div className="spacer" />
          <div className="row">
            <button className="primary grow" onClick={() => navigate(`/session/${demoRoutine.id}`)}>이어하기</button>
            <button onClick={() => void endDemo()}>체험 그만두기</button>
          </div>
        </div>
      )}

      {/* 진행 중인 운동이 있을 때 새 시작을 누르면: 이어하기 / 삭제 후 새로 시작 */}
      {resumeTo && (
        <div className="sheet-backdrop" onClick={() => setResumeTo(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="title-lg" style={{ marginBottom: 6 }}>진행 중인 운동이 있습니다</div>
            <p className="muted" style={{ margin: '0 0 16px' }}>이어서 할까요, 아니면 지우고 새로 시작할까요?</p>
            <button className="primary block" onClick={() => navigate('/workout')}>이어하기</button>
            <button className="ghost block" style={{ marginTop: 6, color: 'var(--amber)', fontWeight: 700 }}
              onClick={() => { clearActiveWorkout(); navigate(resumeTo) }}>
              진행 중 운동 삭제 후 새로 시작
            </button>
          </div>
        </div>
      )}

      {/* 체험 완료 시에만 마무리 안내(항상 표시). 일반 홈 안내는 종합 설명서(/guide)가 담당. */}
      {demoDone && <CoachMarks key="demo-end" always tourId="demo-end" steps={DEMO_END_TOUR} onFinish={() => void endDemo()} />}
    </div>
  )
}
