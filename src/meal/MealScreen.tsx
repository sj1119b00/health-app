import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { getLang, t, type MsgKey } from '../i18n'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { AgentService } from '../agent/service'
import { clearAIError, recordAIError } from '../ai/lastError'
import { loadCoach } from '../ai/storage'
import { useAIStatus } from '../home/useAIReady'
import { appConfirm } from '../lib/dialog'
import { monthDayLabel } from '../lib/dateFmt'
import { dateKey } from '../logic/calendar'
import { reducedMotion } from '../lib/motion'
import { showToast } from '../components/rd/toastBus'
import { blankDraft, fmtMid, makeMealPrompt, MAX_ITEMS, MAX_NOTE, MEAL_REPAIR, parseMeal, resolve, sumItems, sumMeals, toDraft, type DraftItem, type Totals } from './estimate'
import { photoToBase64 } from './image'
import { addMeal, countMealsBefore, deleteMeal, listMeals, updateMeal } from './store'
import { NUTRIENTS, type Meal, type Nutrient, type Range } from './types'
import '../tracker/tracker.css'
import './meal.css'

const LABEL: Record<Nutrient, MsgKey> = { kcal: 'rdf.kcalShort', carbs: 'rdf.carbs', protein: 'rdf.protein', fat: 'rdf.fat' }
const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const errorKey = (code: string): MsgKey =>
  code === 'NO_FOOD' ? 'rdf.err.noFood' : code === 'PHOTO_UNREADABLE' ? 'rdf.err.photo' : code === 'TIMEOUT' ? 'rdf.err.timeout' : code === 'BUSY' ? 'rdf.err.busy' : 'rdf.err.fail'
/** 카드가 차례로 올라오는 등장 모션(다른 화면과 같은 m-rise) */
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties
/** 고친 게 있는지 비교할 때 쓰는 값(저장될 모양 그대로) */
const snapshot = (items: DraftItem[]) => JSON.stringify(items.map(resolve))

const RECENT_DAYS = 7, MORE_DAYS = 30
const num = (n: number) => n.toLocaleString('en-US')
const mid = (r: Range) => (r.lo + r.hi) / 2
// 탄단지: 그래프 색, 1g당 칼로리(비율 계산용)
const MACROS = ['carbs', 'protein', 'fat'] as const
const COLOR = { carbs: 'var(--accent)', protein: 'var(--green-600)', fat: 'var(--amber)' }
const KCAL_PER = { carbs: 4, protein: 4, fat: 9 }
/** 탄단지가 칼로리에서 차지하는 비율(%). 셋의 합은 100(기록이 없으면 전부 0). */
function shares(t: Totals): number[] {
  const e = MACROS.map((k) => mid(t[k]) * KCAL_PER[k]), sum = e[0] + e[1] + e[2]
  if (!sum) return [0, 0, 0]
  const c = Math.round((e[0] / sum) * 100), p = Math.min(Math.round((e[1] / sum) * 100), 100 - c)
  return [c, p, 100 - c - p]
}
const CONSENT_KEY = 'gritset.meal.sendConsent.v1'
const hasMealConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } }
const giveMealConsent = () => { try { localStorage.setItem(CONSENT_KEY, '1') } catch { /* 저장 실패면 다음에 다시 묻는다 */ } }

/** 확인·수정 중인 식사. uid가 있으면 저장된 기록을 고치는 중(before = 열었을 때 모습), 없으면 방금 계산한 저장 전 결과. */
interface Review { uid?: string; when?: string; before?: string; source: Meal['source']; note?: string; items: DraftItem[] }

/**
 * 식단: 사진(또는 글)을 ChatGPT가 어림 계산 → 사용자가 확인·수정 → 저장. 숫자는 범위로 남기고, 화면엔 가운데 값 하나로 보인다.
 * 사진 없이 성분표를 보고 숫자를 직접 적을 수도 있다(AI 없이도 — 그 값은 범위 없이 그대로).
 * 확인 화면 없이 저장하지 않고, 저장한 값을 앱이 다시 계산하지 않는다. 사진은 저장하지 않는다. 하단 바 탭이라 목록 화면엔 뒤로가 없다.
 */
export default function MealScreen({ provider = nativeProvider }: { provider?: Provider }) {
  const status = useAIStatus(provider)
  // 연결 확인이 끝나기 전: AI를 켜 둔 사람이면 쓸 수 있다고 보고 입력 칸을 먼저 보여 준다(안내문이 깜빡이지 않게). 실제로 안 되면 계산할 때 오류로 알린다.
  const [consented] = useState(() => loadCoach().consent)
  const ai = status === 'ready' || (status === 'checking' && consented)
  // 처음엔 최근 7일만, "더 보기"를 누를 때마다 30일씩 더 거슬러 올라간다
  const [opened] = useState(() => new Date())
  const [span, setSpan] = useState(RECENT_DAYS)
  const today = dateKey(opened), since = dateKey(new Date(opened.getTime() - span * 86400000))
  const meals = useLiveQuery(() => listMeals(since), [since])
  const older = useLiveQuery(() => countMealsBefore(since), [since])
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [flash, setFlash] = useState(false)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [error, setError] = useState<MsgKey | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [openDay, setOpenDay] = useState<string | null>(null)
  const service = useRef<AgentService | null>(null)
  useEffect(() => () => { service.current?.dispose() }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  // 목록 ↔ 등록 ↔ 확인 화면을 오갈 때는 맨 위에서 시작한다(저장하고 돌아오면 오늘 합계가 바로 보이게). 처음 들어올 때는 경로 전환 모션에 맡긴다.
  const view = review ? 'review' : adding ? 'add' : 'list', entered = useRef(false)
  useEffect(() => { if (entered.current) window.scrollTo(0, 0); else entered.current = true }, [view])
  // 등록·확인은 한 화면 안의 단계라 하단 바를 숨긴다(내용을 가리지 않고, 계산·고친 내용을 실수로 두고 떠나지 않게)
  useEffect(() => {
    if (view === 'list') return
    document.body.classList.add('rd-no-tabbar')
    return () => document.body.classList.remove('rd-no-tabbar')
  }, [view])

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) { setPhoto({ file, url: URL.createObjectURL(file) }); setError(null) }
  }

  async function estimate() {
    if (busy || (!photo && !note.trim())) return
    // 전송 범위가 넓어지는 기능이라 처음 한 번 따로 동의를 받는다(개인정보처리방침의 약속)
    if (!hasMealConsent()) {
      if (!(await appConfirm(t('rdf.consent.title'), { message: t('rdf.consent.msg'), confirmText: t('rdf.consent.ok') }))) return
      giveMealConsent()
    }
    setError(null); setStep(0); setBusy(true)
    const svc = new AgentService(provider)
    service.current = svc
    try {
      const image = photo ? await photoToBase64(photo.file) : undefined
      const text = note.trim()
      const items = await svc.consult(() => makeMealPrompt({ lang: getLang(), note: text, hasPhoto: !!image }), parseMeal,
        (code) => (code === 'INVALID_RESPONSE' ? MEAL_REPAIR : undefined), { label: 'meal', image, budgetMs: 90000, onProgress: (e) => setStep((n) => Math.max(n, e.stage === 'created' ? 1 : 2)) })
      clearAIError()
      setReview({ source: image ? 'photo' : 'text', note: text, items: items.map(toDraft) })
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      if (code !== 'CANCELLED' && code !== 'DISPOSED') { if (code !== 'NO_FOOD' && code !== 'PHOTO_UNREADABLE') recordAIError('meal', e); setError(errorKey(code)) }
    } finally { svc.dispose(); service.current = null; setBusy(false) }
  }

  function openMeal(m: Meal) {
    const items = m.items.map(toDraft)
    const when = m.date === today ? hhmm(m.at) : `${monthDayLabel(m.date)} ${hhmm(m.at)}`
    setReview({ uid: m.uid, when, before: snapshot(items), source: m.source, note: m.note, items })
  }
  async function save() {
    if (!review) return
    const items = review.items.map(resolve).map((it) => ({ ...it, name: it.name || t('rdf.item.unnamed') }))
    if (!items.length) { showToast(t('rdf.needItem')); return }
    if (review.uid) { await updateMeal(review.uid, items); showToast(t('rdf.updated')) }
    else { await addMeal({ source: review.source, note: review.note, items }); showToast(t('rdf.saved')); setNote(''); setPhoto(null); setAdding(false); setFlash(true) }
    setReview(null)
  }
  async function remove() {
    if (!review?.uid) return
    if (!(await appConfirm(t('rdf.delete.title'), { message: t('rdf.delete.msg'), confirmText: t('rdf.delete'), danger: true }))) return
    await deleteMeal(review.uid)
    showToast(t('rdf.deleted'))
    setReview(null)
  }
  /** 뒤로: 확인 화면에서는 앞 화면으로. 저장 전 결과나 고친 내용이 있으면 먼저 묻는다(30초 걸린 계산이 실수로 사라지지 않게). */
  async function back() {
    if (!review) {
      if (adding) { service.current?.cancel(); setAdding(false) }
      return
    }
    // 저장 전 AI 결과는 늘 묻고, 고치기·직접 적기는 바꾼 게 있을 때만 묻는다
    const unsaved = review.before === undefined || snapshot(review.items) !== review.before
    if (unsaved && !(await appConfirm(t('rdf.discard.title'), { message: t(review.uid || review.source === 'manual' ? 'rdf.discard.edit' : 'rdf.discard.new'), confirmText: t('rdf.discard.cta'), danger: true }))) return
    setReview(null)
  }

  /** 성분표 보고 직접 적기: 빈 음식 한 칸으로 확인 화면을 연다(AI 없이) */
  function manual() {
    const items = [blankDraft()]
    setReview({ source: 'manual', before: snapshot(items), items })
  }

  const reviewTitle = (r: Review): MsgKey => (r.uid ? 'rdf.edit.title' : r.source === 'manual' ? 'rdf.manual.title' : 'rdf.review.title')
  const head = (
    <header className="rdt-head">
      {review || adding
        ? <button type="button" className="rdt-iconbtn m-press" aria-label={t('common.back')} onClick={() => void back()}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
        : <span />}
      <span className="rdt-title"><h1 className="ell">{review ? t(reviewTitle(review)) : t(adding ? 'rdf.add.title' : 'rdf.title')}</h1></span>
      <span />
    </header>
  )

  if (review) return (
    <div className="rdt rdm">
      {head}
      <p className="rdm-sub m-rise">{review.uid ? t('rdf.edit.sub', { time: review.when ?? '' }) : t(review.source === 'manual' ? 'rdf.manual.sub' : 'rdf.review.sub')}</p>
      <MacroCard title={t('rdf.review.total')} totals={sumItems(review.items.map(resolve))} d={40} />
      {review.items.map((d, i) => (
        <ItemEditor key={i} d={d} delayMs={80 + Math.min(i, 5) * 40}
          onChange={(next) => setReview({ ...review, items: review.items.map((x, j) => (j === i ? next : x)) })}
          onRemove={() => setReview({ ...review, items: review.items.filter((_, j) => j !== i) })} />
      ))}
      {review.items.length < MAX_ITEMS && (
        <button type="button" className="rdt-btn m-press" onClick={() => setReview({ ...review, items: [...review.items, blankDraft()] })}>+ {t('rdf.item.add')}</button>
      )}
      {review.source !== 'manual' && <p className="rdm-note">{t('rdf.rough')}</p>}
      <div className="rdm-actions">
        {review.uid && <button type="button" className="rdt-btn danger m-press" onClick={remove}>{t('rdf.delete')}</button>}
        <button type="button" className="rdt-btn blue m-press" onClick={save}>{t('rdf.save')}</button>
      </div>
    </div>
  )

  if (adding) return (
    <div className="rdt rdm">
      {head}
      {busy ? <Waiting step={step} photoUrl={photo?.url} onCancel={() => service.current?.cancel()} /> : !ai ? (
        // AI를 못 쓰면 사진 계산 대신 이유와 설정으로 가는 길, 그리고 직접 적기
        <>
          <div className="rdt-card m-rise">
            {status === 'unsupported' ? <p className="rdm-note">{t('rdf.add.unsupported')}</p> : (
              <>
                <p className="rdm-note">{t('rdf.add.needAI')}</p>
                <Link className="rdt-btn blue m-press rdm-linkbtn" to="/settings" state={{ focus: 'ai' }}>{t('rdc.toSettings')}</Link>
              </>
            )}
          </div>
          <ManualButton onClick={manual} d={60} />
        </>
      ) : (
        <>
          <label className={`rdm-zone rdm-file m-press m-rise${photo ? ' on' : ''}`}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            {t('rdf.add.camera')}
            <input type="file" accept="image/*" capture="environment" onChange={pick} />
            {photo && <><img className="m-pop" src={photo.url} alt="" /><em>{t('rdf.add.retake')}</em></>}
          </label>
          <div className="rdm-zone-row">
            <label className="rdm-link rdm-file m-press">{t('rdf.add.album')}<input type="file" accept="image/*" onChange={pick} /></label>
            {photo && <button type="button" className="rdm-link m-press" onClick={() => setPhoto(null)}>{t('rdf.add.photoOff')}</button>}
          </div>
          <div className="rdt-card m-rise" style={delay(60)}>
            <p className="rdm-note">{t('rdf.add.tip')}</p>
            <label className="rdt-field">
              <span className="rdm-lab">{t('rdf.add.note')}</span>
              <input className="rdm-inp" type="text" maxLength={MAX_NOTE} value={note} placeholder={t('rdf.add.notePh')} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          {error && <p className="rdm-err" role="alert">{t(error)}</p>}
          <button type="button" className="rdt-btn blue m-press" disabled={!photo && !note.trim()} onClick={estimate}>{t('rdf.add.go')}</button>
          <p className="rdm-note">{t('rdf.add.sendNote')}</p>
          <span className="rdm-or" aria-hidden="true">{t('rdf.add.or')}</span>
          <ManualButton onClick={manual} d={120} />
        </>
      )}
    </div>
  )

  // 기록을 읽는 동안에도 머리줄(뒤로)은 바로 보인다
  if (meals === undefined) return <div className="rdt rdm">{head}</div>
  const todays = meals.filter((m) => m.date === today)
  const pastDays = [...new Set(meals.filter((m) => m.date !== today).map((m) => m.date))].sort().reverse()

  return (
    <div className="rdt rdm">
      {head}
      {todays.length ? <MacroCard title={t('rdf.today')} totals={sumMeals(todays)} d={40} /> : (
        <div className="rdt-card m-rise" style={delay(40)}><div className="rdt-card-h"><b>{t('rdf.today')}</b></div><span className="rdm-muted">{t('rdf.today.empty')}</span></div>
      )}

      {todays.length > 0 && (
        <div className="rdt-card m-rise" style={delay(140)}>
          {[...todays].reverse().map((m, i) => <MealRow key={m.uid} m={m} onOpen={openMeal} flash={flash && i === 0} />)}
        </div>
      )}

      <WeekBars meals={meals} opened={opened} />

      {(pastDays.length > 0 || !!older) && (
        <div className="rdt-card m-rise" style={delay(240)}>
          <div className="rdt-card-h"><b>{t(span === RECENT_DAYS ? 'rdf.past' : 'rdf.past.all')}</b></div>
          {pastDays.map((d) => {
            const dayMeals = meals.filter((m) => m.date === d), sum = sumMeals(dayMeals), open = openDay === d
            return (
              <div key={d} className="rdm-day">
                <button type="button" className="rdm-meal day m-press" aria-expanded={open} onClick={() => setOpenDay(open ? null : d)}>
                  <span className="rdm-meal-t">{monthDayLabel(d)}</span>
                  <span className="rdm-meal-b"><span className="ell">{t('rdf.protein')} {t('rdf.g', { v: fmtMid(sum.protein) })}</span></span>
                  <span className="rdm-meal-v nw">{fmtMid(sum.kcal)} kcal</span>
                  <svg className="rdm-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {open && [...dayMeals].reverse().map((m) => <MealRow key={m.uid} m={m} onOpen={openMeal} inset />)}
              </div>
            )
          })}
          {!!older && <button type="button" className="rdt-btn m-press" onClick={() => setSpan(span + MORE_DAYS)}>{t('rdf.past.more')}</button>}
        </div>
      )}
      <p className="rdm-note">{t('rdf.rough')}</p>
      {/* AI가 없어도 직접 적기로 기록할 수 있으니 늘 보인다 */}
      <button type="button" className="rdm-fab m-press m-pop" style={delay(300)} aria-label={t('rdf.add.title')} onClick={() => { setError(null); setFlash(false); setAdding(true) }}>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </div>
  )
}

// 기다림 단계는 ChatGPT가 실제로 알려 준 진행(요청 받음 → 답 쓰기 시작)만 따른다. 알림이 없는 옛 앱은 첫 단계에 머문다(가짜 진행 없음).
const STEPS: { key: MsgKey; color: string }[] = [
  { key: 'rdf.step.send', color: COLOR.carbs },
  { key: 'rdf.step.look', color: COLOR.protein },
  { key: 'rdf.step.write', color: COLOR.fat },
]
/** 계산을 기다리는 화면: 접시 둘레 링이 단계마다 채워지고, 사진이 있으면 그 위를 스캔선이 훑는다. */
function Waiting({ step, photoUrl, onCancel }: { step: number; photoUrl?: string; onCancel: () => void }) {
  return (
    <div className="rdm-wait" role="status">
      <div className="rdm-plate m-pop">
        <svg viewBox="0 0 240 240" aria-hidden="true">
          <circle cx="120" cy="120" r="112" fill="none" stroke="var(--border)" strokeWidth="10" />
          <g transform="rotate(-90 120 120)">
            {STEPS.map((s, i) => step >= i && <circle key={s.key} className={`rdm-arc${step > i ? ' done' : ''}`} cx="120" cy="120" r="112" pathLength={300} stroke={s.color} strokeDashoffset={-(3 + i * 100)} />)}
          </g>
        </svg>
        <span className="rdm-comet"><i /></span>
        <div className="rdm-dish">
          {photoUrl ? <><img src={photoUrl} alt="" /><span className="rdm-scan" /></> : <span className="rdm-dots"><i /><i /><i /></span>}
        </div>
      </div>
      <div className="rdt-card rdm-steps">
        {STEPS.map((s, i) => (
          <span key={s.key} className={step > i ? 'done' : step === i ? 'on' : ''}>
            <i><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg></i>
            {t(s.key)}
          </span>
        ))}
      </div>
      <span className="rdm-muted">{t('rdf.busy.sub')}</span>
      <button type="button" className="rdt-btn m-press" onClick={onCancel}>{t('rdf.cancel')}</button>
    </div>
  )
}

/** 최근 7일(오늘 포함) 하루 칼로리 막대. 숫자는 범위의 가운데 값. */
function WeekBars({ meals, opened }: { meals: Meal[]; opened: Date }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(opened.getTime() - (6 - i) * 86400000), key = dateKey(d)
    return { key, kcal: Math.round(mid(sumMeals(meals.filter((m) => m.date === key)).kcal)), label: i === 6 ? t('rdf.week.today') : d.toLocaleDateString(getLang(), { weekday: 'short' }) }
  })
  const max = Math.max(...days.map((x) => x.kcal))
  if (!max) return null
  return (
    <div className="rdt-card m-rise" style={delay(190)}>
      <div className="rdt-card-h"><b>{t('rdf.week')}</b></div>
      <div className="rdm-week">
        {days.map((x, i) => (
          <div key={x.key} className={i === 6 ? 'now' : ''}>
            <b className="nw">{x.kcal ? num(x.kcal) : ''}</b>
            <i style={{ height: Math.round((x.kcal / max) * 64), ...delay(i * 50) }} />
            <span className="nw">{x.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 성분표 보고 직접 적기 버튼(등록 화면) */
function ManualButton({ onClick, d }: { onClick: () => void; d: number }) {
  return (
    <button type="button" className="rdt-card rdm-manual m-press m-rise" style={delay(d)} onClick={onClick}>
      <span className="rdm-manual-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12v18H6z" /><path d="M9 7h6M9 11h6M9 15h4" /></svg></span>
      <span className="rdm-manual-t"><b>{t('rdf.add.manual')}</b><span>{t('rdf.add.manualSub')}</span></span>
    </button>
  )
}

/** 식사 한 줄: 시각 · 음식 이름들 · 칼로리(가운데 값). 누르면 고치기. */
function MealRow({ m, onOpen, inset, flash }: { m: Meal; onOpen: (m: Meal) => void; inset?: boolean; flash?: boolean }) {
  const sum = sumItems(m.items), time = hhmm(m.at), foods = m.items.map((it) => it.name).join(', '), kcal = fmtMid(sum.kcal)
  return (
    <button type="button" className={`rdm-meal m-press${inset ? ' inset' : ''}${flash ? ' new' : ''}`} aria-label={t('rdf.meal.aria', { time, foods, kcal })} onClick={() => onOpen(m)}>
      <span className="rdm-meal-t">{time}</span>
      <span className="rdm-meal-b"><b className="ell">{foods}</b><span className="ell">{t('rdf.protein')} {t('rdf.g', { v: fmtMid(sum.protein) })}</span></span>
      <span className="rdm-meal-v nw">{kcal} kcal</span>
    </button>
  )
}

/** 처음 나타날 때 0에서 올라가는 숫자. 그 뒤로는 값을 그대로 따라간다. */
function useCountUp(value: number): number {
  const [k, setK] = useState(() => (reducedMotion() ? 1 : 0))
  useEffect(() => {
    if (reducedMotion()) return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / 700); setK(1 - (1 - p) ** 3); if (p < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return Math.round(value * k)
}

/** 합계 카드: 링 가운데 큰 칼로리(범위의 가운데 값), 옆에 탄단지 그램(가운데 값)·비율(%). 어림값일 때만 "약"을 붙인다. */
function MacroCard({ title, totals, d }: { title: string; totals: Totals; d: number }) {
  const pct = shares(totals), start = [0, pct[0], pct[0] + pct[1]]
  const kcal = useCountUp(Math.round(mid(totals.kcal)))
  return (
    <div className="rdt-card m-rise" style={delay(d)}>
      <div className="rdt-card-h"><b>{title}</b></div>
      <div className="rdm-sum">
        <svg className="rdm-ring" viewBox="0 0 132 132" role="img" aria-label={t(totals.kcal.lo !== totals.kcal.hi ? 'rdf.kcal' : 'rdf.kcalExact', { v: fmtMid(totals.kcal) })}>
          <circle cx="66" cy="66" r="54" fill="none" stroke="var(--surface-50)" strokeWidth="14" />
          <g transform="rotate(-90 66 66)">
            {MACROS.map((k, i) => pct[i] > 0 && <circle key={k} className="rdm-seg" cx="66" cy="66" r="54" pathLength={100} stroke={COLOR[k]} strokeDasharray={`${Math.max(pct[i] - 1.5, 0.5)} 100`} strokeDashoffset={-start[i]} style={delay(i * 120)} />)}
          </g>
          {totals.kcal.lo !== totals.kcal.hi && <text x="66" y="48" textAnchor="middle" fontSize="12" fill="var(--muted)">{t('rdf.about')}</text>}
          <text x="66" y="74" textAnchor="middle" fontSize="25" fontWeight="900" fill="var(--ink)">{num(kcal)}</text>
          <text x="66" y="91" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--muted)">kcal</text>
        </svg>
        <div className="rdm-legend">
          {MACROS.map((k, i) => (
            <div key={k}>
              <i style={{ background: COLOR[k] }} />
              <span><b>{t(LABEL[k])}</b><em className="nw">{t('rdf.g', { v: fmtMid(totals[k]) })}</em></span>
              <strong className="nw">{pct[i]}%</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** 음식 하나 고치기: 이름, 숫자 네 칸. 빈 칸은 AI 값(흐린 글씨, 가운데 값)을 쓰고, 적으면 그 값으로 저장한다. 새로 더한 빈 음식은 숫자 칸이 펼쳐져 있다. */
function ItemEditor({ d, delayMs, onChange, onRemove }: { d: DraftItem; delayMs: number; onChange: (d: DraftItem) => void; onRemove: () => void }) {
  const now = resolve(d)
  const setOver = (k: Nutrient, raw: string) => {
    const over = { ...d.over }
    const n = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(n) || n < 0) delete over[k]; else over[k] = Math.min(n, 9999)
    onChange({ ...d, over })
  }
  const [nums, setNums] = useState(() => Object.keys(d.over).length > 0 || (!d.base.name && NUTRIENTS.every((k) => d.base[k].hi === 0)))
  return (
    <div className="rdt-card rdm-item m-rise" style={delay(delayMs)}>
      <div className="rdm-item-h">
        <input className="rdm-inp" type="text" maxLength={40} aria-label={t('rdf.item.name')} placeholder={t('rdf.item.name')} value={d.name} onChange={(e) => onChange({ ...d, name: e.target.value })} />
        <button type="button" className="rdt-iconbtn m-press" aria-label={t('rdf.item.remove', { name: d.name || t('rdf.item.unnamed') })} onClick={onRemove}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </div>
      <div className="rdm-item-v">
        <span className="rdm-muted ell">{d.base.amount}</span>
        <b className="nw">{t(now.kcal.lo !== now.kcal.hi ? 'rdf.kcal' : 'rdf.kcalExact', { v: fmtMid(now.kcal) })}</b>
      </div>
      <button type="button" className="rdm-link rdm-numlink m-press" aria-expanded={nums} onClick={() => setNums(!nums)}>{t(nums ? 'rdf.item.numsHide' : 'rdf.item.nums')}</button>
      {nums && (
        <div className="rdm-nums m-rise">
          {NUTRIENTS.map((k) => (
            <label key={k} className={d.over[k] != null ? 'on' : ''}>
              <i>{t(LABEL[k])}</i>
              <input type="text" inputMode="numeric" aria-label={t(LABEL[k])} placeholder={fmtMid(now[k])} value={d.over[k] ?? ''} onChange={(e) => setOver(k, e.target.value.replace(/[^0-9.]/g, ''))} />
              <em>{d.over[k] != null ? t('rdf.item.typed') : k === 'kcal' ? 'kcal' : 'g'}</em>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
