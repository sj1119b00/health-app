package com.lumomate.gritset;

import java.util.*;

/** Dependency-free security tracer bullets, also run by JUnit adapter. */
public final class ChatGPTSecurityTest {
    public static void main(String[] args) throws Exception {
        String verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        check(ChatGPTSecurity.challenge(verifier).equals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"), "RFC7636 challenge");
        check(ChatGPTSecurity.randomToken().length() >= 43, "entropy");
        check(ChatGPTSecurity.planEnabled("openid resource.invoke chatgpt.tokens.use.direct"), "grant enables plan");
        check(!ChatGPTSecurity.planEnabled("openid email"), "identity is not plan");
        check(!ChatGPTSecurity.planEnabled("chatgpt.tokens.use.direct.evil resource.invoke"), "exact scopes");
        Map<String,String> callback = ChatGPTSecurity.callback("/auth/callback?state=correct&code=abc&client_id=oaiapp_123", "correct", null);
        check(callback.get("client_id").equals("oaiapp_123"), "issued ID");
        rejects(() -> ChatGPTSecurity.callback("/auth/callback?state=bad&code=abc&client_id=oaiapp_123", "correct", null));
        rejects(() -> ChatGPTSecurity.callback("/auth/callback?state=correct&state=correct&code=abc", "correct", "oaiapp_123"));
        rejects(() -> ChatGPTSecurity.callback("/auth/callback?state=correct&code=abc", "correct", null));
        rejects(() -> ChatGPTSecurity.callback("/auth/callback?state=correct&code=abc&client_id=evil", "correct", "oaiapp_123"));
        rejects(() -> ChatGPTSecurity.callback("/callback?state=correct&code=abc", "correct", "oaiapp_123"));
        check(ChatGPTSecurity.callback("/auth/callback?state=correct&code=abc", "correct", "oaiapp_123").get("client_id").equals("oaiapp_123"), "returning ID");
        ChatGPTSecurity.requireEndpoint("https://api.openai.com/v1/responses");
        rejects(() -> ChatGPTSecurity.requireEndpoint("https://api.openai.com.evil/v1/responses"));
        rejects(() -> ChatGPTSecurity.requireEndpoint("http://api.openai.com/v1/responses"));
        rejects(() -> ChatGPTSecurity.requireEndpoint("https://api.openai.com/v1/responses?x=y"));
        rejects(() -> ChatGPTSecurity.requireEndpoint("https://chatgpt.com/backend-api"));
        System.out.println("PASS: PKCE, entropy, exact scopes, callback state/path/duplicates/client binding, endpoint allowlist");
    }
    interface Throwing { void run() throws Exception; }
    static void rejects(Throwing action) throws Exception { try { action.run(); } catch (Exception expected) { return; } throw new AssertionError("Expected rejection"); }
    static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
}
