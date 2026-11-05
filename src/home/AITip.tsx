import { useEffect, useState } from 'react'
import { getLang, t } from '../i18n'
import { dateKey } from '../logic/calendar'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { collectAgentContext } from '../agent/facts'
import { clearAIError, loadAIError, recordAIError } from '../ai/lastError'
import { loadTip, saveTip, tipKey } from './homeTip'
import type { HomeData } from './widgets'

/** 이번 앱 실행에서 실패한 캐시 키 — 홈을 열 때마다 다시 부르지 않는다(앱을 다시 켜거나 새 기록·다음 날이면 다시 시도) */
const failed = new Set<string>()
/** 받는 중인 요청 — 홈을 떠났다 돌아와도 같은 키면 이어서 기다린다(네이티브 호출은 끊어도 끝까지 가므로 다시 부르지 않는다) */
const inflight = new Map<string, Promise<string>>()

function ask(key: string, lang: 'ko' | 'en', provider: Provider): Promise<string> {
  let job = inflight.get(key)
  if (!job) {
    const service = new AgentService(provider)
    job = collectAgentContext()
      .then((ctx) => service.homeTip(ctx, lang))
      .then((text) => {
        saveTip(key, text)
        if (loadAIError()?.where === 'tip') clearAIError()
        return text
      }, (e: unknown) => {
        failed.add(key)
        recordAIError('tip', e)
        throw e
      })
      .finally(() => { inflight.delete(key); service.dispose() })
    inflight.set(key, job)
  }
  return job
}

/**
 * 홈 "운동 시작" 아래 AI 한두 줄 분석. AI를 쓸 수 없으면(웹·잠금 빌드·동의 안 함·연결 안 됨) 아무것도 그리지 않는다.
 * 하루 한 번, 또는 새 운동을 기록하면 새로 받는다(그 전엔 기기에 둔 문장). 받는 동안엔 상태 문구만, 실패·빈 응답이면 숨긴다(원인은 설정 › AI).
 */
export function AITip({ data, ai, provider = nativeProvider }: { data: HomeData; ai: boolean; provider?: Provider }) {
  const lang = getLang()
  const lastWorkoutAt = data.sessions.reduce<string | undefined>((a, s) => (!a || s.date > a ? s.date : a), undefined)
  const key = tipKey(dateKey(data.now), lastWorkoutAt, lang)
  const cached = loadTip(key)
  // 이 키로 받은 결과(text = null이면 실패)
  const [done, setDone] = useState<{ key: string; text: string | null } | null>(null)
  const loaded = data.loaded !== false

  useEffect(() => {
    // 기록을 다 읽은 뒤에만 — 빈 기록으로 "기록 없음" 문장을 받지 않게
    if (!ai || !loaded || cached || failed.has(key)) return
    let alive = true
    ask(key, lang, provider).then(
      (text) => { if (alive) setDone({ key, text }) },
      () => { if (alive) setDone({ key, text: null }) })
    return () => { alive = false }
  }, [ai, loaded, key, cached, lang, provider])

  const text = cached ?? (done?.key === key ? done.text : null)
  // 받는 중 = 캐시도 결과도 없고 이번 실행에서 실패하지 않은 키
  const pending = !text && !failed.has(key) && done?.key !== key
  if (!ai || !loaded || (!text && !pending)) return null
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
