// 스토어 스크린샷용 데모 백업 JSON 생성기 (앱의 백업 포맷 v1)
import { writeFileSync } from 'node:fs'

const TODAY = new Date('2026-11-15T20:00:00+09:00')
const day = (n) => new Date(TODAY.getTime() - n * 24 * 3600 * 1000)

const ex = []
let exId = 0
const E = (name, muscle, equipment, incrementKg, isolation = false) => {
  exId += 1
  ex.push({ id: exId, name, muscle, equipment, incrementKg, isolation })
  return exId
}

const bench = E('벤치프레스', '가슴', 'freeweight', 2.5)
const incline = E('인클라인 덤벨프레스', '가슴', 'freeweight', 2.5)
const pushdown = E('케이블 푸시다운', '삼두', 'machine', 1.25, true)
const lat = E('랫풀다운', '등', 'machine', 2.5)
const row = E('바벨로우', '등', 'freeweight', 2.5)
const curl = E('바벨컬', '이두', 'freeweight', 1.25, true)
const squat = E('스쿼트', '하체', 'freeweight', 5)
const legpress = E('레그프레스', '하체', 'machine', 5)
const ohp = E('오버헤드프레스', '어깨', 'freeweight', 2.5)
const lateral = E('사이드 레터럴 레이즈', '어깨', 'freeweight', 1.25, true)

const rx = (exerciseId, targetWeight, targetReps, targetSets, restSeconds = 90) =>
  ({ exerciseId, targetWeight, targetReps, targetSets, restSeconds })

const routines = [
  { id: 1, name: '가슴·삼두 (A)', order: 0, exercises: [
    rx(bench, 70, 8, 4, 120), rx(incline, 24, 10, 3), rx(pushdown, 25, 12, 3, 60),
  ] },
  { id: 2, name: '등·이두 (B)', order: 1, exercises: [
    rx(lat, 55, 10, 4), rx(row, 60, 10, 3, 120), rx(curl, 20, 12, 3, 60),
  ] },
  { id: 3, name: '하체·어깨 (C)', order: 2, exercises: [
    rx(squat, 90, 5, 5, 180), rx(legpress, 140, 12, 3), rx(ohp, 40, 8, 3, 120), rx(lateral, 8, 15, 3, 60),
  ] },
]

// 5주간 주 3회. 오래된 것부터 조금씩 무게가 오른다.
const plan = []
const dayOffsets = [35, 33, 31, 28, 26, 24, 21, 19, 17, 14, 12, 10, 7, 5, 3, 1]
dayOffsets.forEach((off, i) => plan.push({ off, routineId: (i % 3) + 1, step: Math.floor(i / 3) }))

const sessions = []
let sId = 0
for (const p of plan.slice().reverse()) {
  const r = routines.find((x) => x.id === p.routineId)
  sId += 1
  const entries = r.exercises.map((e) => {
    const inc = ex.find((x) => x.id === e.exerciseId).incrementKg
    const w = e.targetWeight - inc * (4 - p.step) // 과거일수록 가볍게
    const weight = Math.max(inc, Math.round(w / inc) * inc)
    const sets = []
    for (let s = 0; s < e.targetSets; s += 1) {
      const drop = s === e.targetSets - 1 && s > 1 ? 1 : 0 // 마지막 세트는 한 개 덜
      sets.push({ status: 'done', weight, reps: Math.max(1, e.targetReps - drop) })
    }
    return {
      exerciseId: e.exerciseId,
      targetWeight: weight,
      targetReps: e.targetReps,
      targetSets: e.targetSets,
      sets,
    }
  })
  const d = day(p.off)
  d.setHours(19, 30, 0, 0)
  sessions.push({
    id: sId,
    routineId: r.id,
    date: d.toISOString(),
    entries,
    note: '',
    durationSec: 2700 + (sId % 5) * 300,
    origin: 'workout',
  })
}

const bodyMetrics = [
  { id: 1, date: day(35).toISOString(), weightKg: 74.8, skeletalMuscleKg: 33.1, bodyFatPct: 18.4 },
  { id: 2, date: day(28).toISOString(), weightKg: 74.5, skeletalMuscleKg: 33.4, bodyFatPct: 18.0 },
  { id: 3, date: day(21).toISOString(), weightKg: 74.2, skeletalMuscleKg: 33.8, bodyFatPct: 17.5 },
  { id: 4, date: day(14).toISOString(), weightKg: 74.0, skeletalMuscleKg: 34.1, bodyFatPct: 17.1 },
  { id: 5, date: day(7).toISOString(), weightKg: 73.9, skeletalMuscleKg: 34.5, bodyFatPct: 16.7 },
  { id: 6, date: day(1).toISOString(), weightKg: 73.7, skeletalMuscleKg: 34.8, bodyFatPct: 16.3 },
]

const backup = {
  version: 1,
  exercises: ex,
  routines,
  sessions,
  settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy', sex: 'male', heightCm: 176, bodyWeightKg: 73.7, skeletalMuscleKg: 34.8, ageYears: 25 }],
  bodyMetrics,
}

const out = process.argv[2]
writeFileSync(out, JSON.stringify(backup, null, 2), 'utf8')
console.log('sessions', sessions.length, 'routines', routines.length, 'exercises', ex.length)
