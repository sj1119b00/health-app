package com.lumomate.gritset;

import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

final class ChatGPTCrypto {
    private static final byte[] AAD = "com.lumomate.gritset.chatgpt.credentials.v1".getBytes(StandardCharsets.US_ASCII);
    static byte[] encrypt(SecretKey key, byte[] plaintext) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key);
        cipher.updateAAD(AAD); byte[] encrypted = cipher.doFinal(plaintext); byte[] iv = cipher.getIV();
        if (iv.length != 12) throw new SecurityException("Invalid encryption IV");
        return ByteBuffer.allocate(1 + iv.length + encrypted.length).put((byte)1).put(iv).put(encrypted).array();
    }
    static byte[] decrypt(SecretKey key, byte[] encoded) throws Exception {
        if (encoded.length < 29 || encoded[0] != 1) throw new SecurityException("Invalid encrypted record");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Arrays.copyOfRange(encoded, 1, 13)));
        cipher.updateAAD(AAD); return cipher.doFinal(Arrays.copyOfRange(encoded, 13, encoded.length));
    }
}
