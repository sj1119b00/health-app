import { beforeEach, describe, expect, it, vi } from 'vitest';
const native = vi.hoisted(() => ({ enabled: false, platform: 'android', available: false, plugin: { getConnection: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), listModels: vi.fn(), request: vi.fn(), cancel: vi.fn(), addListener: vi.fn() } }));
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
  // ── 진행 이벤트(M5): 요청마다 id를 붙여 그 요청 것만 받고, 끝나면 구독을 푼다. 이벤트가 없어도(옛 빌드) 답은 그대로 ──
  function withEvents() {
    const listeners: ((e: unknown) => void)[] = []
    const remove = vi.fn(async () => {})
    native.plugin.addListener.mockImplementation(async (_name: string, fn: (e: unknown) => void) => { listeners.push(fn); return { remove } })
    return { listeners, remove, emit: (e: unknown) => listeners.forEach((fn) => fn(e)) }
  }
  it('passes a request id, forwards only that requests events, and removes the listener', async () => {
    native.enabled = native.available = true
    const ev = withEvents()
    const got: unknown[] = []
    let finish!: (v: { text: string }) => void
    native.plugin.request.mockImplementation(() => new Promise((r) => { finish = r }))
    const out = requestChatGPT('hello', 'm', { onProgress: (e) => got.push(e) })
    await vi.waitFor(() => expect(native.plugin.request).toHaveBeenCalled())
    const id = native.plugin.request.mock.calls[0][0].requestId
    expect(id).toEqual(expect.any(String))
    expect(native.plugin.addListener).toHaveBeenCalledWith('chatgptProgress', expect.any(Function))
    ev.emit({ id, stage: 'created' })
    ev.emit({ id: 'someone-else', stage: 'line', text: 'not mine' })
    ev.emit({ id, stage: 'writing' })
    ev.emit({ id, stage: 'line', text: '{"t":"text"}' })
    ev.emit({ id, stage: 'bogus' })
    finish({ text: 'done' })
    await expect(out).resolves.toBe('done')
    expect(got).toEqual([{ stage: 'created' }, { stage: 'writing' }, { stage: 'line', text: '{"t":"text"}' }])
    expect(ev.remove).toHaveBeenCalledTimes(1)
  })
  it('removes the listener when the request fails too', async () => {
    native.enabled = native.available = true
    const ev = withEvents()
    native.plugin.request.mockRejectedValue(new Error('ChatGPT request canceled.'))
    await expect(requestChatGPT('hello', 'm', { onProgress: () => {} })).rejects.toThrow('canceled')
    expect(ev.remove).toHaveBeenCalledTimes(1)
  })
  it('without events (older binary or no listener support) the answer still arrives', async () => {
    native.enabled = native.available = true
    native.plugin.addListener.mockRejectedValue(new Error('not implemented'))
    native.plugin.request.mockResolvedValue({ text: 'done' })
    const got: unknown[] = []
    await expect(requestChatGPT('hello', 'm', { onProgress: (e) => got.push(e) })).resolves.toBe('done')
    expect(got).toEqual([])
  })
  it('no progress callback: no listener and the exact old contract', async () => {
    native.enabled = native.available = true
    native.plugin.request.mockResolvedValue({ text: 'done' })
    await requestChatGPT('hello', 'm')
    expect(native.plugin.addListener).not.toHaveBeenCalled()
    expect(native.plugin.request).toHaveBeenCalledWith({ input: 'hello', model: 'm' })
  })
  it('handles an iOS binary without the plugin as unsupported', async () => {
    native.enabled = true; native.platform = 'ios';
    expect((await getChatGPTConnection()).supported).toBe(false);
    expect(native.plugin.getConnection).not.toHaveBeenCalled();
  });
});
