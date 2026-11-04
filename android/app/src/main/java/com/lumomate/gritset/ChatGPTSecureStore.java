package com.lumomate.gritset;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.*;

/** Not SharedPreferences, WebView storage, external storage or a backup/export directory. */
final class ChatGPTSecureStore implements ChatGPTClient.Store {
    private static final String ALIAS = "gritset.chatgpt.local.v1";
    private final AtomicFile file;
    ChatGPTSecureStore(Context context) { file = new AtomicFile(new File(context.getNoBackupFilesDir(), "chatgpt-credentials.aesgcm")); }
    private SecretKey key() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore"); keys.load(null);
        if (keys.containsAlias(ALIAS)) return ((KeyStore.SecretKeyEntry)keys.getEntry(ALIAS, null)).getSecretKey();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).setRandomizedEncryptionRequired(true).build());
        return generator.generateKey();
    }
    public synchronized JSONObject read() throws Exception {
        if (!file.getBaseFile().exists() && !new File(file.getBaseFile() + ".bak").exists()) return new JSONObject();
        // Any unreadable/key-invalidated record fails closed; never treat corruption as a valid connection.
        try (FileInputStream input = file.openRead()) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream(); byte[] chunk = new byte[4096]; int n;
            while ((n = input.read(chunk)) != -1) { if (buffer.size() + n > 131072) throw new SecurityException("Credential record too large"); buffer.write(chunk, 0, n); }
            byte[] plain = ChatGPTCrypto.decrypt(key(), buffer.toByteArray());
            try { return new JSONObject(new String(plain, StandardCharsets.UTF_8)); } finally { java.util.Arrays.fill(plain, (byte)0); }
        }
    }
    public synchronized void write(JSONObject record) throws Exception {
        byte[] plain = record.toString().getBytes(StandardCharsets.UTF_8);
        byte[] encrypted;
        try { encrypted = ChatGPTCrypto.encrypt(key(), plain); } finally { java.util.Arrays.fill(plain, (byte)0); }
        FileOutputStream out = null;
        try {
            out = file.startWrite(); out.write(encrypted); out.getFD().sync(); file.finishWrite(out);
        } catch (Exception failure) { if (out != null) file.failWrite(out); throw failure; }
    }
}
