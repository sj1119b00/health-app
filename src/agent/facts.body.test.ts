import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db'
import { collectAgentContext, collectBody } from './facts'
import { ensureSettings, getSettings, saveSettings } from '../repo'

// 사용자 결정(2026-11-05): 신체 정보가 있으면 AI 컨텍스트에 함께 보낸다. 없으면 아예 빠진다.
beforeEach(async () => { await db.delete(); await db.open(); await ensureSettings() })

describe('body info in the AI context', () => {
  it('is left out entirely when the user has entered nothing', async () => {
    expect(await collectBody()).toBeUndefined()
    expect('body' in (await collectAgentContext())).toBe(false)
  })

  it('sends the entered profile and the recent body logs, oldest first', async () => {
    await saveSettings({ ...(await getSettings()), sex: 'male', heightCm: 178, bodyWeightKg: 74 })
    await db.bodyMetrics.bulkAdd([
      { date: '2026-10-01T08:00:00.000Z', weightKg: 75.2 },
      { date: '2026-11-01T08:00:00.000Z', weightKg: 74.1, skeletalMuscleKg: 33.4 },
    ])
    const ctx = await collectAgentContext()
    expect(ctx.body?.profile).toMatchObject({ sex: 'male', heightCm: 178, bodyWeightKg: 74 })
    expect(ctx.body?.metrics?.map((m) => m.weightKg)).toEqual([75.2, 74.1])
    expect(ctx.body?.metrics?.[1]).toMatchObject({ skeletalMuscleKg: 33.4 })
  })
})
