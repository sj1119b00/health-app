package com.lumomate.gritset;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** 휴식 카운트다운 플로팅 오버레이(+포그라운드 알림) 제어. JS에서 호출. */
@CapacitorPlugin(name = "RestOverlay")
public class RestOverlayPlugin extends Plugin {

    @PluginMethod
    public void hasOverlayPermission(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void startRestOverlay(PluginCall call) {
        Double remainingMs = call.getDouble("remainingMs"); // JS(앱 타이머와 같은 시계)가 계산한 남은시간
        String notifTitle = call.getString("notifTitle"); // JS 현재 언어 문구(생략 시 서비스가 한국어 기본값 사용)
        String channelName = call.getString("channelName");
        Intent i = new Intent(getContext(), RestOverlayService.class);
        i.setAction(RestOverlayService.ACTION_START);
        i.putExtra(RestOverlayService.EXTRA_REMAINING_MS, remainingMs == null ? 0L : remainingMs.longValue());
        i.putExtra(RestOverlayService.EXTRA_NOTIF_TITLE, notifTitle);
        i.putExtra(RestOverlayService.EXTRA_CHANNEL_NAME, channelName);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getContext().startForegroundService(i);
        else getContext().startService(i);
        call.resolve();
    }

    @PluginMethod
    public void stopRestOverlay(PluginCall call) {
        Intent i = new Intent(getContext(), RestOverlayService.class);
        i.setAction(RestOverlayService.ACTION_STOP);
        getContext().startService(i);
        call.resolve();
    }
}
