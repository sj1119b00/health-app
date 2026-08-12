import type { MsgKey } from './ko'

// 영어 사전. ko의 모든 키를 타입으로 강제 — 누락은 컴파일 에러.
// 값이 { one, other }면 tn()이 개수로 고른다.
type Entry = string | { one: string; other: string }

export const en: Record<MsgKey, Entry> = {
  'common.confirm': 'OK',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.back': 'Back',
  'test.hello': 'Hi, {name}',
  'test.sets': { one: '{n} set', other: '{n} sets' },
  'settings.language': 'Language',
  'settings.language.confirm': 'Switch to 한국어?',
  'settings.language.confirmMsg': 'The app will reload. Your data is untouched.',
  'settings.unit': 'Weight unit',
  'settings.unit.confirm': 'Switch to {unit}?',
  'settings.unit.confirmMsg': 'Display only — saved records are untouched.',
  'settings.change': 'Switch',
  'picker.title': 'Pick an exercise',
  'picker.search.placeholder': 'Search exercises (e.g. bench)',
  'picker.aria.search': 'Search exercises',
  'picker.aria.muscleFilter': 'Muscle filter',
  'picker.aria.equipFilter': 'Equipment filter',
  'picker.all': 'All',
  'picker.allEquip': 'All equipment',
  'picker.empty.filtered': 'No exercises match these filters. Try different ones.',
  'picker.empty.query': 'No matching exercises.',
  'picker.empty.initial': 'Search or pick a muscle group.',
  'picker.create.title': 'Add your own',
  'picker.create.name': 'Exercise name',
  'picker.create.namePh': 'e.g. Cable Fly',
  'picker.create.muscle': 'Muscle',
  'picker.create.equip': 'Equipment',
  'picker.create.submit': 'Add & select',
  'picker.create.cta': '+ Add "{q}"',
  'picker.create.ctaEmpty': "+ Add an exercise that's not listed",
}
