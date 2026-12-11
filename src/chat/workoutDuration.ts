import { db } from '../db'
import { t } from '../i18n'
import { dateKey, sessionDateKey } from '../logic/calendar'
import { displayTitle } from '../components/recordsFmt'
import { appAlert, appConfirm } from '../lib/dialog'
import { loadActiveWorkout } from '../lib/activeWorkout'
import { listAllSessions, listExercises, listRoutines } from '../repo'

// Only direct requests from the chat input can reach this path; model output cannot call it.
export function durationEditRequest(text: string): { scope: string; minutes: number; priorMinutes?: number } | 'clarify' | null {
  if (!/(?:운동|workout)/i.test(text) || /(?:말고|바꾸지|수정하지|변경하지|묻지|\b(?:do not|don't)\b)/i.test(text)) return null // i18n-ok: Korean request pattern
  const ko = /(?:^|[^\d.,+−-])(\d{1,4})\s*분\s*(?:으)?로\s*(?:바꿔|(?:수정|변경)(?:해|하)|고쳐|맞춰)\s*(?:\s*줘요?|\s*주세요|\s*줄래|\s*주세요\s*)?[\s.!?]*$/i.exec(text) // i18n-ok: Korean request pattern
  const en = /^(?:please\s+)?(?:change|set|correct|edit|update)\b[^\n?!]*?\bto\s+(\d{1,4})\s*(?:minutes?|mins?)\s*(?:please)?[\s.!?]*$/i.exec(text)
  const match = ko ?? en
  if (!match) return null
  const minutes = Number(match[1])
  const scopes = [...new Set([
    ...text.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g),
    ...text.matchAll(/그저께|그제|어제|오늘|최근|마지막|직전|\b(?:yesterday|today|latest|last|most recent)\b/gi), // i18n-ok: Korean request pattern
  ].map(m => m[0].toLowerCase()))]
  if (scopes.length !== 1 || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return 'clarify'
  const previous = /(?:^|[^\d.,+−-])(\d{1,4})\s*분\s*(?:에서|(?:으)?로\s*(?:되어|돼|찍혀|기록))/.exec(text) // i18n-ok: Korean request pattern
    ?? /\bfrom\s+(\d{1,4})\s*(?:minutes?|mins?)\b/i.exec(text)
  return { scope: scopes[0], minutes, priorMinutes: previous ? Number(previous[1]) : undefined }
}

function dayFor(scope: string, now: Date): string | null {
  const daysAgo = /^(?:어제|yesterday)$/.test(scope) ? 1 : /^(?:그제|그저께)$/.test(scope) ? 2 : /^(?:오늘|today)$/.test(scope) ? 0 : null // i18n-ok: Korean request pattern
  if (daysAgo === null) return /^\d{4}-\d{2}-\d{2}$/.test(scope) ? scope : null
  const d = new Date(now)
  d.setDate(d.getDate() - daysAgo)
  return dateKey(d)
}

export async function handleDurationEdit(request: NonNullable<ReturnType<typeof durationEditRequest>>, now: Date): Promise<void> {
  if (request === 'clarify') { await appAlert(t('rdc.duration.clarify')); return }
  const day = dayFor(request.scope, now)
  const active = loadActiveWorkout()
  const activeAt = active?.lastDoneAt ?? active?.startedAt
  if (active?.work.length && (day === null || activeAt == null || dateKey(new Date(activeAt)) === day)) {
    await appAlert(t('rdc.duration.active')); return
  }
  const [sessions, routines, exercises] = await Promise.all([listAllSessions(), listRoutines(), listExercises()])
  const valid = sessions.filter(s => s.id != null && Number.isFinite(new Date(s.date).getTime()))
  const date = day ?? (valid.length ? sessionDateKey(valid.reduce((a, b) => new Date(a.date) > new Date(b.date) ? a : b).date) : null)
  const candidates = valid.filter(s => date !== null && sessionDateKey(s.date) === date &&
    (request.priorMinutes === undefined || (s.durationSec != null && Math.round(s.durationSec / 60) === request.priorMinutes)))
  if (candidates.length === 0) { await appAlert(t('rdc.duration.missing')); return }
  if (candidates.length > 1) { await appAlert(t('rdc.duration.ambiguous')); return }
  const record = candidates[0]
  const id = record.id!
  const before = record.durationSec
  const after = request.minutes * 60
  const detail = t('rdc.duration.preview', {
    date: `${date} ${new Date(record.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    workout: displayTitle(record, routines, exercises),
    from: before == null ? '–' : t('rdc.duration.minutes', { n: Math.round(before / 60) }),
    to: t('rdc.duration.minutes', { n: request.minutes }),
  })
  if (!await appConfirm(t('rdc.duration.title'), { message: detail, confirmText: t('rdc.duration.apply') })) return
  const saved = await db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(id)
    if (!current || current.durationSec !== before || current.date !== record.date || current.routineId !== record.routineId) return false
    return (await db.sessions.update(id, { durationSec: after })) === 1
  })
  await appAlert(t(saved ? 'rdc.duration.saved' : 'rdc.duration.stale'), saved ? { message: detail } : undefined)
}
