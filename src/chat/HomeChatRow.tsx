import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import './chat.css'

/**
 * 홈 "운동 시작" 아래 AI 줄: AI 상담이 무엇을 해 주는지 한 줄 설명 + 오른쪽 [채팅·만들기] 버튼.
 * AI를 쓸 수 없으면 줄 전체가 없다(빈 자리도 없음).
 */
export function HomeChatRow({ ai }: { ai: boolean }) {
  const navigate = useNavigate()
  if (!ai) return null
  return (
    <div className="rdc-home">
      <div className="rdc-home-b">
        <b className="nw">{t('rdc.home.title')}</b>
        <span>{t('rdc.home.desc')}</span>
      </div>
      <button type="button" className="rdc-home-btn m-press" aria-label={t('rdc.home.aria')} onClick={() => navigate('/ai-chat')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 18l-1 3 4-1.5A8 8 0 1 0 4 12c0 1.5.4 2.9 1 4.1" /></svg>
        {t('rdc.home.btn')}
      </button>
    </div>
  )
}
