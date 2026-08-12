import { type ReactElement } from 'react'
import { Link, useLocation } from 'react-router-dom'

// 하단 탭바: 모든 화면에서 항상 하단에 고정 표시(홈·루틴·기록·설정).
// 상세/흐름 화면도 소속 섹션 탭이 활성으로 표시된다.

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v9.5h13V10" />
    </svg>
  )
}
function DumbbellIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11" />
    </svg>
  )
}
function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5" />
    </svg>
  )
}
function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle cx="9" cy="7" r="2.3" fill="var(--card)" />
      <circle cx="15" cy="12" r="2.3" fill="var(--card)" />
      <circle cx="8" cy="17" r="2.3" fill="var(--card)" />
    </svg>
  )
}

const TABS: { to: string; label: string; Icon: () => ReactElement }[] = [
  { to: '/', label: '홈', Icon: HomeIcon },
  { to: '/routines', label: '루틴', Icon: DumbbellIcon },
  { to: '/history', label: '기록', Icon: CalendarIcon },
  { to: '/settings', label: '설정', Icon: SettingsIcon },
]

/** 현재 경로가 속한 탭(상세 화면도 소속 섹션을 활성으로). */
function activeTab(p: string): string {
  // AI 루틴 가져오기(/import·/import/guide)는 루틴 탭에서만 들어온다
  if (p.startsWith('/routine') || p === '/recommended' || p.startsWith('/import')) return '/routines'
  if (p.startsWith('/history') || p.startsWith('/stats') || p.startsWith('/trend')) return '/history'
  if (p.startsWith('/settings') || p === '/body') return '/settings'
  return '/' // 홈·운동·세션·가이드 등
}

export function TabBar() {
  const { pathname } = useLocation()
  // 사용 설명서(온보딩)·운동 중 화면에선 하단 탭바를 숨겨 집중 흐름을 만든다(디자인 B).
  if (pathname === '/guide' || pathname === '/workout' || pathname === '/language') return null
  const active = activeTab(pathname)
  return (
    <nav className="tabbar" aria-label="주요 메뉴">
      {TABS.map(({ to, label, Icon }) => {
        const on = active === to
        return (
          <Link key={to} to={to} className={`tab-item${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
            <Icon />
            <span>{label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
