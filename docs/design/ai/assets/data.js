/* 목업용 합성 데이터(가짜). 실제 사용자 기록 아님.
   오늘 = 2026-11-04(수). heavy = 26주간 주 3~4회 A/B/C 분할, newbie = 기록 2회. */
(function () {
  const TODAY = new Date(2026, 10, 4)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  const EX = {
    bench:   { ko: '벤치프레스', en: 'Bench Press', part: 'chest', from: 60, to: 77.5, reps: 8 },
    incline: { ko: '인클라인 덤벨프레스', en: 'Incline Dumbbell Press', part: 'chest', from: 22, to: 30, reps: 10 },
    fly:     { ko: '케이블 플라이', en: 'Cable Fly', part: 'chest', from: 20, to: 27.5, reps: 12 },
    push:    { ko: '케이블 푸시다운', en: 'Cable Pushdown', part: 'arms', from: 25, to: 32.5, reps: 12 },
    lat:     { ko: '랫풀다운', en: 'Lat Pulldown', part: 'back', from: 50, to: 62.5, reps: 10 },
    row:     { ko: '바벨 로우', en: 'Barbell Row', part: 'back', from: 55, to: 70, reps: 8 },
    seated:  { ko: '시티드 로우', en: 'Seated Row', part: 'back', from: 45, to: 57.5, reps: 10 },
    curl:    { ko: '바벨 컬', en: 'Barbell Curl', part: 'arms', from: 25, to: 32.5, reps: 10 },
    squat:   { ko: '스쿼트', en: 'Squat', part: 'legs', from: 80, to: 105, reps: 6 },
    press:   { ko: '레그프레스', en: 'Leg Press', part: 'legs', from: 140, to: 190, reps: 10 },
    ohp:     { ko: '오버헤드프레스', en: 'Overhead Press', part: 'shoulders', from: 35, to: 45, reps: 8 },
    lateral: { ko: '사이드 레터럴 레이즈', en: 'Lateral Raise', part: 'shoulders', from: 8, to: 11, reps: 15 },
  }
  const PARTS = {
    chest: { ko: '가슴', en: 'Chest' }, back: { ko: '등', en: 'Back' }, legs: { ko: '하체', en: 'Legs' },
    shoulders: { ko: '어깨', en: 'Shoulders' }, arms: { ko: '팔', en: 'Arms' }, core: { ko: '코어', en: 'Core' },
  }
  const ROUTINES = {
    A: { ko: '가슴·삼두 (A)', en: 'Chest & Triceps (A)', ex: [['bench', 4], ['incline', 3], ['fly', 3], ['push', 3]] },
    B: { ko: '등·이두 (B)', en: 'Back & Biceps (B)', ex: [['lat', 4], ['row', 3], ['seated', 3], ['curl', 3]] },
    C: { ko: '하체·어깨 (C)', en: 'Legs & Shoulders (C)', ex: [['squat', 4], ['press', 3], ['ohp', 3], ['lateral', 3]] },
  }

  const step = (x) => Math.round(x / 2.5) * 2.5
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

  function build(weeks, pattern) {
    const sessions = []
    const start = addDays(TODAY, -weeks * 7 - ((TODAY.getDay() + 6) % 7)) // weeks주 전 월요일
    let ri = 0
    for (let d = start; d <= TODAY; d = addDays(d, 1)) {
      if (!pattern(d, sessions.length)) continue
      const key = 'ABC'[ri++ % 3]
      const progress = Math.min(1, (d - start) / (TODAY - start))
      const hour = [7, 7, 12, 19, 19, 20, 21][Math.floor(rnd() * 7)]
      sessions.push({
        date: iso(d), routine: key, hour,
        entries: ROUTINES[key].ex.map(([id, n]) => {
          const e = EX[id]
          // 6주마다 2주 정체 구간을 넣어 '정체' 추천이 나올 만한 데이터로
          const plateau = Math.floor(progress * weeks) % 6 >= 4 ? 0.04 : 0
          const w = step(e.from + (e.to - e.from) * Math.max(0, progress - plateau))
          return { ex: id, sets: Array.from({ length: n }, (_, i) => ({ w, r: e.reps - (i === n - 1 && rnd() < 0.4 ? 1 : 0) })) }
        }),
      })
    }
    return sessions
  }

  // heavy: 월·수·금 기본 + 가끔 토요일, 가끔 결석. 이번 주는 월(11/2)·화(11/3) 완료.
  const heavy = build(26, (d) => {
    const wd = d.getDay()
    if (iso(d) >= '2026-11-02') return iso(d) === '2026-11-02' || iso(d) === '2026-11-03'
    if (iso(d) >= '2026-10-26') return wd === 1 || wd === 3 || wd === 5 || wd === 6 // 지난주는 4회(이번 주와 비교가 0으로 나오지 않게)
    if (wd === 1 || wd === 3 || wd === 5) return rnd() > 0.12
    if (wd === 6) return rnd() > 0.7
    return false
  })
  const newbie = [
    { date: '2026-10-30', routine: 'A', hour: 19, entries: [['bench', 3], ['incline', 3]].map(([id, n]) => ({ ex: id, sets: Array.from({ length: n }, () => ({ w: id === 'bench' ? 40 : 14, r: 10 })) })) },
    { date: '2026-11-02', routine: 'B', hour: 20, entries: [['lat', 3], ['curl', 3]].map(([id, n]) => ({ ex: id, sets: Array.from({ length: n }, () => ({ w: id === 'lat' ? 35 : 15, r: 10 })) })) },
  ]

  // 체성분: 2주마다 측정
  const body = []
  for (let i = 0; i <= 13; i++) {
    body.push({ date: iso(addDays(TODAY, -(13 - i) * 14)), weight: +(78.4 - 2.3 * (i / 13) + (rnd() - 0.5) * 0.5).toFixed(1), muscle: +(33.0 + 1.1 * (i / 13) + (rnd() - 0.5) * 0.2).toFixed(1) })
  }

  window.DEMO = { TODAY, EX, PARTS, ROUTINES, iso, addDays, heavy: { sessions: heavy, body, grit: 214 }, newbie: { sessions: newbie, body: [], grit: 12 } }
})()
