import type { Equipment, Muscle, TrainingGoal } from '../types'
import { EQUIPMENT_LABELS, TRAINING_GOAL_LABELS } from '../types'
import { getLang } from './index'

// 저장값(한국어 부위명·영문 장비 코드)은 그대로 두고 표시만 바꾸는 라벨 계층.
const MUSCLE_EN: Record<Muscle, string> = {
  '가슴': 'Chest', '등': 'Back', '어깨': 'Shoulders', '이두': 'Biceps',
  '삼두': 'Triceps', '하체': 'Legs', '복근': 'Abs',
}
const EQUIP_EN: Record<Equipment, string> = {
  freeweight: 'Free Weight', machine: 'Machine', bodyweight: 'Bodyweight',
}

export function muscleLabel(m: Muscle): string {
  return getLang() === 'en' ? MUSCLE_EN[m] : m
}
export function equipLabel(e: Equipment): string {
  return getLang() === 'en' ? EQUIP_EN[e] : EQUIPMENT_LABELS[e]
}
// 훈련 목표 라벨·힌트 — 키는 Task 12에서 설정 화면 스윕 때 ko/en 사전에 추가된다.
export function goalLabel(g: TrainingGoal): string {
  return getLang() === 'en'
    ? ({ strength: 'Strength', hypertrophy: 'Muscle Growth', endurance: 'Endurance' } as const)[g]
    : TRAINING_GOAL_LABELS[g].label
}
export function goalHint(g: TrainingGoal): string {
  return getLang() === 'en'
    ? ({ strength: 'Heavy weight · few reps', hypertrophy: 'Moderate weight · 8–12 reps', endurance: 'Light weight · many reps' } as const)[g]
    : TRAINING_GOAL_LABELS[g].hint
}
