package com.lumomate.gritset;

import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.interfaces.RSAPublicKey;
import java.util.*;

public final class ChatGPTProtocolTest {
    static KeyPair pair;
    static JSONObject jwks;
    static long now = 1700000000L;
    public static void main(String[] args) throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA"); generator.initialize(2048); pair = generator.generateKeyPair();
        RSAPublicKey pub = (RSAPublicKey) pair.getPublic();
        jwks = new JSONObject().put("keys", new JSONArray().put(new JSONObject().put("kty", "RSA").put("alg", "RS256").put("use", "sig").put("kid", "test").put("n", ChatGPTSecurity.b64(unsigned(pub.getModulus().toByteArray()))).put("e", ChatGPTSecurity.b64(unsigned(pub.getPublicExponent().toByteArray())))));
        JSONObject claims = claims();
        ChatGPTSecurityTest.check(ChatGPTProtocol.verifyIdToken(jwt(claims), jwks, "oaiapp_123", "nonce", now).getString("sub").equals("subject"), "valid signature and claims");
        for (String field : Arrays.asList("iss", "aud", "nonce")) {
            JSONObject bad = claims(); bad.put(field, "wrong");
            ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.verifyIdToken(jwt(bad), jwks, "oaiapp_123", "nonce", now));
        }
        JSONObject expired = claims().put("exp", now - 1);
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.verifyIdToken(jwt(expired), jwks, "oaiapp_123", "nonce", now));
        String valid = jwt(claims()); String[] parts = valid.split("\\."); parts[1] = ChatGPTSecurity.b64(claims().put("sub", "attacker").toString().getBytes(StandardCharsets.UTF_8));
        String tampered = String.join(".", parts);
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.verifyIdToken(tampered, jwks, "oaiapp_123", "nonce", now));
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.verifyIdToken(valid, new JSONObject().put("keys", new JSONArray()), "oaiapp_123", "nonce", now));
        System.out.println("PASS: real RSA verification, issuer/audience/expiry/nonce/signature/unknown kid rejection");
        String delta = "data: {\"type\":\"response.output_text.delta\",\"delta\":\"Hello\"}\n\n";
        String completed = "data: {\"type\":\"response.completed\",\"response\":{\"status\":\"completed\",\"output\":[{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"Hello\"}]}]}}\n\n";
        ChatGPTSecurityTest.check(ChatGPTProtocol.readCompleted(new StringReader(delta + completed)).equals("Hello"), "completed output");
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.readCompleted(new StringReader(delta)));
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.readCompleted(new StringReader(delta + "data: [DONE]\n\n")));
        for (String type : Arrays.asList("response.failed", "response.incomplete", "error")) {
            ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.readCompleted(new StringReader(delta + "data: {\"type\":\"" + type + "\"}\n\n")));
        }
        String failure = "data: {\"type\":\"response.failed\",\"response\":{\"error\":{\"code\":\"subscription_sharing_usage_limit_exceeded\"}}}\n\n";
        try { ChatGPTProtocol.readCompleted(new StringReader(failure)); throw new AssertionError(); } catch (IOException error) { ChatGPTSecurityTest.check(error.getMessage().contains("limit"), "human limit error"); }
        String empty = "data: {\"type\":\"response.completed\",\"response\":{\"status\":\"completed\",\"output\":[]}}\n\n";
        try { ChatGPTProtocol.readCompleted(new StringReader(empty)); throw new AssertionError(); }
        catch (IOException error) { ChatGPTSecurityTest.check(error.getMessage().contains("output items=0"), "empty completed diagnostic contains counts, not response contents"); }
        // 실제 서버 형식(store:false): completed.output은 비고 글은 output_item.done에만 온다 (통합 QA 2026-11-04)
        String item = "data: {\"type\":\"response.output_item.done\",\"item\":{\"type\":\"message\",\"status\":\"completed\",\"content\":[{\"type\":\"output_text\",\"text\":\"{\\\"ok\\\":true}\"}]}}\n\n";
        ChatGPTSecurityTest.check(ChatGPTProtocol.readCompleted(new StringReader(delta + item + empty)).equals("{\"ok\":true}"), "store:false completed uses output_item.done");
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.readCompleted(new StringReader(delta + item))); // completed 없이는 여전히 거부
        // 진행 사건(M5): created → writing(첫 조각에 한 번) → 줄이 완성될 때마다 line. 줄 중간에서 잘린 조각은 이어 붙인다. 결과는 completed에서만.
        List<String> seen = new ArrayList<>();
        String created = "data: {\"type\": \"response.created\", \"response\": {\"status\": \"in_progress\"}}\n\n";
        String d1 = "data: {\"type\": \"response.output_text.delta\", \"delta\": \"{\\\"t\\\":\\\"meta\\\"}\\n{\\\"t\\\":\"}\n\n";
        String d2 = "data: {\"type\": \"response.output_text.delta\", \"delta\": \"\\\"text\\\"}\\n\\n{\\\"t\\\":\\\"chips\\\"}\"}\n\n";
        String doneAll = "data: {\"type\": \"response.completed\", \"response\": {\"status\": \"completed\", \"output\": [{\"type\": \"message\", \"content\": [{\"type\": \"output_text\", \"text\": \"{\\\"t\\\":\\\"meta\\\"}\\n{\\\"t\\\":\\\"text\\\"}\\n\\n{\\\"t\\\":\\\"chips\\\"}\"}]}]}}\n\n";
        String streamed = ChatGPTProtocol.readCompleted(new StringReader(created + d1 + d2 + doneAll), (stage, text) -> seen.add(text == null ? stage : stage + ":" + text));
        ChatGPTSecurityTest.check(seen.equals(Arrays.asList("created", "writing", "line:{\"t\":\"meta\"}", "line:{\"t\":\"text\"}")), "progress events " + seen);
        ChatGPTSecurityTest.check(streamed.equals("{\"t\":\"meta\"}\n{\"t\":\"text\"}\n\n{\"t\":\"chips\"}"), "result still from completed");
        ChatGPTSecurityTest.check(ChatGPTProtocol.readCompleted(new StringReader(created + d1 + d2 + doneAll), (stage, text) -> { throw new IllegalStateException("listener broke"); }).equals(streamed), "a broken listener never breaks the answer");
        ChatGPTSecurityTest.rejects(() -> ChatGPTProtocol.readCompleted(new StringReader(created + d1), (stage, text) -> {})); // completed 없이 끝나면 여전히 거부
        System.out.println("PASS: SSE progress created/writing/line, result only from completed, listener failures isolated");
        JSONArray models = ChatGPTProtocol.models(new JSONObject("{\"models\":[{\"slug\":\"a\",\"display_name\":\"A\",\"visibility\":\"list\"},{\"slug\":\"hidden\",\"display_name\":\"H\",\"visibility\":\"hidden\"}]}"));
        ChatGPTSecurityTest.check(models.length() == 1 && models.getJSONObject(0).getString("displayName").equals("A"), "visible catalog only");
        System.out.println("PASS: completed-only SSE, EOF/DONE/failure/incomplete/error rejection, usage errors, model filtering");
    }
    static byte[] unsigned(byte[] b) { return b[0] == 0 ? Arrays.copyOfRange(b, 1, b.length) : b; }
    static JSONObject claims() throws Exception { return new JSONObject().put("iss", "https://auth.openai.com").put("aud", "oaiapp_123").put("sub", "subject").put("exp", now + 3600).put("nonce", "nonce"); }
    static String jwt(JSONObject claims) throws Exception {
        String input = ChatGPTSecurity.b64("{\"alg\":\"RS256\",\"kid\":\"test\"}".getBytes(StandardCharsets.UTF_8)) + "." + ChatGPTSecurity.b64(claims.toString().getBytes(StandardCharsets.UTF_8));
        Signature signer = Signature.getInstance("SHA256withRSA"); signer.initSign(pair.getPrivate()); signer.update(input.getBytes(StandardCharsets.US_ASCII));
        return input + "." + ChatGPTSecurity.b64(signer.sign());
    }
}
