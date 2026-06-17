/** 저장소가 함부로 비워지지 않게 영속 저장을 요청한다(best-effort, 조용히). */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (!navigator.storage?.persist) return
    if (await navigator.storage.persisted()) return
    await navigator.storage.persist()
  } catch {
    /* 미지원/실패는 조용히 무시 */
  }
}
