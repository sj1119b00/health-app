import { Capacitor, registerPlugin } from '@capacitor/core';

export interface ChatGPTConnection {
  supported: boolean;
  connected: boolean;
  planEnabled: boolean;
  account?: string;
  /** Nonsecret native session identity; stable across refresh/relaunch, rotated by successful connect. */
  registrationId?: string;
  reason?: string;
}
export interface ChatGPTModel { slug: string; displayName: string }
/** 네이티브 SSE에서 실제로 받은 사건(M5): ChatGPT가 요청을 받음 · 첫 글자 도착 · 줄 하나 완성(NDJSON 블록 한 줄). */
export type ChatGPTProgress = { stage: 'created' } | { stage: 'writing' } | { stage: 'line'; text: string }
export interface RequestOptions { onProgress?: (e: ChatGPTProgress) => void }
interface NativeChatGPTPlugin {
  getConnection(): Promise<ChatGPTConnection>;
  connect(): Promise<ChatGPTConnection>;
  disconnect(): Promise<void>;
  reset(): Promise<void>;
  listModels(): Promise<{ models: ChatGPTModel[] }>;
  request(options: { input: string; model: string }): Promise<{ text: string }>;
  /** 진행 중인 네이티브 작업(요청)을 실제로 끊는다. 옛 빌드엔 없어 UNIMPLEMENTED로 거절된다. */
  cancel(): Promise<void>;
}
const plugin = registerPlugin<NativeChatGPTPlugin>('ChatGPT');
// Android(ChatGPTPlugin.java)·iOS(ChatGPTPlugin.swift) 네이티브 플러그인이 같은 계약을 구현한다. 웹은 미지원.
const available = () => ['android', 'ios'].includes(Capacitor.getPlatform()) && Capacitor.isPluginAvailable('ChatGPT');
const unsupported = (): ChatGPTConnection => ({ supported: false, connected: false, planEnabled: false, reason: 'ChatGPT subscription connection requires the GritSet native app (Android or iOS). The web version is not supported.' });
// Whitelist the public result: credentials are never part of the bridge contract.
function connection(value: ChatGPTConnection): ChatGPTConnection {
  return {
    supported: value.supported === true,
    connected: value.connected === true,
    planEnabled: value.planEnabled === true,
    ...(typeof value.account === 'string' ? { account: value.account } : {}),
    ...(typeof value.registrationId === 'string' ? { registrationId: value.registrationId } : {}),
    ...(typeof value.reason === 'string' ? { reason: value.reason } : {}),
  };
}
export async function getChatGPTConnection(): Promise<ChatGPTConnection> { return available() ? connection(await plugin.getConnection()) : unsupported(); }
export async function connectChatGPT(): Promise<ChatGPTConnection> { return available() ? connection(await plugin.connect()) : unsupported(); }
export async function disconnectChatGPT(): Promise<void> { if (available()) await plugin.disconnect(); }
/** 연결 초기화(저장된 연결이 깨져 상태 확인이 실패할 때). reset이 없는 플랫폼(안드로이드)은 연결 끊기로 대신한다. */
export async function resetChatGPT(): Promise<void> { if (!available()) return; try { await plugin.reset() } catch { await plugin.disconnect() } }
export async function listChatGPTModels(): Promise<ChatGPTModel[]> {
  if (!available()) return [];
  return (await plugin.listModels()).models.map(({ slug, displayName }) => ({ slug, displayName }));
}
export async function requestChatGPT(input: string, model: string, _opts?: RequestOptions): Promise<string> {
  if (!available()) throw new Error(unsupported().reason);
  return (await plugin.request({ input, model })).text;
}
/**
 * 진행 중인 요청을 네이티브에서 실제로 끊는다(멈추기·시간 초과·화면 떠남). 끊겼으면 true.
 * 웹이거나 이 메서드가 없는 옛 앱이면 false — 부르는 쪽이 "이전 요청을 마무리하는 중"이라고 정직하게 보여 준다. 던지지 않는다.
 */
export async function cancelChatGPT(): Promise<boolean> {
  if (!available()) return false;
  try { await plugin.cancel(); return true } catch { return false }
}
