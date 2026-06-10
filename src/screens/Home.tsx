import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { listRoutines } from '../repo'
import { hardRefresh } from '../lib/refresh'
import CoachMarks, { type CoachStep } from '../components/CoachMarks'

const HOME_TOUR: CoachStep[] = [
  {
    title: 'FitMate에 오신 걸 환영해요! 💪',
    body: '주요 기능을 30초 만에 알려드릴게요.',
  },
  {
    target: 'create',
    title: '루틴 만들기',
    body: '운동을 골라 나만의 루틴을 만들어요. 무게·횟수·세트를 자유롭게 정할 수 있어요.',
  },
  {
    target: 'recommended',
    title: '추천 루틴',
    body: '아놀드, 로니 콜먼 같은 전설적인 보디빌더 10명의 루틴이 준비돼 있어요. 버튼 하나로 내 루틴에 추가하고, 무게만 내 수준에 맞게 넣으면 끝!',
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

export default function Home() {
  const routines = useLiveQuery(listRoutines, [], [])
  const navigate = useNavigate()

  return (
    <div>
      <div className="topbar">
        <h1>FitMate</h1>
        <button className="ghost" aria-label="완전 새로고침" title="최신 버전으로 새로고침" onClick={() => void hardRefresh()}>↻</button>
        <Link to="/history"><button className="ghost" data-tour="history">기록</button></Link>
        <Link to="/settings"><button className="ghost" data-tour="settings">설정</button></Link>
      </div>

      {routines.length === 0 && (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>아직 루틴이 없어요.<br />직접 만들거나, 추천 루틴에서 가져와 보세요.</p>
        </div>
      )}

      {routines.map((r) => (
        <div className="card between" key={r.id}>
          <div>
            <div className="title-lg">{r.name}</div>
            <div className="small-muted">{r.exercises.length}개 운동</div>
          </div>
          <div className="row">
            <button className="primary small" onClick={() => navigate(`/session/${r.id}`)}>시작</button>
            <button className="small" onClick={() => navigate(`/routine/${r.id}`)}>편집</button>
          </div>
        </div>
      ))}

      <div className="spacer" />
      <Link to="/routine/new"><button className="primary block" data-tour="create">+ 루틴 만들기</button></Link>
      <div className="spacer" />
      <Link to="/recommended"><button className="block" data-tour="recommended">⭐ 유명 보디빌더 추천 루틴</button></Link>

      <CoachMarks tourId="home" steps={HOME_TOUR} />
    </div>
  )
}
