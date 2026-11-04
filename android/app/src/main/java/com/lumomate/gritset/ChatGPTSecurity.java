package com.lumomate.gritset;

import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;

final class ChatGPTSecurity {
    static final String ISSUER = "https://auth.openai.com";
    static final String AUTHORIZE = ISSUER + "/api/accounts/authorize";
    static final String TOKEN = ISSUER + "/api/accounts/oauth/token";
    static final String REVOKE = ISSUER + "/api/accounts/oauth/revoke";
    static final String DISCOVERY = ISSUER + "/.well-known/openid-configuration";
    static final String JWKS = ISSUER + "/.well-known/jwks.json";
    static final String RESOURCE = "https://api.openai.com/v1";
    static final String MODELS = RESOURCE + "/models";
    static final String RESPONSES = RESOURCE + "/responses";
    static final String SCOPES = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
    private static final Set<String> ENDPOINTS = new HashSet<>(Arrays.asList(AUTHORIZE, TOKEN, REVOKE, DISCOVERY, JWKS, MODELS, RESPONSES));
    static String randomToken() { byte[] bytes = new byte[32]; new SecureRandom().nextBytes(bytes); return b64(bytes); }
    static String b64(byte[] bytes) { return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    static String challenge(String verifier) throws Exception { return b64(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII))); }
    static String encode(String value) throws Exception { return URLEncoder.encode(value, "UTF-8"); }
    static boolean planEnabled(String scopes) { Set<String> granted = new HashSet<>(Arrays.asList(scopes.trim().split("\\s+"))); return granted.contains("chatgpt.tokens.use.direct") && granted.contains("resource.invoke"); }
    static void requireEndpoint(String url) { if (!ENDPOINTS.contains(url)) throw new SecurityException("Unapproved endpoint"); }
    static Map<String,String> callback(String target, String state, String returningClient) throws Exception {
        URI uri = new URI(target);
        if (uri.isAbsolute() || !"/auth/callback".equals(uri.getRawPath()) || uri.getRawFragment() != null || uri.getRawQuery() == null) throw new SecurityException("Invalid callback path");
        Map<String,String> params = new HashMap<>();
        for (String pair : uri.getRawQuery().split("&")) {
            String[] kv = pair.split("=", 2);
            String key = URLDecoder.decode(kv[0], "UTF-8");
            if (params.containsKey(key)) throw new SecurityException("Duplicate callback parameter");
            params.put(key, kv.length == 2 ? URLDecoder.decode(kv[1], "UTF-8") : "");
        }
        if (!MessageDigest.isEqual(state.getBytes(StandardCharsets.UTF_8), params.getOrDefault("state", "").getBytes(StandardCharsets.UTF_8))) throw new SecurityException("OAuth state mismatch");
        if (params.containsKey("error")) throw new SecurityException("ChatGPT authorization was declined. Start a new connection to grant plan use.");
        String client = params.get("client_id");
        if (returningClient != null) {
            if (client != null && !returningClient.equals(client)) throw new SecurityException("Client registration changed");
            client = returningClient;
        }
        if (client == null || client.isEmpty() || "dynamic_agent_client".equals(client) || params.getOrDefault("code", "").isEmpty()) throw new SecurityException("Incomplete registration");
        params.put("client_id", client);
        return params;
    }
}
