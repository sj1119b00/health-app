import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { findBackButton, markBackGesture } from './useEdgeSwipeBack'

// 안드로이드 하드웨어·제스처 뒤로(페르소나 시뮬 11/22: 처리가 없어 어느 화면에서 눌러도 앱이 닫혔다).
// 순서: 열린 시트·확인창 닫기 → 화면의 뒤로 버튼 누르기(아이폰 스와이프 뒤로와 같은 경로라 화면마다 정한 뒤로 정책을 그대로 따른다)
// → 탭 첫 화면이면 홈으로 → 홈이면 앱을 뒤로 보낸다(종료 아님, 진행 중 운동·대화 유지).

/** 뒤로 한 번 처리. 반환값은 한 일(테스트용). */
export function handleAndroidBack(path: string, goHome: () => void): 'sheet' | 'modal' | 'button' | 'home' | 'minimize' {
  // 맨 위(문서 순서상 마지막) 시트의 배경을 누른다 — 배경 누르기가 곧 그 시트의 '닫기'다(배경 동작이 없는 시트는 그대로 둔다)
  const backs = document.querySelectorAll<HTMLElement>('.rd-sheet-back, .sheet-backdrop, .modal-backdrop')
  if (backs.length) { backs[backs.length - 1].click(); return 'sheet' }
  // 배경 없는 전체 화면 창(운동 완료·안내 코치마크 등)은 자기 버튼으로만 닫는다 — 뒤로로 뒤 화면을 건드리지 않는다
  if (document.querySelector('[aria-modal="true"], .coach-dim')) return 'modal'
  const screen = document.querySelector<HTMLElement>('.app > .screen-anim')
  const btn = screen && findBackButton(screen)
  if (btn) { markBackGesture(); btn.click(); return 'button' }
  if (path !== '/') { goHome(); return 'home' }
  void App.minimizeApp()
  return 'minimize'
}

export function useAndroidBack(path: string, goHome: () => void) {
  const latest = useRef({ path, goHome })
  useEffect(() => { latest.current = { path, goHome } })
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    const handle = App.addListener('backButton', () => { handleAndroidBack(latest.current.path, latest.current.goHome) })
    return () => { void handle.then((h) => h.remove()) }
  }, [])
}
