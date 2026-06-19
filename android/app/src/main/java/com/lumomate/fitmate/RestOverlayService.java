package com.lumomate.fitmate;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Chronometer;

import androidx.core.app.NotificationCompat;

/**
 * 휴식 타이머 카운트다운을 앱 밖에서도 보이게 하는 포그라운드 서비스.
 * - D1: ongoing 알림에 Chronometer 카운트다운(잠금화면/알림창).
 * - D2: 오버레이 권한이 있으면 다른 앱 위에 떠다니는 Chronometer(플로팅 팝업).
 * 카운트다운은 네이티브가 elapsedRealtime 기준으로 자체 틱 → 웹뷰 JS 정지와 무관.
 */
public class RestOverlayService extends Service {
    public static final String ACTION_START = "START";
    public static final String ACTION_STOP = "STOP";
    public static final String EXTRA_ENDS_AT = "endsAt";
    private static final String CHANNEL_ID = "rest_overlay";
    private static final int NOTIF_ID = 42;

    private WindowManager windowManager;
    private View overlayView;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopAll();
            return START_NOT_STICKY;
        }
        long endsAt = intent.getLongExtra(EXTRA_ENDS_AT, 0L);
        long remainingMs = Math.max(0L, endsAt - System.currentTimeMillis());
        long base = SystemClock.elapsedRealtime() + remainingMs; // Chronometer가 이 시각까지 카운트다운

        startForeground(NOTIF_ID, buildNotification(endsAt));
        showOverlay(base);
        return START_NOT_STICKY;
    }

    private Notification buildNotification(long endsAt) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
            nm.createNotificationChannel(new NotificationChannel(
                CHANNEL_ID, "휴식 타이머", NotificationManager.IMPORTANCE_LOW));
        }
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("휴식 중")
            .setUsesChronometer(true)
            .setWhen(endsAt)
            .setOngoing(true)
            .setOnlyAlertOnce(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            b.setChronometerCountDown(true); // 알림 카운트다운(D1)
        }
        return b.build();
    }

    private void showOverlay(long base) {
        if (!Settings.canDrawOverlays(this)) return; // 권한 없으면 알림(D1)만

        Chronometer chrono = new Chronometer(this);
        chrono.setBase(base);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) chrono.setCountDown(true);
        chrono.setTextColor(Color.WHITE);
        chrono.setTextSize(22);
        chrono.setPadding(44, 26, 44, 26);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xF22563EB); // 브랜드 파랑, 거의 불투명
        bg.setCornerRadius(48f);
        chrono.setBackground(bg);
        chrono.start();
        overlayView = chrono;

        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        int type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        final WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = 48;
        lp.y = 240;

        overlayView.setOnTouchListener(new View.OnTouchListener() {
            int startX, startY;
            float touchX, touchY;
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = lp.x; startY = lp.y;
                        touchX = e.getRawX(); touchY = e.getRawY();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        lp.x = startX + (int) (e.getRawX() - touchX);
                        lp.y = startY + (int) (e.getRawY() - touchY);
                        windowManager.updateViewLayout(overlayView, lp);
                        return true;
                }
                return false;
            }
        });

        windowManager.addView(overlayView, lp);
    }

    private void stopAll() {
        if (overlayView != null && windowManager != null) {
            try { windowManager.removeView(overlayView); } catch (Exception ignored) {}
        }
        overlayView = null;
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stopAll();
        super.onDestroy();
    }
}
