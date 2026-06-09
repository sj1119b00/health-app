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
  return typeof v === 'number' && isFinite(v) && v >= 0 ? v : fallback
}

/**
 * AI가 만든 루틴 JSON을 검증·정규화한다. 형식이 틀리면 throw.
 * 알 수 없는 부위/장비는 기본값으로 보정(가슴 / freeweight).
 */
export function parseRoutineImport(json: string): ImportRoutine[] {
  const obj = JSON.parse(json) as Record<string, unknown>
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.routines)) {
    throw new Error('routines 배열이 없습니다')
  }
  return (obj.routines as unknown[]).map((r, i) => {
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

/** 사용자가 자기 AI(챗봇)에게 줄 프롬프트. 이걸로 위 형식의 JSON을 만들게 한다. */
export const ROUTINE_IMPORT_PROMPT = `너는 내 헬스 루틴을 JSON으로 만들어주는 도우미야.
아래 "규칙"과 "형식"을 정확히 지켜서, 내가 말하는 루틴을 JSON으로만 출력해줘. 코드블록(\`\`\`)이나 설명 없이 순수 JSON만.

[규칙]
- muscle(부위)은 반드시 다음 중 하나의 한글 값: "가슴", "등", "어깨", "이두", "삼두", "하체"
- equipment(장비)는 반드시 다음 중 하나의 영문 값: "freeweight"(프리웨이트), "machine"(머신), "bodyweight"(맨몸)
- weight는 kg 숫자(맨몸 운동이면 0), reps는 세트당 반복 횟수, sets는 세트 수
- 루틴은 여러 개 만들 수 있고, 각 루틴에 운동을 여러 개 넣어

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

이제 내가 원하는 루틴을 말할게. 위 형식의 JSON만 출력해줘:
`
