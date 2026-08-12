// 한국어 마스터 사전 — 키의 원천. 값은 반드시 string(복수형 분기는 en에서만).
// 키 규칙: '<화면|도메인>.<의미>' 플랫 키. 보간은 {x}, 개수는 {n}.
export const ko = {
  'common.confirm': '확인',
  'common.cancel': '취소',
  'common.close': '닫기',
  'common.back': '뒤로',
  'test.hello': '안녕, {name}', // i18n.test 전용 — 스윕 끝나도 지우지 말 것
  'test.sets': '{n}세트',
  'settings.language': '언어 / Language',
  'settings.language.confirm': 'English로 바꿀까요?',
  'settings.language.confirmMsg': '앱을 다시 불러와요. 기록은 그대로예요.',
  'settings.unit': '무게 단위',
  'settings.unit.confirm': '{unit}(으)로 바꿀까요?',
  'settings.unit.confirmMsg': '표시만 바뀌어요. 저장된 기록은 그대로예요.',
  'settings.change': '바꾸기',
  'picker.title': '운동 고르기',
  'picker.search.placeholder': '운동 이름 검색 (예: 벤치, ㅂㅊ)',
  'picker.aria.search': '운동 검색',
  'picker.aria.muscleFilter': '부위 필터',
  'picker.aria.equipFilter': '장비 필터',
  'picker.all': '전체',
  'picker.allEquip': '전체 장비',
  'picker.empty.filtered': '이 조건에 맞는 운동이 없어요. 필터를 바꿔보세요.',
  'picker.empty.query': '찾는 운동이 없어요.',
  'picker.empty.initial': '검색하거나 부위로 골라보세요.',
  'picker.create.title': '직접 추가',
  'picker.create.name': '운동 이름',
  'picker.create.namePh': '예: 케이블 플라이',
  'picker.create.muscle': '부위',
  'picker.create.equip': '장비',
  'picker.create.submit': '추가하고 담기',
  'picker.create.cta': '+ "{q}" 직접 추가',
  'picker.create.ctaEmpty': '+ 목록에 없는 운동 직접 추가',
} as const

export type MsgKey = keyof typeof ko
