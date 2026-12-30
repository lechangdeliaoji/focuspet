package com.focuspet.tomato;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

/**
 * 通知的唯一实现：渠道、内容与编号策略都收在这里。
 * Activity（TimerBridge 即时提醒）与 AlarmReceiver（闹钟到点）都调用 {@link #show}。
 */
public final class NotificationHelper {

    public static final String CH_ID = "focus_timer";

    /** 通知栏最多同时保留的条数，再来的提醒会顶掉最旧的一条 */
    private static final int MAX_LIVE = 3;
    /** 编号区间 ID_BASE .. ID_BASE+MAX_LIVE-1，起点沿用旧版本的固定值 1001 */
    private static final int ID_BASE = 1001;

    private static final Object LOCK = new Object();
    /** 轮转游标：1001 → 1002 → 1003 → 1001… */
    private static int cursor = 0;

    private NotificationHelper() {
    }

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CH_ID, "专注提醒", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("番茄钟到点提醒");
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[]{0, 260, 140, 260});
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
        nm.createNotificationChannel(ch);
    }

    public static void show(Context ctx, String title, String body) {
        ensureChannel(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        int id = nextId();

        Intent open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent cpi = PendingIntent.getActivity(ctx, 7, open, flags);

        String t = (title == null || title.length() == 0) ? "番茄宠物" : title;
        String m = body == null ? "" : body;

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = new Notification.Builder(ctx, CH_ID);
        } else {
            b = new Notification.Builder(ctx);
            b.setPriority(Notification.PRIORITY_HIGH);
            b.setDefaults(Notification.DEFAULT_SOUND | Notification.DEFAULT_VIBRATE);
        }
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(t)
                .setContentText(m)
                .setStyle(new Notification.BigTextStyle().bigText(m))
                .setAutoCancel(true)
                .setContentIntent(cpi)
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true);

        try {
            // 复用该编号前先撤掉它的残留，编号循环不会把旧内容顶成新内容
            nm.cancel(id);
            nm.notify(id, b.build());
        } catch (SecurityException ignored) {
            // 通知权限被拒，静默处理
        }
    }

    /**
     * 清空本应用的通知并复位编号游标。
     * 因为发送时不缓存「哪些编号还在通知栏」，用户手动「全部清除」不会留下脏状态；
     * 这里只在 App 启动（一次新会话）时调用，避免上一次会话的提醒跨会话堆积。
     */
    public static void clearAll(Context ctx) {
        synchronized (LOCK) {
            cursor = 0;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        for (int i = 0; i < MAX_LIVE; i++) {
            nm.cancel(ID_BASE + i);
        }
    }

    private static int nextId() {
        synchronized (LOCK) {
            int id = ID_BASE + cursor;
            cursor = (cursor + 1) % MAX_LIVE;
            return id;
        }
    }
}
