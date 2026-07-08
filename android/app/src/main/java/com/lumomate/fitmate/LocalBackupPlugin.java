package com.lumomate.fitmate;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

// 운동 기록 백업 JSON을 공용 Documents/FitMate/ 폴더에 쓴다 (MediaStore, API 29+).
@CapacitorPlugin(name = "LocalBackup")
public class LocalBackupPlugin extends Plugin {
    static final String REL_PATH = "Documents/FitMate/";

    @PluginMethod
    public void write(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("unsupported"); return; }
        String fileName = call.getString("fileName");
        String data = call.getString("data");
        if (fileName == null || data == null) { call.reject("fileName and data required"); return; }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            Uri target = findByName(resolver, fileName); // 같은 날 재운동 = 같은 파일명 덮어쓰기
            if (target == null) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                values.put(MediaStore.MediaColumns.RELATIVE_PATH, REL_PATH);
                target = resolver.insert(collection, values);
            }
            if (target == null) { call.reject("insert failed"); return; }
            try (OutputStream os = resolver.openOutputStream(target, "wt")) {
                if (os == null) { call.reject("open stream failed"); return; }
                os.write(data.getBytes(StandardCharsets.UTF_8));
            }
            JSObject ret = new JSObject();
            ret.put("uri", target.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("write failed: " + e.getMessage());
        }
    }

    // 우리 앱이 만든 파일 중 이름이 일치하는 것의 Uri (없으면 null)
    static Uri findByName(ContentResolver resolver, String fileName) {
        Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor c = resolver.query(collection, new String[]{ MediaStore.MediaColumns._ID },
                sel, new String[]{ REL_PATH, fileName }, null)) {
            if (c != null && c.moveToFirst()) {
                long id = c.getLong(0);
                return Uri.withAppendedPath(collection, String.valueOf(id));
            }
        }
        return null;
    }

    @PluginMethod
    public void list(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("unsupported"); return; }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            String sel = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
            com.getcapacitor.JSArray files = new com.getcapacitor.JSArray();
            try (Cursor c = resolver.query(collection, new String[]{ MediaStore.MediaColumns.DISPLAY_NAME },
                    sel, new String[]{ REL_PATH, "FitMate-백업-%" }, null)) {
                while (c != null && c.moveToNext()) files.put(c.getString(0));
            }
            JSObject ret = new JSObject();
            ret.put("files", files);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("list failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("unsupported"); return; }
        String fileName = call.getString("fileName");
        if (fileName == null) { call.reject("fileName required"); return; }
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri target = findByName(resolver, fileName);
            if (target != null) resolver.delete(target, null, null);
            call.resolve();
        } catch (Exception e) {
            call.reject("remove failed: " + e.getMessage());
        }
    }
}
