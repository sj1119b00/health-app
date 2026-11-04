import { beforeEach, expect, it } from 'vitest'
import * as storage from './storage'
const granted = () => ({ ...storage.initialCoach(), consent: true, model: 'real' })
beforeEach(() => { localStorage.clear(); storage.saveCoach(granted()) })
it('monotonically invalidates revoke/regrant but not message or daily saves', () => {
 const revision = storage.getCoachAccessRevision()
 storage.saveCoach({ ...granted(), messages: [{ role: 'user', text: 'hello' }], lastDailyAttempt: 'today' })
 expect(storage.getCoachAccessRevision()).toBe(revision)
 storage.saveCoach({ ...granted(), consent: false })
 const revoked = storage.getCoachAccessRevision(); expect(revoked).toBeGreaterThan(revision)
 storage.saveCoach(granted()); expect(storage.getCoachAccessRevision()).toBeGreaterThan(revoked)
})
it('observes same-window permission changes and cross-window transient revoke/regrant events', () => {
 const revision = storage.getCoachAccessRevision()
 const revoked = { ...granted(), consent: false }
 localStorage.setItem('gritset.ai.coach.v1', JSON.stringify(revoked)); window.dispatchEvent(new Event('gritset-coach'))
 localStorage.setItem('gritset.ai.coach.v1', JSON.stringify(granted())); window.dispatchEvent(new Event('gritset-coach'))
 expect(storage.getCoachAccessRevision()).toBeGreaterThan(revision)
 const restored = storage.getCoachAccessRevision()
 window.dispatchEvent(new StorageEvent('storage', { key: 'gritset.ai.coach.v1', oldValue: JSON.stringify(granted()), newValue: JSON.stringify(revoked) }))
 window.dispatchEvent(new StorageEvent('storage', { key: 'gritset.ai.coach.v1', oldValue: JSON.stringify(revoked), newValue: JSON.stringify(granted()) }))
 expect(storage.getCoachAccessRevision()).toBeGreaterThan(restored)
 const beforeClear = storage.getCoachAccessRevision()
 window.dispatchEvent(new StorageEvent('storage', { key: null }))
 expect(storage.getCoachAccessRevision()).toBeGreaterThan(beforeClear)
})
