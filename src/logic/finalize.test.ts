import { describe, it, expect } from 'vitest'
import { finalizeSets } from './finalize'
import type { SetRecord } from '../types'

describe('finalizeSets', () => {
  it('null 세트는 skipped로 채운다', () => {
    const done: SetRecord = { status: 'done', weight: 60, reps: 12 }
    const result = finalizeSets([done, null, null])
    expect(result).toEqual([
      done,
      { status: 'skipped', weight: 0, reps: 0 },
      { status: 'skipped', weight: 0, reps: 0 },
    ])
  })

  it('modified 세트는 그대로 보존한다', () => {
    const mod: SetRecord = { status: 'modified', weight: 50, reps: 10 }
    expect(finalizeSets([mod])).toEqual([mod])
  })
})
