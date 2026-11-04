import { beforeEach, describe, expect, it, vi } from 'vitest';
const native = vi.hoisted(() => ({ enabled: false, available: false, plugin: { getConnection: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), listModels: vi.fn(), request: vi.fn() } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => native.enabled ? 'android' : 'web', isPluginAvailable: () => native.available }, registerPlugin: (name: string) => { if (name !== 'ChatGPT') throw new Error('Native plugin name must be ChatGPT'); return native.plugin; } }));
import { getChatGPTConnection, connectChatGPT, disconnectChatGPT, listChatGPTModels, requestChatGPT } from './chatgptNative';
describe('local native subscription bridge', () => {
  beforeEach(() => { native.enabled = false; native.available = false; vi.clearAllMocks(); });
  it('does not pretend the web is linked or invoke native/network', async () => {
    expect(await getChatGPTConnection()).toMatchObject({ supported: false, connected: false, planEnabled: false });
    expect(await connectChatGPT()).toMatchObject({ supported: false, connected: false });
    await disconnectChatGPT(); expect(await listChatGPTModels()).toEqual([]);
    await expect(requestChatGPT('hello', 'model')).rejects.toThrow(/Android/);
    expect(native.plugin.connect).not.toHaveBeenCalled();
  });
  it('handles an Android binary without the plugin', async () => {
    native.enabled = true;
    expect((await getChatGPTConnection()).supported).toBe(false);
  });
  it('whitelists registration identity for getConnection and connect without leaking credentials', async () => {
    native.enabled = native.available = true;
    const linked = { supported: true, connected: true, planEnabled: true, account: 'account', registrationId: 'nonsecret-registration', access_token: 'fixture-private', refresh_token: 'fixture-private', cookie: 'fixture-private' };
    native.plugin.getConnection.mockResolvedValue(linked);
    native.plugin.connect.mockResolvedValue(linked);
    const expected = { supported: true, connected: true, planEnabled: true, account: 'account', registrationId: 'nonsecret-registration' };
    expect(await getChatGPTConnection()).toEqual(expected);
    expect(await connectChatGPT()).toEqual(expected);
  });
  it('forwards only the exact data-only contract on Android', async () => {
    native.enabled = native.available = true;
    native.plugin.getConnection.mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'account', access_token: 'must-not-cross' });
    native.plugin.listModels.mockResolvedValue({ models: [{ slug: 'm', displayName: 'M' }] });
    native.plugin.request.mockResolvedValue({ text: 'completed' });
    expect(await getChatGPTConnection()).toEqual({ supported: true, connected: true, planEnabled: true, account: 'account' });
    expect(await listChatGPTModels()).toEqual([{ slug: 'm', displayName: 'M' }]);
    expect(await requestChatGPT('hello', 'm')).toBe('completed');
    expect(native.plugin.request).toHaveBeenCalledWith({ input: 'hello', model: 'm' });
  });
});
