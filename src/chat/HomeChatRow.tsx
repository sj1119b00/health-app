import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { AITipBody } from '../home/AITip'
import { useAITip } from '../home/useAITip'
import type { HomeData } from '../home/widgets'
import type { Provider } from '../ai/controller'
import * as nativeProvider from '../lib/chatgptNative'
import { chatHintSeen } from './flags'
import './chat.css'

/**
 * 홈 "운동 시작" 아래 AI 줄(스펙 12장, 캔버스 ChatEntry.dc.html): 한 줄 분석 상자 오른쪽에 [상담] 버튼.
 * 분석을 받는 중이거나 실패해서 숨겨져도 [상담] 버튼은 같은 자리에 남는다. AI를 쓸 수 없으면 줄 전체가 없다(빈 자리도 없음).
 * 처음 한 번은 버튼 옆에 "기록을 보고 그래프로 설명해 줘요"(상담을 한 번 열면 사라진다).
 */
export function HomeChatRow({ data, ai, provider = nativeProvider }: { data: HomeData; ai: boolean; provider?: Provider }) {
  const tip = useAITip(data, ai, provider)
  const navigate = useNavigate()
  const [hint] = useState(() => !chatHintSeen())
  if (!ai) return null
  return (
    <div className={`rdc-home${tip.visible ? '' : ' solo'}`}>
      {tip.visible && <AITipBody text={tip.text} />}
      <button type="button" className="rdc-home-btn m-press" aria-label={t('rdc.home.aria')} onClick={() => navigate('/ai-chat')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 18l-1 3 4-1.5A8 8 0 1 0 4 12c0 1.5.4 2.9 1 4.1" /></svg>
        {t('rdc.home.btn')}
      </button>
      {hint && <span className="rdc-home-hint">{t('rdc.home.hint')}</span>}
    </div>
  )
}
