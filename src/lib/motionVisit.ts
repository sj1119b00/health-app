import { createContext, useContext } from 'react'

export const MotionVisit = createContext('initial')
export const useMotionVisit = () => useContext(MotionVisit)
/** 뒤로 돌아온 화면인가(RouteFrame) — 그렇다면 원래 모습 그대로 보이게 카운트업 같은 나타나기 모션을 건너뛴다. */
export const MotionReturn = createContext(false)
export const useMotionReturn = () => useContext(MotionReturn)
