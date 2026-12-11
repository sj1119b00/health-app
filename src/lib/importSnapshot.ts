// 불러오기(복원) 직전의 데이터를 되돌리기 위한 안전망. 기기 localStorage에만 둔다(백업 JSON엔 미포함).
// - merge(합치기): 합치기로 "추가된 것"의 id만 적어 둔다 → 되돌리기는 그것만 지워서,
//   그 뒤에 새로 한 기록은 남는다(통째로 되돌리면 며칠 치 새 기록이 사라지던 문제).
// - replace(전체 교체): 교체 전 전체 백업 JSON(교체로 지워진 걸 되살릴 방법이 이것뿐).
const KEY = 'health:preImportSnapshot'

export type MergedIds = Record<'exercises' | 'routines' | 'sessions' | 'bodyMetrics' | 'aiChats' | 'aiMemory' | 'trackers' | 'trackerEntries' | 'meals', number[]>

export type PreImportSnapshot =
  | { kind: 'replace'; at: string; json: string } // at: ISO. 스냅샷을 뜬 시각
  | { kind: 'merge'; at: string; added: MergedIds }

export function savePreImportSnapshot(json: string, now: Date = new Date()): void {
  write({ kind: 'replace', at: now.toISOString(), json })
}

export function saveMergeSnapshot(added: MergedIds, now: Date = new Date()): void {
  write({ kind: 'merge', at: now.toISOString(), added })
}

function write(snap: PreImportSnapshot): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(snap))
  } catch {
    // 저장 실패(용량)면 되돌리기만 불가 — 예전 스냅샷이 남아 엉뚱한 시점으로 되돌리지 않게 지운다
    clearPreImportSnapshot()
  }
}

export function loadPreImportSnapshot(): PreImportSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const obj = JSON.parse(raw) as Partial<{ kind: string; at: string; json: string; added: MergedIds }>
    if (typeof obj?.at !== 'string') return null
    if (obj.kind === 'replace' && typeof obj.json === 'string') return { kind: 'replace', at: obj.at, json: obj.json }
    if (obj.kind === 'merge' && obj.added && typeof obj.added === 'object') return { kind: 'merge', at: obj.at, added: obj.added }
    // 옛 형식(kind 없음): 통째로 되돌려 이후 기록을 지우던 스냅샷이라 쓰지 않고 치운다
    clearPreImportSnapshot()
    return null
  } catch { return null }
}

export function hasPreImportSnapshot(): boolean {
  return loadPreImportSnapshot() !== null
}

export function clearPreImportSnapshot(): void {
  try { localStorage.removeItem(KEY) } catch { /* 무시 */ }
}
