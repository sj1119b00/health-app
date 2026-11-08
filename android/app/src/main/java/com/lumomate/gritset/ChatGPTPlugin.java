package com.lumomate.gritset;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Set;
import java.util.concurrent.*;

@CapacitorPlugin(name = "ChatGPT")
public final class ChatGPTPlugin extends Plugin {
    private final ExecutorService workers = Executors.newFixedThreadPool(2);
    private final Set<PluginCall> pending = ConcurrentHashMap.newKeySet();
    private volatile boolean destroyed;
    private ChatGPTClient client;
    private volatile boolean foreground = true;
    @Override public void load() {
        ChatGPTTransport.debugLog = BuildConfig.DEBUG;
        client = new ChatGPTClient(new ChatGPTSecureStore(getContext()), new ChatGPTTransport(), new ChatGPTClient.Browser() {
            @Override public void open(String url) throws Exception {
                FutureTask<Void> open = new FutureTask<>(() -> {
                    if (destroyed) throw new IllegalStateException();
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    intent.addCategory(Intent.CATEGORY_BROWSABLE);
                    foreground = false;
                    getActivity().startActivity(intent);
                    return null;
                });
                getActivity().runOnUiThread(open);
                try { open.get(10, TimeUnit.SECONDS); } finally { open.cancel(false); }
            }
            // 사용자가 링크를 눌러야 앱이 앞으로 온다(뒤에 있는 앱이 스스로 화면을 띄우는 건 막혀 있음)
            @Override public String returnLink() { return getContext().getPackageName() + "://auth-done"; }
            @Override public void awaitForeground(long ms) throws InterruptedException {
                long until = System.currentTimeMillis() + ms;
                while (!foreground && !destroyed && System.currentTimeMillis() < until) Thread.sleep(200);
            }
        }, BuildConfig.DEBUG);
    }
    private interface Work { JSObject run() throws Exception; }
    private void submit(PluginCall call, boolean requireEnabled, Work work) {
        if (destroyed) { call.reject("ChatGPT operation canceled."); return; }
        if (requireEnabled && !BuildConfig.DEBUG) { call.reject(ChatGPTClient.RELEASE_REASON); return; }
        pending.add(call);
        try {
            workers.execute(() -> {
                try {
                    JSObject result = work.run();
                    if (pending.remove(call)) { if (destroyed) call.reject("ChatGPT operation canceled."); else call.resolve(result); }
                } catch (Exception failure) {
                    // Only authored, sanitized failures may cross the bridge. Never attach raw Throwable.
                    String safe = failure instanceof ChatGPTFailure ? failure.getMessage() : "ChatGPT operation could not complete securely. Try reconnecting your account.";
                    if (pending.remove(call)) call.reject(safe);
                }
            });
        } catch (RejectedExecutionException stopped) { if (pending.remove(call)) call.reject("ChatGPT operation canceled."); }
    }
    @PluginMethod public void getConnection(PluginCall call) { submit(call, false, () -> JSObject.fromJSONObject(client.connection())); }
    @PluginMethod public void connect(PluginCall call) { submit(call, true, () -> JSObject.fromJSONObject(client.connect())); }
    @PluginMethod public void disconnect(PluginCall call) { submit(call, true, () -> { client.disconnect(); return new JSObject(); }); }
    @PluginMethod public void listModels(PluginCall call) { submit(call, true, () -> { JSObject result = new JSObject(); result.put("models", client.listModels()); return result; }); }
    /** requestId가 오면 SSE 진행 사건을 그 id로 알린다(chatgptProgress {id, stage, text?}). 답 글 외에는 아무것도 싣지 않는다. */
    @PluginMethod public void request(PluginCall call) {
        String id = call.getString("requestId");
        ChatGPTProtocol.Progress progress = id == null ? null : (stage, text) -> {
            if (destroyed) return;
            JSObject event = new JSObject(); event.put("id", id); event.put("stage", stage); if (text != null) event.put("text", text);
            notifyListeners("chatgptProgress", event);
        };
        submit(call, true, () -> { JSObject result = new JSObject(); result.put("text", client.request(call.getString("input"), call.getString("model"), progress)); return result; });
    }
    /** 멈추기·시간 초과·화면 떠남: 진행 중인 요청을 실제로 끊는다(소켓을 닫아 작업 스레드가 곧바로 실패로 끝나고 잠금이 풀린다). 작업 스레드를 거치지 않는다. */
    @PluginMethod public void cancel(PluginCall call) { if (client != null) client.cancel(); call.resolve(); }
    @Override protected void handleOnResume() { foreground = true; super.handleOnResume(); }
    @Override protected void handleOnPause() { foreground = false; super.handleOnPause(); }
    @Override protected void handleOnDestroy() {
        destroyed = true;
        if (client != null) client.cancel();
        workers.shutdownNow();
        for (PluginCall call : pending) if (pending.remove(call)) call.reject("ChatGPT operation canceled.");
        super.handleOnDestroy();
    }
}
