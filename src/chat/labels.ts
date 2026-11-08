import { t, type MsgKey } from '../i18n'
import type { Routine } from '../types'
import type { AIChatRecord, FactPack } from './types'

/** AI 상담 화면의 계산·문구 보조(컴포넌트 아님) */

/** 실제로 정리해 보낸 것(대기 카드 1단계·"보낸 것" 요약·빈 대화 화면) */
export function readList(c: FactPack['counts'] | undefined, short = false): string[] {
  if (!c) return []
  const out: string[] = []
  const add = (on: boolean, long: MsgKey, s: MsgKey, n?: number) => { if (on) out.push(short ? t(s) : t(long, n === undefined ? undefined : { n })) }
  add(c.sessions > 0, 'rdc.read.sessions', 'rdc.rl.sessions', c.sessions)
  add(c.routines > 0, 'rdc.read.routines', 'rdc.rl.routines', c.routines)
  add(c.body, 'rdc.read.body', 'rdc.rl.body')
  add(c.memory > 0, 'rdc.read.memory', 'rdc.rl.memory', c.memory)
  add(c.summaries > 0, 'rdc.read.summaries', 'rdc.rl.summaries', c.summaries)
  add(c.trackers > 0, 'rdc.read.trackers', 'rdc.rl.trackers', c.trackers)
  return out
}

/** 추천 질문 3개 — 기록 신호로 고른다(정체 → 운동이 안 늘어, 기록 적음 → 시작, 체중 → 단백질, 기록장 없음 → 기록장 만들기) */
export function suggestions(p: FactPack | null): { q: string; sub: string }[] {
  if (!p) return []
  const out: [MsgKey, MsgKey][] = []
  if (Object.keys(p.facts).some((k) => /^ex:\d+:plateau$/.test(k))) out.push(['rdc.sg.plateau', 'rdc.sg.plateauSub'])
  if (p.counts.sessions < 3) out.push(['rdc.sg.start', 'rdc.sg.startSub'])
  if (p.facts['body:weight']) out.push(['rdc.sg.protein', 'rdc.sg.proteinSub'])
  if (!p.trackers.length) out.push(['rdc.sg.tracker', 'rdc.sg.trackerSub'])
  out.push(['rdc.sg.week', 'rdc.sg.weekSub'], ['rdc.sg.routine', 'rdc.sg.routineSub'], ['rdc.sg.balance', 'rdc.sg.balanceSub'])
  return out.slice(0, 3).map(([q, sub]) => ({ q: t(q), sub: t(sub) }))
}

/** 지난 상담 태그: 수락함 · 바꾼 루틴 / 기록장 만듦 / 그대로 둠 / 정보만 */
export function chatTag(c: AIChatRecord): { text: string; ok: boolean } {
  const a = c.applied.find((x) => !x.undone)
  if (a) return { text: t('rdc.tag.accepted', { name: a.name }), ok: true }
  const tr = c.trackers.find((x) => !x.undone && x.kind === 'create')
  if (tr) return { text: t('rdc.tag.tracker', { name: tr.name }), ok: true }
  if (c.declined > 0) return { text: t('rdc.tag.declined'), ok: false }
  return { text: t('rdc.tag.info'), ok: false }
}

/** 루틴 예상 시간(분): 세트 × (휴식 + 세트당 40초) */
export function routineMinutes(r: Routine): number { return Math.round(r.exercises.reduce((a, e) => a + e.targetSets * (e.restSeconds + 40), 0) / 60) }
