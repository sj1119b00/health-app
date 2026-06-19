// 불러오기(복원) 직전의 데이터를 한 벌 떠두는 안전망.
// 잘못된/손상된 백업으로 교체한 뒤에도 "직전 상태로 되돌리기"가 가능하게 한다.
// 백업 JSON 자체에는 포함하지 않고 기기 localStorage에만 둔다.
const KEY = 'health:preImportSnapshot'

export interface PreImportSnapshot {
  at: string // ISO. 스냅샷을 뜬 시각
  json: string // 직전 상태의 전체 백업 JSON
}

export function savePreImportSnapshot(json: string, now: Date = new Date()): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: now.toISOString(), json }))
  } catch { /* 저장 실패는 무시(되돌리기만 불가) */ }
}

export function loadPreImportSnapshot(): PreImportSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const obj = JSON.parse(raw) as Partial<PreImportSnapshot>
    if (typeof obj?.json !== 'string' || typeof obj?.at !== 'string') return null
    return { at: obj.at, json: obj.json }
  } catch { return null }
}

export function hasPreImportSnapshot(): boolean {
  return loadPreImportSnapshot() !== null
}

export function clearPreImportSnapshot(): void {
  try { localStorage.removeItem(KEY) } catch { /* 무시 */ }
}
