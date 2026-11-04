import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listAllSessions, listExercises, listBodyMetrics, listRoutinesIncludingArchived } from '../repo'
import { FREE_ROUTINE_ID, type Session } from '../types'
import { t } from '../i18n'
import { exName } from '../data/exerciseNamesEn'
import { getDemoRoutineId } from '../lib/demo'
import type { HomeData } from './widgets'

/** 홈 위젯용 데이터(체험 루틴 기록은 뺀다 — 기존 홈 통계와 같은 기준) */
export function useHomeData(): HomeData {
  const sessions = useLiveQuery(listAllSessions, [], [] as Session[])
  const exercises = useLiveQuery(listExercises, [], [])
  const body = useLiveQuery(listBodyMetrics, [], [])
  const routines = useLiveQuery(listRoutinesIncludingArchived, [], [])
  return useMemo(() => {
    const demo = getDemoRoutineId()
    return {
      sessions: sessions.filter((s) => s.routineId !== demo),
      exercises,
      body,
      now: new Date(),
      exName: (id: number) => exName(exercises.find((e) => e.id === id)?.name ?? t('history.exercise.fallback')),
      routineName: (rid: number) => (rid === FREE_ROUTINE_ID ? t('workout.freeTitle') : routines.find((r) => r.id === rid)?.name ?? t('workout.finishTitleFallback')),
    }
  }, [sessions, exercises, body, routines])
}
