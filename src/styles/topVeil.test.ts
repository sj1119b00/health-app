import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

// 상단(상태바·다이나믹 아일랜드) 흐림 띠: 아일랜드 아래로 살짝 더 내려와 부드럽게 사라진다.
const css = readFileSync('src/index.css', 'utf8')
const rule = (sel: string) => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = css.match(new RegExp(`(^|\\n)${esc}\\s*\\{([^}]*)\\}`))
  return m ? m[2] : null
}

describe('상단 흐림 띠(.top-veil)', () => {
  it('앱 전역에 한 번 깔린다(장식이라 스크린리더에서 숨김)', () => {
    const app = readFileSync('src/App.tsx', 'utf8')
    expect(app).toMatch(/<div className="top-veil" aria-hidden="true" \/>/)
  })

  it('고정·터치 통과·흐림(웹킷 접두 포함)·아래로 갈수록 투명', () => {
    const r = rule('.top-veil')
    expect(r).not.toBeNull()
    expect(r).toMatch(/position:\s*fixed/)
    expect(r).toMatch(/top:\s*0/)
    expect(r).toMatch(/pointer-events:\s*none/)
    expect(r).toMatch(/-webkit-backdrop-filter:\s*blur\(/)
    expect(r).toMatch(/(^|[^-])backdrop-filter:\s*blur\(/)
    expect(r).toMatch(/-webkit-mask-image:\s*linear-gradient\(to bottom,[^;]*transparent/)
    expect(r).toMatch(/(^|[^-])mask-image:\s*linear-gradient\(to bottom,[^;]*transparent/)
  })

  it('높이 = 상단 안전영역 + 살짝 더(안전영역이 0인 웹에선 0)', () => {
    expect(rule('.top-veil')).toMatch(/height:\s*calc\(env\(safe-area-inset-top\) \+ min\(env\(safe-area-inset-top\), 16px\)\)/)
  })

  it('네이티브 iOS는 inset이 0으로 잡혀도 아일랜드 아래까지 덮는다', () => {
    expect(rule('.cap-ios .top-veil')).toMatch(/height:\s*calc\(max\(env\(safe-area-inset-top\), 48px\) \+ 16px\)/)
  })

  it('바탕 틴트는 색 토큰(--bg)을 쓴다', () => {
    expect(rule('.top-veil::before')).toMatch(/background:\s*var\(--bg\)/)
  })

  it('시트(z 50)보다 아래, 탭바(z 40)보다 위', () => {
    const z = Number(rule('.top-veil')!.match(/z-index:\s*(\d+)/)![1])
    expect(z).toBeGreaterThan(40)
    expect(z).toBeLessThan(50)
  })
})
