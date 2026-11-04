import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { observeVisibleMotion } from './motion'
const ROOT_PATHS = new Set(['/', '/routines', '/history', '/settings'])
import { MotionVisit } from './motionVisit'
/** Navigation is a presentation signal, never a React key for form/workout state. */
export function MotionViewport({ children }: { children: ReactNode }) {
  const location = useLocation(), navType = useNavigationType()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.classList.remove('anim-fade', 'anim-pushR', 'anim-pushL')
    void el.offsetWidth
    el.classList.add(ROOT_PATHS.has(location.pathname) ? 'anim-fade' : navType === 'POP' ? 'anim-pushL' : 'anim-pushR')
  }, [location.key, location.pathname, navType])
  useEffect(() => ref.current ? observeVisibleMotion(ref.current) : undefined, [location.key])
  return <MotionVisit.Provider value={location.key}><div className="screen-anim" ref={ref}>{children}</div></MotionVisit.Provider>
}
