import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const S = import.meta.dirname, OUT = 'C:/health-app/docs/store-assets/2026-11'
const F = {
  ko: [
    ['home', '01-home', '무료 · 광고 없는\n운동 기록', '결제도 광고도 없이, 기록 기능을 그대로'],
    ['chat', '02-ai-chatgpt', '내 ChatGPT 계정을 연결하면\nAI 헬스 코치', 'GritSet에 따로 내는 돈 없이 · ChatGPT 이용 조건은 OpenAI 기준'],
    ['routines', '03-ai-routine', 'AI가 내 기록을 보고\n루틴을 짜 줘요', '바뀌는 내용을 확인한 뒤에만 적용돼요'],
    ['picker', '04-picker', '오늘 할 루틴을\n고르고 시작', '오늘 차례가 미리 선택 · 운동 목록 확인'],
    ['workout', '05-workout', '탭 몇 번으로\n세트 기록', '입력하는 즉시 자동 저장 · 휴식 타이머'],
    ['history', '06-history', '달력으로 보는\n운동 기록', '날짜·운동·부위별로 한눈에'],
    ['grit', '07-grit', '꾸준함이 쌓이는\n그릿 지수', '실제 운동 기록으로만 올라가요'],
  ],
  en: [
    ['home', '01-home', 'Free workout log.\nNo ads.', 'No payments, no ads, no locked logging features'],
    ['chat', '02-ai-chatgpt', 'Connect your own ChatGPT\nfor an AI fitness coach', 'No extra charge from GritSet · ChatGPT access follows OpenAI terms'],
    ['routines', '03-ai-routine', 'AI builds routines\nfrom your records', 'Nothing changes until you review and apply it'],
    ['picker', '04-picker', "Pick today's routine,\nthen start", 'Up next is preselected · review the exercises'],
    ['workout', '05-workout', 'Log a set\nin a few taps', 'Saved as you type · rest timer included'],
    ['history', '06-history', 'Your training\non a calendar', 'By date, exercise and muscle group'],
    ['grit', '07-grit', 'GRIT grows as\nyou keep showing up', 'It only climbs with real workouts'],
  ],
}
const IOS = {
  ko: { 0: ['광고 없는\n운동 기록', '결제 유도 없이, 기록에만 집중'], 1: ['내 ChatGPT 계정을 연결하면\nAI 헬스 코치', '선택 기능 · 동의한 기록만 보내요'] },
  en: { 0: ['Workout log.\nNo ads.', 'No paywalls, just your training'], 1: ['Connect your own ChatGPT\nfor an AI fitness coach', 'Optional · only what you agree to share'] },
}
const SIZES = { android: [1080, 1920], ios: [1206, 2622] }
const html = (lang, [raw, , title, sub], [W, H], i) => {
  const k = W / 1080, blue = i < 2
  const imgW = Math.round(W * 0.8)
  return `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden}
body{font-family:Pretendard,'Malgun Gothic','Segoe UI',sans-serif;background:${blue ? '#2563eb' : '#f4f6f9'};color:${blue ? '#fff' : '#0f172a'};display:flex;flex-direction:column;align-items:center}
h1{margin-top:${Math.round(H * 0.055)}px;font-size:${Math.round(76 * k)}px;line-height:1.24;font-weight:800;letter-spacing:-0.03em;text-align:center;white-space:pre-line;word-break:keep-all}
p{margin-top:${Math.round(22 * k)}px;font-size:${Math.round(31 * k)}px;font-weight:600;opacity:${blue ? 0.88 : 0.62};text-align:center;white-space:nowrap}
.ph{margin-top:${Math.round(H * 0.035)}px;width:${imgW}px;border-radius:${Math.round(64 * k)}px ${Math.round(64 * k)}px 0 0;overflow:hidden;border:${Math.round(10 * k)}px solid ${blue ? '#0f172a' : '#0f172a'};border-bottom:0;box-shadow:0 ${Math.round(30 * k)}px ${Math.round(80 * k)}px rgba(15,23,42,.28);flex:1;background:#f4f6f9}
.ph img{width:100%;display:block}
</style><h1>${title}</h1><p>${sub}</p><div class="ph"><img src="${pathToFileURL(`${S}/raw/${lang}-${raw}.png`)}"></div>`
}
const port = 9360
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${S}/prof-compose-${Date.now()}`, '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page') } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map()
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id) } }
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
await send('Page.enable')
for (const [plat, size] of Object.entries(SIZES)) for (const lang of ['ko', 'en']) {
  mkdirSync(`${OUT}/${plat}/${lang}`, { recursive: true })
  await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false })
  for (const [i, f0] of F[lang].entries()) {
    const o = plat === 'ios' && IOS[lang][i]; const f = o ? [f0[0], f0[1], ...o] : f0
    const file = `${S}/frame.html`; writeFileSync(file, html(lang, f, size, i), 'utf8')
    await send('Page.navigate', { url: pathToFileURL(file).href }); await sleep(900)
    const r = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(`${OUT}/${plat}/${lang}/${f[1]}.png`, Buffer.from(r.result.data, 'base64'))
  }
}
ws.close(); chrome.kill(); console.log('done')
