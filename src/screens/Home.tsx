import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, countSessions, listAllSessions } from '../repo'
import { FREE_ROUTINE_ID, type Session } from '../types'
import { hardRefresh } from '../lib/refresh'
import { startDemo, endDemo, getDemoRoutineId } from '../lib/demo'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'

const HOME_TOUR: CoachStep[] = [
  {
    title: 'FitMate에 오신 걸 환영해요! 💪',
    body: '주요 기능을 30초 만에 알려드릴게요.',
  },
  {
    target: 'start-workout',
    title: '운동 시작',
    body: '누르면 내 루틴 목록이 나와요. 골라서 시작하거나, 루틴 없이 그때그때 한 운동을 바로바로 기록할 수도 있어요.',
  },
  {
    target: 'create',
    title: '루틴 만들기',
    body: '자주 하는 운동 묶음을 루틴으로 만들어 두면, 운동 시작할 때 한 번에 가져올 수 있어요. 무게·횟수·세트도 자유롭게 정해요.',
  },
  {
    target: 'history',
    title: '기록',
    body: '운동을 마칠 때마다 자동으로 기록돼요. 지난 운동을 한눈에 볼 수 있어요.',
  },
  {
    target: 'settings',
    title: '설정',
    body: '루틴 관리(이름 변경·수정·삭제), 휴식 시간, AI 루틴 가져오기, 데이터 백업은 여기서 해요. 이 안내를 다시 보고 싶을 때도 설정에서 켤 수 있어요.',
  },
]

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

const DOW = ['월', '화', '수', '목', '금', '토', '일']

/** 이번 주 월요일 0시 (로컬). */
function startOfWeek(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dow = (d.getDay() + 6) % 7 // 월=0 … 일=6
  d.setDate(d.getDate() - dow)
  return d
}

/** 세션의 비건너뜀 세트 수. */
function sessionSetCount(s: Session): number {
  return s.entries.reduce((a, e) => a + e.sets.filter((x) => x.status !== 'skipped').length, 0)
}

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
  const sessions = useLiveQuery(listAllSessions, [], [])
  const navigate = useNavigate()

  const demoId = getDemoRoutineId()
  const demoRoutine = demoId != null ? routines.find((r) => r.id === demoId) : undefined
  // 체험 시작 시 만든 어제 기록 1개 + 사용자가 끝낸 운동 1개 = 2개면 체험 완료
  const demoSessionCount = useLiveQuery(
    () => (demoId != null ? countSessions(demoId) : Promise.resolve(0)),
    [demoId],
    0,
  )
  const demoDone = demoRoutine != null && demoSessionCount >= 2
  const myRoutines = routines.filter((r) => r.id !== demoId)

  // 루틴 id → 이름 (라벨용). 자유 운동/삭제된 루틴 처리.
  const routineName = (id: number) =>
    id === FREE_ROUTINE_ID ? '자유 운동' : routines.find((r) => r.id === id)?.name ?? '(삭제된 루틴)'

  // ── 이번 주 요약 ─────────────────────────────────
  const now = new Date()
  const weekStart = startOfWeek(now)
  const weekSessions = sessions.filter((s) => new Date(s.date) >= weekStart)
  // 운동한 날: 이번 주에 세션이 있는 서로 다른 날(로컬) 수
  const workedDays = new Set(
    weekSessions.map((s) => {
      const d = new Date(s.date)
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    }),
  )
  const weekSetTotal = weekSessions.reduce((a, s) => a + sessionSetCount(s), 0)
  // 월요일 시작 7칸 중 운동한 요일 인덱스(0=월) 집합
  const todayIdx = (now.getDay() + 6) % 7
  const workedDow = new Set(
    weekSessions.map((s) => {
      const d = new Date(s.date)
      const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate())
      return Math.floor((midnight.getTime() - weekStart.getTime()) / 86400000)
    }),
  )

  // ── 최근 기록 (최대 3개) ─────────────────────────
  const recent = [...sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)

  async function tryDemo() {
    const id = await startDemo()
    navigate(`/session/${id}`)
  }

  return (
    <div>
      {/* 헤더: 로고 배지 + 워드마크 + 기록·설정 + 조용한 새로고침 */}
      <div className="between" style={{ marginBottom: 22 }}>
        <div className="row" style={{ gap: 8 }}>
          <div
            aria-hidden
            style={{
              width: 26, height: 26, borderRadius: 7, background: 'var(--accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <div style={{ width: 2.5, height: 9, background: '#fff', borderRadius: 1 }} />
              <div style={{ width: 6, height: 2, background: '#fff' }} />
              <div style={{ width: 2.5, height: 9, background: '#fff', borderRadius: 1 }} />
            </div>
          </div>
          <span style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 22, letterSpacing: '-0.01em', color: 'var(--ink)' }}>
            FitMate
          </span>
        </div>
        <div className="row" style={{ gap: 7 }}>
          <button
            className="ghost"
            aria-label="완전 새로고침"
            title="최신 버전으로 새로고침"
            onClick={() => void hardRefresh()}
            style={{ minHeight: 0, padding: 6, color: 'var(--slate-400)', fontSize: 16 }}
          >↻</button>
          <Link to="/history"><span className="hchip" data-tour="history">기록</span></Link>
          <Link to="/settings"><span className="hchip muted-chip" data-tour="settings">설정</span></Link>
        </div>
      </div>

      {/* 이번 주 요약 (파란 카드) */}
      <div
        style={{
          background: 'var(--accent)', borderRadius: 22, padding: 22, marginBottom: 16,
          boxShadow: '0 16px 30px -16px rgba(37,99,235,.6)',
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.75)', marginBottom: 14 }}>이번 주</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20, marginBottom: 20 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 40, color: '#fff', lineHeight: 1 }}>{workedDays.size}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.75)', marginTop: 3 }}>운동한 날</div>
          </div>
          <div style={{ width: 1, height: 40, background: 'rgba(255,255,255,.22)' }} />
          <div>
            <div style={{ fontFamily: 'var(--font-num)', fontWeight: 900, fontSize: 40, color: 'var(--accent-soft)', lineHeight: 1 }}>{weekSetTotal}</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.75)', marginTop: 3 }}>기록 세트</div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          {DOW.map((label, i) => {
            const worked = workedDow.has(i)
            const isToday = i === todayIdx
            return (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7 }}>
                <div
                  style={{
                    width: 30, height: 30, borderRadius: 9,
                    background: worked ? '#fff' : 'transparent',
                    border: `1.5px solid ${worked ? '#fff' : isToday ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.34)'}`,
                  }}
                />
                <span style={{ fontSize: 10, fontWeight: 600, color: isToday ? '#fff' : 'rgba(255,255,255,.7)' }}>{label}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* 체험 진행 중 카드 */}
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

      {/* 운동 시작 (큰 파란 카드) */}
      <button
        data-tour="start-workout"
        onClick={() => navigate('/workout')}
        style={{
          width: '100%', textAlign: 'left', border: 'none',
          background: 'var(--accent)', borderRadius: 18, padding: '19px 22px', marginBottom: 24,
          display: 'flex', alignItems: 'center', gap: 15,
          boxShadow: '0 14px 28px -14px rgba(37,99,235,.5)', minHeight: 0,
        }}
      >
        <div
          aria-hidden
          style={{
            width: 48, height: 48, borderRadius: '50%', background: 'rgba(255,255,255,.24)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto',
          }}
        >
          <div style={{ width: 0, height: 0, borderLeft: '17px solid #fff', borderTop: '10px solid transparent', borderBottom: '10px solid transparent', marginLeft: 4 }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#fff' }}>운동 시작</div>
          <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.92)' }}>루틴을 고르거나 그때그때 기록해요</div>
        </div>
      </button>

      {/* 루틴이 하나도 없을 때: 1분 체험 안내 */}
      {myRoutines.length === 0 && !demoRoutine && (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>아직 루틴이 없어요.<br />운동 시작을 눌러 바로 기록하거나, 루틴을 만들어 두면 운동할 때 가져올 수 있어요.</p>
          <div className="spacer" />
          <button className="block" onClick={() => void tryDemo()}>🧪 1분 체험으로 사용법 배우기</button>
        </div>
      )}

      {/* 최근 기록 */}
      {recent.length > 0 && (
        <>
          <div className="between" style={{ marginBottom: 11 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)' }}>최근 기록</span>
            <Link to="/history" style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none' }}>전체 보기</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {recent.map((s) => {
              const d = new Date(s.date)
              return (
                <Link
                  key={s.id}
                  to="/history"
                  style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 13, background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 15, padding: '14px 16px' }}
                >
                  <div style={{ textAlign: 'center', flex: '0 0 auto' }}>
                    <div style={{ fontFamily: 'var(--font-num)', fontWeight: 800, fontSize: 18, color: 'var(--ink)', lineHeight: 1 }}>{d.getDate()}</div>
                    <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--muted)' }}>{DOW[(d.getDay() + 6) % 7]}</div>
                  </div>
                  <div style={{ width: 1, height: 30, background: 'var(--border)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{routineName(s.routineId)}</div>
                    <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted)' }}>{s.entries.length}개 운동 · {sessionSetCount(s)}세트</div>
                  </div>
                  <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--faint)' }}>›</span>
                </Link>
              )
            })}
          </div>
        </>
      )}

      <div className="spacer" />
      <Link to="/routine/new"><button className="block" data-tour="create">+ 루틴 만들기</button></Link>

      {/* key 분리: 같은 자리의 CoachMarks가 props만 갈아끼워지면 visible 초기값이 유지되므로 강제 재마운트 */}
      {demoDone
        ? <CoachMarks key="demo-end" always tourId="demo-end" steps={DEMO_END_TOUR} onFinish={() => void endDemo()} />
        : <CoachMarks key="home" tourId="home" steps={HOME_TOUR} />}
    </div>
  )
}
