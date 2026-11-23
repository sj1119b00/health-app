import { type ReactElement } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { t } from '../i18n'
import { ROOT_TABS } from '../lib/tabs'
import { aiSupported } from '../home/useAIReady'

// 하단 탭바(2026-11 리디자인): 떠 있는 둥근 막대 + 연파랑 표시가 탄력 있게 따라가고, 고른 아이콘이 살짝 튄다.
// 홈·식단·채팅·나(2026-11-22 — 루틴·기록은 홈 메뉴로). 탭 첫 화면(ROOT_TABS)에서만 보인다.
// 채팅은 전체 화면(/ai-chat)을 여는 칸이라 켜진 표시가 가지 않는다. 상세·운동 중·AI 화면은 자기 뒤로 가기를 쓴다.
// AI를 아예 못 쓰는 곳(웹)에선 채팅 칸을 빼서 막다른 화면으로 보내지 않는다(페르소나 시뮬 11/22).

const I = ({ d, children }: { d?: string; children?: ReactElement | ReactElement[] }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d ? <path d={d} /> : children}
  </svg>
)
const HomeIcon = () => <I d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
const MealIcon = () => <I><path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10" /><path d="M17 21V3c-2.2 1.3-3.5 4-3.5 7.5 0 1.7.9 3 3.5 3" /></I>
const ChatIcon = () => <I d="M5 18l-1 3 4-1.5A8 8 0 1 0 4 12c0 1.5.4 2.9 1 4.1" />
const MeIcon = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></I>

function tabs(): { to: string; label: string; Icon: () => ReactElement }[] {
  return [
    { to: '/', label: t('tabbar.home'), Icon: HomeIcon },
    { to: '/meals', label: t('tabbar.meals'), Icon: MealIcon },
    ...(aiSupported() ? [{ to: '/ai-chat', label: t('tabbar.chat'), Icon: ChatIcon }] : []),
    { to: '/settings', label: t('rd.tab.me'), Icon: MeIcon },
  ]
}

export function TabBar() {
  const { pathname } = useLocation()
  if (!(ROOT_TABS as readonly string[]).includes(pathname)) return null
  const items = tabs()
  const idx = items.findIndex((x) => x.to === pathname)
  return (
    <nav className="tabbar" aria-label={t('tabbar.aria')}>
      <span className="tab-ind m-ind" aria-hidden style={{ transform: `translateX(${idx * 100}%)` }} />
      {items.map(({ to, label, Icon }, i) => {
        const on = i === idx
        return (
          <Link key={to} to={to} className={`tab-item nw${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
            <span className={`m-tabicon${on ? ' on' : ''}`}><Icon /></span>
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
