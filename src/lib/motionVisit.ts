import { createContext, useContext } from 'react'

export const MotionVisit = createContext('initial')
export const useMotionVisit = () => useContext(MotionVisit)
