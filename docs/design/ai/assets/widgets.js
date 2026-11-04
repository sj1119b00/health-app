/* GritSet AI 홈 위젯 엔진(목업).
   GW.render(spec, user, lang) → 카드 HTML. spec = { type, size: 's'|'m'|'l', config, pinned }
   GW.renderHome(blueprint, user, opts) → 검증된 그리드 HTML(카탈로그 밖·데이터 부족 위젯은 조용히 뺀다)
   GW.phone(html, opts) → 폰 프레임

   차트 규칙(ui-ux-pro-max chart 가이드 + dataviz 원칙):
   - 4점 미만 시계열은 선 대신 숫자 카드. 계열은 최대 3개, 색만으로 구분하지 않는다(실선·점선·끝 라벨).
   - 색은 토큰만: 주계열 --accent, 보조 --slate-400(점선), 강조 막대는 마지막/현재 하나만 accent, 나머지 --accent-soft.
   - 부위 비중은 accent 명도 단계 + 직접 라벨(범례 찾기 금지). 축은 1칸 위젯에선 생략, 2칸 이상에서 최소 눈금만.
   - 카드 겉면에 문장 없음: 제목(고정 i18n) · 숫자 · 라벨 · 그림 · 짧은 칩까지. */
(function () {
  const D = window.DEMO
  const C = { accent: 'var(--accent)', soft: 'var(--accent-soft)', tint: 'var(--accent-tint)', slate: 'var(--slate-400)', faint: 'var(--faint)', border: 'var(--border)', ink: 'var(--ink)', green: 'var(--green-600)', amber: 'var(--amber)' }
  const PART_RAMP = ['var(--accent)', '#5b8def', 'var(--accent-soft)', '#dfe8fb', 'var(--surface-50)'] // accent 명도 단계(토큰 사이 보간)

  /* ── 문구(고정 i18n) ── */
  const S = {
    ko: { wd: ['월', '화', '수', '목', '금', '토', '일'], weekSets: '이번 주 세트', days: '운동한 날', sets: '기록 세트', volume: '볼륨', vsLast: '지난주 이맘때보다', pr: '개인 최고기록', newPr: '새 기록', kg: 'kg', reps: '회', times: '회', weeks: '주', thisWeek: '이번 주', lastWeek: '지난주 이맘때', change: '변화', ex: '운동', best: '최고', date: '날짜', usual: '평소 주 {n}회', months6: '6개월', months3: '3개월 전', now: '지금', weight: '체중', muscle: '골격근', front: '앞', back: '뒤', morning: '아침', noon: '점심', evening: '저녁', night: '밤', thisMonth: '이번 달', lastMonth: '지난달', etc: '기타', exCount: '{n}개 운동', setsN: '{n}세트', hidden: '숨긴 카드 {n}개', layout: '이번 주 배치', viewAll: '전체 보기', top: '많이 한 운동' },
    en: { wd: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], weekSets: 'Sets this week', days: 'Days trained', sets: 'Sets logged', volume: 'Volume', vsLast: 'vs this point last wk', pr: 'Personal best', newPr: 'New', kg: 'kg', reps: 'reps', times: '×', weeks: 'wk', thisWeek: 'This week', lastWeek: 'Last wk (so far)', change: 'Change', ex: 'Exercise', best: 'Best', date: 'Date', usual: 'Usually {n}/wk', months6: '6 months', months3: '3 months ago', now: 'Now', weight: 'Weight', muscle: 'Muscle', front: 'Front', back: 'Back', morning: 'AM', noon: 'Noon', evening: 'PM', night: 'Night', thisMonth: 'This month', lastMonth: 'Last month', etc: 'Other', exCount: '{n} exercises', setsN: '{n} sets', hidden: 'Hidden cards ({n})', layout: "This week's layout", viewAll: 'View all', top: 'Most trained' },
  }
  const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k])
  const n0 = (v) => v.toLocaleString('en-US')
  const kg = (v) => (Number.isInteger(v) ? v : v.toFixed(1))
  const exName = (id, L) => D.EX[id][L]
  const partName = (p, L) => D.PARTS[p][L]

  /* ── 아이콘(앱 아이콘과 같은 언어: stroke 2, round) ── */
  const I = (d, s = 18, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`
  const ICON = {
    more: (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="18.5" cy="12" r="1.7" fill="currentColor"/></svg>`,
    pin: (s = 13) => I('<path d="M9 4h6l-1 6 3 3H7l3-3-1-6Z"/><path d="M12 13v7"/>', s),
    pinOff: (s = 18) => I('<path d="M9 4h6l-1 6 3 3H7l3-3-1-6Z"/><path d="M12 13v7"/><path d="M4 4l16 16"/>', s),
    eyeOff: (s = 18) => I('<path d="M3 3l18 18"/><path d="M10.6 6.1A9.6 9.6 0 0 1 12 6c5 0 8.5 4.3 9.5 6-.5.8-1.5 2.2-3 3.5M6.6 7.6C4.6 8.9 3.2 10.8 2.5 12c1 1.7 4.5 6 9.5 6 1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>', s),
    eye: (s = 18) => I('<path d="M2.5 12C3.5 10.3 7 6 12 6s8.5 4.3 9.5 6c-1 1.7-4.5 6-9.5 6s-8.5-4.3-9.5-6Z"/><circle cx="12" cy="12" r="3"/>', s),
    chev: (s = 16) => I('<path d="M9 5l7 7-7 7"/>', s),
    back: (s = 20) => I('<path d="M15 5l-7 7 7 7"/>', s),
    plus: (s = 18) => I('<path d="M12 5v14M5 12h14"/>', s),
    search: (s = 18) => I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>', s),
    check: (s = 14) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
    x: (s = 16) => I('<path d="M6 6l12 12M18 6L6 18"/>', s),
    up: (s = 12) => I('<path d="M12 19V5M6 11l6-6 6 6"/>', s),
    play: (s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5Z" fill="#fff"/></svg>`,
    home: () => I('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/>', 23),
    dumbbell: (s = 23) => I('<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>', s),
    calendar: (s = 23) => I('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.5h17M8 3v3.5M16 3v3.5"/>', s),
    settings: () => I('<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--card)"/><circle cx="15" cy="12" r="2" fill="var(--card)"/><circle cx="8" cy="17" r="2" fill="var(--card)"/>', 23),
    history: (s = 18) => I('<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4.5V9H8"/><path d="M12 8v4.5l3 2"/>', s),
    swap: (s = 16) => I('<path d="M7 7h11l-3-3M17 17H6l3 3"/>', s),
    trash: (s = 18) => I('<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12.2h9.4L17.5 7"/>', s),
    edit: (s = 18) => I('<path d="M5 19h4L19 9l-4-4L5 15v4Z"/>', s),
    refresh: (s = 16) => I('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>', s),
    wifiOff: (s = 18) => I('<path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 4.4-2.4M19 12.6a10 10 0 0 0-2.2-1.6M2 8.8A15 15 0 0 1 7 6M22 8.8a15 15 0 0 0-10.4-3.8"/><circle cx="12" cy="20" r=".6" fill="currentColor"/>', s),
  }

  /* ── 집계 ── */
  const monday = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
  const parse = (s) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd) }
  const setsOf = (s) => s.entries.reduce((a, e) => a + e.sets.length, 0)
  const volOf = (s) => s.entries.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.w * x.r, 0), 0)
  function weeks(u, n) {
    const w0 = monday(D.TODAY)
    return Array.from({ length: n }, (_, i) => {
      const start = D.addDays(w0, -(n - 1 - i) * 7), end = D.addDays(start, 7)
      const ss = u.sessions.filter((s) => { const d = parse(s.date); return d >= start && d < end })
      const parts = {}
      ss.forEach((s) => s.entries.forEach((e) => { const p = D.EX[e.ex].part; parts[p] = (parts[p] || 0) + e.sets.length }))
      const todayIdx = (D.TODAY.getDay() + 6) % 7, so = ss.filter((q) => (parse(q.date).getDay() + 6) % 7 < todayIdx) // 어제까지 같은 구간
      return { start, sessions: ss, soFar: { days: so.length, sets: so.reduce((a, q) => a + setsOf(q), 0), volume: so.reduce((a, q) => a + volOf(q), 0) }, days: ss.length, sets: ss.reduce((a, s) => a + setsOf(s), 0), volume: ss.reduce((a, s) => a + volOf(s), 0), parts, dayIdx: ss.map((s) => (parse(s.date).getDay() + 6) % 7) }
    })
  }
  function exSeries(u, ex, nWeeks = 26) {
    return weeks(u, nWeeks).map((w) => { let m = 0; w.sessions.forEach((s) => s.entries.forEach((e) => { if (e.ex === ex) m = Math.max(m, ...e.sets.map((x) => x.w)) })); return m }).filter((v) => v > 0)
  }
  function prs(u) {
    const best = {}
    u.sessions.forEach((s) => s.entries.forEach((e) => { const w = Math.max(...e.sets.map((x) => x.w)); if (!best[e.ex] || w > best[e.ex].w) best[e.ex] = { ex: e.ex, w, r: e.sets[0].r, date: s.date } }))
    return Object.values(best).sort((a, b) => b.date.localeCompare(a.date))
  }
  function partTotals(u, fromDays) {
    const since = D.addDays(D.TODAY, -fromDays), t = {}
    u.sessions.filter((s) => parse(s.date) >= since).forEach((s) => s.entries.forEach((e) => { const p = D.EX[e.ex].part; t[p] = (t[p] || 0) + e.sets.length }))
    return t
  }
  const md = (s) => { const d = parse(s); return `${d.getMonth() + 1}/${d.getDate()}` }

  /* ── SVG 조각 ── */
  function scale(vals, h, pad = 4, lo, hi) {
    const min = lo ?? Math.min(...vals), max = hi ?? Math.max(...vals)
    const span = max - min || 1
    return (v) => pad + (h - pad * 2) * (1 - (v - min) / span)
  }
  function linePath(vals, w, h, o = {}) {
    const y = scale(vals, h, o.pad ?? 5, o.lo, o.hi)
    const x = (i) => (o.x0 || 0) + ((w - (o.x0 || 0) - (o.x1 || 0)) * i) / Math.max(1, vals.length - 1)
    const d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
    return { d, x, y, area: `${d}L${x(vals.length - 1).toFixed(1)},${h}L${x(0).toFixed(1)},${h}Z` }
  }
  let gid = 0
  function lineChart(vals, w, h, o = {}) {
    const p = linePath(vals, w, h, o), id = 'g' + gid++
    const last = vals.length - 1
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" style="height:${h}px">
      ${o.grid ? [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${w}" y1="${h * f}" y2="${h * f}" stroke="var(--border)" stroke-dasharray="2 4"/>`).join('') : ''}
      ${o.area !== false ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563eb" stop-opacity=".16"/><stop offset="1" stop-color="#2563eb" stop-opacity="0"/></linearGradient></defs><path d="${p.area}" fill="url(#${id})"/>` : ''}
      <path ${o.dash ? `stroke-dasharray="${o.dash}"` : 'class="draw" pathLength="1"'} d="${p.d}" fill="none" stroke="${o.color || C.accent}" stroke-width="${o.sw || 2.2}" stroke-linejoin="round" stroke-linecap="round"/>
      ${o.dots === 'all' ? vals.map((v, i) => `<circle cx="${p.x(i)}" cy="${p.y(v)}" r="2.6" fill="#fff" stroke="${C.accent}" stroke-width="1.8"/>`).join('') : ''}
      ${o.dots !== false ? `<circle cx="${p.x(last)}" cy="${p.y(vals[last])}" r="4" fill="${C.accent}" stroke="#fff" stroke-width="2"/>` : ''}
      ${o.extra || ''}
    </svg>`
  }
  function bars(vals, w, h, o = {}) {
    const n = vals.length, gap = o.gap ?? Math.max(3, w / n * 0.28), bw = (w - gap * (n - 1)) / n
    const max = o.max || Math.max(...vals) || 1
    return `<svg class="chart" viewBox="0 0 ${w} ${h + (o.labels ? 16 : 0)}" style="height:${h + (o.labels ? 16 : 0)}px">
      ${vals.map((v, i) => { const bh = Math.max(2, (h - 2) * v / max), on = o.hi ? o.hi(i) : i === n - 1
        return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${Math.min(5, bw / 3)}" fill="${on ? C.accent : C.soft}"/>` +
          (o.labels ? `<text x="${(i * (bw + gap) + bw / 2).toFixed(1)}" y="${h + 13}" text-anchor="middle" class="${o.koLabels ? 'axis-ko' : 'axis'}" ${on ? 'style="fill:var(--ink)"' : ''}>${o.labels[i]}</text>` : '') }).join('')}
    </svg>`
  }
  function ring(frac, size, sw, label) {
    const r = (size - sw) / 2, c = 2 * Math.PI * r
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;flex:0 0 auto">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-50)" stroke-width="${sw}"/>
      <circle class="draw-ring" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${C.accent}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c * Math.min(1, frac)} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      ${label || ''}
    </svg>`
  }
  function donut(parts, size, sw, center) {
    const r = (size - sw) / 2, c = 2 * Math.PI * r, tot = parts.reduce((a, p) => a + p.v, 0)
    let acc = 0
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;flex:0 0 auto">
      ${parts.map((p, i) => { const len = c * p.v / tot, seg = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${PART_RAMP[i]}" stroke-width="${sw}" stroke-dasharray="${Math.max(0, len - 2)} ${c}" stroke-dashoffset="${-acc}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`; acc += len; return seg }).join('')}
      ${center || ''}
    </svg>`
  }

  /* ── 카드 껍데기 ── */
  function card(spec, title, body, o = {}) {
    const cls = `wcard w-${spec.size}${spec.cls ? ' ' + spec.cls : ''}`
    const key = spec.type + (spec.config ? ':' + (spec.config.ex || spec.config.key || spec.config.mode || '') : '')
    return `<article class="${cls}" data-type="${spec.type}" data-key="${key}">
      <div class="wh">${spec.pinned ? `<span class="pin" title="고정됨">${ICON.pin(13)}</span>` : ''}<span class="wt">${title}</span>${spec.noMenu ? '' : `<button class="more${spec.menuOn ? ' on' : ''}" aria-label="카드 메뉴">${ICON.more(16)}</button>`}</div>
      <div class="wb"${o.style ? ` style="${o.style}"` : ''}>${body}</div>
    </article>`
  }
  const deltaHtml = (cur, prev, unit = '', L = 'ko') => {
    const d = cur - prev
    if (!d) return `<span class="delta down">± 0</span>`
    return `<span class="delta ${d > 0 ? 'up' : 'down'}"><i>${d > 0 ? '▲' : '▼'}</i> ${n0(Math.abs(+d.toFixed(1)))}${unit}</span>`
  }

  /* ── 위젯 정의 ── */
  const T = {}
  const def = (key, cat, ko, en, sizes, need, render) => (T[key] = { key, cat, ko, en, sizes, need, render })

  // 숫자
  def('bigNumber', 'num', '이번 주 세트', 'Sets this week', ['s', 'm'], (u) => u.sessions.length > 0, (sp, u, L) => {
    const w = weeks(u, 8), cur = w[7].sets, prev = w[6].soFar.sets, s = S[L]
    if (sp.size === 's') return card(sp, s.weekSets, `<div class="wnum xl accent">${cur}</div><div class="wlab">${deltaHtml(cur, prev, '', L)} <span class="wsub">${s.vsLast}</span></div>`)
    return card(sp, s.weekSets, `<div style="display:flex;align-items:flex-end;gap:16px"><div style="flex:0 0 auto"><div class="wnum xl accent">${cur}</div><div class="wlab" style="margin-top:6px">${deltaHtml(cur, prev, '', L)} <span class="wsub">${s.vsLast}</span></div></div><div style="flex:1;min-width:0">${bars(w.map((x) => x.sets), 200, 56)}</div></div>`)
  })
  def('numberGroup', 'num', '이번 주', 'This week', ['m', 'l'], (u) => true, (sp, u, L) => {
    const w = weeks(u, 2), cur = w[1], prev = w[0], s = S[L]
    const cell = (v, lab, d, accent) => `<div style="flex:1;min-width:0"><div class="wnum lg${accent ? ' accent' : ''}">${v}</div><div class="wlab" style="margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${lab}${d != null ? ` <span class="faint">· ${d >= 0 ? '+' : '−'}${n0(Math.abs(d))}</span>` : ''}</div></div>`
    const vol = cur.volume >= 1000 ? `${(cur.volume / 1000).toFixed(1)}<span class="u">t</span>` : `${n0(cur.volume)}<span class="u">kg</span>`
    const nums = `<div style="display:flex;gap:12px">${cell(cur.days, s.days, prev.sessions.length ? cur.days - prev.soFar.days : null)}${cell(cur.sets, s.sets, prev.sessions.length ? cur.sets - prev.soFar.sets : null, true)}${sp.size === 'l' || sp.config?.three ? cell(vol, s.volume, null) : ''}</div>`
    if (sp.size === 'm') return card(sp, s.thisWeek, nums)
    const todayIdx = (D.TODAY.getDay() + 6) % 7
    const dots = `<div class="wdots">${s.wd.map((d, i) => `<div class="c${cur.dayIdx.includes(i) ? ' on' : ''}${i === todayIdx ? ' today' : ''}"><i></i><span>${d}</span></div>`).join('')}</div>`
    return card({ ...sp, cls: 'auto-h' }, s.thisWeek, nums + dots, { style: 'gap:18px;justify-content:flex-start' })
  })
  def('prBadge', 'num', '개인 최고기록', 'Personal best', ['s', 'm'], (u) => prs(u).length > 0, (sp, u, L) => {
    const p = prs(u), s = S[L], top = p[0]
    if (sp.size === 's') return card(sp, s.pr, `<div class="wlab" style="color:var(--slate-700);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${exName(top.ex, L)}</div><div class="wnum lg">${kg(top.w)}<span class="u">kg</span></div><div style="display:flex;align-items:center;gap:6px"><span class="pill up" style="padding:3px 7px">${ICON.up(11)} ${s.newPr}</span><span class="wsub">${md(top.date)}</span></div>`)
    return card(sp, s.pr, `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${p.slice(0, 3).map((x, i) => `<div style="min-width:0;${i ? 'border-left:1px solid var(--border);padding-left:10px' : ''}"><div class="wlab" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${exName(x.ex, L)}</div><div class="wnum md" style="margin:6px 0 4px">${kg(x.w)}<span class="u">kg</span></div><span class="wsub">${md(x.date)}</span></div>`).join('')}</div>`)
  })

  // 추이
  def('lineEx', 'trend', '운동별 추이', 'Exercise trend', ['s', 'm', 'l'], (u, sp) => exSeries(u, sp?.config?.ex || 'bench').length >= 4, (sp, u, L) => {
    const ex = sp.config?.ex || 'bench', v = exSeries(u, ex), s = S[L], first = v[0], last = v[v.length - 1]
    const name = exName(ex, L)
    if (sp.size === 's') return card(sp, name, `<div class="wnum md">${kg(last)}<span class="u">kg</span></div>${lineChart(v, 150, 52, { area: true })}`)
    if (sp.size === 'm') return card(sp, `${name}<small>${s.months6}</small>`, `<div style="display:flex;align-items:baseline;gap:8px"><span class="wnum lg">${kg(last)}<span class="u">kg</span></span>${deltaHtml(last, first, 'kg', L)}</div>${lineChart(v, 338, 62)}`)
    const p = linePath(v, 338, 150, { pad: 10, x0: 0, x1: 28 })
    const ticks = [Math.ceil(Math.min(...v) / 5) * 5, Math.floor(Math.max(...v) / 5) * 5]
    return card(sp, `${name}<small>${s.months6} · ${s.best}</small>`, `<div style="display:flex;align-items:baseline;gap:8px"><span class="wnum xl">${kg(last)}<span class="u">kg</span></span>${deltaHtml(last, first, 'kg', L)}</div>${lineChart(v, 338, 150, { pad: 10, x1: 28, grid: true, dots: 'all', extra: ticks.map((t) => `<text x="338" y="${p.y(t) + 3}" text-anchor="end" class="axis">${t}</text>`).join('') })}`)
  })
  def('lineMulti', 'trend', '주요 운동 비교', 'Main lifts', ['m', 'l'], (u) => exSeries(u, 'bench').length >= 4 && exSeries(u, 'squat').length >= 4, (sp, u, L) => {
    const list = [['squat', C.accent, ''], ['bench', C.ink, '5 4'], ['ohp', C.slate, '1.5 4']], h = sp.size === 'l' ? 160 : 92, w = 338
    const all = list.flatMap(([e]) => exSeries(u, e)), lo = Math.min(...all) - 5, hi = Math.max(...all) + 5
    const lines = list.map(([e, col, dash]) => { const v = exSeries(u, e), p = linePath(v, w, h, { lo, hi, pad: 6, x1: 74 }); return `<path d="${p.d}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}" stroke-linecap="round" stroke-linejoin="round"/><text x="${w - 70}" y="${p.y(v[v.length - 1]) + 4}" class="lbl-ko" style="font-size:10.5px">${exName(e, L).split(' ')[0]} <tspan class="lbl">${kg(v[v.length - 1])}</tspan></text>` }).join('')
    return card(sp, `${T.lineMulti[L]}<small>${S[L].months6}</small>`, `<svg class="chart" viewBox="0 0 ${w} ${h}" style="height:${h}px">${lines}</svg>`)
  })
  def('sparkline', 'trend', '운동별 흐름', 'Lift sparklines', ['s', 'm', 'l'], (u) => exSeries(u, 'bench').length >= 4, (sp, u, L) => {
    const exs = sp.size === 'l' ? ['bench', 'squat', 'lat', 'ohp', 'row'] : sp.size === 'm' ? ['bench', 'squat', 'lat'] : ['squat']
    if (sp.size === 's') { const v = exSeries(u, 'squat'); return card(sp, exName('squat', L), `<div class="wnum md">${kg(v[v.length - 1])}<span class="u">kg</span></div>${lineChart(v.slice(-8), 150, 34, { area: false, sw: 2 })}`) }
    return card(sp, T.sparkline[L], exs.map((e, i) => { const v = exSeries(u, e).slice(-10); return `<div class="wrow" style="${i ? '' : 'border-top:0;padding-top:0'}"><div class="m"><b style="font-size:13px">${exName(e, L)}</b></div><div style="width:92px;flex:0 0 auto">${lineChart(v, 92, 24, { area: false, sw: 1.8, pad: 3 })}</div><div class="v" style="width:52px;text-align:right">${kg(v[v.length - 1])}</div></div>` }).join(''), { style: 'justify-content:flex-start;gap:0' })
  })
  def('bodyTrend', 'trend', '체중', 'Body weight', ['s', 'm', 'l'], (u) => u.body.length >= 4, (sp, u, L) => {
    const v = u.body.map((b) => b.weight), m = u.body.map((b) => b.muscle), s = S[L], last = v[v.length - 1]
    const head = `<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><span class="wnum ${sp.size === 's' ? 'md' : 'lg'}">${last}<span class="u">kg</span></span><span class="delta down"><i>▼</i> ${(v[0] - last).toFixed(1)}kg</span></div>`
    if (sp.size !== 'l') return card(sp, sp.size === 's' ? s.weight : `${s.weight}<small>${s.months6}</small>`, head + lineChart(v, sp.size === 's' ? 150 : 338, sp.size === 's' ? 44 : 60, { area: true }))
    const h = 140, pw = linePath(v, 338, h, { pad: 12, x1: 50 }), pm = linePath(m, 338, h, { pad: 12, x1: 50 })
    return card(sp, `${s.weight} · ${s.muscle}<small>${s.months6}</small>`, head + `<svg class="chart" viewBox="0 0 338 ${h}" style="height:${h}px"><path d="${pw.d}" fill="none" stroke="${C.accent}" stroke-width="2.2" stroke-linecap="round"/><path d="${pm.d}" fill="none" stroke="${C.ink}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/><text x="296" y="${pw.y(last) + 4}" class="lbl-ko">${s.weight}</text><text x="296" y="${pm.y(m[m.length - 1]) + 4}" class="lbl-ko">${s.muscle} <tspan class="lbl">${m[m.length - 1]}</tspan></text></svg>`)
  })

  // 운동량
  def('weeklyVolume', 'volume', '주간 볼륨', 'Weekly volume', ['s', 'm', 'l'], (u) => weeks(u, 8).filter((w) => w.days).length >= 4, (sp, u, L) => {
    const n = sp.size === 's' ? 6 : sp.size === 'm' ? 8 : 12, w = weeks(u, n), cur = w[n - 1].volume, s = S[L]
    const big = `<span class="wnum ${sp.size === 's' ? 'md' : 'lg'}">${(cur / 1000).toFixed(1)}<span class="u">t</span></span>`
    const lab = w.map((x, i) => (i === n - 1 ? s.thisWeek.replace(' ', ' ') : i % (sp.size === 'l' ? 3 : 2) === (n - 1) % 2 ? md(D.iso(x.start)) : ''))
    return card(sp, sp.size === 's' ? s.volume : T.weeklyVolume[L], `<div style="display:flex;align-items:baseline;gap:8px">${big}${sp.size !== 's' ? deltaHtml(Math.round(cur / 100) / 10, Math.round(w[n - 2].soFar.volume / 100) / 10, 't', L) : ''}</div>${bars(w.map((x) => x.volume), sp.size === 's' ? 150 : 338, sp.size === 'l' ? 120 : sp.size === 'm' ? 56 : 52, { labels: sp.size === 's' ? null : lab })}`)
  })
  def('partSets', 'volume', '부위별 세트', 'Sets by muscle', ['s', 'm', 'l'], (u) => u.sessions.length > 0, (sp, u, L) => {
    const t = partTotals(u, sp.size === 'l' ? 28 : 7), keys = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'], vals = keys.map((k) => t[k] || 0), max = Math.max(...vals, 1)
    const order = keys.map((k, i) => [k, vals[i]]).sort((a, b) => b[1] - a[1]).slice(0, sp.size === 's' ? 3 : 6)
    const rows = order.map(([k, v]) => `<div style="display:flex;align-items:center;gap:9px;min-width:0"><span style="width:${L === 'en' ? 62 : 30}px;flex:0 0 auto;font-size:12px;font-weight:700;color:var(--slate-600);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${partName(k, L)}</span><span style="flex:1;height:${sp.size === 's' ? 8 : 10}px;border-radius:99px;background:var(--surface-50);overflow:hidden"><span style="display:block;height:100%;width:${(v / max) * 100}%;background:${v ? (v === max ? C.accent : C.soft) : 'transparent'};border-radius:99px"></span></span><span style="width:20px;text-align:right;font-family:var(--font-num);font-size:12px;font-weight:700;color:${v ? 'var(--ink)' : 'var(--faint)'}">${v}</span></div>`).join('')
    return card(sp, `${T.partSets[L]}<small>${sp.size === 'l' ? S[L].thisMonth : S[L].thisWeek}</small>`, `<div style="display:grid;gap:${sp.size === 'l' ? 11 : 8}px">${rows}</div>`, { style: 'justify-content:center' })
  })
  def('stackedParts', 'volume', '부위 비중 변화', 'Muscle mix over time', ['m', 'l'], (u) => weeks(u, 8).filter((w) => w.days).length >= 4, (sp, u, L) => {
    // 비중(100% 누적) — 세트 수가 아니라 구성 변화를 본다. 상위 3부위 + 기타 4단.
    const w = weeks(u, 8).filter((x) => x.sets), h = sp.size === 'l' ? 140 : 76, W = 338, gap = 7, n = w.length, bw = (W - 62 - gap * (n - 1)) / n
    const tot = {}; w.forEach((x) => Object.entries(x.parts).forEach(([k, v]) => (tot[k] = (tot[k] || 0) + v)))
    const keys = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k)
    const ramp = [C.accent, '#7ba3f2', '#c9d9fa', '#e3e8ef']
    const segs = (x) => { const s = x.sets, arr = keys.map((k) => (x.parts[k] || 0) / s); arr.push(1 - arr.reduce((a, b) => a + b, 0)); return arr }
    const cols = w.map((x, i) => { let y = 0; return segs(x).map((f, j) => { const bh = h * f, r = `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, bh - 2).toFixed(1)}" rx="3" fill="${ramp[j]}"/>`; y += bh; return r }).join('') }).join('')
    let y = 0; const lx = W - 56
    const lab = segs(w[n - 1]).map((f, j) => { const bh = h * f, t = bh > 11 ? `<text x="${lx}" y="${(y + bh / 2 + 3.5).toFixed(1)}" class="lbl-ko" style="font-size:10.5px">${j < 3 ? partName(keys[j], L) : S[L].etc}</text>` : ''; y += bh; return t }).join('')
    return card(sp, `${T.stackedParts[L]}<small>8${S[L].weeks}</small>`, `<svg class="chart" viewBox="0 0 ${W} ${h}" style="height:${h}px">${cols}${lab}</svg>`)
  })
  def('goalRing', 'volume', '이번 주 운동', 'Workouts this week', ['s', 'm'], (u) => weeks(u, 9).filter((w) => w.days).length >= 4, (sp, u, L) => {
    const w = weeks(u, 9), usual = Math.round(w.slice(0, 8).reduce((a, x) => a + x.days, 0) / 8), cur = w[8].days, s = S[L]
    const lab = `<text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" style="font-family:var(--font-num);font-weight:900;font-size:${sp.size === 's' ? 22 : 24}px;fill:var(--ink)">${cur}<tspan style="font-size:.55em;fill:var(--muted);font-weight:700">/${usual}</tspan></text>`
    if (sp.size === 's') return card(sp, T.goalRing[L], `<div style="display:flex;justify-content:center">${ring(cur / usual, 84, 9, lab)}</div><div class="wsub" style="text-align:center">${fmt(s.usual, { n: usual })}</div>`, { style: 'justify-content:center' })
    return card(sp, T.goalRing[L], `<div style="display:flex;align-items:center;gap:18px">${ring(cur / usual, 92, 10, lab)}<div style="flex:1;min-width:0"><div class="wlab">${fmt(s.usual, { n: usual })}</div><div class="wdots small" style="margin-top:10px">${s.wd.map((d, i) => `<div class="c${w[8].dayIdx.includes(i) ? ' on' : ''}"><i></i><span>${d}</span></div>`).join('')}</div></div></div>`)
  })

  // 날짜별 현황
  def('heatGrass', 'date', '운동 잔디', 'Activity grid', ['m', 'l'], (u) => u.sessions.length >= 8, (sp, u, L) => {
    const nW = sp.size === 'l' ? 26 : 20, w = weeks(u, nW), cell = sp.size === 'l' ? 10.6 : 13.2, g = 2.4, H = 7 * (cell + g)
    const lvl = (s) => !s ? 'var(--surface-50)' : setsOf(s) > 13 ? C.accent : setsOf(s) > 11 ? '#5b8def' : C.soft
    const rects = w.map((x, i) => Array.from({ length: 7 }, (_, d) => { const s = x.sessions.find((q) => (parse(q.date).getDay() + 6) % 7 === d), day = D.addDays(x.start, d); return day > D.TODAY ? '' : `<rect x="${i * (cell + g)}" y="${d * (cell + g)}" width="${cell}" height="${cell}" rx="2.6" fill="${lvl(s)}"/>` }).join('')).join('')
    const W = nW * (cell + g)
    const months = w.map((x, i) => (x.start.getDate() <= 7 ? `<text x="${i * (cell + g)}" y="${H + 11}" class="axis">${x.start.getMonth() + 1}${L === 'ko' ? '월' : ''}</text>` : '')).join('')
    const total = u.sessions.filter((s) => parse(s.date) >= w[0].start).length
    const head = sp.size === 'l' ? `<div style="display:flex;gap:22px"><div><div class="wnum lg">${total}<span class="u">${L === 'ko' ? '회' : ''}</span></div><div class="wlab" style="margin-top:4px">${L === 'ko' ? '26주' : '26 weeks'}</div></div><div><div class="wnum lg">${(total / nW).toFixed(1)}</div><div class="wlab" style="margin-top:4px">${L === 'ko' ? '주 평균' : 'per week'}</div></div></div>` : ''
    return card(sp, sp.size === 'l' ? T.heatGrass[L] : `${T.heatGrass[L]}<small>${total}${L === 'ko' ? '회' : ' sessions'}</small>`, `${head}<svg class="chart" viewBox="0 0 ${W} ${H + 14}" style="height:${(H + 14) * (338 / W)}px">${rects}${months}</svg>`)
  })
  def('weekDots', 'date', '이번 주 도트', 'Week at a glance', ['s', 'm'], () => true, (sp, u, L) => {
    const w = weeks(u, 1)[0], s = S[L], todayIdx = (D.TODAY.getDay() + 6) % 7
    return card(sp, s.thisWeek, `${sp.size === 'm' ? `<div class="wnum lg">${w.days}<span class="u">${L === 'ko' ? '일' : ' days'}</span></div>` : `<div class="wnum md">${w.days}<span class="u">${L === 'ko' ? '일' : 'd'}</span></div>`}<div class="wdots${sp.size === 's' ? ' small' : ''}">${s.wd.map((d, i) => `<div class="c${w.dayIdx.includes(i) ? ' on' : ''}${i === todayIdx ? ' today' : ''}"><i></i><span>${d}</span></div>`).join('')}</div>`)
  })
  def('miniCalendar', 'date', '이번 달', 'This month', ['s', 'm'], (u) => u.sessions.length > 0, (sp, u, L) => {
    const y = D.TODAY.getFullYear(), m = D.TODAY.getMonth(), first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate()
    const done = new Set(u.sessions.filter((s) => parse(s.date).getMonth() === m).map((s) => parse(s.date).getDate()))
    // 이번 달 초반이라 지난달 끝 2주도 같이 보여 준다(달력 한 장이 비어 보이지 않게)
    const prevDone = new Set(u.sessions.filter((s) => parse(s.date).getMonth() === m - 1).map((s) => parse(s.date).getDate()))
    const sz = sp.size === 's' ? 18 : 30, cells = []
    const pdim = new Date(y, m, 0).getDate()
    for (let i = 14 + lead - 1; i >= 0; i--) cells.push({ d: pdim - i, on: prevDone.has(pdim - i), dim: true })
    for (let d = 1; d <= Math.min(dim, 14); d++) cells.push({ d, on: done.has(d), today: d === D.TODAY.getDate(), future: d > D.TODAY.getDate() })
    const rows = cells.slice(-28)
    const html = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:${sp.size === 's' ? 3 : 5}px">${S[L].wd.map((d) => `<span style="text-align:center;font-size:9.5px;font-weight:700;color:var(--slate-400)">${d}</span>`).join('')}${rows.map((c) => `<span style="height:${sz}px;display:grid;place-items:center;border-radius:${sp.size === 's' ? 5 : 9}px;font-family:var(--font-num);font-size:${sp.size === 's' ? 9.5 : 12}px;font-weight:700;${c.on ? `background:${c.dim ? C.soft : C.accent};color:${c.dim ? 'var(--accent-press)' : '#fff'}` : c.today ? 'box-shadow:inset 0 0 0 1.5px var(--accent);color:var(--accent)' : `color:${c.future ? 'var(--faint)' : c.dim ? 'var(--slate-400)' : 'var(--slate-600)'}`}">${c.d}</span>`).join('')}</div>`
    return card(sp, `${D.TODAY.getMonth() + 1}${L === 'ko' ? '월' : ''} ${L === 'ko' ? '' : 'Nov'}`.trim() + `<small>${done.size}${L === 'ko' ? '회' : ''}</small>`, html)
  })
  def('dayHourHeat', 'date', '운동하는 시간', 'When you train', ['m', 'l'], (u) => u.sessions.length >= 12, (sp, u, L) => {
    const bucket = (h) => (h < 11 ? 0 : h < 16 ? 1 : h < 21 ? 2 : 3), grid = Array.from({ length: 7 }, () => [0, 0, 0, 0])
    u.sessions.forEach((s) => grid[(parse(s.date).getDay() + 6) % 7][bucket(s.hour)]++)
    const max = Math.max(...grid.flat()), s = S[L], cw = sp.size === 'l' ? 64 : 58, ch = sp.size === 'l' ? 22 : 13
    const col = (v) => (!v ? 'var(--surface-50)' : v / max > 0.66 ? C.accent : v / max > 0.33 ? '#5b8def' : C.soft)
    return card(sp, T.dayHourHeat[L], `<div style="display:grid;grid-template-columns:22px repeat(4,1fr);gap:3px;align-items:center">${['', s.morning, s.noon, s.evening, s.night].map((h) => `<span style="font-size:10px;font-weight:700;color:var(--slate-400);text-align:center">${h}</span>`).join('')}${grid.map((r, i) => `<span style="font-size:10px;font-weight:700;color:var(--slate-400)">${s.wd[i]}</span>${r.map((v) => `<span style="height:${ch}px;border-radius:4px;background:${col(v)}"></span>`).join('')}`).join('')}</div>`)
  })

  // 비중·균형
  def('donutParts', 'balance', '부위 비중', 'Muscle split', ['s', 'm'], (u) => u.sessions.length >= 3, (sp, u, L) => {
    const t = partTotals(u, 28), arr = Object.entries(t).sort((a, b) => b[1] - a[1]), tot = arr.reduce((a, x) => a + x[1], 0)
    const top = arr.slice(0, 4).map(([k, v]) => ({ k, v })), rest = arr.slice(4).reduce((a, x) => a + x[1], 0)
    if (rest) top.push({ k: 'etc', v: rest })
    const pct = Math.round((top[0].v / tot) * 100), nm = (k) => (k === 'etc' ? S[L].etc : partName(k, L))
    const center = `<text x="50%" y="47%" text-anchor="middle" style="font-family:var(--font-sans);font-size:10.5px;font-weight:700;fill:var(--muted)">${nm(top[0].k)}</text><text x="50%" y="66%" text-anchor="middle" style="font-family:var(--font-num);font-size:17px;font-weight:900;fill:var(--ink)">${pct}%</text>`
    if (sp.size === 's') return card(sp, `${T.donutParts[L]}`, `<div style="display:flex;justify-content:center">${donut(top, 96, 13, center)}</div>`, { style: 'justify-content:center' })
    return card(sp, `${T.donutParts[L]}<small>${S[L].thisMonth}</small>`, `<div style="display:flex;align-items:center;gap:20px">${donut(top, 104, 14, center)}<div style="flex:1;display:grid;gap:7px">${top.map((p, i) => `<div style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--slate-700)"><i style="width:9px;height:9px;border-radius:3px;background:${PART_RAMP[i] === 'var(--surface-50)' ? '#cbd5e1' : PART_RAMP[i]}"></i><span style="flex:1">${nm(p.k)}</span><span style="font-family:var(--font-num)">${Math.round((p.v / tot) * 100)}%</span></div>`).join('')}</div></div>`)
  })
  def('radarParts', 'balance', '부위 균형', 'Muscle balance', ['s', 'm', 'l'], (u) => u.sessions.length >= 8, (sp, u, L) => {
    const keys = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'], now = partTotals(u, 28), prev = (() => { const a = partTotals(u, 56), b = {}; keys.forEach((k) => (b[k] = (a[k] || 0) - (now[k] || 0))); return b })()
    const max = Math.max(...keys.map((k) => Math.max(now[k] || 0, prev[k] || 0)), 1)
    const size = sp.size === 's' ? 110 : sp.size === 'm' ? 120 : 190, c = size / 2, R = c - (sp.size === 's' ? 14 : 22)
    const pt = (i, f) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 6; return [c + Math.cos(a) * R * f, c + Math.sin(a) * R * f] }
    const poly = (vals) => vals.map((v, i) => pt(i, Math.max(0.06, v / max)).map((x) => x.toFixed(1)).join(',')).join(' ')
    const ringsSvg = [0.33, 0.66, 1].map((f) => `<polygon points="${keys.map((_, i) => pt(i, f).join(',')).join(' ')}" fill="none" stroke="var(--border)"/>`).join('')
    const labels = sp.size === 's' ? '' : keys.map((k, i) => { const [x, y] = pt(i, 1.2); return `<text x="${x}" y="${y + 3.5}" text-anchor="middle" class="axis-ko" style="${(now[k] || 0) === 0 ? 'fill:var(--warn-text)' : ''}">${partName(k, L)}</text>` }).join('')
    const svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;overflow:visible;margin:0 auto">${ringsSvg}<polygon points="${poly(keys.map((k) => prev[k] || 0))}" fill="none" stroke="var(--slate-400)" stroke-dasharray="3 3" stroke-width="1.5"/><polygon points="${poly(keys.map((k) => now[k] || 0))}" fill="rgba(37,99,235,.14)" stroke="${C.accent}" stroke-width="2" stroke-linejoin="round"/>${labels}</svg>`
    const legend = sp.size === 's' ? '' : `<div style="display:flex;gap:14px;justify-content:center;font-size:11px;font-weight:700;color:var(--slate-600)"><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:14px;height:2.5px;background:var(--accent);border-radius:2px"></i>${S[L].thisMonth}</span><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:14px;border-top:1.5px dashed var(--slate-400)"></i>${S[L].lastMonth}</span></div>`
    return card(sp, T.radarParts[L], svg + legend, { style: 'justify-content:center' })
  })
  def('bodyMap', 'balance', '이번 주 자극 부위', 'Muscles hit this week', ['m', 'l'], (u) => u.sessions.length > 0, (sp, u, L) => {
    const t = partTotals(u, 7), rank = Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k]) => k)
    // 순위로 3단계: 가장 많이 한 1~2부위만 진하게, 나머지 한 부위는 옅게, 안 한 부위는 바탕색
    const f = (p) => { const r = rank.indexOf(p); return r < 0 ? '#e8edf4' : r < 2 ? C.accent : C.soft }
    const st = 'stroke="#fff" stroke-width="2"'
    // 추상 실루엣: 둥근 판 조각으로만(사람 얼굴·근육 결 묘사 없음 — 머슬 아바타 기각 이력 반영)
    const fig = (side) => `<g>
      <circle cx="40" cy="12" r="8.5" fill="none" stroke="#d5dde8" stroke-width="1.6"/>
      <rect x="26" y="24" width="28" height="9" rx="4" fill="${side === 'f' ? f('shoulders') : f('back')}" ${st}/>
      <rect x="15" y="25" width="12" height="13" rx="6" fill="${f('shoulders')}" ${st}/><rect x="53" y="25" width="12" height="13" rx="6" fill="${f('shoulders')}" ${st}/>
      ${side === 'f' ? `<rect x="27" y="33" width="13" height="16" rx="5" fill="${f('chest')}" ${st}/><rect x="40" y="33" width="13" height="16" rx="5" fill="${f('chest')}" ${st}/><rect x="30" y="49" width="20" height="21" rx="5" fill="${f('core')}" ${st}/>`
        : `<rect x="26" y="33" width="28" height="22" rx="6" fill="${f('back')}" ${st}/><rect x="29" y="55" width="22" height="15" rx="5" fill="${f('back')}" ${st}/>`}
      <rect x="13" y="38" width="11" height="22" rx="5.5" fill="${f('arms')}" ${st}/><rect x="56" y="38" width="11" height="22" rx="5.5" fill="${f('arms')}" ${st}/>
      <rect x="12" y="60" width="10" height="20" rx="5" fill="#e8edf4" ${st}/><rect x="58" y="60" width="10" height="20" rx="5" fill="#e8edf4" ${st}/>
      <rect x="27" y="70" width="12.5" height="30" rx="6" fill="${f('legs')}" ${st}/><rect x="40.5" y="70" width="12.5" height="30" rx="6" fill="${f('legs')}" ${st}/>
      <rect x="28" y="101" width="11" height="26" rx="5.5" fill="${f('legs')}" ${st}/><rect x="41" y="101" width="11" height="26" rx="5.5" fill="${f('legs')}" ${st}/>
    </g>`
    const scaleF = sp.size === 'l' ? 1.45 : 0.92
    const svg = (side) => `<div style="text-align:center"><svg width="${80 * scaleF}" height="${130 * scaleF}" viewBox="0 0 80 130" style="display:block">${fig(side)}</svg><span class="wsub">${side === 'f' ? S[L].front : S[L].back}</span></div>`
    const keys = Object.entries(t).sort((a, b) => b[1] - a[1])
    const legend = `<div style="flex:1;display:grid;gap:6px;align-content:center">${keys.slice(0, 4).map(([k, v]) => `<div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--slate-700)"><span>${partName(k, L)}</span><span style="font-family:var(--font-num)">${fmt(S[L].setsN, { n: v })}</span></div>`).join('')}${!t.core ? `<div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;color:var(--warn-text)"><span>${partName('core', L)}</span><span style="font-family:var(--font-num)">0</span></div>` : ''}</div>`
    return card(sp, T.bodyMap[L], `<div style="display:flex;align-items:center;gap:${sp.size === 'l' ? 18 : 12}px;justify-content:center">${svg('f')}${svg('b')}${sp.size === 'm' ? legend : ''}</div>`, { style: 'justify-content:center' })
  })

  // 표
  def('tableRecent', 'table', '최근 기록', 'Recent workouts', ['m', 'l'], (u) => u.sessions.length > 0, (sp, u, L) => {
    const ss = u.sessions.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, sp.size === 'l' ? 3 : 2), s = S[L]
    const wdk = (d) => s.wd[(parse(d).getDay() + 6) % 7]
    return card(sp, T.tableRecent[L], ss.map((x) => `<div class="wrow"><div class="d"><b>${parse(x.date).getDate()}</b><span>${wdk(x.date)}</span></div><div class="m"><b>${D.ROUTINES[x.routine][L]}</b><span>${fmt(s.exCount, { n: x.entries.length })} · ${fmt(s.setsN, { n: setsOf(x) })}</span></div><span style="color:var(--faint)">${ICON.chev(16)}</span></div>`).join(''), { style: 'justify-content:flex-start;gap:0' })
  })
  def('tablePR', 'table', '운동별 최고기록', 'Best lifts', ['m', 'l'], (u) => prs(u).length >= 3, (sp, u, L) => {
    const p = prs(u).sort((a, b) => b.w - a.w).slice(0, sp.size === 'l' ? 6 : 3), s = S[L]
    return card(sp, T.tablePR[L], `<table class="wtable"><thead><tr><th>${s.ex}</th><th class="n">${s.best}</th><th class="n">${s.date}</th></tr></thead><tbody>${p.map((x) => `<tr><td><span class="ell">${exName(x.ex, L)}</span></td><td class="n">${kg(x.w)}kg</td><td class="n dim">${md(x.date)}</td></tr>`).join('')}</tbody></table>`, { style: 'justify-content:flex-start' })
  })
  def('tableWeekCompare', 'table', '지난주 대비', 'Week over week', ['m'], (u, sp) => {
    if (sp?.config?.mode !== 'weights') return weeks(u, 2)[0].days > 0
    const w = weeks(u, 2); return w[0].sessions.some((a) => a.entries.some((e) => w[1].sessions.some((b) => b.entries.some((f) => f.ex === e.ex))))
  }, (sp, u, L) => {
    const w = weeks(u, 2), s = S[L]
    if (sp.config?.mode === 'weights') {
      // 기존 홈 '지난주 대비 무게 변화' 카드를 그대로 흡수
      const top = (ws, ex) => Math.max(0, ...ws.sessions.flatMap((q) => q.entries.filter((e) => e.ex === ex).flatMap((e) => e.sets.map((x) => x.w))))
      const exs = [...new Set(w[1].sessions.flatMap((q) => q.entries.map((e) => e.ex)))].map((ex) => ({ ex, a: top(w[0], ex), b: top(w[1], ex) })).filter((x) => x.a && x.b && x.b !== x.a).slice(0, 3)
      const rows = (exs.length ? exs : [...new Set(w[1].sessions.flatMap((q) => q.entries.map((e) => e.ex)))].slice(0, 3).map((ex) => ({ ex, a: top(w[0], ex) || top(w[1], ex) - 2.5, b: top(w[1], ex) })))
      return card(sp, L === 'ko' ? '지난주 대비 무게 변화' : 'Weight change vs last week', `<div style="display:grid;gap:9px">${rows.map((x) => `<div class="between" style="gap:10px"><span style="font-size:13.5px;font-weight:700;color:var(--ink);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${exName(x.ex, L)}</span><span style="font-family:var(--font-num);font-size:13px;font-weight:700;color:var(--slate-500);white-space:nowrap">${kg(x.a)}kg → <b style="color:var(--ink)">${kg(x.b)}kg</b></span></div>`).join('')}</div>`, { style: 'justify-content:flex-start' })
    }
    const p0 = w[0].soFar, rows = [[s.days, p0.days, w[1].days, ''], [s.sets, p0.sets, w[1].sets, ''], [s.volume, Math.round(p0.volume / 100) / 10, Math.round(w[1].volume / 100) / 10, 't']]
    return card(sp, T.tableWeekCompare[L], `<table class="wtable"><thead><tr><th></th><th class="n">${s.lastWeek}</th><th class="n">${s.thisWeek}</th><th class="n">${s.change}</th></tr></thead><tbody>${rows.map(([k, a, b, unit]) => `<tr><td class="dim">${k}</td><td class="n dim">${a}${unit}</td><td class="n">${b}${unit}</td><td class="n">${deltaHtml(b, a, unit, L)}</td></tr>`).join('')}</tbody></table>`, { style: 'justify-content:flex-start' })
  })

  // 비교
  def('beforeAfter', 'compare', '3개월 전과 비교', 'Then vs now', ['s', 'm'], (u) => exSeries(u, 'bench').length >= 13, (sp, u, L) => {
    const s = S[L], list = sp.size === 's' ? ['bench'] : ['bench', 'squat', 'lat']
    const rows = list.map((e) => { const v = exSeries(u, e), a = v[v.length - 13], b = v[v.length - 1]; return { e, a, b } })
    const max = Math.max(...rows.map((r) => r.b))
    if (sp.size === 's') { const r = rows[0]; return card(sp, exName(r.e, L), `<div style="display:flex;align-items:flex-end;gap:12px;height:86px">${[[r.a, s.months3, C.soft], [r.b, s.now, C.accent]].map(([v, lab, col]) => `<div style="flex:1;text-align:center;display:flex;flex-direction:column;justify-content:flex-end;height:100%"><span class="wnum sm" style="font-size:14px">${kg(v)}</span><span style="display:block;height:${(v / max) * 52}px;background:${col};border-radius:6px;margin:4px 0 5px"></span><span class="wsub" style="white-space:nowrap">${lab}</span></div>`).join('')}</div>`) }
    return card(sp, `${T.beforeAfter[L]}`, `<div style="display:grid;gap:10px">${rows.map((r) => `<div style="display:grid;grid-template-columns:${L === 'en' ? 92 : 74}px 1fr;gap:10px;align-items:center"><span style="font-size:12.5px;font-weight:700;color:var(--slate-700);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${exName(r.e, L)}</span><div style="position:relative;height:18px"><span style="position:absolute;inset:0 auto 0 0;width:${(r.b / max) * 78}%;background:var(--accent-tint);border-radius:5px"></span><span style="position:absolute;inset:4px auto 4px 0;width:${(r.a / max) * 78}%;background:var(--accent-soft);border-radius:4px"></span><span style="position:absolute;left:calc(${(r.b / max) * 78}% + 6px);top:1px;font-family:var(--font-num);font-size:12px;font-weight:700;color:var(--ink);white-space:nowrap"><span style="color:var(--slate-400)">${kg(r.a)} →</span> ${kg(r.b)}</span></div></div>`).join('')}</div>`)
  })
  def('rankBars', 'compare', '많이 한 운동', 'Most trained', ['m', 'l'], (u) => u.sessions.length >= 4, (sp, u, L) => {
    const cnt = {}; u.sessions.filter((s) => parse(s.date) >= D.addDays(D.TODAY, -30)).forEach((s) => s.entries.forEach((e) => (cnt[e.ex] = (cnt[e.ex] || 0) + e.sets.length)))
    const arr = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, sp.size === 'l' ? 6 : 3), max = arr[0][1]
    return card(sp, `${T.rankBars[L]}<small>30${L === 'ko' ? '일' : 'd'}</small>`, `<div style="display:grid;gap:8px">${arr.map(([e, v], i) => `<div style="display:flex;align-items:center;gap:9px"><span style="width:14px;font-family:var(--font-num);font-size:12px;font-weight:800;color:${i ? 'var(--slate-400)' : 'var(--accent)'}">${i + 1}</span><span style="position:relative;flex:1;height:24px;border-radius:7px;background:var(--surface-100);overflow:hidden"><span style="position:absolute;inset:0 auto 0 0;width:${(v / max) * 100}%;background:${i ? 'var(--accent-tint)' : 'rgba(37,99,235,.16)'}"></span><span style="position:relative;line-height:24px;padding-left:9px;font-size:12.5px;font-weight:700;color:var(--ink)">${exName(e, L)}</span></span><span style="width:36px;text-align:right;font-family:var(--font-num);font-size:12px;font-weight:700;color:var(--slate-600)">${v}</span></div>`).join('')}</div>`, { style: 'justify-content:flex-start' })
  })

  // 머메이드
  const MERMAID_TITLES = {
    'mermaid/split-cycle': ['분할 순환', 'Split cycle'], 'mermaid/week-flow': ['이번 주 흐름', 'Week flow'], 'mermaid/plateau-state': ['벤치프레스 다음 단계', 'Bench next steps'],
    'mermaid/part-sets': ['부위별 주간 세트', 'Weekly sets by muscle'], 'mermaid/squat-volume': ['스쿼트 볼륨', 'Squat volume'], 'mermaid/routine-tree': ['가슴·삼두 (A) 구성', 'Routine A layout'],
  }
  def('mermaid', 'mermaid', 'AI 그림 카드', 'AI diagram card', ['m', 'l'], (u, sp) => !!(window.MMD && window.MMD[sp?.config?.key]), (sp, u, L) => {
    const key = sp.config.key, t = MERMAID_TITLES[key] || ['', '']
    return card(sp, t[L === 'ko' ? 0 : 1], `<div class="mmd ${sp.size}">${window.MMD[key]}</div>`)
  })

  /* ── 공개 API ── */
  const CATS = [['num', '숫자', 'Numbers'], ['trend', '추이', 'Trends'], ['volume', '운동량', 'Volume'], ['date', '날짜별 현황', 'Calendar'], ['balance', '비중·균형', 'Balance'], ['table', '표', 'Tables'], ['compare', '비교', 'Compare'], ['mermaid', '머메이드(AI 자유 그림)', 'Mermaid']]

  function render(spec, user, lang = 'ko') {
    const t = T[spec.type]
    if (!t || !t.sizes.includes(spec.size)) return ''
    return t.render(spec, user, lang)
  }
  // 기본 배치 = 지금 홈의 카드 구성 그대로(이번 주 · 최근 기록 · 지난주 대비 무게 변화)
  const DEFAULT = [{ type: 'numberGroup', size: 'l' }, { type: 'tableRecent', size: 'l' }, { type: 'tableWeekCompare', size: 'm', config: { mode: 'weights' } }]
  function validate(bp, user) {
    return bp.filter((sp) => { const t = T[sp.type]; return t && t.sizes.includes(sp.size) && t.need(user, sp) })
  }
  function renderHome(bp, user, o = {}) {
    let ok = validate(bp, user)
    if (ok.length < 3) ok = validate(DEFAULT, user)
    const hidden = o.hidden || 0
    return `<div class="wgrid">${ok.map((sp) => render(sp, user, o.lang)).join('')}</div>` +
      (hidden ? `<button class="hidden-row" style="margin-top:14px;width:100%;min-height:46px;border:1px dashed var(--faint);background:transparent;box-shadow:none;border-radius:14px;color:var(--muted);font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:6px">${ICON.eyeOff(16)} ${fmt(S[o.lang || 'ko'].hidden, { n: hidden })}</button>` : '')
  }

  /* 폰 프레임 */
  const GLYPHS = `<svg viewBox="0 0 20.33 13.67" width="20.33" height="13.67" style="margin-top:1px">${[6.33, 8.67, 11, 13.67].map((h, i) => `<rect x="${i * 5.667}" y="${13.67 - h}" width="3.333" height="${h}" rx="1.667" fill="currentColor"/>`).join('')}</svg>
    <svg viewBox="0 0 19.33 14.33" width="19.33" height="14.33"><path fill="currentColor" d="M.4 5.5c.5.5 1.3.4 1.9-.1A11 11 0 0 1 9.7 2.6c2.8 0 5.4 1 7.4 2.8.6.6 1.4.6 1.9.1.5-.5.5-1.3 0-1.8A13.7 13.7 0 0 0 9.7 0C6 0 2.5 1.5.4 3.7c-.5.5-.5 1.3 0 1.8Zm3.5 3.6c.6.5 1.3.5 2-.1a6 6 0 0 1 7.6 0c.6.5 1.4.6 1.9 0 .5-.5.6-1.4 0-1.9a8.5 8.5 0 0 0-11.5 0c-.5.5-.6 1.3 0 2Zm4.8 4.8c.6.6 1.3.6 1.9 0l1.2-1.1c.6-.6.7-1.4 0-1.9a3.6 3.6 0 0 0-4.3 0c-.7.5-.6 1.3 0 1.9l1.2 1.1Z"/></svg>
    <svg viewBox="0 0 29.33 13.67" width="29.33" height="13.67" style="margin-top:.33px"><path fill="currentColor" d="M0 6.4C0 4.2 0 3 .4 2.2A3.6 3.6 0 0 1 2.2.4C3 0 4.2 0 6.4 0h13.5c2.2 0 3.4 0 4.2.4.8.4 1.4 1 1.8 1.8.4.8.4 2 .4 4.2v.9c0 2.2 0 3.4-.4 4.2-.4.8-1 1.4-1.8 1.8-.8.4-2 .4-4.2.4H6.4c-2.2 0-3.4 0-4.2-.4a3.6 3.6 0 0 1-1.8-1.8C0 10.7 0 9.5 0 7.3v-.9Z"/><path fill="currentColor" d="M27.33 4.33v5c.6-.14 2-1.25 2-2.5s-1.4-2.36-2-2.5Z"/></svg>`
  function tabbar(active = 0, lang = 'ko') {
    const names = lang === 'en' ? ['Home', 'Routines', 'History', 'Settings'] : ['홈', '루틴', '기록', '설정']
    const icons = [ICON.home(), ICON.dumbbell(), ICON.calendar(), ICON.settings()]
    return `<nav class="tabbar">${names.map((n, i) => `<a class="tab-item${i === active ? ' on' : ''}">${icons[i]}<span>${n}</span></a>`).join('')}</nav>`
  }
  function phone(inner, o = {}) {
    return `<div class="phone"><div class="screen${o.dimStatus ? ' dim-status' : ''}">
      <div class="status"><span class="time">9:41</span><span class="glyphs">${GLYPHS}</span></div><span class="island"></span>
      <div class="body${o.tab === false ? ' no-tab' : ''}"${o.bodyStyle ? ` style="${o.bodyStyle}"` : ''}>${inner}</div>
      ${o.tab === false ? '' : tabbar(o.tab ?? 0, o.lang)}
      ${o.overlay || ''}
      <span class="home-ind"${o.dimStatus ? ' style="background:#fff"' : ''}></span>
    </div></div>`
  }
  function frame(label, note, phoneHtml) {
    return `<section class="frame"><h3 class="frame-label">${label}</h3><p class="frame-note">${note || ''}</p>${phoneHtml}</section>`
  }

  // 홈 상단 고정 영역(AI 영역 밖): 헤더 · 그릿 히어로 · 운동 시작
  function homeTop(user, lang = 'ko') {
    const en = lang === 'en'
    const g = user.grit, hot = user.sessions.length > 2
    const trend = hot ? (() => { const pts = Array.from({ length: 42 }, (_, i) => Math.min(g, Math.round(g * (0.35 + 0.65 * i / 41)))), p = linePath(pts, 400, 44, { pad: 4, lo: 0 }); return `<svg class="grit-trend" viewBox="0 0 400 44" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="gtg${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ea580c" stop-opacity=".16"/><stop offset="1" stop-color="#ea580c" stop-opacity="0"/></linearGradient></defs><path d="${p.area}" fill="url(#gtg${gid++})"/><path d="${p.d}" fill="none" stroke="#ea580c" stroke-width="2" stroke-opacity=".45"/></svg>` })() : ''
    return `<div class="between home-head"><span class="logo"><i>${ICON.dumbbell(17)}</i><b>GritSet</b></span><div class="date"><b>${en ? 'Nov 4' : '11월 4일'}</b><span>${en ? 'Wed' : '수'}</span></div></div>
      <button class="grit-hero" style="min-height:0">${trend}<span class="grit-hero-top"><span class="grit-tierline" style="color:${hot ? '#c2410c' : 'var(--accent)'}">${hot ? '<span class="grit-flame" aria-hidden="true"></span>' : ''}GRIT · ${en ? (hot ? 'Steady' : 'Starter') : (hot ? '꾸준' : '시작')}</span><span class="grit-desc">${en ? (hot ? 'Trained yesterday — keep the chain going' : 'Two workouts in — nice start') : (hot ? '어제 운동했어요 · 오늘 하면 연속 +1' : '운동 2번 · 좋은 시작이에요')}</span></span><span class="grit-num num-font${hot ? ' grit-score-hot' : ''}" style="color:${hot ? '#ea580c' : 'var(--ink)'}">${g}</span></button>
      <button class="bigstart" style="margin-bottom:6px"><span class="play">${ICON.play()}</span><span><span class="bs-title" style="display:block">${en ? 'Start workout' : '운동 시작'}</span><span class="bs-sub" style="display:block">${en ? 'Pick a routine or log as you go' : '루틴을 고르거나 그때그때 기록해요'}</span></span></button>`
  }

  window.GW = { TYPES: T, CATS, S, ICON, render, renderHome, validate, DEFAULT, phone, frame, homeTop, tabbar, weeks, exSeries, prs, lineChart, bars, fmt }
})()
if (/[?&]w=375/.test(location.search)) document.documentElement.classList.add('w375')
