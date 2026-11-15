// en-US 스토어 스크린샷용 데모 백업 JSON 생성기 (앱의 백업 포맷 v1)
// gen-demo.mjs의 영어판. 무게는 lb 기준 자연수로 설계하고 kg 캐논으로 정확 변환해 저장한다
// (표시 계층 kgToDisplay가 lb 1자리 반올림이라 왕복 후 깨끗한 lb 숫자가 나온다).
// 운동 이름은 exerciseNamesEn 매핑 키와 정확히 일치해야 영어로 표시된다(불일치 시 한국어 노출).
import { writeFileSync } from 'node:fs'

const TODAY = new Date('2026-11-15T20:00:00+09:00')
const day = (n) => new Date(TODAY.getTime() - n * 24 * 3600 * 1000)

const KG_PER_LB = 0.45359237 // src/lib/weight.ts와 동일한 국제 정의값
const lb2kg = (lb) => lb * KG_PER_LB

const ex = []
let exId = 0
const E = (name, muscle, equipment, incrementKg, isolation = false) => {
  exId += 1
  ex.push({ id: exId, name, muscle, equipment, incrementKg, isolation })
  return exId
}

const bench = E('벤치프레스', '가슴', 'freeweight', 2.5)
const incline = E('인클라인 덤벨 프레스', '가슴', 'freeweight', 2.5)
const pushdown = E('케이블 푸쉬다운', '삼두', 'machine', 1.25, true)
const lat = E('랫풀다운', '등', 'machine', 2.5)
const row = E('바벨 로우', '등', 'freeweight', 2.5)
const curl = E('바벨 컬', '이두', 'freeweight', 1.25, true)
const squat = E('스쿼트', '하체', 'freeweight', 5)
const legpress = E('레그 프레스', '하체', 'machine', 5)
const ohp = E('밀리터리 프레스', '어깨', 'freeweight', 2.5)
const lateral = E('사이드 레터럴 레이즈', '어깨', 'freeweight', 1.25, true)

// incLb: incrementKg의 lb 스텝(stepInDisplay와 동일 매핑 1.25→2.5 / 2.5→5 / 5→10)
const incLbOf = { 1.25: 2.5, 2.5: 5, 5: 10 }

// targetLb를 kg 캐논으로 변환해 루틴 목표를 만든다.
const rx = (exerciseId, targetLb, targetReps, targetSets, restSeconds = 90) =>
  ({ exerciseId, targetWeight: lb2kg(targetLb), targetReps, targetSets, restSeconds, targetLb })

const routines = [
  { id: 1, name: 'Chest & Triceps (A)', order: 0, exercises: [
    rx(bench, 155, 8, 4, 120), rx(incline, 55, 10, 3), rx(pushdown, 55, 12, 3, 60),
  ] },
  { id: 2, name: 'Back & Biceps (B)', order: 1, exercises: [
    rx(lat, 120, 10, 4), rx(row, 135, 10, 3, 120), rx(curl, 45, 12, 3, 60),
  ] },
  { id: 3, name: 'Legs & Shoulders (C)', order: 2, exercises: [
    rx(squat, 200, 5, 5, 180), rx(legpress, 320, 12, 3), rx(ohp, 90, 8, 3, 120), rx(lateral, 17.5, 15, 3, 60),
  ] },
]

// 격일 체인(간격 ≤2일 → 그릿 램프가 안 끊겨 점수가 자연스럽게 쌓인다) + 맨 앞 1회는
// 5주 전 통계 버킷을 채우는 프롤로그(뒤와 4일 간격이라 체인은 +1 리셋 — 점수 영향 +1뿐).
// 마지막 이틀(월·화)로 이번 주 운동일 2일을 만든다. 오늘(수)은 휴식 1일째.
// 루틴 순환은 (i+2)%3+1: 최신 세션(어제)이 반드시 루틴 1(가슴 A)이 되게 위상을 맞춘 것.
const plan = []
const dayOffsets = [33, 29, 27, 25, 23, 21, 19, 17, 15, 13, 11, 9, 7, 5, 3, 2, 1]
dayOffsets.forEach((off, i) => plan.push({ off, routineId: ((i + 2) % 3) + 1, step: Math.min(4, Math.floor(i / 3)) }))

const sessions = []
let sId = 0
for (const p of plan.slice().reverse()) {
  const r = routines.find((x) => x.id === p.routineId)
  sId += 1
  const entries = r.exercises.map((e) => {
    const incLb = incLbOf[ex.find((x) => x.id === e.exerciseId).incrementKg]
    const wLb = Math.max(incLb, e.targetLb - incLb * (4 - p.step)) // 과거일수록 가볍게, 최근 블록은 목표와 동일
    const weight = lb2kg(wLb)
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

// 체중은 lb 1자리 자연수로 설계(표시가 lb 1자리 반올림이라 그대로 나온다).
const bm = (off, weightLb, muscleLb, bodyFatPct) => ({
  date: day(off).toISOString(), weightKg: lb2kg(weightLb), skeletalMuscleKg: lb2kg(muscleLb), bodyFatPct,
})
const bodyMetrics = [
  { id: 1, ...bm(29, 165.4, 73.0, 18.4) },
  { id: 2, ...bm(23, 164.9, 73.7, 18.0) },
  { id: 3, ...bm(17, 164.1, 74.4, 17.5) },
  { id: 4, ...bm(11, 163.5, 75.2, 17.1) },
  { id: 5, ...bm(5, 163.0, 76.0, 16.7) },
  { id: 6, ...bm(1, 162.5, 76.7, 16.3) },
]

// 백업 포맷에는 targetLb(작업용 필드)를 남기지 않는다.
for (const r of routines) for (const e of r.exercises) delete e.targetLb

const backup = {
  version: 1,
  exercises: ex,
  routines,
  sessions,
  settings: [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy', sex: 'male', heightCm: 178, bodyWeightKg: lb2kg(162.5), skeletalMuscleKg: lb2kg(76.7), ageYears: 25 }],
  bodyMetrics,
}

const out = process.argv[2]
writeFileSync(out, JSON.stringify(backup, null, 2), 'utf8')
console.log('sessions', sessions.length, 'routines', routines.length, 'exercises', ex.length)
