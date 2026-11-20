package com.lumomate.gritset;

import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

/** No Android dependencies: transport, protected persistence and browser are native-owned ports. */
final class ChatGPTClient {
    interface Store { JSONObject read() throws Exception; void write(JSONObject value) throws Exception; }
    interface Browser {
        void open(String url) throws Exception;
        /** 로그인 완료 페이지의 "GritSet으로 돌아가기" 링크(앱을 앞으로). 없으면 글만. */
        default String returnLink() { return null; }
        /** 안드로이드 16+는 뒤에 있는 앱의 네트워크를 막는다 — 토큰 교환 전에 앱이 다시 앞에 올 때까지 기다린다(최대 ms). */
        default void awaitForeground(long ms) throws InterruptedException {}
    }
    interface Transport {
        String send(String url, String method, String bearer, String body, boolean stream) throws Exception;
        /** 스트림 진행 사건을 받는 전송(M5). 기본은 진행 없이 보낸다(테스트 대역·옛 전송). */
        default String send(String url, String method, String bearer, String body, boolean stream, ChatGPTProtocol.Progress progress) throws Exception { return send(url, method, bearer, body, stream); }
        default void cancel() {}
    }
    /** 사진 base64 글자 수 상한(약 3MB 사진). 앱이 줄여서 보내므로 보통 수백 KB다. */
    static final int MAX_IMAGE = 4_000_000;
    static final String RELEASE_REASON ="ChatGPT connection is disabled by this build's configuration.";
    private final Store store;
    private final Transport http;
    private final Browser browser;
    private final boolean enabled;
    private final Object stateLock = new Object();
    private final AtomicInteger generation = new AtomicInteger();
    private final ReentrantLock operation = new ReentrantLock();
    private volatile ServerSocket listener;
    ChatGPTClient(Store store, Transport http, Browser browser, boolean enabled) { this.store = store; this.http = http; this.browser = browser; this.enabled = enabled; }
    private void gate() { if (!enabled) throw new SecurityException(RELEASE_REASON); }
    private void check(int epoch) throws IOException { if (epoch != generation.get()) throw new ChatGPTFailure("ChatGPT operation canceled because the connection changed."); }
    JSONObject connection() throws Exception {
        JSONObject result = new JSONObject().put("supported", enabled).put("connected", false).put("planEnabled", false);
        if (!enabled) return result.put("reason", RELEASE_REASON);
        synchronized (stateLock) {
            JSONObject saved = store.read();
            boolean connected = saved.has("access_token") && saved.has("refresh_token");
            if (connected) {
                ensureRegistrationId(saved);
                result.put("registrationId", saved.getString("registration_id"));
            }
            result.put("connected", connected).put("planEnabled", connected && ChatGPTSecurity.planEnabled(saved.optString("scope")));
            if (saved.has("email")) result.put("account", saved.getString("email") + " [" + saved.optString("client_id") + "]");
            else if (saved.has("subject")) result.put("account", saved.getString("subject") + " [" + saved.optString("client_id") + "]");
            if (saved.optBoolean("reconnect_required")) result.put("reason", "ChatGPT session expired. Reconnect your account.");
            if (connected && !result.getBoolean("planEnabled")) result.put("reason", "ChatGPT identity linked, but plan usage was not granted. Reconnect and grant plan use.");
        }
        return result;
    }
    JSONObject connect() throws Exception {
        gate();
        if (!operation.tryLock()) throw new ChatGPTFailure("Another ChatGPT operation is already in progress.");
        int epoch = generation.incrementAndGet();
        try {
            JSONObject saved;
            synchronized (stateLock) {
                saved = store.read();
                if (!saved.has("host_id")) { saved.put("host_id", "urn:uuid:" + UUID.randomUUID()); store.write(saved); }
            }
            String state = ChatGPTSecurity.randomToken(), nonce = ChatGPTSecurity.randomToken(), verifier = ChatGPTSecurity.randomToken();
            String returning = saved.optString("client_id", null);
            try (ServerSocket server = new ServerSocket()) {
                listener = server;
                server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), 4);
                server.setSoTimeout(1000);
                String redirect = "http://127.0.0.1:" + server.getLocalPort() + "/auth/callback";
                Map<String,String> auth = new LinkedHashMap<>();
                auth.put("client_id", returning == null ? "dynamic_agent_client" : returning);
                if (returning == null) auth.put("agent_name_hint", "GritSet");
                auth.put("ext_agent_host_id", saved.getString("host_id"));
                if (saved.has("id_token")) auth.put("id_token_hint", saved.getString("id_token"));
                auth.put("response_type", "code"); auth.put("redirect_uri", redirect); auth.put("scope", ChatGPTSecurity.SCOPES);
                auth.put("resource", ChatGPTSecurity.RESOURCE); auth.put("state", state); auth.put("nonce", nonce);
                auth.put("code_challenge_method", "S256"); auth.put("code_challenge", ChatGPTSecurity.challenge(verifier));
                check(epoch); browser.open(ChatGPTSecurity.AUTHORIZE + "?" + form(auth));
                Map<String,String> callback = awaitCallback(server, state, returning, epoch);
                browser.awaitForeground(120_000);
                synchronized (stateLock) { check(epoch); saved.put("client_id", callback.get("client_id")); store.write(saved); }
                Map<String,String> grant = new LinkedHashMap<>();
                grant.put("grant_type", "authorization_code"); grant.put("client_id", callback.get("client_id"));
                grant.put("code", callback.get("code")); grant.put("code_verifier", verifier); grant.put("redirect_uri", redirect); grant.put("resource", ChatGPTSecurity.RESOURCE);
                check(epoch);
                JSONObject tokens = new JSONObject(http.send(ChatGPTSecurity.TOKEN, "POST", null, form(grant), false));
                JSONObject claims = validate(tokens.getString("id_token"), callback.get("client_id"), nonce);
                if (saved.has("subject") && !saved.getString("subject").equals(claims.getString("sub"))) throw new SecurityException("Reauthorization returned a different account. The saved registration was not replaced.");
                JSONObject next = new JSONObject(saved.toString()).put("client_id", callback.get("client_id")).put("subject", claims.getString("sub"));
                if (claims.has("email")) next.put("email", claims.getString("email"));
                applyTokens(next, tokens, false); next.remove("reconnect_required");
                // A completed authorization is a new registration session, even for the same account.
                next.put("registration_id", UUID.randomUUID().toString());
                synchronized (stateLock) { check(epoch); store.write(next); }
                return connection();
            } finally { listener = null; }
        } finally { operation.unlock(); }
    }
    private Map<String,String> awaitCallback(ServerSocket server, String state, String returning, int epoch) throws Exception {
        long deadline = System.nanoTime() + 180_000_000_000L;
        while (System.nanoTime() < deadline) {
            check(epoch);
            try (Socket socket = server.accept()) {
                socket.setSoTimeout(3000);
                BufferedReader input = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.US_ASCII));
                String line = readHeaderLine(input);
                String[] request = line.split(" ");
                if (request.length != 3 || !"GET".equals(request[0])) { reply(socket, 400); continue; }
                String host = null; int bytes = line.length();
                while (!(line = readHeaderLine(input)).isEmpty()) {
                    bytes += line.length(); if (bytes > 16384) throw new ChatGPTFailure("Invalid callback headers");
                    if (line.toLowerCase(Locale.ROOT).startsWith("host:")) { if (host != null) throw new ChatGPTFailure("Duplicate Host"); host = line.substring(5).trim(); }
                }
                if (!("127.0.0.1:" + server.getLocalPort()).equals(host)) { reply(socket, 400); continue; }
                if (!request[1].startsWith("/auth/callback?")) { reply(socket, 404); continue; }
                try {
                    Map<String,String> result = ChatGPTSecurity.callback(request[1], state, returning);
                    reply(socket, 200, browser.returnLink()); return result;
                } catch (Exception invalid) {
                    reply(socket, 400);
                    // A valid-state denial must finish the pending attempt, not hang for three minutes.
                    if (invalid.getMessage() != null && invalid.getMessage().startsWith("ChatGPT authorization was declined")) throw invalid;
                }
            } catch (SocketTimeoutException ignored) { /* deadline and generation checked each iteration */ }
        }
        throw new ChatGPTFailure("ChatGPT sign-in timed out. Start a new connection.");
    }
    private static String readHeaderLine(Reader reader) throws Exception {
        StringBuilder line = new StringBuilder(); int c;
        while ((c = reader.read()) != -1) { if (c == '\n') return line.toString().replaceFirst("\\r$", ""); if (line.length() >= 8192) throw new ChatGPTFailure("Callback header too large"); line.append((char)c); }
        throw new ChatGPTFailure("Callback disconnected");
    }
    private static void reply(Socket socket, int status) throws Exception { reply(socket, status, null); }
    private static void reply(Socket socket, int status, String returnLink) throws Exception {
        boolean link = status == 200 && returnLink != null;
        String text = status == 200 ? "Return to GritSet to finish connecting. You can close this browser tab." : "Invalid sign-in callback. Return to GritSet.";
        byte[] body = (link ? "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><p style='font:18px sans-serif;margin:32px 20px'>Signed in. <a href='" + returnLink + "' style='display:block;margin-top:20px;padding:16px;border-radius:12px;background:#2563eb;color:#fff;text-align:center;text-decoration:none;font-weight:700'>Return to GritSet</a></p>" : text).getBytes(StandardCharsets.UTF_8);
        OutputStream out = socket.getOutputStream();
        out.write(("HTTP/1.1 " + status + " " + (status == 200 ? "OK" : "Error") + "\r\nContent-Type: " + (link ? "text/html" : "text/plain") + "; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\nContent-Length: " + body.length + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(body); out.flush();
    }
    private JSONObject validate(String token, String client, String nonce) throws Exception {
        JSONObject discovery = new JSONObject(http.send(ChatGPTSecurity.DISCOVERY, "GET", null, null, false));
        if (!ChatGPTSecurity.ISSUER.equals(discovery.getString("issuer")) || !ChatGPTSecurity.JWKS.equals(discovery.getString("jwks_uri"))) throw new SecurityException("Unapproved OpenAI discovery configuration");
        JSONObject jwks = new JSONObject(http.send(ChatGPTSecurity.JWKS, "GET", null, null, false));
        return ChatGPTProtocol.verifyIdToken(token, jwks, client, nonce, System.currentTimeMillis()/1000);
    }
    private static void applyTokens(JSONObject target, JSONObject tokens, boolean refresh) throws Exception {
        if (!"Bearer".equalsIgnoreCase(tokens.getString("token_type")) || tokens.getString("access_token").isEmpty() || tokens.getLong("expires_in") <= 0 || tokens.getLong("expires_in") > 31536000) throw new SecurityException("Invalid token response");
        target.put("access_token", tokens.getString("access_token")).put("expires_at", System.currentTimeMillis()/1000 + tokens.getLong("expires_in"));
        if (tokens.has("refresh_token")) target.put("refresh_token", tokens.getString("refresh_token"));
        if (!target.has("refresh_token") || target.getString("refresh_token").isEmpty()) throw new SecurityException("A renewable local session was not granted");
        if (tokens.has("id_token")) target.put("id_token", tokens.getString("id_token"));
        if (tokens.has("scope")) target.put("scope", tokens.getString("scope"));
        else if (!refresh) target.put("scope", ""); // Never infer grants from requested/callback scopes.
    }
    // Call under stateLock, before any refresh snapshot can overwrite a legacy migration.
    private void ensureRegistrationId(JSONObject saved) throws Exception {
        if (saved.has("access_token") && saved.has("refresh_token") && saved.optString("registration_id").isEmpty()) {
            saved.put("registration_id", UUID.randomUUID().toString());
            store.write(saved);
        }
    }
    private JSONObject credentials(int epoch) throws Exception {
        JSONObject saved;
        synchronized (stateLock) { check(epoch); saved = store.read(); ensureRegistrationId(saved); }
        if (!saved.has("access_token") || !saved.has("refresh_token")) throw new ChatGPTFailure("Connect ChatGPT before requesting a coach response.");
        if (!ChatGPTSecurity.planEnabled(saved.optString("scope"))) throw new ChatGPTFailure("ChatGPT plan use was not granted. Reconnect and enable plan permission.");
        if (saved.getLong("expires_at") <= System.currentTimeMillis()/1000 + 60) {
            Map<String,String> grant = new LinkedHashMap<>();
            grant.put("grant_type", "refresh_token"); grant.put("client_id", saved.getString("client_id")); grant.put("refresh_token", saved.getString("refresh_token")); grant.put("resource", ChatGPTSecurity.RESOURCE);
            JSONObject tokens = new JSONObject(http.send(ChatGPTSecurity.TOKEN, "POST", null, form(grant), false));
            if (tokens.has("id_token")) {
                JSONObject claims = validate(tokens.getString("id_token"), saved.getString("client_id"), null);
                if (!saved.getString("subject").equals(claims.getString("sub"))) throw new SecurityException("Refreshed account identity changed");
            }
            applyTokens(saved, tokens, true);
            synchronized (stateLock) { check(epoch); store.write(saved); }
            if (!ChatGPTSecurity.planEnabled(saved.optString("scope"))) throw new ChatGPTFailure("ChatGPT plan permission is no longer granted. Reconnect.");
        }
        check(epoch); return saved;
    }
    JSONArray listModels() throws Exception {
        gate(); if (!operation.tryLock()) throw new ChatGPTFailure("Another ChatGPT operation is already in progress.");
        int epoch = generation.get();
        try { JSONObject tokens = credentials(epoch); JSONArray result = catalog(tokens); check(epoch); return result; } catch (ChatGPTFailure failure) { expireIfNeeded(epoch, failure); throw failure; } finally { operation.unlock(); }
    }
    private JSONArray catalog(JSONObject tokens) throws Exception { return ChatGPTProtocol.models(new JSONObject(http.send(ChatGPTSecurity.MODELS, "GET", tokens.getString("access_token"), null, false))); }
    String request(String input, String model) throws Exception { return request(input, model, null); }
    String request(String input, String model, ChatGPTProtocol.Progress progress) throws Exception { return request(input, model, null, progress); }
    /** image: 사진 한 장(JPEG base64, 머리말 없음). 있으면 글과 함께 보낸다 — 식단 사진 추정 전용. */
    String request(String input, String model, String image, ChatGPTProtocol.Progress progress) throws Exception {
        gate();
        if (image != null && (image.isEmpty() || image.length() > MAX_IMAGE || !image.matches("[A-Za-z0-9+/]+={0,2}"))) throw new ChatGPTFailure("The photo is missing or too large. Nothing was sent.");
        if (input == null || input.trim().isEmpty() || input.length() > 250000 || model == null || model.isEmpty()) throw new ChatGPTFailure("Provide a model and a nonempty coach request under 250,000 characters. Nothing was truncated or sent.");
        if (!operation.tryLock()) throw new ChatGPTFailure("Another ChatGPT operation is already in progress.");
        int epoch = generation.get();
        try {
            JSONObject tokens = credentials(epoch);
            JSONArray models = catalog(tokens); boolean allowed = false;
            for (int i = 0; i < models.length(); i++) allowed |= model.equals(models.getJSONObject(i).getString("slug"));
            if (!allowed) throw new ChatGPTFailure("The selected model is not available to this ChatGPT account. Refresh model choices.");
            Object content = image == null ? input : new JSONArray()
                .put(new JSONObject().put("type", "input_text").put("text", input))
                .put(new JSONObject().put("type", "input_image").put("image_url", "data:image/jpeg;base64," + image));
            JSONObject body = new JSONObject().put("model", model).put("input", new JSONArray().put(new JSONObject().put("role", "user").put("content", content))).put("store", false).put("stream", true);
            check(epoch);
            String result = http.send(ChatGPTSecurity.RESPONSES, "POST", tokens.getString("access_token"), body.toString(), true, progress);
            check(epoch); return result;
        } catch (ChatGPTFailure failure) { expireIfNeeded(epoch, failure); throw failure; } finally { operation.unlock(); }
    }
    private void expireIfNeeded(int epoch, ChatGPTFailure failure) throws Exception {
        if (!failure.reconnect) return;
        synchronized (stateLock) {
            check(epoch); JSONObject clean = store.read();
            for (String key : Arrays.asList("access_token", "refresh_token", "id_token", "expires_at", "scope")) clean.remove(key);
            clean.put("reconnect_required", true); store.write(clean);
        }
    }
    void disconnect() throws Exception {
        generation.incrementAndGet();
        ServerSocket server = listener; if (server != null) try { server.close(); } catch (IOException ignored) {}
        http.cancel();
        JSONObject previous;
        synchronized (stateLock) {
            previous = store.read(); JSONObject clean = new JSONObject(previous.toString());
            for (String key : Arrays.asList("access_token", "refresh_token", "id_token", "expires_at", "scope")) clean.remove(key);
            store.write(clean);
        }
        // Clear locally first; revocation is best effort and cannot restore local credentials.
        if (enabled && previous.has("refresh_token")) {
            Map<String,String> grant = new LinkedHashMap<>(); grant.put("client_id", previous.getString("client_id")); grant.put("token", previous.getString("refresh_token")); grant.put("token_type_hint", "refresh_token");
            boolean revoked = false;
            for (int attempt = 0; attempt < 2 && !revoked; attempt++) {
                try {
                    JSONObject discovery = new JSONObject(http.send(ChatGPTSecurity.DISCOVERY, "GET", null, null, false));
                    if (!ChatGPTSecurity.ISSUER.equals(discovery.getString("issuer")) || !ChatGPTSecurity.REVOKE.equals(discovery.getString("revocation_endpoint"))) throw new SecurityException("Unapproved revocation endpoint");
                    http.send(discovery.getString("revocation_endpoint"), "POST", null, form(grant), false);
                    revoked = true;
                } catch (Exception ignored) { if (attempt == 0) try { Thread.sleep(250); } catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); break; } }
            }
            if (!revoked) throw new ChatGPTFailure("ChatGPT is locally disconnected, but remote session revocation is unconfirmed. Revoke GritSet access in your ChatGPT account settings.");
        }
    }
    void cancel() { generation.incrementAndGet(); ServerSocket server = listener; if (server != null) try { server.close(); } catch (IOException ignored) {} http.cancel(); }
    static String form(Map<String,String> params) throws Exception {
        StringBuilder result = new StringBuilder();
        for (Map.Entry<String,String> item : params.entrySet()) { if (result.length() > 0) result.append('&'); result.append(ChatGPTSecurity.encode(item.getKey())).append('=').append(ChatGPTSecurity.encode(item.getValue())); }
        return result.toString();
    }
}
