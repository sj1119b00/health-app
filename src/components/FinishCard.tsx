import { formatElapsed } from '../lib/duration'

interface Props {
  /** 저장한 운동 이름(루틴명/부위). 예: "가슴" */
  title: string
  doneSets: number
  totalVolume: number
  /** 총 운동 시간(초). 있으면 "⏱ N분"을 함께 표시. */
  durationSec?: number
  gritGain?: number
  gritScore?: number
  onHome: () => void
  onHistory: () => void
}

/** 운동 완료 화면(디자인 프레임 8): ⏱ 시간 · 완료 세트 · 총 볼륨 요약 후 홈/기록으로. */
export default function FinishCard({ title, doneSets, totalVolume, durationSec, gritGain, gritScore, onHome, onHistory }: Props) {
  void gritGain; void gritScore
  return (
    <div style={{ minHeight: '70vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 12px' }}>
      <div style={{ width: 96, height: 96, borderRadius: '50%', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 18px 36px -14px rgba(34,197,94,.45)' }}>
        <span style={{ fontSize: 48, fontWeight: 800, color: '#fff' }}>✓</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--ink)', marginTop: 24, letterSpacing: '-0.01em' }}>잘했어요!</div>
      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--muted)', marginTop: 5 }}>{title} 기록을 저장했어요</div>

      <div className="stat-grid" style={{ width: '100%', marginTop: 24 }}>
        {durationSec != null && (
          <div className="stat"><div className="v">{formatElapsed(durationSec)}</div><div className="l">운동 시간</div></div>
        )}
        <div className="stat"><div className="v">{doneSets}</div><div className="l">완료 세트</div></div>
        <div className="stat"><div className="v accent">{totalVolume.toLocaleString()}</div><div className="l">볼륨(kg)</div></div>
      </div>

      <button className="dark block" style={{ marginTop: 28 }} onClick={onHome}>홈으로</button>
      <button className="ghost" style={{ marginTop: 12 }} onClick={onHistory}>기록에서 보기</button>
    </div>
  )
}
