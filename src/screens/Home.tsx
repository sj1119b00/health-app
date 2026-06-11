import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines, countSessions } from '../repo'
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
    body: '바로 운동을 시작하세요. 미리 만든 루틴을 가져올 수도 있고, 루틴 없이 그때그때 한 운동을 바로바로 기록할 수도 있어요.',
  },
  {
    target: 'create',
    title: '루틴 만들기',
    body: '자주 하는 운동 묶음을 루틴으로 만들어 두면, 운동 시작할 때 한 번에 가져올 수 있어요. 무게·횟수·세트도 자유롭게 정해요.',
  },
  {
    target: 'recommended',
    title: '추천 루틴',
    body: '아놀드, 로니 콜먼, 박재훈 같은 유명 보디빌더들의 루틴이 준비돼 있어요. 버튼 하나로 내 루틴에 추가하고, 무게만 내 수준에 맞게 넣으면 끝!',
  },
  {
    target: 'history',
    title: '기록',
    body: '운동을 마칠 때마다 자동으로 기록돼요. 지난 운동을 한눈에 볼 수 있어요.',
  },
  {
    target: 'settings',
    title: '설정',
    body: '휴식 시간, AI 루틴 가져오기, 데이터 백업은 여기서 해요. 이 안내를 다시 보고 싶을 때도 설정에서 켤 수 있어요.',
  },
]

// 체험 마무리: 운동을 끝내고 돌아오면 기록·자동 제안 원리를 정리하고 체험 데이터를 지운다.
const DEMO_END_TOUR: CoachStep[] = [
  {
    target: 'history',
    title: '기록이 저장됐어요 ✅',
    body: '방금 끝낸 운동이 기록 화면에 저장됐어요. 앞으로 모든 운동이 이렇게 자동으로 기록돼요.',
  },
  {
    title: '다음엔 더 무겁게 📈',
    body: '다음에 같은 루틴을 시작하면 방금 기록을 바탕으로 무게를 다시 계산해서 제안해요. 운동할수록 목표가 따라 올라가는 것, 이게 FitMate의 핵심이에요!',
  },
  {
    title: '체험 끝! 🎉',
    body: '완료를 누르면 체험용 루틴과 기록은 깨끗이 삭제돼요. 이제 진짜 내 루틴으로 시작해 보세요!',
  },
]

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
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

  async function tryDemo() {
    const id = await startDemo()
    navigate(`/session/${id}`)
  }

  return (
    <div>
      <div className="topbar">
        <h1>FitMate</h1>
        <button className="ghost" aria-label="완전 새로고침" title="최신 버전으로 새로고침" onClick={() => void hardRefresh()}>↻</button>
        <Link to="/history"><button className="ghost" data-tour="history">기록</button></Link>
        <Link to="/settings"><button className="ghost" data-tour="settings">설정</button></Link>
      </div>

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

      <button className="primary block" data-tour="start-workout" style={{ minHeight: 60, fontSize: '1.15rem' }}
        onClick={() => navigate('/workout')}>
        ▶ 운동 시작
      </button>
      <p className="small-muted" style={{ marginTop: 8, marginBottom: 18 }}>
        바로 시작해서 루틴을 가져오거나, 루틴 없이 그때그때 한 운동을 기록할 수 있어요.
      </p>

      {myRoutines.length === 0 && !demoRoutine && (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>아직 루틴이 없어요.<br />운동 시작을 눌러 바로 기록하거나, 루틴을 만들어 두면 운동할 때 가져올 수 있어요.</p>
          <div className="spacer" />
          <button className="block" onClick={() => void tryDemo()}>🧪 1분 체험으로 사용법 배우기</button>
        </div>
      )}

      {myRoutines.length > 0 && <h2>내 루틴</h2>}
      {myRoutines.map((r) => (
        <div className="card between" key={r.id}>
          <div>
            <div className="title-lg">{r.name}</div>
            <div className="small-muted">{r.exercises.length}개 운동</div>
          </div>
          <div className="row">
            <button className="primary small" onClick={() => navigate(`/workout?routine=${r.id}`)}>시작</button>
            <button className="small" onClick={() => navigate(`/routine/${r.id}`)}>편집</button>
          </div>
        </div>
      ))}

      <div className="spacer" />
      <Link to="/routine/new"><button className="block" data-tour="create">+ 루틴 만들기</button></Link>
      <div className="spacer" />
      <Link to="/recommended"><button className="block" data-tour="recommended">⭐ 유명 보디빌더 추천 루틴</button></Link>

      {/* key 분리: 같은 자리의 CoachMarks가 props만 갈아끼워지면 visible 초기값이 유지되므로 강제 재마운트 */}
      {demoDone
        ? <CoachMarks key="demo-end" always tourId="demo-end" steps={DEMO_END_TOUR} onFinish={() => void endDemo()} />
        : <CoachMarks key="home" tourId="home" steps={HOME_TOUR} />}
    </div>
  )
}
