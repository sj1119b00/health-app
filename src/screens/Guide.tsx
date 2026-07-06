import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { markTourSeen } from '../lib/tour'
import { startDemo } from '../lib/demo'
import { getSettings, saveSettings } from '../repo'
import RecommendBodyLogToggles from '../components/RecommendBodyLogToggles'
import type { Settings } from '../types'

/** 첫 실행 때 한 번만 자동으로 뜨는 온보딩(재열람 메뉴 없음). 화면별 사용법은 코치마크가 담당. */
export const GUIDE_TOUR_ID = 'app-guide'

const TOTAL = 4 // 소개 → 3단계 → 저장 → 초기설정

const FLOW: { badge: string; title: string; sub: string; done?: boolean }[] = [
  { badge: '1', title: '운동 시작', sub: '루틴을 고르거나 그냥 시작해요' },
  { badge: '2', title: '세트 체크', sub: '무게·횟수만 맞추고 ✓ 한 번' },
  { badge: '✓', title: '종료 · 자동 저장', sub: '기록은 알아서 달력에 쌓여요', done: true },
]

const headline: React.CSSProperties = { margin: 0, fontWeight: 900, color: 'var(--ink)', letterSpacing: '-.02em' }
const sub: React.CSSProperties = { fontSize: 14, fontWeight: 500, color: 'var(--muted)', lineHeight: 1.6 }

export default function Guide() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)

  // 초기 설정(무게·횟수 추천 / 체성분 입력) — 마지막 단계에서. 토글 즉시 저장.
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => { void getSettings().then(setSettings) }, [])
  function patchSettings(patch: Partial<Settings>) {
    setSettings((prev) => {
      const next = { ...(prev as Settings), ...patch }
      void saveSettings(next)
      return next
    })
  }

  function finish() {
    markTourSeen(GUIDE_TOUR_ID)
    navigate('/')
  }
  async function tryDemo() {
    markTourSeen(GUIDE_TOUR_ID)
    const id = await startDemo()
    navigate(`/session/${id}`)
  }

  const last = step === TOTAL - 1
  const advance = () => (last ? finish() : setStep((s) => s + 1))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 96px)' }}>
      {/* 상단: 건너뛰기 (마지막 단계 제외) */}
      <div className="between" style={{ minHeight: 30 }}>
        <span />
        {!last && (
          <button className="ghost" onClick={finish} style={{ color: 'var(--muted)', fontWeight: 700, padding: '4px 6px' }}>건너뛰기</button>
        )}
      </div>

      {/* 본문 (세로 가운데) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '8px 4px 16px' }}>
        {step === 0 && (
          <div>
            <img src="/icon-192.png" alt="FitMate" width={56} height={56} style={{ borderRadius: 16, display: 'block', marginBottom: 20 }} />
            <div className="num-font" style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.1em', color: 'var(--accent)', marginBottom: 9 }}>FITMATE</div>
            <h1 style={{ ...headline, fontSize: 30, lineHeight: 1.25 }}>운동 기록,<br />설명서 없이.</h1>
            <p style={{ ...sub, margin: '15px 0 0' }}>계정도, 설명서도 필요 없어요.<br />탭 몇 번이면 오늘 운동이 기록돼요.</p>
          </div>
        )}

        {step === 1 && (
          <div>
            <h1 style={{ ...headline, fontSize: 26, marginBottom: 24 }}>세 번이면 끝나요</h1>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {FLOW.map((it) => (
                <div key={it.title} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span aria-hidden style={{
                    width: 34, height: 34, borderRadius: 11, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 15, fontWeight: 800, fontFamily: it.done ? undefined : 'var(--font-num)',
                    background: it.done ? 'var(--accent)' : 'var(--accent-tint)', color: it.done ? '#fff' : 'var(--accent)',
                  }}>{it.badge}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--ink)' }}>{it.title}</div>
                    <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--muted)', marginTop: 1 }}>{it.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <span aria-hidden style={{ width: 52, height: 52, borderRadius: 15, background: 'var(--accent-tint)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="4.5" y="10.5" width="15" height="10" rx="2.2" />
                <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <h1 style={{ ...headline, fontSize: 26, lineHeight: 1.3 }}>기록은 이 폰에만<br />저장돼요</h1>
            <p style={{ ...sub, margin: '15px 0 18px' }}>서버도 계정도 없어요. 폰을 바꿀 땐<br />설정에서 내보내 그대로 옮길 수 있어요.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {['계정 없음', '광고 없음', '완전 무료'].map((c) => (
                <span key={c} style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-tint)', border: '1px solid var(--accent-tint-border)', borderRadius: 9, padding: '7px 13px' }}>{c}</span>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h1 style={{ ...headline, fontSize: 26, marginBottom: 6 }}>시작 전, 두 가지만</h1>
            <p style={{ ...sub, margin: '0 0 18px' }}>나중에 설정에서 언제든 바꿀 수 있어요.</p>
            {settings && (
              <div className="menu-group" style={{ marginBottom: 0 }}>
                <RecommendBodyLogToggles settings={settings} onPatch={patchSettings} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* 페이지 점 */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 0, marginBottom: 8 }}>
        {Array.from({ length: TOTAL }, (_, i) => (
          <button key={i} aria-label={`${i + 1}단계`} onClick={() => setStep(i)} style={{
            padding: '12px 6px', minHeight: 0, border: 'none', boxShadow: 'none', background: 'transparent',
          }}>
            <span style={{
              display: 'block', width: i === step ? 22 : 7, height: 7, borderRadius: 99,
              background: i === step ? 'var(--accent)' : 'var(--border)', transition: 'width .2s',
            }} />
          </button>
        ))}
      </div>

      <button className="primary block" style={{ minHeight: 54, fontSize: 16, fontWeight: 800 }} onClick={advance}>
        {last ? '시작하기' : '다음'}
      </button>
      {last && (
        <button className="ghost block" onClick={() => void tryDemo()} style={{ marginTop: 6, color: 'var(--muted)', fontWeight: 600 }}>
          또는 1분 데모로 먼저 해보기
        </button>
      )}
    </div>
  )
}
