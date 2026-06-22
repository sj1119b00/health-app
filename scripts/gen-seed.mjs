// 스크린샷 검증용 시드 생성기 (DEV 전용 하니스). 커밋 대상 아님.
// 출력: 리포 루트 .seed-harness.js (browse `eval`로 페이지에서 실행).
import fs from 'fs'

const EX = [
  ['벤치프레스', 'freeweight', '가슴', 2.5, false],
  ['인클라인 덤벨프레스', 'freeweight', '가슴', 2.5, false],
  ['케이블 플라이', 'machine', '가슴', 2.5, true],
  ['딥스', 'bodyweight', '가슴', 0, false],
  ['랫풀다운', 'machine', '등', 2.5, false],
  ['바벨로우', 'freeweight', '등', 2.5, false],
  ['시티드 케이블로우', 'machine', '등', 2.5, false],
  ['데드리프트', 'freeweight', '등', 5, false],
  ['바벨 컬', 'freeweight', '이두', 2.5, true],
  ['덤벨 컬', 'freeweight', '이두', 2.5, true],
  ['덤벨 숄더프레스', 'freeweight', '어깨', 2.5, false],
  ['사이드 레터럴 레이즈', 'freeweight', '어깨', 2.5, true],
  ['스쿼트', 'freeweight', '하체', 5, false],
  ['레그프레스', 'machine', '하체', 5, false],
  ['레그 익스텐션', 'machine', '하체', 2.5, true],
  ['루마니안 데드리프트', 'freeweight', '하체', 5, false],
]
const exercises = EX.map(([name, equipment, muscle, incrementKg, isolation], i) => ({
  id: i + 1, name, equipment, muscle, incrementKg, isolation,
}))
const idByName = Object.fromEntries(exercises.map((e) => [e.name, e.id]))
const RE = (name, w, r, s) => ({ exerciseId: idByName[name], targetWeight: w, targetReps: r, targetSets: s, restSeconds: 90 })

const routines = [
  { id: 1, name: '가슴', order: 0, exercises: [RE('벤치프레스', 60, 10, 4), RE('인클라인 덤벨프레스', 22, 12, 3), RE('케이블 플라이', 15, 15, 3), RE('딥스', 0, 12, 3)] },
  { id: 2, name: '등·이두', order: 1, exercises: [RE('랫풀다운', 50, 12, 4), RE('바벨로우', 60, 10, 4), RE('시티드 케이블로우', 45, 12, 3), RE('바벨 컬', 25, 10, 3), RE('덤벨 컬', 12, 12, 3)] },
  { id: 3, name: '하체', order: 2, exercises: [RE('스쿼트', 80, 8, 4), RE('레그프레스', 120, 12, 4), RE('레그 익스텐션', 40, 15, 3), RE('루마니안 데드리프트', 70, 10, 3)] },
]

// 날짜 헬퍼: 오늘(월) 기준 과거로. KST 가정, 19:00.
const now = new Date()
const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
function daysAgo(n, hour = 8, min = 30) {
  const d = new Date(startOfToday)
  d.setDate(d.getDate() - n)
  d.setHours(hour, min, 0, 0)
  return d
}

// 월/수/금 패턴, 루틴 회전, 주마다 약간 증량.
const rotation = [1, 2, 3] // routineId 순환
const notes = ['', '컨디션 좋았음. 벤치 무게 올림.', '', '어깨 약간 뻐근, 다음엔 천천히', '', '']
const sessions = []
let sid = 1
let rot = 0
// 지난 6주 + 이번 주, 각 주 월/수/금 중 오늘 이전만.
for (let week = 6; week >= 0; week--) {
  for (const dow of [0, 2, 4]) { // 월(0)=월요일 오프셋, 수(2), 금(4) — 월요일 기준
    const dayOffset = week * 7 - dow // 이번주 월 = 0
    if (dayOffset < 0) continue // 미래 제외
    const routine = routines[rot % 3]
    rot++
    const date = daysAgo(dayOffset)
    if (date > now) continue
    const prog = (6 - week) * 2.5 // 주마다 증량
    const entries = routine.exercises.map((re) => {
      const base = re.targetWeight + (re.targetWeight > 0 ? prog : 0)
      const nSets = re.targetSets
      const sets = Array.from({ length: nSets }, (_, k) => ({
        status: 'done',
        weight: base - (k === nSets - 1 ? 0 : 0), // 동일 무게
        reps: re.targetReps - (k === nSets - 1 && Math.random() > 0.5 ? 1 : 0),
      }))
      return { exerciseId: re.exerciseId, targetWeight: base, targetReps: re.targetReps, targetSets: nSets, sets, note: '' }
    })
    // 첫 운동에 가끔 메모
    if (sid % 3 === 0) entries[0].note = '컨디션 좋았음'
    sessions.push({
      id: sid,
      routineId: routine.id,
      date: date.toISOString(),
      entries,
      note: notes[sid % notes.length] || '',
      durationSec: 35 * 60 + (sid % 12) * 90,
    })
    sid++
  }
}

const settings = [{ id: 1, defaultRestSeconds: 90, goal: 'hypertrophy' }]
const bodyMetrics = [
  { id: 1, date: daysAgo(40).toISOString(), weightKg: 74.5, skeletalMuscleKg: 33.1, bodyFatPct: 17.2 },
  { id: 2, date: daysAgo(12).toISOString(), weightKg: 75.2, skeletalMuscleKg: 33.8, bodyFatPct: 16.4 },
]

const SEED = { version: 1, exercises, routines, sessions, settings, bodyMetrics }

const evalJs = `(async () => {
  try {
    for (const t of ['app-guide', 'history', 'routine-edit', 'session', 'home']) localStorage.setItem('health:tour:' + t, '1');
    const repo = await import('/src/repo.ts');
    await repo.importAll(${JSON.stringify(SEED)});
    const rs = await repo.listRoutines();
    const ss = await repo.listAllSessions();
    return 'SEED_OK routines=' + rs.length + ' sessions=' + ss.length;
  } catch (e) { return 'SEED_ERROR: ' + (e && e.message ? e.message : String(e)); }
})()`

fs.writeFileSync('.seed-harness.js', evalJs)
console.log('wrote .seed-harness.js  | sessions=' + sessions.length + ' exercises=' + exercises.length + ' routines=' + routines.length)
console.log('latest session date:', sessions[sessions.length - 1].date)
