import { useEffect } from 'react'
import { t } from '../i18n'
import { ROOT_TABS } from '../lib/tabs'
import { reducedMotion } from '../lib/motion'

// 아이폰 "왼쪽 가장자리에서 오른쪽으로 밀면 뒤로"(2026-11).
// WKWebView는 이 제스처가 기본으로 꺼져 있고(allowsBackForwardNavigationGestures=false) 웹 쪽 구현도 없어 아무 일도 안 일어났다.
// 네이티브 제스처를 켜지 않는 이유: 웹뷰 히스토리 스냅샷이 미끄러진 뒤 RouteFrame 전환 모션이 한 번 더 돌고(이중 모션),
// 화면마다 다른 뒤로 정책(운동 중 화면·시트·화면 안 단계)을 지킬 수 없다.
// 그래서 손가락을 따라 지금 화면을 옮기다가, 놓을 때 충분히 밀었으면 그 화면의 "뒤로" 버튼을 대신 누른다 — 탭 뒤로와 같은 경로.
// 안 되는 곳: 탭 네 개의 첫 화면(뒤로 갈 곳 없음)·운동 중 화면(실수로 나가지 않게, 뒤로는 버튼만)·시트/확인창이 열려 있을 때·뒤로 버튼이 없는 화면.

const EDGE = 24 // 이 안에서 시작한 터치만(px)
const CLAIM = 10 // 이만큼 움직인 뒤 가로가 우세하면 제스처로 잡는다
const SHADOW = '-20px 0 40px -20px rgba(15, 23, 42, .35)' // redesign.css .rd-pop-ghost와 같은 그림자
// 화면 안 고정 바는 화면의 left를 따라가지 않으므로 같은 거리만큼 따로 옮긴다
const bars = (el: HTMLElement) => el.querySelectorAll<HTMLElement>('.rdo-foot, .rc-foot')
const moveBars = (el: HTMLElement, x: number, transition = '') => bars(el).forEach((b) => Object.assign(b.style, { transition, transform: x ? `translateX(${x}px)` : '' }))

/** 스와이프로 뒤로 갈 수 있는 경로인가 */
export function swipeBackAllowed(path: string): boolean {
  return !(ROOT_TABS as readonly string[]).includes(path) && path !== '/workout'
}

/** 화면의 뒤로 버튼: 루틴 영역 머리줄(PageTop) 첫 버튼, 또는 '뒤로' 라벨 버튼 중 문서 순서상 첫 번째 */
export function findBackButton(screen: ParentNode): HTMLButtonElement | null {
  return screen.querySelector<HTMLButtonElement>(`.rdo-top > button:first-child, button[aria-label="${t('common.back')}"]`)
}

// 스와이프로 누른 뒤로는 그 버튼이 push로 이동해도 RouteFrame이 '뒤로'(pop) 모션으로 보여 준다
let gestureAt = -Infinity
/** 안드로이드 뒤로(useAndroidBack)도 뒤로 버튼을 대신 누르므로 같은 '뒤로' 모션을 쓰게 표시한다 */
export function markBackGesture(): void { gestureAt = Date.now() }
export function consumeBackGesture(): boolean {
  const hit = Date.now() - gestureAt < 500
  gestureAt = -Infinity
  return hit
}

export function useEdgeSwipeBack(enabled: boolean, path: string) {
  useEffect(() => {
    if (!enabled || !swipeBackAllowed(path)) return
    type G = { x: number; y: number; el: HTMLElement; btn: HTMLButtonElement; on: boolean; dx: number; vx: number; t: number }
    let g: G | null = null
    let settleTimer = 0
    const settle = (el: HTMLElement) => {
      const clear = () => { Object.assign(el.style, { position: '', left: '', transition: '', boxShadow: '' }); moveBars(el, 0) }
      if (reducedMotion() || !el.style.left || el.style.left === '0px') { clear(); return }
      Object.assign(el.style, { transition: 'left .2s cubic-bezier(.22, 1, .36, 1)', left: '0px' })
      moveBars(el, 0, 'transform .2s cubic-bezier(.22, 1, .36, 1)')
      settleTimer = window.setTimeout(clear, 220)
    }
    const start = (e: TouchEvent) => {
      g = null
      if (e.touches.length !== 1 || e.touches[0].clientX > EDGE) return
      // .sheet-backdrop: aria-modal 없는 시트(ExercisePicker·BodyCompPrompt)도 열려 있으면 뒤 화면을 밀지 않는다
      if (document.querySelector('[aria-modal="true"], .modal-backdrop, .sheet-backdrop, .coach-dim')) return
      const el = document.querySelector<HTMLElement>('.app > .screen-anim')
      const btn = el && findBackButton(el)
      if (!el || !btn) return
      g = { x: e.touches[0].clientX, y: e.touches[0].clientY, el, btn, on: false, dx: 0, vx: 0, t: e.timeStamp }
    }
    const move = (e: TouchEvent) => {
      if (!g) return
      const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y
      if (!g.on) {
        // 오른쪽으로 기우는 첫 움직임부터 막는다: iOS는 막히지 않은 첫 touchmove에서 스크롤을 시작하면 이후 preventDefault를 무시한다
        if (Math.abs(dx) < CLAIM && Math.abs(dy) < CLAIM) { if (dx > Math.abs(dy)) e.preventDefault(); return }
        if (dx <= 0 || Math.abs(dy) >= dx) { g = null; return } // 세로 스크롤·왼쪽 밀기는 그대로 둔다
        g.on = true
        clearTimeout(settleTimer)
        // transform 대신 left: transform은 화면 안 position:fixed 바(.rdo-foot)를 화면 밖으로 밀어낸다
        Object.assign(g.el.style, { position: 'relative', transition: 'none', boxShadow: SHADOW })
      }
      e.preventDefault()
      const x = Math.max(0, dx)
      g.vx = (x - g.dx) / Math.max(1, e.timeStamp - g.t)
      g.t = e.timeStamp
      g.dx = x
      g.el.style.left = `${x}px`
      moveBars(g.el, x)
    }
    const end = (e: TouchEvent) => {
      const cur = g
      g = null
      if (!cur?.on) return
      const go = e.type === 'touchend' && (cur.dx > window.innerWidth * 0.35 || (cur.vx > 0.5 && cur.dx > 40))
      if (!go) { settle(cur.el); return }
      gestureAt = Date.now()
      moveBars(cur.el, 0) // RouteFrame이 복제한 화면 상자 안에서는 바가 이미 화면과 함께 밀려 있다
      cur.btn.click()
      // 경로가 바뀌면 이 화면은 RouteFrame이 지금 위치에서 복제해 오른쪽으로 내보낸다. 그대로 남았으면(같은 화면 안 단계 등) 제자리로.
      settleTimer = window.setTimeout(() => { if (cur.el.isConnected) settle(cur.el) }, 250)
    }
    const opts = { passive: false } as const
    document.addEventListener('touchstart', start, opts)
    document.addEventListener('touchmove', move, opts)
    document.addEventListener('touchend', end)
    document.addEventListener('touchcancel', end)
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', end)
      clearTimeout(settleTimer)
      if (g?.on) settle(g.el)
      g = null
    }
  }, [enabled, path])
}
