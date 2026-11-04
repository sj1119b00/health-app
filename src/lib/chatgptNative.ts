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
interface NativeChatGPTPlugin {
  getConnection(): Promise<ChatGPTConnection>;
  connect(): Promise<ChatGPTConnection>;
  disconnect(): Promise<void>;
  listModels(): Promise<{ models: ChatGPTModel[] }>;
  request(options: { input: string; model: string }): Promise<{ text: string }>;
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
export async function listChatGPTModels(): Promise<ChatGPTModel[]> {
  if (!available()) return [];
  return (await plugin.listModels()).models.map(({ slug, displayName }) => ({ slug, displayName }));
}
export async function requestChatGPT(input: string, model: string): Promise<string> {
  if (!available()) throw new Error(unsupported().reason);
  return (await plugin.request({ input, model })).text;
}
