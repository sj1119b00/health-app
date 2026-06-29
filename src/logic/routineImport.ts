import type { Equipment, Muscle } from '../types'
import { MUSCLES, EQUIPMENTS } from '../types'

export interface ImportExercise {
  name: string
  muscle: Muscle
  equipment: Equipment
  weight: number
  reps: number
  sets: number
}

export interface ImportRoutine {
  name: string
  exercises: ImportExercise[]
}

function num(v: unknown, fallback: number): number {
  if (typeof v === 'number' && isFinite(v) && v >= 0) return v
  if (typeof v === 'string') {
    const n = parseFloat(v) // "60kg", "60" 같은 문자열도 허용
    if (isFinite(n) && n >= 0) return n
  }
  return fallback
}

// 스마트 따옴표(" " ' ')와 전각 따옴표를 일반 따옴표로 교정. 폰/복사 과정에서 자주 바뀐다.
function normalizeQuotes(s: string): string {
  return s
    .replace(/[“”„‟″‶＂]/g, '"')
    .replace(/[‘’‚‛′‵＇]/g, "'")
}

// AI가 코드블록(```json)이나 설명 문장을 붙여서 줘도 JSON 본문만 뽑아낸다.
function extractJson(raw: string): string {
  let s = normalizeQuotes(raw.trim())
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) s = fence[1].trim()
  // 앞뒤에 설명이 붙어 있으면 첫 { 또는 [ 부터 마지막 } 또는 ] 까지만
  const startObj = s.indexOf('{')
  const startArr = s.indexOf('[')
  const start = startArr === -1 ? startObj : startObj === -1 ? startArr : Math.min(startObj, startArr)
  const end = Math.max(s.lastIndexOf('}'), s.lastIndexOf(']'))
  if (start > 0 && end > start) s = s.slice(start, end + 1)
  return s
}

/**
 * AI가 만든 루틴 JSON을 검증·정규화한다. 형식이 틀리면 throw.
 * 코드블록/설명/최상위 배열도 허용. 알 수 없는 부위/장비는 기본값으로 보정(가슴 / freeweight).
 */
export function parseRoutineImport(json: string): ImportRoutine[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(extractJson(json))
  } catch {
    throw new Error('JSON 형식이 올바르지 않습니다. AI가 준 내용을 그대로(코드블록 포함 가능) 붙여넣어 보세요')
  }
  // { routines: [...] } 또는 최상위가 배열인 경우 모두 허용
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).routines)
      ? ((parsed as Record<string, unknown>).routines as unknown[])
      : null
  if (!list) throw new Error('routines 배열이 없습니다')
  return list.map((r, i) => {
    const ro = r as Record<string, unknown>
    if (typeof ro.name !== 'string' || !ro.name.trim()) throw new Error(`${i + 1}번째 루틴에 이름이 없습니다`)
    if (!Array.isArray(ro.exercises) || ro.exercises.length === 0) {
      throw new Error(`루틴 "${ro.name}"에 운동이 없습니다`)
    }
    const exercises: ImportExercise[] = (ro.exercises as unknown[]).map((e, j) => {
      const eo = e as Record<string, unknown>
      if (typeof eo.name !== 'string' || !eo.name.trim()) {
        throw new Error(`루틴 "${ro.name}"의 ${j + 1}번째 운동에 이름이 없습니다`)
      }
      const muscle = (MUSCLES as string[]).includes(eo.muscle as string) ? (eo.muscle as Muscle) : '가슴'
      const equipment = (EQUIPMENTS as string[]).includes(eo.equipment as string)
        ? (eo.equipment as Equipment)
        : 'freeweight'
      return {
        name: (eo.name as string).trim(),
        muscle,
        equipment,
        weight: num(eo.weight, 0),
        reps: num(eo.reps, 10),
        sets: num(eo.sets, 3),
      }
    })
    return { name: ro.name.trim(), exercises }
  })
}

/** 사용자가 자기 AI(챗봇)에게 줄 프롬프트. 다른 앱 루틴 '사진'을 같이 첨부해 위 형식 JSON을 만들게 한다. */
export const ROUTINE_IMPORT_PROMPT = `너는 내 헬스 루틴을 JSON으로 바꿔주는 도우미야.
나는 다른 운동앱의 루틴 화면을 사진(스크린샷)으로 첨부할 거야. (사진이 없으면 내가 글로 알려줄게.)
사진 속 루틴의 운동 이름·무게·횟수·세트 수를 그대로 읽어서, 아래 "규칙"과 "형식"을 정확히 지켜 JSON으로만 출력해줘. 코드블록(\`\`\`)이나 설명 문장 없이 순수 JSON만.

[규칙]
- muscle(부위)은 반드시 다음 중 하나의 한글 값: "가슴", "등", "어깨", "이두", "삼두", "하체", "복근"
- equipment(장비)는 반드시 다음 중 하나의 영문 값: "freeweight"(프리웨이트·덤벨·바벨), "machine"(머신), "bodyweight"(맨몸)
- weight는 kg 숫자(사진에 무게가 없거나 맨몸 운동이면 0), reps는 세트당 반복 횟수(없으면 10), sets는 세트 수(없으면 3)
- 운동 이름은 사진에 적힌 한글 이름을 최대한 그대로 써줘
- 사진에 루틴이 여러 개면 routines 배열에 여러 개로 나눠서 넣어

[형식]
{
  "routines": [
    {
      "name": "가슴",
      "exercises": [
        { "name": "벤치프레스", "muscle": "가슴", "equipment": "freeweight", "weight": 60, "reps": 12, "sets": 4 },
        { "name": "인클라인 덤벨 프레스", "muscle": "가슴", "equipment": "freeweight", "weight": 22.5, "reps": 12, "sets": 3 },
        { "name": "딥스", "muscle": "가슴", "equipment": "bodyweight", "weight": 0, "reps": 12, "sets": 3 }
      ]
    }
  ]
}

이제 첨부한 사진을 보고 위 형식의 JSON만 출력해줘:
`
