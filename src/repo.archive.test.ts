import { beforeEach, expect, it } from 'vitest'
import { db } from './db'
import * as repo from './repo'

beforeEach(async () => { await db.delete(); await db.open() })
it('hides AI archives from active lists while preserving history name lookup and manual delete', async () => {
  const id = await repo.saveRoutine({ name: 'Archived name', order: 0, exercises: [], aiArchived: true, aiArchivedAt: '2026-01-01' })
  await repo.saveRoutine({ name: 'Active', order: 1, exercises: [] })
  expect((await repo.listRoutines()).map(r => r.name)).toEqual(['Active'])
  expect((await repo.listRoutinesIncludingArchived()).map(r => r.name)).toEqual(['Archived name', 'Active'])
  expect((await repo.getRoutine(id))?.name).toBe('Archived name')
  await repo.deleteRoutine(id)
  expect(await repo.getRoutine(id)).toBeUndefined()
})
