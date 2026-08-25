import '@testing-library/jest-dom'
import 'fake-indexeddb/auto'

// jsdom 기본 navigator.language는 'en-US' — 실제 사용자 다수(한국) 기준선과 맞추기 위해
// 'ko-KR'로 고정한다. system 언어 해석을 직접 검증하는 테스트는 vi.spyOn으로 개별 오버라이드한다.
// koreanLeak.test.ts처럼 @vitest-environment node를 쓰는 파일엔 window가 없다 — 가드 필요.
if (typeof window !== 'undefined') {
  // 접근자(getter)로 정의해야 vi.spyOn(navigator, 'language', 'get')으로 개별 테스트에서 오버라이드 가능.
  // enumerable: true 필수 — Settings.test.tsx의 vi.stubGlobal('navigator', { ...navigator, ... })처럼
  // 스프레드로 navigator를 복제하는 기존 테스트 패턴이 non-enumerable이면 이 값을 조용히 떨어뜨린다.
  Object.defineProperty(window.navigator, 'language', { configurable: true, enumerable: true, get: () => 'ko-KR' })
}
