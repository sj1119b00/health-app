import type { CSSProperties, ReactNode } from 'react'
import '../styles/rd-me.css'

/** 나 탭 묶음(캔버스 App.dc.html 나 groups): 소제목 + 흰 카드. 묶음마다 차례로 떠오른다(--d). */
export function MeGroup({ label, delay, children, note }: { label: string; delay: number; children: ReactNode; note?: ReactNode }) {
  return (
    <section className="me-group m-rise" style={{ '--d': `${delay}ms` } as CSSProperties}>
      <span className="me-glabel nw">{label}</span>
      <div className="me-card">{children}</div>
      {note}
    </section>
  )
}

/**
 * 52px 한 줄 행: 왼쪽 이름(넘치면 말줄임), 오른쪽 값(줄바꿈 금지·최대 150px) 또는 스위치 같은 컨트롤.
 * onClick이 있으면 행 전체가 버튼, 없으면 오른쪽 컨트롤만 누른다.
 */
export function MeRow({ label, value, sub, right, onClick, expanded }: {
  label: string; value?: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; expanded?: boolean
}) {
  const body = (
    <>
      <span className="me-l">
        <span className="ell">{label}</span>
        {sub && <span className="me-sub">{sub}</span>}
      </span>
      {value !== undefined && value !== null && <span className="me-val nw">{value}</span>}
      {right}
    </>
  )
  return onClick
    ? <button type="button" className="me-row" aria-expanded={expanded} onClick={onClick}>{body}</button>
    : <div className="me-row">{body}</div>
}

/** 행 아래로 펼쳐지는 내용 */
export function MePanel({ children }: { children: ReactNode }) {
  return <div className="me-panel m-in-up">{children}</div>
}
