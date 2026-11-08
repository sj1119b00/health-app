import { beforeEach, describe, expect, it, vi } from 'vitest';
const native = vi.hoisted(() => ({ enabled: false, platform: 'android', available: false, plugin: { getConnection: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), listModels: vi.fn(), request: vi.fn(), cancel: vi.fn() } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => native.enabled ? native.platform : 'web', isPluginAvailable: () => native.available }, registerPlugin: (name: string) => { if (name !== 'ChatGPT') throw new Error('Native plugin name must be ChatGPT'); return native.plugin; } }));
import { getChatGPTConnection, connectChatGPT, disconnectChatGPT, listChatGPTModels, requestChatGPT, cancelChatGPT } from './chatgptNative';
describe('local native subscription bridge', () => {
  beforeEach(() => { native.enabled = false; native.platform = 'android'; native.available = false; vi.clearAllMocks(); });
  it('does not pretend the web is linked or invoke native/network', async () => {
    expect(await getChatGPTConnection()).toMatchObject({ supported: false, connected: false, planEnabled: false });
    expect(await connectChatGPT()).toMatchObject({ supported: false, connected: false });
    await disconnectChatGPT(); expect(await listChatGPTModels()).toEqual([]);
    await expect(requestChatGPT('hello', 'model')).rejects.toThrow(/native app/);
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
  it('uses the same native contract on iOS (ChatGPTPlugin.swift)', async () => {
    native.enabled = native.available = true; native.platform = 'ios';
    native.plugin.getConnection.mockResolvedValue({ supported: true, connected: true, planEnabled: true, account: 'account', refresh_token: 'must-not-cross' });
    native.plugin.request.mockResolvedValue({ text: 'completed' });
    expect(await getChatGPTConnection()).toEqual({ supported: true, connected: true, planEnabled: true, account: 'account' });
    expect(await requestChatGPT('hello', 'm')).toBe('completed');
  });
  it('cancel reaches native when the method exists (Android and iOS)', async () => {
    native.enabled = native.available = true;
    native.plugin.cancel.mockResolvedValue(undefined);
    expect(await cancelChatGPT()).toBe(true);
    native.platform = 'ios';
    expect(await cancelChatGPT()).toBe(true);
    expect(native.plugin.cancel).toHaveBeenCalledTimes(2);
  });
  it('cancel reports false on the web and on an older binary without the method, never throws', async () => {
    expect(await cancelChatGPT()).toBe(false);
    expect(native.plugin.cancel).not.toHaveBeenCalled();
    native.enabled = native.available = true;
    native.plugin.cancel.mockRejectedValue(new Error('"cancel" is not implemented on android'));
    expect(await cancelChatGPT()).toBe(false);
  });
  it('handles an iOS binary without the plugin as unsupported', async () => {
    native.enabled = true; native.platform = 'ios';
    expect((await getChatGPTConnection()).supported).toBe(false);
    expect(native.plugin.getConnection).not.toHaveBeenCalled();
  });
});
