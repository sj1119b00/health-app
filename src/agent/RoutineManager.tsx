import { Link } from 'react-router-dom'
import { getLang } from '../i18n'
import { AgentHomeBoundary, routineManagerTitle } from './AgentHome'
import { L } from './copy'

export default function RoutineManager() {
 const fallback = <section className="agent-home" aria-label="AI routine management">
  <header className="agent-header"><h1>{routineManagerTitle()}</h1></header>
  <p className="agent-muted">{getLang() === 'ko' ? 'AI 연결과 데이터 전송 동의 후 대화로 루틴을 생성·수정·보관할 수 있어요. 수동 루틴 관리는 언제나 사용할 수 있어요.' : 'Connect AI and consent to data sharing to create, update or archive routines in chat. Manual routine management is always available.'}</p>{/* i18n-ok: bilingual setup explanation */}
  <nav className="agent-menu"><Link to="/ai-coach">{L('connection')}</Link><Link to="/routines">{L('routines')}</Link><Link to="/routine/new">{getLang() === 'ko' ? '직접 루틴 만들기' : 'Create routine manually'}</Link></nav>{/* i18n-ok: bilingual manual entry */}
 </section>
 return <AgentHomeBoundary role="routines" fallback={fallback} />
}
