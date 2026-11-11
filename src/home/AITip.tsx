import { t } from '../i18n'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { useAITip } from './useAITip'
import type { HomeData } from './widgets'

/** 한 줄 분석 상자(받는 중이면 상태 문구만) */
export function AITipBody({ text }: { text: string | null }) {
  return (
    <section className="rdh-tip" aria-label={t('rdh.tip.label')} aria-busy={!text}>
      <div className="rdh-tip-head">
        <span className="rdh-tip-label nw">{t('rdh.tip.label')}</span>
        <span className="rdh-tip-when ell">{t('rdh.tip.when')}</span>
      </div>
      {text
        ? <p key="text" className="rdh-tip-text">{text}</p>
        : <p key="wait" className="rdh-tip-text wait" role="status">{t('rdh.tip.loading')}</p>}
    </section>
  )
}

export function AITip({ data, ai, provider = nativeProvider }: { data: HomeData; ai: boolean; provider?: Provider }) {
  const tip = useAITip(data, ai, provider)
  return tip.visible ? <AITipBody text={tip.text} /> : null
}
