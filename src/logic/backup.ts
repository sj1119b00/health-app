import type { Exercise, Routine, Session, Settings, BodyMetric } from '../types'
import type { AIChatRecord, AIMemoryItem } from '../chat/types'
import type { Tracker, TrackerEntry } from '../tracker/types'
import type { Meal } from '../meal/types'
import { t } from '../i18n'

export interface BackupData {
  version: number
  exercises: Exercise[]
  routines: Routine[]
  sessions: Session[]
  settings: Settings[]
  /** 체성분 추이 기록. 옛 백업엔 없을 수 있어 선택. */
  bodyMetrics?: BodyMetric[]
  /** AI 상담 요약·AI 기억·내 기록장(2026-11). 옛 백업엔 없어 선택 — 버전은 1 그대로(bodyMetrics 선례). */
  aiChats?: AIChatRecord[]
  aiMemory?: AIMemoryItem[]
  trackers?: Tracker[]
  trackerEntries?: TrackerEntry[]
  /** 식단 기록(2026-11). 옛 백업엔 없어 선택. */
  meals?: Meal[]
  /** 진행 중인 운동(localStorage health:freeWorkout). 진행 중이 없으면 생략된다. */
  activeWorkout?: unknown
}

const ARRAY_KEYS: (keyof BackupData)[] = ['exercises', 'routines', 'sessions', 'settings']

/** 이 앱이 만들고 읽을 수 있는 백업 형식 버전. 올라가면 parseBackup의 호환성 검사도 갱신한다. */
export const CURRENT_BACKUP_VERSION = 1

export interface BackupSummary {
  routines: number
  sessions: number
  exercises: number
  lastSessionDate: string | null
  hasActiveWorkout: boolean
}

export function serializeBackup(data: BackupData): string {
  return JSON.stringify(data, null, 2)
}

export function parseBackup(json: string): BackupData {
  const obj = JSON.parse(json) as Record<string, unknown>
  if (typeof obj !== 'object' || obj === null) throw new Error(t('backup.error.badFormat'))
  // 버전 검증: 멀쩡한 백업은 항상 version을 갖는다. 없거나 더 높으면 깨진/미래 파일로 보고 거부한다
  // (형태만 맞고 내용이 깨진 파일로 멀쩡한 기록을 통째 교체하는 사고를 막는다).
  const version = obj.version
  if (typeof version !== 'number' || Number.isNaN(version)) {
    throw new Error(t('backup.error.noVersion'))
  }
  if (version > CURRENT_BACKUP_VERSION) {
    throw new Error(t('backup.error.tooNew'))
  }
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(obj[key])) throw new Error(t('backup.error.missingArray', { key }))
  }
  return obj as unknown as BackupData
}

/** 불러오기 전 사용자에게 "무엇으로 교체되는지" 보여주기 위한 요약. */
export function summarizeBackup(data: BackupData): BackupSummary {
  let last: string | null = null
  for (const s of data.sessions) {
    if (s && typeof s.date === 'string' && (last === null || s.date > last)) last = s.date
  }
  return {
    routines: data.routines.length,
    sessions: data.sessions.length,
    exercises: data.exercises.length,
    lastSessionDate: last,
    hasActiveWorkout: data.activeWorkout != null,
  }
}
