import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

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
/** image = 함께 보낼 사진 한 장(JPEG base64, 머리말 없음) — 식단 사진 추정 전용. 옛 앱은 이 값을 무시한다. */
export interface RequestOptions { onProgress?: (e: ChatGPTProgress) => void; image?: string }
interface NativeChatGPTPlugin {
  getConnection(): Promise<ChatGPTConnection>;
  connect(): Promise<ChatGPTConnection>;
  disconnect(): Promise<void>;
  reset(): Promise<void>;
  listModels(): Promise<{ models: ChatGPTModel[] }>;
  request(options: { input: string; model: string; requestId?: string; image?: string }): Promise<{ text: string }>;
  /** SSE 진행 이벤트 {id, stage, text?} — 옛 빌드는 보내지 않는다 */
  addListener(event: 'chatgptProgress', fn: (e: { id?: string; stage?: string; text?: string }) => void): Promise<PluginListenerHandle>;
  /** 진행 중인 네이티브 작업(요청)을 실제로 끊는다. 옛 빌드엔 없어 UNIMPLEMENTED로 거절된다. */
  cancel(): Promise<void>;
}
const plugin = registerPlugin<NativeChatGPTPlugin>('ChatGPT');
// Android(ChatGPTPlugin.java)·iOS(ChatGPTPlugin.swift) 네이티브 플러그인이 같은 계약을 구현한다. 웹은 미지원.
const available = () => ['android', 'ios'].includes(Capacitor.getPlatform()) && Capacitor.isPluginAvailable('ChatGPT');
export const isChatGPTAvailable = available;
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
let seq = 0;
function toProgress(e: { stage?: string; text?: string }): ChatGPTProgress | null {
  if (e.stage === 'created' || e.stage === 'writing') return { stage: e.stage };
  if (e.stage === 'line' && typeof e.text === 'string') return { stage: 'line', text: e.text };
  return null;
}
/**
 * 요청 하나. onProgress가 있으면 요청마다 id를 붙여 네이티브 SSE 진행 이벤트를 그 요청 것만 받고, 끝나면(성공·실패) 구독을 푼다.
 * 이벤트를 못 받는 옛 빌드여도 답은 그대로 온다 — 그때는 단계 표시가 "보냄"에 머문다(가짜 진행 없음).
 */
export async function requestChatGPT(input: string, model: string, opts?: RequestOptions): Promise<string> {
  if (!available()) throw new Error(unsupported().reason);
  const on = opts?.onProgress;
  const photo = opts?.image ? { image: opts.image } : {};
  if (!on) return (await plugin.request({ input, model, ...photo })).text;
  const requestId = `q${Date.now().toString(36)}${(++seq).toString(36)}`;
  let handle: PluginListenerHandle | undefined;
  try {
    handle = await plugin.addListener('chatgptProgress', (e) => { if (e?.id !== requestId) return; const p = toProgress(e); if (p) on(p); });
  } catch { /* 진행 이벤트가 없는 빌드 */ }
  try { return (await plugin.request({ input, model, requestId, ...photo })).text; }
  finally { void handle?.remove(); }
}
/**
 * 진행 중인 요청을 네이티브에서 실제로 끊는다(멈추기·시간 초과·화면 떠남). 끊겼으면 true.
 * 웹이거나 이 메서드가 없는 옛 앱이면 false — 부르는 쪽이 "이전 요청을 마무리하는 중"이라고 정직하게 보여 준다. 던지지 않는다.
 */
export async function cancelChatGPT(): Promise<boolean> {
  if (!available()) return false;
  try { await plugin.cancel(); return true } catch { return false }
}
