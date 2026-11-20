import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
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
import { Loader } from '../components/rd/Loader'
import { pickLoader } from '../components/rd/loaderPick'
import { showToast } from '../components/rd/toastBus'
import { blankDraft, fmtRange, makeMealPrompt, MAX_ITEMS, MAX_NOTE, MEAL_REPAIR, parseMeal, resolve, sumItems, sumMeals, toDraft, type DraftItem, type Totals } from './estimate'
import { photoToBase64 } from './image'
import { addMeal, countMealsBefore, deleteMeal, listMeals, updateMeal } from './store'
import { NUTRIENTS, type Meal, type Nutrient } from './types'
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
const CONSENT_KEY = 'gritset.meal.sendConsent.v1'
const hasMealConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1' } catch { return false } }
const giveMealConsent = () => { try { localStorage.setItem(CONSENT_KEY, '1') } catch { /* 저장 실패면 다음에 다시 묻는다 */ } }

/** 확인·수정 중인 식사. uid가 있으면 저장된 기록을 고치는 중(before = 열었을 때 모습), 없으면 방금 계산한 저장 전 결과. */
interface Review { uid?: string; when?: string; before?: string; source: Meal['source']; note?: string; items: DraftItem[] }

/**
 * 식단: 사진(또는 글)을 ChatGPT가 어림 계산 → 사용자가 확인·수정 → 저장. 숫자는 한 값이 아니라 범위로 남긴다.
 * 확인 화면 없이 저장하지 않고, 저장한 값을 앱이 다시 계산하지 않는다. 사진은 저장하지 않는다.
 */
export default function MealScreen({ provider = nativeProvider }: { provider?: Provider }) {
  const navigate = useNavigate()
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
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState<MsgKey | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [openDay, setOpenDay] = useState<string | null>(null)
  const service = useRef<AgentService | null>(null)
  useEffect(() => () => { service.current?.dispose() }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  // 목록 ↔ 확인 화면을 오갈 때는 맨 위에서 시작한다(저장하고 돌아오면 오늘 합계가 바로 보이게). 처음 들어올 때는 경로 전환 모션에 맡긴다.
  const inReview = !!review, entered = useRef(false)
  useEffect(() => { if (entered.current) window.scrollTo(0, 0); else entered.current = true }, [inReview])

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) { setPhoto({ file, url: URL.createObjectURL(file) }); setError(null) }
  }

  async function estimate() {
    if (busy != null || (!photo && !note.trim())) return
    // 전송 범위가 넓어지는 기능이라 처음 한 번 따로 동의를 받는다(개인정보처리방침의 약속)
    if (!hasMealConsent()) {
      if (!(await appConfirm(t('rdf.consent.title'), { message: t('rdf.consent.msg'), confirmText: t('rdf.consent.ok') }))) return
      giveMealConsent()
    }
    setError(null); setBusy(pickLoader())
    const svc = new AgentService(provider)
    service.current = svc
    try {
      const image = photo ? await photoToBase64(photo.file) : undefined
      const text = note.trim()
      const items = await svc.consult(() => makeMealPrompt({ lang: getLang(), note: text, hasPhoto: !!image }), parseMeal,
        (code) => (code === 'INVALID_RESPONSE' ? MEAL_REPAIR : undefined), { label: 'meal', image, budgetMs: 90000 })
      clearAIError()
      setReview({ source: image ? 'photo' : 'text', note: text, items: items.map(toDraft) })
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      if (code !== 'CANCELLED' && code !== 'DISPOSED') { if (code !== 'NO_FOOD' && code !== 'PHOTO_UNREADABLE') recordAIError('meal', e); setError(errorKey(code)) }
    } finally { svc.dispose(); service.current = null; setBusy(null) }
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
    else { await addMeal({ source: review.source, note: review.note, items }); showToast(t('rdf.saved')); setNote(''); setPhoto(null) }
    setReview(null)
  }
  async function remove() {
    if (!review?.uid) return
    if (!(await appConfirm(t('rdf.delete.title'), { message: t('rdf.delete.msg'), confirmText: t('rdf.delete'), danger: true }))) return
    await deleteMeal(review.uid)
    showToast(t('rdf.deleted'))
    setReview(null)
  }
  /** 뒤로: 확인 화면에서는 목록으로. 저장 전 결과나 고친 내용이 있으면 먼저 묻는다(30초 걸린 계산이 실수로 사라지지 않게). */
  async function back() {
    if (!review) { navigate(-1); return }
    const unsaved = !review.uid || snapshot(review.items) !== review.before
    if (unsaved && !(await appConfirm(t('rdf.discard.title'), { message: t(review.uid ? 'rdf.discard.edit' : 'rdf.discard.new'), confirmText: t('rdf.discard.cta'), danger: true }))) return
    setReview(null)
  }

  const head = (
    <header className="rdt-head">
      <button type="button" className="rdt-iconbtn m-press" aria-label={t('common.back')} onClick={() => void back()}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
      <span className="rdt-title"><h1 className="ell">{review ? t(review.uid ? 'rdf.edit.title' : 'rdf.review.title') : t('rdf.title')}</h1></span>
      <span />
    </header>
  )

  if (review) return (
    <div className="rdt rdm">
      {head}
      <p className="rdm-sub m-rise">{review.uid ? t('rdf.edit.sub', { time: review.when ?? '' }) : t('rdf.review.sub')}</p>
      <TotalsCard title={t('rdf.review.total')} totals={sumItems(review.items.map(resolve))} d={40} />
      {review.items.map((d, i) => (
        <ItemEditor key={i} d={d} delayMs={80 + Math.min(i, 5) * 40}
          onChange={(next) => setReview({ ...review, items: review.items.map((x, j) => (j === i ? next : x)) })}
          onRemove={() => setReview({ ...review, items: review.items.filter((_, j) => j !== i) })} />
      ))}
      {review.items.length < MAX_ITEMS && (
        <button type="button" className="rdt-btn m-press" onClick={() => setReview({ ...review, items: [...review.items, blankDraft()] })}>+ {t('rdf.item.add')}</button>
      )}
      <p className="rdm-note">{t('rdf.rough')}</p>
      <div className="rdm-actions">
        {review.uid && <button type="button" className="rdt-btn danger m-press" onClick={remove}>{t('rdf.delete')}</button>}
        <button type="button" className="rdt-btn blue m-press" onClick={save}>{t('rdf.save')}</button>
      </div>
    </div>
  )

  // 기록을 읽는 동안에도 머리줄(뒤로)은 바로 보인다
  if (meals === undefined) return <div className="rdt rdm">{head}</div>
  const todays = meals.filter((m) => m.date === today)
  const pastDays = [...new Set(meals.filter((m) => m.date !== today).map((m) => m.date))].sort().reverse()

  return (
    <div className="rdt rdm">
      {head}
      {todays.length ? <TotalsCard title={t('rdf.today')} totals={sumMeals(todays)} d={40} /> : (
        <div className="rdt-card m-rise" style={delay(40)}><div className="rdt-card-h"><b>{t('rdf.today')}</b></div><span className="rdm-muted">{t('rdf.today.empty')}</span></div>
      )}

      <div className="rdt-card m-rise" style={delay(90)}>
        <div className="rdt-card-h"><b>{t('rdf.add.title')}</b></div>
        {busy != null ? (
          <div className="rdm-busy" role="status">
            <Loader kind={busy} />
            <b>{t('rdf.busy')}</b>
            <span className="rdm-muted">{t('rdf.busy.sub')}</span>
            <button type="button" className="rdt-btn m-press" onClick={() => service.current?.cancel()}>{t('rdf.cancel')}</button>
          </div>
        ) : status === 'unsupported' ? <p className="rdm-note">{t('rdf.add.unsupported')}</p> : !ai ? (
          <>
            <p className="rdm-note">{t('rdf.add.needAI')}</p>
            <Link className="rdt-btn blue m-press rdm-linkbtn" to="/settings" state={{ focus: 'ai' }}>{t('rdc.toSettings')}</Link>
          </>
        ) : (
          <>
            {photo ? (
              <div className="rdm-photo">
                <img src={photo.url} alt="" />
                <span>{t('rdf.add.photoOn')}</span>
                <button type="button" className="rdm-link m-press" onClick={() => setPhoto(null)}>{t('rdf.add.photoOff')}</button>
              </div>
            ) : (
              <div className="rdm-pick">
                <label className="rdt-btn m-press rdm-file">{t('rdf.add.camera')}<input type="file" accept="image/*" capture="environment" onChange={pick} /></label>
                <label className="rdt-btn m-press rdm-file">{t('rdf.add.album')}<input type="file" accept="image/*" onChange={pick} /></label>
              </div>
            )}
            <label className="rdt-field">
              <span className="rdm-lab">{t('rdf.add.note')}</span>
              <input className="rdm-inp" type="text" maxLength={MAX_NOTE} value={note} placeholder={t('rdf.add.notePh')} onChange={(e) => setNote(e.target.value)} />
            </label>
            <p className="rdm-note">{t('rdf.add.tip')}</p>
            {error && <p className="rdm-err" role="alert">{t(error)}</p>}
            <button type="button" className="rdt-btn blue m-press" disabled={!photo && !note.trim()} onClick={estimate}>{t('rdf.add.go')}</button>
            <p className="rdm-note">{t('rdf.add.sendNote')}</p>
          </>
        )}
      </div>

      {todays.length > 0 && (
        <div className="rdt-card m-rise" style={delay(140)}>
          {[...todays].reverse().map((m) => <MealRow key={m.uid} m={m} onOpen={openMeal} />)}
        </div>
      )}

      {(pastDays.length > 0 || !!older) && (
        <div className="rdt-card m-rise" style={delay(190)}>
          <div className="rdt-card-h"><b>{t(span === RECENT_DAYS ? 'rdf.past' : 'rdf.past.all')}</b></div>
          {pastDays.map((d) => {
            const dayMeals = meals.filter((m) => m.date === d), sum = sumMeals(dayMeals), open = openDay === d
            return (
              <div key={d} className="rdm-day">
                <button type="button" className="rdm-meal day m-press" aria-expanded={open} onClick={() => setOpenDay(open ? null : d)}>
                  <span className="rdm-meal-t">{monthDayLabel(d)}</span>
                  <span className="rdm-meal-b"><span className="ell">{t('rdf.protein')} {t('rdf.g', { v: fmtRange(sum.protein) })}</span></span>
                  <span className="rdm-meal-v nw">{fmtRange(sum.kcal)} kcal</span>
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
    </div>
  )
}

/** 식사 한 줄: 시각 · 음식 이름들 · 칼로리 범위. 누르면 고치기. */
function MealRow({ m, onOpen, inset }: { m: Meal; onOpen: (m: Meal) => void; inset?: boolean }) {
  const sum = sumItems(m.items), time = hhmm(m.at), foods = m.items.map((it) => it.name).join(', '), kcal = fmtRange(sum.kcal)
  return (
    <button type="button" className={`rdm-meal m-press${inset ? ' inset' : ''}`} aria-label={t('rdf.meal.aria', { time, foods, kcal })} onClick={() => onOpen(m)}>
      <span className="rdm-meal-t">{time}</span>
      <span className="rdm-meal-b"><b className="ell">{foods}</b><span className="ell">{t('rdf.protein')} {t('rdf.g', { v: fmtRange(sum.protein) })}</span></span>
      <span className="rdm-meal-v nw">{kcal} kcal</span>
    </button>
  )
}

function TotalsCard({ title, totals, d }: { title: string; totals: Totals; d: number }) {
  return (
    <div className="rdt-card m-rise" style={delay(d)}>
      <div className="rdt-card-h"><b>{title}</b></div>
      <b className="rdm-big nw">{t('rdf.kcal', { v: fmtRange(totals.kcal) })}</b>
      <div className="rdm-macros">
        {(['carbs', 'protein', 'fat'] as const).map((k) => (
          <span key={k}><i>{t(LABEL[k])}</i><b className="nw">{t('rdf.g', { v: fmtRange(totals[k]) })}</b></span>
        ))}
      </div>
    </div>
  )
}

/** 음식 하나 고치기: 이름, 양(배수), 숫자 네 칸. 빈 칸은 AI 범위(흐린 글씨)를 쓰고, 적으면 그 값으로 저장한다. */
function ItemEditor({ d, delayMs, onChange, onRemove }: { d: DraftItem; delayMs: number; onChange: (d: DraftItem) => void; onRemove: () => void }) {
  const now = resolve(d)
  const setOver = (k: Nutrient, raw: string) => {
    const over = { ...d.over }
    const n = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(n) || n < 0) delete over[k]; else over[k] = Math.min(n, 9999)
    onChange({ ...d, over })
  }
  const step = (by: number) => onChange({ ...d, portion: Math.min(5, Math.max(0.25, Math.round((d.portion + by) * 4) / 4)) })
  return (
    <div className="rdt-card rdm-item m-rise" style={delay(delayMs)}>
      <div className="rdm-item-h">
        <input className="rdm-inp" type="text" maxLength={40} aria-label={t('rdf.item.name')} placeholder={t('rdf.item.name')} value={d.name} onChange={(e) => onChange({ ...d, name: e.target.value })} />
        <button type="button" className="rdt-iconbtn m-press" aria-label={t('rdf.item.remove', { name: d.name || t('rdf.item.unnamed') })} onClick={onRemove}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </div>
      {d.base.amount && <span className="rdm-muted">{d.base.amount}</span>}
      <div className="rdm-portion">
        <span className="rdm-lab">{t('rdf.item.portion')}</span>
        <button type="button" className="rdm-step m-press" aria-label={t('rdf.item.less')} disabled={d.portion <= 0.25} onClick={() => step(-0.25)}>−</button>
        <b className="nw">{t('rdf.item.portionV', { v: d.portion })}</b>
        <button type="button" className="rdm-step m-press" aria-label={t('rdf.item.more')} disabled={d.portion >= 5} onClick={() => step(0.25)}>+</button>
      </div>
      <div className="rdm-nums">
        {NUTRIENTS.map((k) => (
          <label key={k} className={d.over[k] != null ? 'on' : ''}>
            <i>{t(LABEL[k])}</i>
            <input type="text" inputMode="numeric" aria-label={t(LABEL[k])} placeholder={fmtRange(now[k])} value={d.over[k] ?? ''} onChange={(e) => setOver(k, e.target.value.replace(/[^0-9.]/g, ''))} />
            <em>{d.over[k] != null ? t('rdf.item.typed') : k === 'kcal' ? 'kcal' : 'g'}</em>
          </label>
        ))}
      </div>
    </div>
  )
}
