import { useState } from 'react'
import { t, type MsgKey } from '../i18n'
import { Loader } from '../components/rd/Loader'
import { pickLoader } from '../components/rd/loaderPick'
import type { ChatTurn, WaitStep } from './session'
import { readList } from './labels'

/** 로딩 그림의 직전 종류는 모듈 단위로 기억한다 — 화면을 다시 열어도 같은 그림이 연달아 나오지 않게(스펙 5.2) */
let lastLoader = -1
const TIPS = 5

const OK = <span className="rdc-ok" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
const sec = (ms: number) => t('rdc.sec', { n: Math.max(0, Math.floor(ms / 1000)) })

function label(s: WaitStep): string {
  switch (s.key) {
    case 'pack': return t(s.state === 'cur' ? 'rdc.step.packCur' : 'rdc.step.pack')
    case 'queue': return s.ahead === 'chat' ? t('rdc.step.queueSelf') : t('rdc.step.queue', { job: t(`rdc.job.${s.ahead ?? 'home'}` as MsgKey) })
    case 'send': return t(s.state === 'cur' ? 'rdc.step.sendCur' : 'rdc.step.send')
    case 'writing': return t('rdc.step.writing', { n: s.blocks ?? 0 })
    default: return t(`rdc.step.${s.key}` as MsgKey)
  }
}
/** 오른쪽 숫자: 기다리는 단계는 실제 경과 초(진행률 막대는 없다 — 끝나는 시점을 모르니까) */
function value(s: WaitStep, now: number): string {
  if (s.key === 'send' || s.key === 'queue' || s.key === 'repair') return sec((s.end ?? now) - s.at)
  return ''
}

/**
 * "기록을 읽는 중" 카드(스펙 5.2 단계표): 코드가 실제로 들어간 단계만 켜고, 끝나면 체크.
 * 답을 기다리는 동안엔 실제로 보낸 것 요약 + 로딩 그림(15종, 직전과 다르게) + "팁"(상태 문구와 구분).
 */
export function WaitCard({ turn, now }: { turn: ChatTurn; now: number }) {
  const [loader] = useState(() => { const k = pickLoader(lastLoader); lastLoader = k; return k })
  const cur = turn.steps.find((s) => s.state === 'cur')
  const waiting = !!cur && ['send', 'created', 'writing', 'repair'].includes(cur.key)
  const sendAt = turn.steps.find((s) => s.key === 'send')?.at ?? now
  const tip = Math.floor(Math.max(0, now - sendAt) / 5000) % TIPS
  return (
    <div className="rdc-wait" aria-busy="true">
      <div className="rdc-scan" aria-hidden="true"><i /></div>
      <span className="rdc-wait-t">{t('rdc.wait.title')}</span>
      <ol className="rdc-steps" aria-live="polite">
        {turn.steps.map((s) => (
          <li key={s.key} className="rdc-step" aria-current={s.state === 'cur' ? 'step' : undefined}>
            {s.state === 'done' ? OK : <span className="rdc-dot" aria-hidden="true" />}
            <span className="rdc-step-l">
              <span className="ell">{label(s)}</span>
              {s.key === 'pack' && s.state === 'done' && <span className="rdc-sent" style={{ display: 'block' }}>{readList(turn.counts).join(' · ')}</span>}
            </span>
            <span className="rdc-step-v">{value(s, now)}</span>
          </li>
        ))}
      </ol>
      {waiting && <>
        <span className="rdc-sent">{t('rdc.sent', { list: readList(turn.counts, true).join(t('rdc.listSep')) })}</span>
        <Loader kind={loader} />
        <p key={tip} className="rdc-tip"><span className="rdc-tip-k nw">{t('rdo.tip')}</span><span>{t(`rdo.tip.${tip}` as MsgKey)}</span></p>
      </>}
    </div>
  )
}
