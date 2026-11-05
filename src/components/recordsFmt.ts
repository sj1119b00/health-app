import type { CSSProperties } from 'react'
import type { Session, Routine, Exercise } from '../types'
import { sessionTitle } from '../logic/historyView'
import { exName } from '../data/exerciseNamesEn'

// 기록 탭 공용 계산·서식(컴포넌트는 RecordsUI.tsx).

/** 값 목록 → polyline 좌표(가로 0~w, 세로 top~bottom). 값이 하나면 가운데 점 하나. */
export function linePoints(values: number[], w: number, top: number, bottom: number): { x: number; y: number }[] {
  const n = values.length
  if (n === 0) return []
  const mn = Math.min(...values), mx = Math.max(...values)
  return values.map((v, i) => ({
    x: n > 1 ? Math.round((i * w * 10) / (n - 1)) / 10 : w / 2,
    y: mx === mn ? (top + bottom) / 2 : Math.round((bottom - ((v - mn) / (mx - mn)) * (bottom - top)) * 10) / 10,
  }))
}

/** 차례로 등장하는 모션의 지연(--d) */
export const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** 카운트업 중간값을 목표값과 같은 소수 자리로 */
export function fmtLike(v: number, target: number): string {
  const dec = (String(target).split('.')[1] ?? '').length
  return v.toFixed(dec)
}

/** 기록 제목(루틴명 또는 "첫 운동 외 N건") — 운동명은 화면 언어로(sessionTitle은 ko 캐논을 돌려준다) */
export function displayTitle(s: Session, routines: Routine[], exercises: Exercise[]): string {
  return sessionTitle(s, routines, exercises.map((e) => ({ ...e, name: exName(e.name) })))
}
