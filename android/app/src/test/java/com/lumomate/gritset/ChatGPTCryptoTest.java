package com.lumomate.gritset;

import javax.crypto.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class ChatGPTCryptoTest {
    public static void main(String[] args) throws Exception {
        KeyGenerator generator = KeyGenerator.getInstance("AES"); generator.init(256);
        javax.crypto.SecretKey key = generator.generateKey();
        byte[] plain = "{\"refresh_token\":\"synthetic-fixture-only\"}".getBytes(StandardCharsets.UTF_8);
        byte[] encrypted = ChatGPTCrypto.encrypt(key, plain);
        ChatGPTSecurityTest.check(!new String(encrypted, StandardCharsets.UTF_8).contains("synthetic-fixture-only"), "ciphertext not plaintext");
        ChatGPTSecurityTest.check(Arrays.equals(plain, ChatGPTCrypto.decrypt(key, encrypted)), "decrypt roundtrip");
        ChatGPTSecurityTest.check(!Arrays.equals(encrypted, ChatGPTCrypto.encrypt(key, plain)), "fresh IV every write");
        encrypted[encrypted.length-1] ^= 1;
        ChatGPTSecurityTest.rejects(() -> ChatGPTCrypto.decrypt(key, encrypted));
        ChatGPTSecurityTest.rejects(() -> ChatGPTCrypto.decrypt(generator.generateKey(), ChatGPTCrypto.encrypt(key, plain)));
        System.out.println("PASS: AES-GCM roundtrip, unique IV, no plaintext, tamper and wrong-key rejection");
    }
}
