// 리디자인 공통 문구(로딩 15종·탭바 등). ko.ts·en.ts가 펼쳐 넣는다.
type Entry = string | { one: string; other: string }

export const ko = {
  'rd.loaderAria.0': '바벨에 원판이 끼워지고 들어 올려지는 그림',
  'rd.loaderAria.1': '덤벨을 들어 올리는 팔',
  'rd.loaderAria.2': '흔들리는 케틀벨',
  'rd.loaderAria.3': '흐르는 심박 그래프',
  'rd.loaderAria.4': '돌아가는 20kg 원판',
  'rd.loaderAria.5': '돌아가는 스톱워치 바늘',
  'rd.loaderAria.6': '올라가는 반복 횟수',
  'rd.loaderAria.7': '줄넘기',
  'rd.loaderAria.8': '오르내리는 바벨 궤적',
  'rd.loaderAria.9': '오르내리는 막대들',
  'rd.loaderAria.10': '트랙을 도는 점',
  'rd.loaderAria.11': '하나씩 쌓이는 원판',
  'rd.loaderAria.12': '퍼져 나가는 고리',
  'rd.loaderAria.13': '벤치프레스',
  'rd.loaderAria.14': '타오르는 불꽃',
  'rd.tab.me': '나',
} as const

export const en: Record<keyof typeof ko, Entry> = {
  'rd.loaderAria.0': 'Plates sliding onto a barbell that gets lifted',
  'rd.loaderAria.1': 'An arm curling a dumbbell',
  'rd.loaderAria.2': 'A swinging kettlebell',
  'rd.loaderAria.3': 'A running heart-rate line',
  'rd.loaderAria.4': 'A spinning 20 kg plate',
  'rd.loaderAria.5': 'A stopwatch hand going round',
  'rd.loaderAria.6': 'A rep count rolling up',
  'rd.loaderAria.7': 'Jump rope',
  'rd.loaderAria.8': 'A barbell path going up and down',
  'rd.loaderAria.9': 'Bars rising and falling',
  'rd.loaderAria.10': 'A dot running round a track',
  'rd.loaderAria.11': 'Plates stacking one by one',
  'rd.loaderAria.12': 'Rings spreading out',
  'rd.loaderAria.13': 'Bench press',
  'rd.loaderAria.14': 'A burning flame',
  'rd.tab.me': 'Me',
}
