import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { chooseLang, type Lang } from '../i18n'

// 첫 실행(언어 미선택 && 가이드 미열람)에만 뜨는 언어 선택. 언어를 고르기 전이므로
// t()를 쓰지 않고 두 언어를 각자의 언어로 병기한다. 탭 한 번 = 저장 + 가이드로.
const OPTIONS: { lang: Lang; title: string; sub: string }[] = [
  { lang: 'ko', title: '한국어', sub: '한국어로 계속하기' },
  { lang: 'en', title: 'English', sub: 'Continue in English' },
]

export default function LanguageSelect() {
  const navigate = useNavigate()
  // 기기 언어에 맞는 쪽을 미리 강조 — 보통 그 버튼을 그대로 누르면 끝난다.
  const [focus] = useState<Lang>(() => (navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'))

  function pick(lang: Lang) {
    chooseLang(lang)
    navigate('/guide', { replace: true })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100dvh - 96px)', justifyContent: 'center' }}>
      <img src="/icon-192.png" alt="FitMate" width={56} height={56} style={{ borderRadius: 16, display: 'block', margin: '0 auto 18px' }} />
      <div className="num-font" style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.1em', color: 'var(--accent)', textAlign: 'center', marginBottom: 26 }}>FITMATE</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {OPTIONS.map((o) => (
          <button
            key={o.lang}
            type="button"
            aria-pressed={focus === o.lang}
            onClick={() => pick(o.lang)}
            className="block"
            style={{
              textAlign: 'left', padding: '16px 18px', borderRadius: 14, minHeight: 0,
              background: focus === o.lang ? 'var(--accent-tint)' : '#fff',
              border: `1.5px solid ${focus === o.lang ? 'var(--accent)' : 'var(--border)'}`,
            }}
          >
            <span style={{ display: 'block', fontSize: 17, fontWeight: 800, color: 'var(--ink)' }}>{o.title}</span>
            <span style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: 'var(--muted)', marginTop: 2 }}>{o.sub}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
