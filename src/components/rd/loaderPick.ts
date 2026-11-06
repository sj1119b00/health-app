/** 로딩 15종의 종류 고르기(그림은 Loader.tsx). */
export const LOADER_COUNT = 15

/** 기다릴 때마다 직전과 다른 하나를 무작위로 고른다. */
export function pickLoader(prev?: number, rand: () => number = Math.random): number {
  if (prev == null || prev < 0 || prev >= LOADER_COUNT) return Math.floor(rand() * LOADER_COUNT)
  const next = Math.floor(rand() * (LOADER_COUNT - 1))
  return next >= prev ? next + 1 : next
}
