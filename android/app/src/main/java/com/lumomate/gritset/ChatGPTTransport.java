package com.lumomate.gritset;

import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Native HTTPS only in production; no redirects, cookies, logging, API key or fallback. */
final class ChatGPTTransport implements ChatGPTClient.Transport {
    interface Opener { HttpURLConnection open(String url) throws Exception; }
    private final Opener opener;
    private final Set<HttpURLConnection> active = ConcurrentHashMap.newKeySet();
    private final AtomicInteger generation = new AtomicInteger();
    /** 디버그 빌드에서만: 네트워크 실패의 예외 종류와 호스트만 남긴다(본문·헤더·토큰·메시지는 남기지 않음) */
    static volatile boolean debugLog;
    ChatGPTTransport() { this(url -> (HttpURLConnection)new URL(url).openConnection()); }
    ChatGPTTransport(Opener opener) { this.opener = opener; }
    public void cancel() { generation.incrementAndGet(); for (HttpURLConnection connection : active) connection.disconnect(); }
    public String send(String url, String method, String bearer, String body, boolean stream) throws Exception { return send(url, method, bearer, body, stream, null); }
    public String send(String url, String method, String bearer, String body, boolean stream, ChatGPTProtocol.Progress progress) throws Exception {
        ChatGPTSecurity.requireEndpoint(url);
        int epoch = generation.get();
        HttpURLConnection connection = opener.open(url);
        active.add(connection);
        try {
            if (epoch != generation.get()) throw new ChatGPTFailure("ChatGPT request canceled.");
            connection.setInstanceFollowRedirects(false);
            // 스트림 유휴 제한은 JS 예산 상한(240초, "계속 기다리기" 포함)보다 짧지 않게 — 끝내는 판단은 JS가 cancel로 한다
            connection.setConnectTimeout(15000); connection.setReadTimeout(stream ? 240000 : 20000);
            connection.setUseCaches(false); connection.setRequestMethod(method);
            connection.setRequestProperty("Accept", stream ? "text/event-stream" : "application/json");
            if (bearer != null) connection.setRequestProperty("Authorization", "Bearer " + bearer);
            if (body != null) {
                connection.setRequestProperty("Content-Type", url.equals(ChatGPTSecurity.TOKEN) || url.equals(ChatGPTSecurity.REVOKE) ? "application/x-www-form-urlencoded; charset=utf-8" : "application/json; charset=utf-8");
                connection.setDoOutput(true);
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                String code = status == 401 ? "invalid_token" : "";
                try (InputStream error = connection.getErrorStream()) {
                    if (error != null) {
                        JSONObject payload = new JSONObject(readBounded(error, 65536));
                        JSONObject detail = payload.optJSONObject("error");
                        code = detail == null ? payload.optString("error", code) : detail.optString("code", code);
                    }
                } catch (Exception ignored) { /* Never expose server text, credentials or exception messages. */ }
                throw new ChatGPTFailure(ChatGPTProtocol.errorMessage(code), status == 401 || "invalid_grant".equals(code) || "invalid_token".equals(code));
            }
            String result;
            try (InputStream input = connection.getInputStream()) {
                result = stream ? ChatGPTProtocol.readCompleted(new InputStreamReader(input, StandardCharsets.UTF_8), progress) : readBounded(input, 4 * 1024 * 1024);
            }
            if (epoch != generation.get()) throw new ChatGPTFailure("ChatGPT request canceled.");
            return result;
        } catch (ChatGPTFailure safe) { throw safe; }
        catch (Exception unsafe) { if (debugLog) System.err.println("GritSetChatGPT transport failure: " + unsafe.getClass().getName() + " host=" + new URL(url).getHost()); throw new ChatGPTFailure("ChatGPT network request failed or was canceled. No partial response was saved. Try again."); }
        finally { active.remove(connection); connection.disconnect(); }
    }
    private static String readBounded(InputStream input, int limit) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream(); byte[] bytes = new byte[4096]; int n;
        while ((n = input.read(bytes)) != -1) { if (output.size() + n > limit) throw new ChatGPTFailure("ChatGPT response exceeded the safe local size limit."); output.write(bytes, 0, n); }
        return output.toString("UTF-8");
    }
}
