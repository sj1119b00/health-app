// GritSet 전용 확인창(confirm)·알림창(alert) — 시스템 창 대신 앱 디자인(바텀 시트)으로 띄운다.
// 명령형 API: 어디서든 await appConfirm(...) / await appAlert(...) 호출하면
// App에 마운트된 <AppDialog />가 큐의 맨 앞 요청을 시트로 렌더한다.
// 연속 호출(확인 → 결과 알림 등)을 위해 큐로 순서 보장.

import { t } from '../i18n'

export interface AppDialogRequest {
  kind: 'confirm' | 'alert'
  /** 시트 제목(질문/핵심 한 줄). 항상 호출부에서 채운다. */
  title: string
  /** 부가 설명(선택). \n 줄바꿈 유지 렌더. */
  message?: string
  confirmText: string
  cancelText: string
  /** 삭제 등 파괴 동작 — 확인 버튼을 빨간색으로. */
  danger: boolean
  resolve: (ok: boolean) => void
}

let queue: AppDialogRequest[] = []
let notify: (() => void) | null = null

function push(req: AppDialogRequest) {
  queue.push(req)
  notify?.()
}

export interface ConfirmOptions {
  message?: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

/** 확인창. 확인=true, 취소/배경 탭/ESC=false. */
export function appConfirm(title: string, opts: ConfirmOptions = {}): Promise<boolean> {
  return new Promise((resolve) =>
    push({
      kind: 'confirm', title, message: opts.message,
      confirmText: opts.confirmText ?? t('common.confirm'), cancelText: opts.cancelText ?? t('common.cancel'),
      danger: opts.danger ?? false, resolve,
    }))
}

/** 알림창. 닫으면 resolve — 이어지는 동작(화면 이동 등)이 있으면 await로 순서를 지킨다. */
export function appAlert(title: string, opts: { message?: string; confirmText?: string } = {}): Promise<void> {
  return new Promise((resolve) =>
    push({
      kind: 'alert', title, message: opts.message,
      confirmText: opts.confirmText ?? t('common.confirm'), cancelText: '',
      danger: false, resolve: () => resolve(),
    }))
}

/** 호스트용: 지금 떠야 할 요청(큐 맨 앞). useSyncExternalStore의 getSnapshot. */
export function currentDialog(): AppDialogRequest | null {
  return queue[0] ?? null
}

/** 호스트용: 맨 앞 요청에 응답하고 다음 요청으로 넘어간다. */
export function answerDialog(ok: boolean): void {
  const cur = queue.shift()
  cur?.resolve(ok)
  notify?.()
}

/** 호스트용 구독. 호스트는 App에 하나뿐이라 리스너도 하나만 유지한다. */
export function subscribeDialog(fn: () => void): () => void {
  notify = fn
  return () => { if (notify === fn) notify = null }
}

/** 테스트 전용: 남은 요청을 전부 취소(false)로 비운다 — 테스트 간 큐 누수 방지. */
export function clearDialogs(): void {
  const rest = queue
  queue = []
  for (const r of rest) r.resolve(false)
  notify?.()
}
