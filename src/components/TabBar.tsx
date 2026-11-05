import { type ReactElement } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { t } from '../i18n'
import { ROOT_TABS } from '../lib/tabs'

// 하단 탭바(2026-11 리디자인): 떠 있는 둥근 막대 + 연파랑 표시가 탄력 있게 따라가고, 고른 아이콘이 살짝 튄다.
// 탭 네 개(홈·루틴·기록·나)의 첫 화면에서만 보인다. 상세·운동 중·AI 화면은 전체 화면이라 자기 뒤로 가기를 쓴다.

const I = ({ d, children }: { d?: string; children?: ReactElement | ReactElement[] }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d ? <path d={d} /> : children}
  </svg>
)
const HomeIcon = () => <I d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
const RoutineIcon = () => <I d="M3 12h2M19 12h2M5 8v8M19 8v8M8 6v12M16 6v12M8 12h8" />
const RecordIcon = () => <I d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
const MeIcon = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></I>

function tabs(): { to: string; label: string; Icon: () => ReactElement }[] {
  return [
    { to: '/', label: t('tabbar.home'), Icon: HomeIcon },
    { to: '/routines', label: t('tabbar.routines'), Icon: RoutineIcon },
    { to: '/history', label: t('tabbar.history'), Icon: RecordIcon },
    { to: '/settings', label: t('rd.tab.me'), Icon: MeIcon },
  ]
}

export function TabBar() {
  const { pathname } = useLocation()
  const idx = ROOT_TABS.indexOf(pathname as (typeof ROOT_TABS)[number])
  if (idx < 0) return null
  return (
    <nav className="tabbar" aria-label={t('tabbar.aria')}>
      <span className="tab-ind m-ind" aria-hidden style={{ transform: `translateX(${idx * 100}%)` }} />
      {tabs().map(({ to, label, Icon }, i) => {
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
