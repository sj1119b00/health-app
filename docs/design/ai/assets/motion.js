/* AI 개인화 목업 모션(Web Animations API, 의존성 없음).
   원칙(impeccable animate · stageshow motion):
   - 모션은 상태 변화·관계를 설명할 때만. 평소 앱을 열 때는 움직이지 않는다.
   - 같은 카드는 사라졌다 다시 생기지 않고 새 자리로 "이동"한다(FLIP). 고정 카드는 움직이지 않는다.
   - 나타남은 위에서 살짝 내려앉기(불투명하게, 유령처럼 반투명 이동 금지), 사라짐은 나타남보다 빠르게.
   - 레이아웃 속성(height/top) 대신 transform으로. 끝나면 아무것도 움직이지 않는다.
   - prefers-reduced-motion: 이동·확대 제거, 짧은 페이드만 남기고 숫자는 최종값 즉시. */
(function () {
  const reduced = () => !!window.__forceReduced || matchMedia('(prefers-reduced-motion: reduce)').matches
  // 곡선·시간(앱 토큰 --ease-out 계열 + 도착용 감속 곡선)
  const EASE = { arrive: 'cubic-bezier(.16, 1, .3, 1)', move: 'cubic-bezier(.45, 0, .1, 1)', out: 'cubic-bezier(.22, .61, .36, 1)', exit: 'cubic-bezier(.4, 0, 1, 1)', pop: 'cubic-bezier(.34, 1.3, .5, 1)' }
  const DUR = { fast: 160, base: 280, move: 420, arrive: 460 }
  const STAGGER = 70, STAGGER_CAP = 420 // 그리드 읽기 순서 간격, 총 지연 상한

  const finished = (a) => a.finished.catch(() => {})

  /** 요소들의 현재 위치를 기록 → mutate() 실행 → 이전 위치에서 새 위치로 이동시킨다. */
  async function flip(root, mutate, { keyAttr = 'data-key', duration = DUR.move, skip = () => false } = {}) {
    const before = new Map()
    root.querySelectorAll(`[${keyAttr}]`).forEach((el) => before.set(el.getAttribute(keyAttr), el.getBoundingClientRect()))
    await mutate()
    const anims = []
    root.querySelectorAll(`[${keyAttr}]`).forEach((el) => {
      const k = el.getAttribute(keyAttr), a = before.get(k)
      if (!a || skip(el)) return
      const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return
      if (reduced()) return
      const sx = a.width / b.width, sy = a.height / b.height
      const resized = Math.abs(sx - 1) > .02 || Math.abs(sy - 1) > .02
      // 크기가 바뀐 카드는 글자가 늘어나 보이지 않게 위치만 옮기고 내용은 살짝 페이드
      anims.push(el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration, easing: EASE.move }))
      if (resized) anims.push(el.animate([{ opacity: .55 }, { opacity: 1 }], { duration, easing: EASE.out }))
    })
    await Promise.all(anims.map(finished))
  }

  /** 나타남: 위에서 6~14px 내려앉으며. 카드·토스트·칩 공용. */
  function enter(el, { delay = 0, dy = -12, scale = 1, duration = DUR.arrive } = {}) {
    if (reduced()) return finished(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay, fill: 'backwards' }))
    return finished(el.animate([{ opacity: 0, transform: `translateY(${dy}px) scale(${scale})` }, { opacity: 1, transform: 'none' }], { duration, delay, easing: EASE.arrive, fill: 'backwards' }))
  }
  /** 사라짐: 나타남보다 빠르게, 살짝 작아지며. */
  function exit(el, { duration = DUR.fast + 40 } = {}) {
    if (reduced()) return finished(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }))
    return finished(el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration, easing: EASE.exit, fill: 'forwards' }))
  }
  /** 작은 칩만 살짝 튀며 등장(카드·글자는 튀지 않음). */
  function pop(el, { delay = 0 } = {}) {
    if (reduced()) return finished(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay, fill: 'backwards' }))
    return finished(el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay, easing: EASE.pop, fill: 'backwards' }))
  }
  /** 읽기 순서 스태거(지연 상한). */
  const staggerDelay = (i) => Math.min(i * STAGGER, STAGGER_CAP)

  /** 숫자 카운트업: .wnum·.grit-num 첫 텍스트의 숫자를 0부터. 소수 자릿수·천단위 쉼표 유지, tabular-nums라 폭 흔들림 없음. */
  function countUp(root, { duration = 700, delay = 0 } = {}) {
    const els = root.querySelectorAll('[data-count], .wnum, .grit-num')
    els.forEach((el) => {
      const node = [...el.childNodes].find((n) => n.nodeType === 3 && /\d/.test(n.textContent))
      if (!node) return
      if (!node.__final) node.__final = node.textContent
      const txt = node.__final, m = txt.match(/[\d,]*\.?\d+/)
      if (!m) return
      const target = parseFloat(m[0].replace(/,/g, '')), decimals = (m[0].split('.')[1] || '').length, comma = m[0].includes(',')
      const fmt = (v) => { const s = v.toFixed(decimals); return comma ? Number(s).toLocaleString('en-US', { minimumFractionDigits: decimals }) : s }
      if (reduced()) { node.textContent = txt; return }
      node.textContent = txt.replace(m[0], fmt(0))
      const t0 = performance.now() + delay
      const tick = (now) => {
        const p = Math.min(1, Math.max(0, (now - t0) / duration)), e = 1 - Math.pow(1 - p, 3)
        node.textContent = txt.replace(m[0], fmt(target * e))
        if (p < 1) requestAnimationFrame(tick); else node.textContent = txt
      }
      requestAnimationFrame(tick)
    })
  }

  /** 새로 그려진 차트 선 다시 그리기 */
  function drawCharts(root, delay = 0) {
    if (reduced()) return
    root.querySelectorAll('path.draw').forEach((p) => p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, delay, easing: EASE.out, fill: 'backwards' }).onfinish = null)
  }

  /** 세그먼트 탭 표시자 이동(같은 흰 판이 미끄러짐 — 선택이 바뀐 관계를 보여줌) */
  function slideTab(tabs, toIdx) {
    const btns = tabs.querySelectorAll('button'), from = tabs.querySelector('button.on'), to = btns[toIdx]
    if (!from || from === to) return Promise.resolve()
    let ind = tabs.querySelector('.tab-ind')
    if (!ind) { ind = document.createElement('span'); ind.className = 'tab-ind'; tabs.prepend(ind) }
    const r0 = from.getBoundingClientRect(), r1 = to.getBoundingClientRect(), rt = tabs.getBoundingClientRect()
    from.classList.remove('on'); to.classList.add('on')
    Object.assign(ind.style, { left: r1.left - rt.left + 'px', width: r1.width + 'px' })
    if (reduced()) return Promise.resolve()
    return finished(ind.animate([{ transform: `translateX(${r0.left - r1.left}px)`, width: r0.width + 'px' }, { transform: 'none', width: r1.width + 'px' }], { duration: DUR.base, easing: EASE.move }))
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, reduced() ? Math.min(ms, 200) : ms))

  window.M = { EASE, DUR, reduced, flip, enter, exit, pop, staggerDelay, countUp, drawCharts, slideTab, wait }
})()
