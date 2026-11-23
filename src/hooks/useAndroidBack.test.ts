import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@capacitor/app', () => ({ App: { minimizeApp: vi.fn(async () => {}), addListener: vi.fn() } }))
import { App } from '@capacitor/app'
import { handleAndroidBack } from './useAndroidBack'

// 화면 틀(.app > .screen-anim)과 그 안의 요소를 만든다
function screen(html: string) {
  document.body.innerHTML = `<div class="app"><div class="screen-anim">${html}</div></div>`
}

describe('handleAndroidBack — 페르소나 시뮬 11/22: 뒤로를 누르면 앱이 닫혔다', () => {
  beforeEach(() => { document.body.innerHTML = ''; vi.mocked(App.minimizeApp).mockClear() })

  it('시트가 열려 있으면 맨 위 시트만 닫는다(뒤 화면의 뒤로는 누르지 않는다)', () => {
    const back = vi.fn(), sheetLow = vi.fn(), sheetTop = vi.fn()
    screen('<button aria-label="뒤로">‹</button><div class="rd-sheet-back"></div>')
    document.querySelector('button')!.addEventListener('click', back)
    document.querySelector('.rd-sheet-back')!.addEventListener('click', sheetLow)
    const dialog = document.createElement('div'); dialog.className = 'sheet-backdrop'; dialog.addEventListener('click', sheetTop)
    document.body.appendChild(dialog) // 확인창은 화면 위(문서 끝)에 뜬다
    expect(handleAndroidBack('/routines', vi.fn())).toBe('sheet')
    expect(sheetTop).toHaveBeenCalledTimes(1)
    expect(sheetLow).not.toHaveBeenCalled()
    expect(back).not.toHaveBeenCalled()
  })

  it('운동 완료처럼 배경 없는 창이 떠 있으면 아무것도 하지 않는다', () => {
    const back = vi.fn(), home = vi.fn()
    screen('<button aria-label="뒤로">‹</button><div role="dialog" aria-modal="true"></div>')
    document.querySelector('button')!.addEventListener('click', back)
    expect(handleAndroidBack('/workout', home)).toBe('modal')
    expect(back).not.toHaveBeenCalled()
    expect(home).not.toHaveBeenCalled()
  })

  it('화면에 뒤로 버튼이 있으면 그 버튼을 누른다(화면마다 정한 뒤로 동작 그대로)', () => {
    const back = vi.fn(), home = vi.fn()
    screen('<button aria-label="뒤로">‹</button>')
    document.querySelector('button')!.addEventListener('click', back)
    expect(handleAndroidBack('/history', home)).toBe('button')
    expect(back).toHaveBeenCalledTimes(1)
    expect(home).not.toHaveBeenCalled()
  })

  it('뒤로 버튼 없는 탭 첫 화면이면 홈으로, 홈이면 앱을 닫지 않고 뒤로 보낸다', () => {
    const home = vi.fn()
    screen('<h1>식단</h1>')
    expect(handleAndroidBack('/meals', home)).toBe('home')
    expect(home).toHaveBeenCalledTimes(1)
    expect(handleAndroidBack('/', home)).toBe('minimize')
    expect(App.minimizeApp).toHaveBeenCalledTimes(1)
  })
})
