import { describe, it, expect, beforeEach } from 'vitest'
import {
  loadActiveWorkout, saveActiveWorkout, clearActiveWorkout, activeWorkoutSummary,
  type ActiveWorkout,
} from './activeWorkout'

const sample: ActiveWorkout = {
  routineId: 0, routineName: '가슴 루틴', restEndsAt: null,
  work: [{
    exerciseId: 1, targetWeight: 60, targetReps: 10, restSeconds: 90,
    sets: [{ status: 'done', weight: 60, reps: 10 }, null, null],
  }],
}

beforeEach(() => localStorage.clear())

describe('activeWorkout', () => {
  it('저장·복원·삭제가 health:freeWorkout 키로 동작한다', () => {
    expect(loadActiveWorkout()).toBeNull()
    saveActiveWorkout(sample)
    expect(localStorage.getItem('health:freeWorkout')).not.toBeNull()
    expect(loadActiveWorkout()).toEqual(sample)
    clearActiveWorkout()
    expect(loadActiveWorkout()).toBeNull()
  })

  it('요약은 제목·완료세트·전체세트를 계산한다', () => {
    expect(activeWorkoutSummary(sample)).toEqual({ title: '가슴 루틴', doneSets: 1, totalSets: 3 })
  })

  it('routineName이 비면 제목은 "자유 운동"', () => {
    expect(activeWorkoutSummary({ ...sample, routineName: '' }).title).toBe('자유 운동')
  })

  it('깨진 JSON이면 null', () => {
    localStorage.setItem('health:freeWorkout', '{bad')
    expect(loadActiveWorkout()).toBeNull()
  })

  it('형태가 깨진 값(work 배열 없음)이면 null', () => {
    // 손편집/손상된 백업으로 들어올 수 있는 값들 — 홈이 죽지 않게 방어
    localStorage.setItem('health:freeWorkout', '42')
    expect(loadActiveWorkout()).toBeNull()
    localStorage.setItem('health:freeWorkout', JSON.stringify({ routineName: 'x' }))
    expect(loadActiveWorkout()).toBeNull()
  })
})
