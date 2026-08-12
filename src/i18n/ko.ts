// 한국어 마스터 사전 — 키의 원천. 값은 반드시 string(복수형 분기는 en에서만).
// 키 규칙: '<화면|도메인>.<의미>' 플랫 키. 보간은 {x}, 개수는 {n}.
export const ko = {
  'common.confirm': '확인',
  'common.cancel': '취소',
  'common.close': '닫기',
  'common.back': '뒤로',
  'test.hello': '안녕, {name}', // i18n.test 전용 — 스윕 끝나도 지우지 말 것
  'test.sets': '{n}세트',
} as const

export type MsgKey = keyof typeof ko
