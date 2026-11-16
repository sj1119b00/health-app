import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const [lang, port] = [process.argv[2], Number(process.argv[3])]
const S = import.meta.dirname
const BASE = 'http://localhost:5199/'
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${S}/prof-${lang}-${Date.now()}`, '--no-first-run', '--hide-scrollbars', `--lang=${lang === 'ko' ? 'ko-KR' : 'en-US'}`, 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 40 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page') } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map()
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id) } }
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result?.result?.value }
const go = async (hash, wait = 2500) => { await ev(`location.hash = ${JSON.stringify(hash)}`); await sleep(wait) }
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${S}/raw/${lang}-${name}.png`, Buffer.from(r.result.data, 'base64')); console.log('shot', lang, name) }
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const D = Date, off = -86400000; class FD extends D { constructor(...a) { if (a.length === 0) super(D.now() + off); else super(...a) } static now() { return D.now() + off } } window.Date = FD })()` })
await send('Page.navigate', { url: BASE }); await sleep(3000)
const demo = readFileSync(`${S}/demo-${lang}.json`, 'utf8')
await ev(`(async () => {
  localStorage.setItem('health:lang', '${lang}'); localStorage.setItem('health:unit', '${lang === 'en' ? 'lb' : 'kg'}')
  for (const k of ['app-guide','home','history','routine-edit','test','workout','routines','stats','grit']) localStorage.setItem('health:tour:' + k, '1')
  localStorage.setItem('gritset.ai.chatNotice.v1', '1'); localStorage.setItem('health:lastBackupAt', new Date().toISOString())
  const repo = await import('/src/repo.ts'); await repo.importJson(${JSON.stringify(demo)})
  return 'ok' })()`)
await send('Page.reload'); await sleep(6000)
await go('/', 6000); await shot('home')
console.log('home text:', (await ev('document.body.innerText')).slice(0, 300).replace(/\n/g, ' | '))
await go('/history'); await shot('history')
await go('/stats'); await shot('stats')
await go('/grit'); await shot('grit')
await go('/routines'); await shot('routines')
await go('/workout', 3500); await shot('picker'); await go('/', 1500)
await go('/workout?routine=1', 3500)
await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /Start without suggestions|추천 없이/.test(b.innerText || '')); if (b) b.click() })()`); await sleep(2000)
console.log('btns', await ev(`[...document.querySelectorAll('button')].map(b => (b.innerText || '').trim().slice(0, 16)).filter(Boolean).join(' / ')`))
for (let i = 0; i < 2; i++) { console.log('click', await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /^(완료|Done|Complete|Log set|Finish set)$/.test((b.innerText || '').trim())); if (b) b.click(); return b ? b.innerText : 'none' })()`)); await sleep(1800) }
await shot('workout')
await go('/ai-chat', 3500); await shot('chat')
ws.close(); chrome.kill()
