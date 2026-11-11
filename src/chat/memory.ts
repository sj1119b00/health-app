import { MEMORY_KINDS, type MemoryCandidate, type MemoryKind } from './types'

/**
 * AI 기억 후보 검사(스펙 9.3). 담는 것은 4종(목표·루틴 선호·몸 상태·싫어하는 운동)뿐이고, 사용자가 직접 말한 것만.
 * 숫자는 "벤치 65kg 넘기기"처럼 사용자 목표에 필요해 허용하지만, 이번 대화에서 사용자가 실제로 쓴 숫자만.
 */
export const MEMORY_MAX_CHARS = 80
// eslint-disable-next-line no-control-regex
const UNSAFE = /[<>\u0000-\u001f`]|https?:|javascript:|data:|www\.|\b(?:eval|function)\s*\(|=>|\{[^}]*:[^}]*\}/i

export function checkCandidate(c: unknown, userTexts: string[]): MemoryCandidate | null {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null
  const o = c as Record<string, unknown>
  if (Object.keys(o).some((k) => k !== 'kind' && k !== 'text')) return null
  if (!MEMORY_KINDS.includes(o.kind as MemoryKind) || typeof o.text !== 'string') return null
  const text = o.text.trim()
  if (!text || text.length > MEMORY_MAX_CHARS || UNSAFE.test(text)) return null
  const said = userTexts.join('\n')
  for (const n of text.match(/\d+(?:[.,]\d+)?/g) ?? []) if (!said.includes(n)) return null
  // 아라비아 숫자가 아닌 숫자 글자(①·Ⅲ 등)는 사용자 입력과 맞춰 볼 수 없어 받지 않는다
  if (/[\p{N}]/u.test(text.replace(/\d/g, ''))) return null
  return { kind: o.kind as MemoryKind, text }
}

/** 같은 기억인지 보는 정규화(공백·문장부호·대소문자 무시) */
export function normalizeMemory(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s.,!?·~…'"“”‘’()[\]\-_/:;]+/g, ' ').trim()
}
/** 정규화한 글의 FNV-1a 32비트 해시(지운 기억 표시용 — 내용 대신 해시만 남긴다) */
export function memoryHash(text: string): string {
  let h = 0x811c9dc5
  for (const ch of normalizeMemory(text)) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

const FORGOT_KEY = 'gritset.ai.memoryForgotten.v1'
export function loadForgotten(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(FORGOT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-500) : []
  } catch { return [] }
}
function saveForgotten(list: string[]): void {
  try { localStorage.setItem(FORGOT_KEY, JSON.stringify(list.slice(-500))) } catch { /* 저장 실패 — 다음에 다시 지울 수 있다 */ }
}
/** "틀린 건 지우면 다시 쓰지 않아요" — 지운 기억의 해시를 기기에 남긴다 */
export function addForgotten(hash: string): void { const l = loadForgotten(); if (!l.includes(hash)) saveForgotten([...l, hash]) }
export function removeForgotten(hash: string): void { saveForgotten(loadForgotten().filter((h) => h !== hash)) }
