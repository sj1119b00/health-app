import { useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { chooseLang, type Lang } from '../i18n'
import '../styles/rd-me.css'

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
    <div className="lang-pick">
      <img className="lang-logo m-pop" src="/icon-192.png" alt="GritSet" width={56} height={56} />
      <div className="lang-brand nw m-rise" style={{ '--d': '60ms' } as CSSProperties}>GRITSET</div>
      {OPTIONS.map((o, i) => (
        // 떠오름(m-rise)과 누름 반응이 같은 transform을 다투지 않게 감싼다
        <div key={o.lang} className="m-rise" style={{ '--d': `${120 + i * 60}ms` } as CSSProperties}>
          <button
            type="button"
            aria-pressed={focus === o.lang}
            onClick={() => pick(o.lang)}
            className={`lang-opt m-press${focus === o.lang ? ' on' : ''}`}
          >
            <span className="t nw">{o.title}</span>
            <span className="s">{o.sub}</span>
          </button>
        </div>
      ))}
    </div>
  )
}
