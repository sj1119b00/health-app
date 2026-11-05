import { t, type MsgKey } from '../../i18n'

/** 로딩 15종의 종류 고르기·이름(그림은 Loader.tsx). */
export const LOADER_COUNT = 15
const NAME_KEYS: MsgKey[] = [
  'rd.loader.0', 'rd.loader.1', 'rd.loader.2', 'rd.loader.3', 'rd.loader.4', 'rd.loader.5', 'rd.loader.6', 'rd.loader.7',
  'rd.loader.8', 'rd.loader.9', 'rd.loader.10', 'rd.loader.11', 'rd.loader.12', 'rd.loader.13', 'rd.loader.14',
]
export const loaderName = (kind: number) => t(NAME_KEYS[kind] ?? NAME_KEYS[0])

/** 기다릴 때마다 직전과 다른 하나를 무작위로 고른다. */
export function pickLoader(prev?: number, rand: () => number = Math.random): number {
  if (prev == null || prev < 0 || prev >= LOADER_COUNT) return Math.floor(rand() * LOADER_COUNT)
  const next = Math.floor(rand() * (LOADER_COUNT - 1))
  return next >= prev ? next + 1 : next
}
