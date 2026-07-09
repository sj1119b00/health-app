// 앱 내장 백업 열쇠 (스펙 확정: 난독화 등급 — 사용자가 아무것도 기억하지 않아도 되는 대신
// 앱을 분석하면 풀 수 있는 수준임을 인지하고 채택).
// ⚠️ 절대 변경 금지: 바꾸는 순간 기존 드라이브 백업 전부를 열 수 없게 된다.
const KEY_B64 = 'rHhUpBWVBk5V0rqFoLAcXjFrJqI/zZoonbdiomV2Ung='
export const APP_BACKUP_KEY: Uint8Array = Uint8Array.from(atob(KEY_B64), (c) => c.charCodeAt(0))
