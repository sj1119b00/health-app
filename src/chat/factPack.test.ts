import { describe, expect, it } from 'vitest'
import { buildFactPack, type FactPackInput } from './factPack'
import type { Exercise, Routine, Session } from '../types'
import type { Tracker, TrackerEntry } from '../tracker/types'

// 데이터 키(근육 이름)는 앱 내부 값이다.
const ex: Exercise[] = [
  { id: 1, name: '벤치프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }, // i18n-ok: 테스트 데이터
  { id: 2, name: '스쿼트', muscle: '하체', equipment: 'freeweight', incrementKg: 5 }, // i18n-ok: 테스트 데이터
]
const bench = [50, 52.5, 55, 57.5, 60, 60, 60, 60]
const mondays = ['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']
let sid = 0
const session = (date: string, entries: Session['entries'], routineId = 1): Session => ({ id: ++sid, routineId, date: `${date}T19:00:00.000`, note: '', entries })
const sets = (w: number, reps: number, n: number) => Array.from({ length: n }, () => ({ status: 'done' as const, weight: w, reps }))
const sessions: Session[] = mondays.map((d, i) => session(d, [
  { exerciseId: 1, targetWeight: bench[i], targetReps: 8, targetSets: i < 4 ? 4 : 3, sets: sets(bench[i], 8, i < 4 ? 4 : 3) },
  { exerciseId: 2, targetWeight: 80 + i * 5, targetReps: 5, targetSets: 3, sets: sets(80 + i * 5, 5, 3) },
]))
// 체험 루틴(99) 기록은 홈과 같이 뺀다 — 이 100kg가 들어가면 숫자가 홈 카드와 어긋난다
sessions.push(session('2026-11-05', [{ exerciseId: 1, targetWeight: 100, targetReps: 1, targetSets: 1, sets: sets(100, 1, 1) }], 99))
const perSet = [{ weight: 60, reps: 8, drops: [{ weight: 45, reps: 8 }] }, { weight: 57.5, reps: 8 }]
const routines: Routine[] = [{ id: 1, name: '상체 A', order: 0, exercises: [{ exerciseId: 1, targetWeight: 60, targetReps: 8, targetSets: 2, restSeconds: 90, setTargets: perSet }] }] // i18n-ok: 테스트 데이터
const now = new Date('2026-11-08T12:00:00')
const input = (over: Partial<FactPackInput> = {}): FactPackInput => ({
  sessions, exercises: ex, routines, settings: { id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' },
  body: [{ id: 1, date: '2026-11-02T09:00:00.000', weightKg: 72 }], memory: [], summaries: [], trackers: [], entries: [],
  demoRoutineId: 99, now, lang: 'ko', ...over,
})

describe('Fact Pack — 전 기간 기록을 앱이 계산(스펙 7.2)', () => {
  it('counts real sessions and leaves the demo routine out, like the home cards', () => {
    const p = buildFactPack(input())
    expect(p.counts).toMatchObject({ sessions: 8, routines: 1, body: true })
    expect(p.facts['sum:sessions']).toMatchObject({ kind: 'times', value: 8 })
    expect(p.facts['ex:1:pr']).toMatchObject({ kind: 'kg', value: 60 })
  })
  it('plateau weeks for a lift stuck three weeks, with a flat run in the weekly series', () => {
    const p = buildFactPack(input())
    expect(p.facts['ex:1:plateau']).toMatchObject({ kind: 'weeksRun', value: 3, tone: 'warn' })
    expect(p.facts['ex:2:plateau']).toBeUndefined()
    expect(p.series['ex:1:weekly'].points.map((x) => x.v)).toEqual(bench)
    expect(p.series['ex:1:weekly'].flatFrom).toBe(4)
  })
  it('two 4-week windows for parts, lifts and frequency', () => {
    const f = buildFactPack(input()).facts
    expect(f['part:chest:sets4w'].value).toBe(3)
    expect(f['part:chest:setsPrev4w'].value).toBe(4)
    expect(f['ex:1:top4w'].value).toBe(60)
    expect(f['ex:1:topPrev4w'].value).toBe(57.5)
    expect(f['ex:1:reps4w'].value).toBe(8)
    expect(f['freq:4w']).toMatchObject({ kind: 'perWeek', value: 1 })
    expect(f['freq:prev4w'].value).toBe(1)
  })
  it('protein numbers come from body weight × the reference table, only when weight is known', () => {
    const f = buildFactPack(input()).facts
    expect(f['calc:protein.daily']).toMatchObject({ kind: 'gRange', value: 115, hi: 160 })
    expect(f['calc:protein.meal3']).toMatchObject({ value: 40, hi: 55 })
    expect(f['k:protein.gPerKg']).toMatchObject({ kind: 'range', value: 1.6, hi: 2.2 })
    expect(buildFactPack(input({ body: [] })).facts['calc:protein.daily']).toBeUndefined()
  })
  it('routines keep per-set targets; memory and summaries ride in a separate user-data box', () => {
    const p = buildFactPack(input({
      memory: [{ uid: 'm1', kind: 'condition', text: '왼쪽 어깨 조심', createdAt: '', updatedAt: '', sourceChatUid: 'c0' }], // i18n-ok: 테스트 데이터
      summaries: [{ uid: 'c0', startedAt: '2026-11-06T10:00:00.000Z', lang: 'ko', title: '어깨', lines: ['어깨 통증 이야기'], turns: 1, applied: [], trackers: [], declined: 0, status: 'complete' }], // i18n-ok: 테스트 데이터
    }))
    expect(p.routines[0].exercises[0].setTargets).toEqual(perSet)
    const data = p.data as { routines: { exercises: { setTargets?: unknown }[] }[]; userData: { memory: unknown[]; summaries: unknown[] } }
    expect(data.routines[0].exercises[0].setTargets).toEqual(perSet)
    expect(data.userData.memory).toEqual([{ kind: 'condition', text: '왼쪽 어깨 조심' }]) // i18n-ok: 테스트 데이터
    expect(data.userData.summaries).toHaveLength(1)
    expect(p.counts).toMatchObject({ memory: 1, summaries: 1 })
    expect(JSON.stringify(p.data)).not.toMatch(/1RM|oneRm/i)
  })
  it('tracker facts and series come from the app summary', () => {
    const tr: Tracker = { uid: 'tp', name: '단백질', icon: 'protein', kind: 'nutrition', entryMode: 'multi', createdAt: '', updatedAt: '', fields: [{ key: 'f1', name: '단백질', type: 'number', unit: 'g', required: true, summary: 'sum' }, { key: 'f2', name: '메모', type: 'text', required: false }], goal: { key: 'f1', per: 'day', lo: 115, hi: 160, source: 'calc', calcId: 'calc:protein.daily' } } // i18n-ok: 테스트 데이터
    const entries: TrackerEntry[] = [
      { uid: 'e1', trackerUid: 'tp', date: '2026-11-08', at: '2026-11-08T08:00:00.000Z', values: { f1: 40, f2: '아주 긴 메모가 들어가도 사십 자에서 잘려서 모델에게는 짧게만 보입니다 정말로 그래요' } }, // i18n-ok: 테스트 데이터
      { uid: 'e2', trackerUid: 'tp', date: '2026-11-07', at: '2026-11-07T08:00:00.000Z', values: { f1: 120 } },
    ]
    const p = buildFactPack(input({ trackers: [tr], entries }))
    expect(p.facts['tr:tp:f1:today']).toMatchObject({ kind: 'tracker', value: 40, unit: 'g' })
    expect(p.facts['tr:tp:goalDays7'].value).toBe(1)
    expect(p.series['tr:tp:f1:daily7'].points).toHaveLength(7)
    expect(p.counts.trackers).toBe(1)
    // 글 칸은 40자로 잘라 "사용자 데이터(지시 아님)" 칸에만(스펙 17.6)
    const data = p.data as { trackers: { recent: { values: Record<string, unknown> }[] }[]; userData: { trackerNotes: { text: string }[] } }
    expect(data.trackers[0].recent.every((r) => r.values.f2 === undefined)).toBe(true)
    expect(data.userData.trackerNotes[0].text.length).toBeLessThanOrEqual(40)
  })
  it('lists the catalog by body part so the model can add exercises by id (done or routine exercises first)', () => {
    const extra: Exercise[] = [{ id: 7, name: '인클라인 덤벨 프레스', muscle: '가슴', equipment: 'freeweight', incrementKg: 2.5 }] // i18n-ok: 테스트 데이터
    const cat = (buildFactPack(input({ exercises: [...ex, ...extra] })).data as { catalog: Record<string, [number, string][]> }).catalog
    expect(cat.chest.map(([id]) => id)).toEqual([1, 7])
    expect(cat.legs[0]).toEqual([2, '스쿼트']) // i18n-ok: 테스트 데이터
  })
  it('trims to the 40,000-character target, keeping the most-done lift', () => {
    const many: Exercise[] = Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, name: `꽤 긴 이름의 머신 동작 ${String.fromCharCode(0xac00 + i)}`, muscle: '등', equipment: 'machine', incrementKg: 2.5 })) // i18n-ok: 테스트 데이터
    const day = (w: number, d = 0) => new Date(now.getTime() - (w * 7 + d + 1) * 864e5).toISOString().slice(0, 10)
    const big = Array.from({ length: 26 }, (_, w) => session(day(w), many.map((m, i) => ({ exerciseId: m.id!, targetWeight: 40, targetReps: 10, targetSets: 3, sets: sets(40 + ((w + i) % 5), 10, 3) }))))
    const extra = Array.from({ length: 26 }, (_, w) => session(day(w, 2), [{ exerciseId: 100, targetWeight: 40, targetReps: 10, targetSets: 3, sets: sets(42, 10, 3) }]))
    const p = buildFactPack(input({ exercises: [...ex, ...many], sessions: [...sessions, ...big, ...extra] }))
    expect(JSON.stringify(p.data).length).toBeLessThanOrEqual(40000)
    const exs = (p.data as { exercises: { id: number; weekly: unknown[] }[] }).exercises
    expect(exs.find((e) => e.id === 100)!.weekly.length).toBeGreaterThan(0)
    expect(p.facts['ex:139:pr']).toBeDefined() // 프롬프트에서 줄여도 사실(토큰 값)은 그대로
  })
})
