/** 전역 짧은 토스트 보내기(받는 곳은 App의 <ToastHost />) */
let notify: ((text: string) => void) | null = null
export function showToast(text: string): void { notify?.(text) }
export function setToastListener(fn: ((text: string) => void) | null): void { notify = fn }
