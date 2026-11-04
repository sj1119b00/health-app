package com.lumomate.gritset;

import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** Actual HTTP fixture; injected URL opener never contacts OpenAI. */
public final class ChatGPTTransportTest {
    public static void main(String[] args) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        final int[] status = {200}; final String[] response = {"{\"models\":[]}"};
        final String[] auth = {null}, contentType = {null}, accept = {null}, body = {null};
        server.createContext("/", exchange -> {
            auth[0] = exchange.getRequestHeaders().getFirst("Authorization");
            contentType[0] = exchange.getRequestHeaders().getFirst("Content-Type");
            accept[0] = exchange.getRequestHeaders().getFirst("Accept");
            body[0] = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/event-stream");
            exchange.getResponseHeaders().set("Location", "https://evil.invalid/token");
            byte[] bytes = response[0].getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status[0], bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        }); server.start();
        try {
            ChatGPTTransport transport = new ChatGPTTransport(url -> (HttpURLConnection)new URL("http://127.0.0.1:" + server.getAddress().getPort() + "/").openConnection());
            ChatGPTSecurityTest.check(transport.send(ChatGPTSecurity.MODELS, "GET", "fixture", null, false).contains("models"), "HTTP response");
            ChatGPTSecurityTest.check("Bearer fixture".equals(auth[0]), "native bearer header");
            transport.send(ChatGPTSecurity.TOKEN, "POST", null, "code=fixture", false);
            ChatGPTSecurityTest.check(contentType[0].startsWith("application/x-www-form-urlencoded") && "code=fixture".equals(body[0]) && auth[0] == null, "form token exchange");
            response[0] = "data: {\"type\":\"response.completed\",\"response\":{\"status\":\"completed\",\"output\":[{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"complete\"}]}]}}\n\n";
            ChatGPTSecurityTest.check("complete".equals(transport.send(ChatGPTSecurity.RESPONSES, "POST", "fixture", "{}", true)), "real SSE HTTP completed");
            ChatGPTSecurityTest.check(contentType[0].startsWith("application/json") && "text/event-stream".equals(accept[0]), "stream request headers");
            status[0] = 400; response[0] = "{\"error\":\"invalid_grant\",\"error_description\":\"SECRET\"}";
            try { transport.send(ChatGPTSecurity.TOKEN, "POST", null, "", false); throw new AssertionError("Expected invalid grant"); }
            catch (ChatGPTFailure failure) { ChatGPTSecurityTest.check(failure.reconnect && !failure.getMessage().contains("SECRET"), "sanitized invalid grant reconnect"); }
            status[0] = 401; response[0] = "SECRET";
            try { transport.send(ChatGPTSecurity.MODELS, "GET", "fixture", null, false); throw new AssertionError("Expected 401"); }
            catch (ChatGPTFailure failure) { ChatGPTSecurityTest.check(failure.reconnect, "401 reconnect"); }
            status[0] = 302;
            ChatGPTSecurityTest.rejects(() -> transport.send(ChatGPTSecurity.MODELS, "GET", "fixture", null, false));
            ChatGPTSecurityTest.rejects(() -> transport.send("https://evil.invalid/", "GET", "fixture", null, false));
            System.out.println("PASS: actual HTTP fixtures, bearer/form/JSON/SSE, invalid_grant/401, sanitized errors, redirect and endpoint rejection");
        } finally { server.stop(0); }
    }
}
