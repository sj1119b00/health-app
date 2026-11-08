package com.lumomate.gritset;

import org.json.*;
import java.nio.charset.StandardCharsets;
import java.math.BigInteger;
import java.security.*;
import java.security.spec.RSAPublicKeySpec;
import java.util.*;

final class ChatGPTProtocol {
    static JSONArray models(JSONObject catalog) throws Exception {
        JSONArray result = new JSONArray();
        JSONArray models = catalog.getJSONArray("models");
        for (int i = 0; i < models.length(); i++) {
            JSONObject model = models.getJSONObject(i);
            if ("list".equals(model.optString("visibility"))) result.put(new JSONObject().put("slug", model.getString("slug")).put("displayName", model.getString("display_name")));
        }
        return result;
    }
    static String errorMessage(String code) {
        switch (code) {
            case "subscription_sharing_usage_limit_exceeded": return "ChatGPT subscription usage limit reached. Wait for the limit to reset.";
            case "subscription_sharing_usage_unavailable": return "ChatGPT subscription usage is unavailable. Check your plan and try later.";
            case "invalid_grant": case "invalid_token": return "ChatGPT session expired. Reconnect your account.";
            case "insufficient_scope": return "ChatGPT plan permission was not granted. Reconnect and enable plan use.";
            default: return "ChatGPT request failed. No partial response was saved. Try again or reconnect.";
        }
    }
    /** SSE 진행 사건(M5): created(요청을 받음)·writing(첫 글자)·line(줄 하나 완성). 결과는 여전히 response.completed에서만 낸다. */
    interface Progress { void event(String stage, String text); }
    static String readCompleted(java.io.Reader source) throws Exception { return readCompleted(source, null); }
    static String readCompleted(java.io.Reader source, Progress progress) throws Exception {
        java.io.BufferedReader reader = new java.io.BufferedReader(source);
        StringBuilder pendingLine = new StringBuilder();
        boolean writing = false;
        StringBuilder data = new StringBuilder();
        // store:false 응답은 response.completed의 output이 비어 있고, 완료된 메시지는 response.output_item.done으로만 온다.
        // 결과는 여전히 response.completed가 와야만 낸다(부분 응답은 버림).
        JSONArray doneItems = new JSONArray();
        int total = 0;
        String line;
        while ((line = reader.readLine()) != null) {
            total += line.length();
            if (total > 4 * 1024 * 1024) throw new ChatGPTFailure("ChatGPT response exceeded the safe local size limit.");
            if (!line.isEmpty()) {
                if (line.startsWith("data:")) { if (data.length() > 0) data.append('\n'); data.append(line.substring(5).replaceFirst("^ ", "")); }
                continue;
            }
            if (data.length() == 0) continue;
            String payload = data.toString(); data.setLength(0);
            if ("[DONE]".equals(payload)) throw new ChatGPTFailure("ChatGPT stream ended without response.completed.");
            JSONObject event = new JSONObject(payload);
            String type = event.getString("type");
            if ("response.failed".equals(type) || "response.incomplete".equals(type) || "error".equals(type)) {
                JSONObject response = event.optJSONObject("response");
                JSONObject error = response == null ? event.optJSONObject("error") : response.optJSONObject("error");
                throw new ChatGPTFailure(errorMessage(error == null ? event.optString("code") : error.optString("code")));
            }
            if ("response.created".equals(type)) { notify(progress, "created", null); continue; }
            if ("response.output_text.delta".equals(type)) {
                if (!writing) { writing = true; notify(progress, "writing", null); }
                pendingLine.append(event.optString("delta"));
                for (int nl = pendingLine.indexOf("\n"); nl >= 0; nl = pendingLine.indexOf("\n")) {
                    String done = pendingLine.substring(0, nl).trim(); pendingLine.delete(0, nl + 1);
                    if (!done.isEmpty()) notify(progress, "line", done);
                }
                continue;
            }
            if ("response.output_item.done".equals(type)) {
                JSONObject item = event.optJSONObject("item");
                if (item != null) doneItems.put(item);
                continue;
            }
            if ("response.completed".equals(type)) {
                JSONObject response = event.getJSONObject("response");
                if (!"completed".equals(response.getString("status"))) throw new ChatGPTFailure("ChatGPT did not complete the response.");
                StringBuilder text = new StringBuilder();
                JSONArray output = response.getJSONArray("output");
                if (output.length() == 0) output = doneItems;
                for (int i = 0; i < output.length(); i++) {
                    JSONObject item = output.getJSONObject(i);
                    if (!"message".equals(item.optString("type"))) continue;
                    if (!"completed".equals(item.optString("status", "completed"))) continue;
                    JSONArray content = item.optJSONArray("content");
                    if (content == null) continue;
                    for (int j = 0; j < content.length(); j++) {
                        JSONObject part = content.getJSONObject(j);
                        if ("output_text".equals(part.optString("type"))) text.append(part.getString("text"));
                    }
                }
                if (text.length() == 0) throw new ChatGPTFailure("ChatGPT completed without a text answer (output items=" + output.length() + ").");
                return text.toString();
            }
        }
        throw new ChatGPTFailure("ChatGPT stream interrupted before response.completed. No partial answer was saved.");
    }
    /** 진행 알림은 보조 정보 — 실패해도 응답 읽기를 멈추지 않는다 */
    private static void notify(Progress progress, String stage, String text) { if (progress != null) try { progress.event(stage, text); } catch (RuntimeException ignored) {} }
    static JSONObject verifyIdToken(String token, JSONObject jwks, String client, String nonce, long now) throws Exception {
        if (token.length() > 65536) throw new SecurityException("Invalid identity token");
        String[] parts = token.split("\\.", -1);
        if (parts.length != 3) throw new SecurityException("Invalid identity token");
        JSONObject header = new JSONObject(new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8));
        if (!"RS256".equals(header.getString("alg")) || header.has("crit")) throw new SecurityException("Unsupported identity signature");
        String kid = header.getString("kid");
        JSONObject key = null;
        JSONArray keys = jwks.getJSONArray("keys");
        for (int i = 0; i < keys.length(); i++) {
            JSONObject candidate = keys.getJSONObject(i);
            if (kid.equals(candidate.optString("kid")) && "RSA".equals(candidate.optString("kty")) && "RS256".equals(candidate.optString("alg", "RS256")) && "sig".equals(candidate.optString("use", "sig"))) {
                if (key != null) throw new SecurityException("Ambiguous identity key");
                key = candidate;
            }
        }
        if (key == null) throw new SecurityException("Unknown identity signing key");
        BigInteger modulus = new BigInteger(1, Base64.getUrlDecoder().decode(key.getString("n")));
        if (modulus.bitLength() < 2048) throw new SecurityException("Weak identity signing key");
        PublicKey publicKey = KeyFactory.getInstance("RSA").generatePublic(new RSAPublicKeySpec(modulus, new BigInteger(1, Base64.getUrlDecoder().decode(key.getString("e")))));
        Signature verifier = Signature.getInstance("SHA256withRSA"); verifier.initVerify(publicKey);
        verifier.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        if (!verifier.verify(Base64.getUrlDecoder().decode(parts[2]))) throw new SecurityException("Invalid identity signature");
        JSONObject claims = new JSONObject(new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8));
        boolean audience = client.equals(claims.opt("aud"));
        JSONArray audiences = claims.optJSONArray("aud");
        if (audiences != null) {
            for (int i = 0; i < audiences.length(); i++) audience |= client.equals(audiences.optString(i));
            if (audiences.length() > 1 && !client.equals(claims.optString("azp"))) audience = false;
        }
        if (!ChatGPTSecurity.ISSUER.equals(claims.getString("iss")) || !audience || claims.getLong("exp") <= now || claims.optLong("nbf", 0) > now || claims.getString("sub").isEmpty()) throw new SecurityException("Invalid identity claims");
        if (nonce != null && !MessageDigest.isEqual(nonce.getBytes(StandardCharsets.UTF_8), claims.optString("nonce").getBytes(StandardCharsets.UTF_8))) throw new SecurityException("Identity nonce mismatch");
        return claims;
    }
}
