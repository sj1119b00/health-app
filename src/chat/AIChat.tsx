import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { t, type MsgKey } from '../i18n'
import * as nativeProvider from '../lib/chatgptNative'
import type { Provider } from '../ai/controller'
import { useAIStatus } from '../home/useAIReady'
import { useHomeData } from '../home/useHomeData'
import { listExercises, listRoutines } from '../repo'
import { loadActiveWorkout } from '../lib/activeWorkout'
import { appAlert, appConfirm } from '../lib/dialog'
import { reducedMotion } from '../lib/motion'
import { Sheet, StatusChip } from '../components/rd/ui'
import { useClosable } from '../components/rd/hooks'
import { showToast } from '../components/rd/toastBus'
import { failKind, type ChatSession, type ChatTurn, type EndSummary } from './session'
import { freshChat, keepDraft, liveChat, useChatChanges } from './live'
import { collectFactPack } from './factPack'
import { completeStaleChats, listMemory } from './store'
import { BlockView, type BlockCtx } from './Blocks'
import { RoutineDiffBlock } from './RoutineDiffBlock'
import { TrackerChangeBlock, TrackerDeleteBlock, TrackerProposalBlock } from './TrackerBlocks'
import { EntrySheet } from '../tracker/EntrySheet'
import { MAX_TRACKERS } from '../tracker/types'
import { WaitCard } from './WaitCard'
import { readList, suggestions } from './labels'
import { MemoryPanel, PastPanel } from './Panels'
import { EndSheet, RoutineSheet, WidgetSheet } from './ChatSheets'
import { revealDelay } from './pacing'
import { chatNoticeSeen, markChatNoticeSeen } from './flags'
import { durationEditRequest, handleDurationEdit } from './workoutDuration'
import type { FactPack, WidgetB } from './types'
import type { Routine } from '../types'
import './chat.css'
import '../styles/rd-routines.css'
import '../styles/rd-home.css'

const dms = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties
const BackIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>

/**
 * AI 상담(/ai-chat, 캔버스 AIChat.dc.html). 대화는 화면을 떠나도 이어진다(live.ts) — 하단 바·떠 있는 채팅 버튼으로 어디서든 다시 열면 그대로.
 * 뒤로(스와이프는 이 버튼을 대신 누른다)는 대화를 둔 채 온 곳으로 돌아가고, 대화를 끝내는 건 머리줄 [끝내기](끝 시트)뿐.
 */
export default function AIChat({ provider = nativeProvider }: { provider?: Provider }) {
  const status = useAIStatus(provider)
  // 한 번 준비되면 대화를 유지한다 — 포커스 때 연결 확인이 잠깐 실패해도 대화를 끊지 않는다(진짜 끊김은 요청 실패 카드로)
  const [ready, setReady] = useState(false)
  if (status === 'ready' && !ready) setReady(true)
  if (ready) return <ChatScreen provider={provider} />
  if (status === 'checking') return <div className="rdc"><div className="hw-skel" style={{ height: 120, marginTop: 24 }} /></div>
  return <NeedAI unsupported={status === 'unsupported'} />
}

// 웹처럼 AI를 아예 못 쓰는 곳에선 연결하러 갈 곳(나 › AI)도 없으니 앱에서만 된다고만 알린다.
function NeedAI({ unsupported }: { unsupported: boolean }) {
  const navigate = useNavigate()
  return (
    <div className="rdc">
      <header className="rdc-head"><div className="rdc-head-row"><button type="button" className="rdc-iconbtn m-press" aria-label={t('common.back')} onClick={() => navigate('/')}><BackIcon /></button><div className="rdc-title"><b>{t('rdc.title')}</b></div><span /></div></header>
      <div className="rdc-empty">
        <h2>{t(unsupported ? 'rdc.appOnly' : 'rdc.needAI')}</h2>
        <p className="rdc-empty-body">{t(unsupported ? 'rdc.appOnlySub' : 'rdc.needAISub')}</p>
        {!unsupported && <Link className="rdc-btn blue m-press" to="/settings" state={{ focus: 'ai' }}>{t('rdc.toSettings')}</Link>}
      </div>
    </div>
  )
}

function ChatScreen({ provider }: { provider: Provider }) {
  const navigate = useNavigate()
  const location = useLocation()
  useChatChanges()
  const [live, setLive] = useState(() => liveChat(provider))
  const session = live.session
  useEffect(() => { void completeStaleChats(session.uid) }, [session])

  const data = useHomeData()
  const routines = useLiveQuery(listRoutines, [], [] as Routine[])
  const exercises = useLiveQuery(listExercises, [], [])
  const memCount = useLiveQuery(async () => (await listMemory()).length, [], 0)
  const [preview, setPreview] = useState<FactPack | null>(null)
  useEffect(() => { let alive = true; collectFactPack().then((p) => { if (alive) setPreview(p) }, () => {}); return () => { alive = false } }, [])

  const [draft, setDraft] = useState(live.draft)
  useEffect(() => keepDraft(session, draft), [session, draft])
  const [now, setNow] = useState(() => Date.now())
  const busy = session.busy
  useEffect(() => {
    if (!busy) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [busy])

  // 실패·멈춘 질문은 입력창에 다시 넣어 둔다(스펙 5.3)
  const last = session.turns[session.turns.length - 1]
  const [restoredFor, setRestoredFor] = useState<string | null>(null)
  if (last && (last.status === 'failed' || last.status === 'stopped') && restoredFor !== last.id) {
    setRestoredFor(last.id)
    if (!draft.trim()) setDraft(last.question)
  }

  // ── 읽는 속도에 맞춘 공개(스펙 6.2) ──
  const [revealed, setRevealed] = useState<Record<string, number>>({})
  // 다시 열었을 때 이미 있던 답은 읽는 속도로 다시 펼치지 않고 바로 보인다
  const [allShown, setAllShown] = useState<Record<string, boolean>>(() => Object.fromEntries(session.turns.map((x) => [x.id, true])))
  const lastRevealAt = useRef<Record<string, number>>({})
  const shownCount = (turn: ChatTurn) => (allShown[turn.id] ? turn.blocks.length : Math.min(turn.blocks.length, revealed[turn.id] ?? 0))
  const pacingTurn = [...session.turns].reverse().find((x) => x.blocks.length > shownCount(x))
  const pacingId = pacingTurn?.id, pacingLen = pacingTurn?.blocks.length ?? 0, pacingShown = pacingTurn ? shownCount(pacingTurn) : 0
  useEffect(() => {
    if (!pacingTurn) return
    const n = shownCount(pacingTurn)
    // 받는 속도가 읽는 속도보다 느리면(스트리밍) 이미 지난 읽을 시간은 빼고 바로
    const since = Date.now() - (lastRevealAt.current[pacingTurn.id] ?? 0)
    const delay = n === 0 ? 0 : Math.max(0, revealDelay(pacingTurn.blocks[n - 1]) - since)
    const id = setTimeout(() => {
      lastRevealAt.current[pacingTurn.id] = Date.now()
      setRevealed((r) => ({ ...r, [pacingTurn.id]: n + 1 }))
    }, delay)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pacingId, pacingLen, pacingShown])
  const showAll = () => { if (pacingTurn) setAllShown((a) => ({ ...a, [pacingTurn.id]: true })) }

  // ── 스크롤: 새 내용이 오면 따라 내려간다. 위로 올려 읽는 중이면 따라가지 않고 "새 내용 ↓" ──
  const stick = useRef(true)
  const auto = useRef(0)
  const [newBelow, setNewBelow] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 4)
      if (Date.now() < auto.current) return
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 120
      stick.current = atBottom
      if (atBottom) setNewBelow(false)
    }
    // 아래로 쓸거나 휠을 내리면 남은 블록을 바로 다 펼친다(기다리게 하지 않기)
    const onWheel = (e: WheelEvent) => { if (e.deltaY > 0) setAllShown((a) => markAll(a, session.turns)) }
    const onTouch = () => setAllShown((a) => markAll(a, session.turns))
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('touchmove', onTouch, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('wheel', onWheel); window.removeEventListener('touchmove', onTouch) }
  }, [session])
  const toBottom = () => {
    auto.current = Date.now() + 700
    stick.current = true
    setNewBelow(false)
    requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: reducedMotion() ? 'auto' : 'smooth' }))
  }
  const contentSig = session.turns.map((x) => `${x.id}:${x.status}:${x.steps.length}:${shownCount(x)}`).join('|')
  useEffect(() => {
    if (!contentSig) return
    if (stick.current) toBottom()
    else setNewBelow(true)
  }, [contentSig])

  const durationEditBusy = useRef(false)
  const send = (q: string) => {
    const text = q.trim()
    if (!text || session.busy || durationEditBusy.current) return
    setDraft('')
    stick.current = true
    void session.send(text)
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || session.busy || durationEditBusy.current) return
    const edit = durationEditRequest(text)
    if (edit !== null) {
      setDraft('')
      durationEditBusy.current = true
      void handleDurationEdit(edit, new Date())
        .catch(() => appAlert(t('rdc.duration.error')))
        .finally(() => { durationEditBusy.current = false })
      return
    }
    send(text)
  }

  // ── 끝내기·새 상담 ──
  const endSheet = useClosable()
  const [endSum, setEndSum] = useState<EndSummary | null>(null)
  const hasTurns = session.turns.length > 0
  // 뒤로: 대화는 그대로 두고 온 곳으로(앱을 이 화면으로 바로 연 경우는 홈으로)
  const onBack = () => { if (location.key !== 'default') navigate(-1); else navigate('/') }
  const onEnd = async () => {
    setEndSum(await session.end())
    endSheet.show()
  }
  const newChat = () => {
    endSheet.hide(() => setEndSum(null))
    setLive(freshChat(provider))
    setRevealed({}); setAllShown({}); setDraft(''); setRestoredFor(null)
    window.scrollTo({ top: 0 })
  }

  // ── 채팅 위 시트(대화는 살아 있다)와 운동 시작(대화를 끝내는 유일한 버튼) ──
  const [panel, setPanel] = useState<'past' | 'memory' | null>(null)
  const routineSheet = useClosable()
  const [routineId, setRoutineId] = useState<number | null>(null)
  const widgetSheet = useClosable()
  const [widget, setWidget] = useState<WidgetB | null>(null)
  const entrySheet = useClosable()
  const [entryUid, setEntryUid] = useState<string | null>(null)
  const startRoutine = async (id: number) => {
    const active = loadActiveWorkout()
    if (active && active.work.length) {
      if (await appConfirm(t('home.resumeSheet.title'), { message: t('home.resumeSheet.desc'), confirmText: t('home.resume') })) navigate('/workout')
      return
    }
    if (session.applied.some((a) => !a.undone)) showToast(t('rdc.rcard.startToast'))
    navigate(`/workout?routine=${id}`)
  }
  const baseCtx: Omit<BlockCtx, 'pack'> = {
    data, routines, busy, send,
    openRoutine: (id) => { setRoutineId(id); routineSheet.show() },
    startRoutine: (id) => void startRoutine(id),
    openWidget: (b) => { setWidget(b); widgetSheet.show() },
    fill: (text) => {
      setDraft(text)
      requestAnimationFrame(() => { const el = document.getElementById('rdc-in') as HTMLInputElement | null; el?.focus(); el?.setSelectionRange(text.length, text.length) })
    },
    openEntry: (uid) => { setEntryUid(uid); entrySheet.show() },
  }

  // 처음 여는 안내(이미 동의한 사용자) — 새로 동의한 사용자는 enableAI가 본 것으로 둔다
  const [notice, setNotice] = useState(() => !chatNoticeSeen())
  const noticeOk = () => { markChatNoticeSeen(); setNotice(false) }

  const sheetRoutine = routineId !== null ? routines.find((r) => r.id === routineId) : undefined
  return (
    <div className="rdc">
      <header className={`rdc-head${scrolled ? ' scrolled' : ''}`}>
        <div className="rdc-head-row">
          <button type="button" className="rdc-iconbtn m-press" aria-label={t('common.back')} onClick={onBack}><BackIcon /></button>
          <div className="rdc-title"><b>{t('rdc.title')}</b>{!hasTurns && <StatusChip kind="ok" label={t('rdc.connected')} />}</div>
          <div className="rdc-hbtns">
            <button type="button" className="rdc-hbtn m-press" onClick={() => setPanel('past')}>{t('rdc.past')}</button>
            <button type="button" className="rdc-hbtn mem m-press" onClick={() => setPanel('memory')}>{t('rdc.memoryN', { n: memCount })}</button>
            {hasTurns && <button type="button" className="rdc-hbtn m-press" onClick={() => void onEnd()}>{t('rdc.endChat')}</button>}
          </div>
        </div>
        <span className="rdc-sub ell">{t('rdc.sub')}</span>
        {pacingTurn && <button type="button" className="rdc-chip m-press" style={{ alignSelf: 'flex-end', height: 30 }} onClick={showAll}>{t('rdc.showAll')}</button>}
      </header>

      <main className="rdc-flow" onClick={showAll}>
        {!hasTurns && (
          <div className="rdc-empty">
            <span className="rdc-empty-ic" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h2M18 12h2M6.5 8v8M17.5 8v8M9 10v4M15 10v4M9 12h6" /></svg></span>
            <h2>{t('rdc.empty.title1')}<br />{t('rdc.empty.title2')}</h2>
            <p className="rdc-empty-body">{t('rdc.empty.body')}</p>
            {preview && <div className="rdc-reads">{readList(preview.counts).map((x) => <span key={x} className="rdc-read">{x}</span>)}</div>}
            <b className="rdc-sec">{t('rdc.make.title')}</b>
            <div className="rdc-sgs">
              {(!preview || preview.trackers.length < MAX_TRACKERS) && (
                <div className="rdc-mk">
                  <span><span className="rdc-sg-l">{t('rdc.make.tracker')}</span><span className="rdc-sg-s">{t('rdc.make.trackerSub')}</span></span>
                  <div className="rdc-chips">
                    {(['protein', 'water', 'sleep'] as const).map((k) => (
                      <button key={k} type="button" className="rdc-chip m-press" disabled={busy} onClick={() => send(t('rdc.make.trackerQ', { name: t(`rdc.make.tr.${k}`) }))}>{t(`rdc.make.tr.${k}`)}</button>
                    ))}
                    <button type="button" className="rdc-chip plain m-press" disabled={busy} onClick={() => baseCtx.fill(t('rdc.make.customDraft'))}>{t('rdc.make.tr.custom')}</button>
                  </div>
                </div>
              )}
              {([['rdc.make.routine', 'rdc.make.routineSub', 'rdc.make.routineQ'], ...(preview && preview.counts.routines > 0 ? [['rdc.make.change', 'rdc.make.changeSub', 'rdc.sg.routine']] : [])] as MsgKey[][]).map(([l, s, q], i) => (
                <button key={l} type="button" className="rdc-sg mk m-press" style={dms(60 + i * 60)} disabled={busy} onClick={() => send(t(q))}>
                  <span><span className="rdc-sg-l ell">{t(l)}</span><span className="rdc-sg-s ell">{t(s)}</span></span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                </button>
              ))}
            </div>
            {preview && <b className="rdc-sec">{t('rdc.ask.title')}</b>}
            <div className="rdc-sgs">{suggestions(preview).map((s, i) => (
              <button key={s.q} type="button" className="rdc-sg m-press" style={dms(180 + i * 60)} disabled={busy} onClick={() => send(s.q)}>
                <span><span className="rdc-sg-l ell">{s.q}</span><span className="rdc-sg-s ell">{s.sub}</span></span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
              </button>
            ))}</div>
          </div>
        )}
        {session.turns.map((turn) => (
          <TurnView key={turn.id} turn={turn} shown={shownCount(turn)} now={now} session={session} ctx={turn.pack ? { ...baseCtx, pack: turn.pack } : null}
            onRetry={() => { setDraft(''); stick.current = true; void session.retry(turn.id) }} />
        ))}
      </main>

      {newBelow && !pacingTurn && <button type="button" className="rdc-floater m-press" onClick={toBottom}>{t('rdc.newBelow')}</button>}

      <form className="rdo-foot rdc-input" onSubmit={onSubmit}>
        <input id="rdc-in" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('rdc.input.ph')} aria-label={t('rdc.input.label')} maxLength={1000} autoComplete="off" enterKeyHint="send" readOnly={busy} />
        {busy
          ? <button type="button" className="rdc-send stop m-press" aria-label={t('rdc.stop')} onClick={() => session.stop()}><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="#fff" /></svg></button>
          : <button type="submit" className={`rdc-send m-press${draft.trim() ? ' on' : ''}`} aria-label={t('rdc.send')} disabled={!draft.trim()}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg></button>}
      </form>

      {panel === 'past' && <PastPanel onBack={() => setPanel(null)} exceptUid={session.uid} />}
      {panel === 'memory' && <MemoryPanel onBack={() => setPanel(null)} freshUids={session.newMemory.map((m) => m.uid)} />}
      {routineSheet.open && sheetRoutine && <RoutineSheet routine={sheetRoutine} exercises={exercises} closing={routineSheet.closing} onClose={() => routineSheet.hide()} />}
      {widgetSheet.open && widget && <WidgetSheet b={widget} data={data} closing={widgetSheet.closing} onClose={() => widgetSheet.hide()} />}
      {entrySheet.open && entryUid && <EntrySheet uid={entryUid} showOpen={false} closing={entrySheet.closing} onClose={() => entrySheet.hide()} />}
      {endSheet.open && endSum && (
        <EndSheet sum={endSum} closing={endSheet.closing} onNew={newChat} onHome={() => navigate('/')}
          onForget={(m) => { void session.forgetNew(m.uid); setEndSum((s) => (s ? { ...s, newMemory: s.newMemory.filter((x) => x.uid !== m.uid) } : s)) }} />
      )}
      {notice && (
        <Sheet onClose={() => navigate('/')} label={t('rdc.cnotice.title')}>
          <h2 className="rdh-sheet-title">{t('rdc.cnotice.title')}</h2>
          <p className="rdh-sheet-desc">{t('rdc.cnotice.msg')}</p>
          <button type="button" className="rdh-btn-blue big m-press nw" onClick={noticeOk}>{t('rdc.cnotice.ok')}</button>
          <button type="button" className="rdh-btn-ghost nw" onClick={() => navigate('/')}>{t('rdc.cnotice.no')}</button>
        </Sheet>
      )}
    </div>
  )
}
const markAll = (a: Record<string, boolean>, turns: ChatTurn[]) => (turns.every((x) => a[x.id]) ? a : Object.fromEntries(turns.map((x) => [x.id, true])))

/** 질문 하나와 그 답: 사용자 말풍선 → 기록 읽는 중 카드(실제 단계) → 블록(읽는 속도로) → 실패·멈춤 */
function TurnView({ turn, shown, now, session, ctx, onRetry }: { turn: ChatTurn; shown: number; now: number; session: ChatSession; ctx: BlockCtx | null; onRetry: () => void }) {
  const working = turn.status === 'working'
  const slow = working && session.slowVisible(now)
  const kind = failKind(turn.error ?? '')
  return (
    <section className="rdc-turn" aria-label={turn.question}>
      <div className="rdc-ububble">{turn.question}</div>
      {working && <WaitCard turn={turn} now={now} />}
      {slow && (
        <div className="rdc-slow" role="status">
          <b>{t('rdc.slow.title')}</b>
          <span>{t('rdc.slow.msg')}</span>
          <div className="rdc-two">
            {session.canKeepWaiting() ? <button type="button" className="rdc-btn m-press" onClick={() => session.keepWaiting()}>{t('rdc.keep')}</button> : <span className="rdc-note" style={{ alignSelf: 'center' }}>{t('rdc.maxWait')}</span>}
            <button type="button" className="rdc-btn navy m-press" onClick={() => session.stop()}>{t('rdc.stop')}</button>
          </div>
        </div>
      )}
      {turn.status === 'done' && (
        <div className="rdc-readdone">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          <span className="ell">{t('rdc.doneRead', { list: readList(turn.counts, true).join(t('rdc.listSep')) })}</span>
        </div>
      )}
      {ctx && shown > 0 && (
        <div className="rdc-blocks">
          {turn.blocks.slice(0, shown).map((b, i) => (b.t === 'routineDiff'
            ? <BlockView key={i} b={b} ctx={ctx}><RoutineDiffBlock b={b} ctx={ctx} session={session} turnId={turn.id} /></BlockView>
            : b.t === 'trackerProposal'
              ? <BlockView key={i} b={b} ctx={ctx}><TrackerProposalBlock b={b} ctx={ctx} session={session} turnId={turn.id} /></BlockView>
              : b.t === 'trackerChange'
                ? <BlockView key={i} b={b} ctx={ctx}><TrackerChangeBlock b={b} ctx={ctx} session={session} turnId={turn.id} /></BlockView>
                : b.t === 'trackerDelete'
                  ? <BlockView key={i} b={b} ctx={ctx}><TrackerDeleteBlock b={b} ctx={ctx} session={session} turnId={turn.id} /></BlockView>
                  : <BlockView key={i} b={b} ctx={ctx} />))}
        </div>
      )}
      {turn.status === 'failed' && (
        <div className="rdc-fail" role="alert">
          <b>{t(`rdc.fail.${kind}.t` as MsgKey)}</b>
          <span>{t(`rdc.fail.${kind}.m` as MsgKey)}</span>
          <div className="rdc-two">
            <button type="button" className="rdc-btn blue m-press" onClick={onRetry}>{t('rdc.retry')}</button>
            {kind === 'connection' ? <Link className="rdc-btn m-press" to="/settings" state={{ focus: 'ai' }}>{t('rdc.fail.connection.cta')}</Link> : <span />}
          </div>
        </div>
      )}
      {turn.status === 'stopped' && <span className="rdc-note" role="status">{t('rdc.stopped')}{turn.nativeCancel === false ? ` · ${t('rdc.stoppedPending')}` : ''}</span>}
    </section>
  )
}
