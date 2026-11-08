import type { ChatGPTModel } from '../lib/chatgptNative'

/**
 * 채팅에 쓸 모델을 고르는 한 곳(스펙 16장). 지금은 연결 때 자동으로 고른 모델(설정)을 그대로 쓴다.
 * M6 실계정 테스트에서 응답 시간을 재서 바꿀 일이 생기면 여기만 고친다.
 */
export function pickChatModel(models: ChatGPTModel[], current: string): string {
  return models.some((m) => m.slug === current) ? current : models[0]?.slug ?? current
}
