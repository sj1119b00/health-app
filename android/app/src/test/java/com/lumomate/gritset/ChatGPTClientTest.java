package com.lumomate.gritset;

import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;

/** In-memory identity fixtures, real loopback callback, NO OpenAI calls. */
public final class ChatGPTClientTest {
    public static void main(String[] args) throws Exception {
        ChatGPTProtocolTest.main(args);
        final JSONObject[] stored = { new JSONObject() };
        final List<String> calls = new ArrayList<>();
        final String[] clientId = { "oaiapp_fixture" };
        ChatGPTClient.Store store = new ChatGPTClient.Store() {
            public JSONObject read() throws Exception { return new JSONObject(stored[0].toString()); }
            public void write(JSONObject value) throws Exception { stored[0] = new JSONObject(value.toString()); }
        };
        ChatGPTClient.Transport transport = (url, method, bearer, body, stream) -> {
            calls.add(url);
            ChatGPTSecurity.requireEndpoint(url);
            if (url.equals(ChatGPTSecurity.DISCOVERY)) return new JSONObject().put("issuer", ChatGPTSecurity.ISSUER).put("jwks_uri", ChatGPTSecurity.JWKS).put("revocation_endpoint", ChatGPTSecurity.REVOKE).toString();
            if (url.equals(ChatGPTSecurity.JWKS)) return ChatGPTProtocolTest.jwks.toString();
            if (url.equals(ChatGPTSecurity.TOKEN)) {
                Map<String,String> form = query(body);
                ChatGPTSecurityTest.check(form.get("client_id").equals(clientId[0]), "issued client in exchange/refresh");
                JSONObject result = new JSONObject().put("access_token", "fixture-access").put("refresh_token", "fixture-rotated").put("token_type", "Bearer").put("scope", "openid resource.invoke chatgpt.tokens.use.direct").put("expires_in", 3600);
                if ("authorization_code".equals(form.get("grant_type"))) result.put("id_token", ChatGPTProtocolTest.jwt(new JSONObject().put("iss", ChatGPTSecurity.ISSUER).put("aud", clientId[0]).put("sub", "subject").put("exp", System.currentTimeMillis()/1000 + 3600).put("nonce", formNonce)));
                return result.toString();
            }
            if (url.equals(ChatGPTSecurity.MODELS)) return "{\"models\":[{\"slug\":\"fixture\",\"display_name\":\"Fixture\",\"visibility\":\"list\"}]}";
            if (url.equals(ChatGPTSecurity.RESPONSES)) {
                JSONObject request = new JSONObject(body);
                ChatGPTSecurityTest.check(!request.getBoolean("store") && request.getBoolean("stream") && stream, "non-stored streaming inference");
                ChatGPTSecurityTest.check(request.getJSONArray("input").getJSONObject(0).getString("role").equals("user"), "preview array user input");
                return "fixture completed";
            }
            if (url.equals(ChatGPTSecurity.REVOKE)) return "{}";
            throw new AssertionError(url);
        };
        ChatGPTClient.Browser browser = url -> {
            Map<String,String> q = query(new URI(url).getRawQuery()); formNonce = q.get("nonce");
            String callback = q.get("redirect_uri");
            ChatGPTSecurityTest.check(callback.startsWith("http://127.0.0.1:"), "literal loopback");
            new Thread(() -> {
                try {
                    URL target = new URL(callback + "?state=" + q.get("state") + "&code=fixture&client_id=" + clientId[0]);
                    try (InputStream ignored = target.openStream()) { ignored.read(); }
                } catch (Exception e) { throw new RuntimeException(e); }
            }).start();
        };
        ChatGPTClient client = new ChatGPTClient(store, transport, browser, true);
        ChatGPTSecurityTest.check(!client.connection().getBoolean("connected") && calls.isEmpty(), "unlinked status offline");
        ChatGPTSecurityTest.rejects(() -> client.request("hello", "fixture"));
        ChatGPTSecurityTest.check(calls.isEmpty(), "unlinked request no network");
        // Upgrade a pre-identity credential record without forcing a new login.
        stored[0].put("access_token", "legacy-fixture").put("refresh_token", "legacy-fixture");
        JSONObject legacy = new JSONObject(stored[0].toString());
        JSONObject migrated = client.connection();
        ChatGPTSecurityTest.check(migrated.has("registrationId"), "legacy connection receives registration identity");
        String legacyId = migrated.getString("registrationId");
        ChatGPTSecurityTest.check(legacyId.matches("[0-9a-f-]{36}"), "opaque UUID registration identity");
        legacy.put("registration_id", legacyId);
        ChatGPTSecurityTest.check(stored[0].similar(legacy), "migration preserves every existing credential field");
        ChatGPTSecurityTest.check(new ChatGPTClient(store, transport, browser, true).connection().getString("registrationId").equals(legacyId), "identity survives cold client relaunch");
        stored[0] = new JSONObject();
        ChatGPTSecurityTest.check(client.connect().getBoolean("planEnabled"), "loopback sign-in grant");
        ChatGPTSecurityTest.check(!client.connection().has("access_token"), "public identity not tokens");
        String host = stored[0].getString("host_id");
        ChatGPTSecurityTest.check(stored[0].getString("client_id").equals(clientId[0]) && host.startsWith("urn:uuid:"), "persistent issued client and host");
        stored[0].put("expires_at", 0);
        client.listModels();
        ChatGPTSecurityTest.check(stored[0].getString("refresh_token").equals("fixture-rotated"), "atomic rotated token persistence");
        // Connection reads may occur while a legacy record is being refreshed.
        stored[0].remove("registration_id"); stored[0].put("expires_at", 0);
        final String[] duringRefreshId = { null };
        ChatGPTClient concurrentRead = new ChatGPTClient(store, (url, method, bearer, body, stream) -> {
            if (url.equals(ChatGPTSecurity.TOKEN)) duringRefreshId[0] = client.connection().getString("registrationId");
            return transport.send(url, method, bearer, body, stream);
        }, browser, true);
        concurrentRead.listModels();
        ChatGPTSecurityTest.check(client.connection().getString("registrationId").equals(duringRefreshId[0]), "legacy migration during refresh does not lose identity");
        ChatGPTSecurityTest.check(client.request("hello", "fixture").equals("fixture completed"), "inference result");
        // 멈추기(JS cancelChatGPT → 플러그인 cancel): 진행 중 요청을 실제로 끊고 잠금을 푼다
        final java.util.concurrent.CountDownLatch inFlight = new java.util.concurrent.CountDownLatch(1);
        final java.util.concurrent.CountDownLatch canceled = new java.util.concurrent.CountDownLatch(1);
        ChatGPTClient.Transport blocking = new ChatGPTClient.Transport() {
            public String send(String url, String method, String bearer, String body, boolean stream) throws Exception {
                if (!url.equals(ChatGPTSecurity.RESPONSES) || canceled.getCount() == 0) return transport.send(url, method, bearer, body, stream);
                inFlight.countDown();
                if (!canceled.await(5, java.util.concurrent.TimeUnit.SECONDS)) throw new AssertionError("cancel never arrived");
                throw new ChatGPTFailure("ChatGPT request canceled.");
            }
            public void cancel() { canceled.countDown(); }
        };
        ChatGPTClient cancellable = new ChatGPTClient(store, blocking, browser, true);
        final Exception[] thrown = { null };
        Thread waiting = new Thread(() -> { try { cancellable.request("hello", "fixture"); } catch (Exception e) { thrown[0] = e; } });
        waiting.start();
        ChatGPTSecurityTest.check(inFlight.await(5, java.util.concurrent.TimeUnit.SECONDS), "request in flight");
        cancellable.cancel();
        waiting.join(5000);
        ChatGPTSecurityTest.check(thrown[0] instanceof ChatGPTFailure, "cancel aborts the in-flight request");
        ChatGPTSecurityTest.check(cancellable.request("hello", "fixture").equals("fixture completed"), "lock released after cancel");
        ChatGPTSecurityTest.rejects(() -> client.request("hello", "not-in-catalog"));
        JSONObject linkedFixture = new JSONObject(stored[0].toString());
        stored[0].put("expires_at", 0);
        ChatGPTClient invalidRefresh = new ChatGPTClient(store, (url, method, bearer, body, stream) -> { throw new ChatGPTFailure("ChatGPT session expired. Reconnect your account.", true); }, browser, true);
        ChatGPTSecurityTest.rejects(invalidRefresh::listModels);
        ChatGPTSecurityTest.check(!invalidRefresh.connection().getBoolean("connected"), "invalid refresh clears stale session");
        stored[0] = linkedFixture;
        client.disconnect();
        ChatGPTSecurityTest.check(!stored[0].has("refresh_token") && !stored[0].has("access_token") && !stored[0].has("id_token") && stored[0].getString("host_id").equals(host), "disconnect clears only credentials, retains host registration");
        ChatGPTSecurityTest.check(!client.connection().has("registrationId"), "disconnected identity is absent");
        String previousId = linkedFixture.getString("registration_id");
        JSONObject reconnected = client.connect();
        String reconnectedId = reconnected.getString("registrationId");
        ChatGPTSecurityTest.check(!previousId.equals(reconnectedId), "same-account reconnect rotates registration identity");
        ChatGPTSecurityTest.check(reconnected.getString("account").equals(linkedFixture.getString("subject") + " [" + linkedFixture.getString("client_id") + "]"), "same account retained on reconnect");
        stored[0].put("expires_at", 0);
        client.listModels();
        ChatGPTSecurityTest.check(client.connection().getString("registrationId").equals(reconnectedId), "refresh preserves registration identity");
        ChatGPTSecurityTest.check(new ChatGPTClient(store, transport, browser, true).connection().getString("registrationId").equals(reconnectedId), "reconnected identity survives relaunch");
        ChatGPTSecurityTest.check(!client.connect().getString("registrationId").equals(reconnectedId), "successful explicit reauthorization rotates registration identity");
        client.disconnect();
        calls.clear();
        ChatGPTClient failingLogout = new ChatGPTClient(store, (url, method, bearer, body, stream) -> { throw new IOException("offline fixture"); }, browser, true);
        stored[0].put("refresh_token", "fixture").put("access_token", "fixture");
        try { failingLogout.disconnect(); throw new AssertionError("Expected unconfirmed remote logout warning"); }
        catch (IOException warning) { ChatGPTSecurityTest.check(warning.getMessage().contains("locally disconnected"), "remote logout warning"); }
        ChatGPTSecurityTest.check(!stored[0].has("refresh_token"), "offline logout still clears local tokens");
        ChatGPTClient release = new ChatGPTClient(store, transport, browser, false);
        ChatGPTSecurityTest.check(!release.connection().getBoolean("supported") && release.connection().getString("reason").contains("configuration"), "explicit disabled configuration gate");
        ChatGPTSecurityTest.rejects(release::connect);
        ChatGPTSecurityTest.check(calls.isEmpty(), "release never opens network");
        System.out.println("PASS: unlinked no network, real loopback fixture OAuth, issued registration, refresh rotation, public whitelist, catalog restriction, disconnect, release gate");
    }
    static String formNonce;
    static Map<String,String> query(String input) throws Exception {
        Map<String,String> result = new HashMap<>();
        for (String pair : input.split("&")) { String[] kv = pair.split("=", 2); result.put(URLDecoder.decode(kv[0], "UTF-8"), URLDecoder.decode(kv[1], "UTF-8")); }
        return result;
    }
}
