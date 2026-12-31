package com.focuspet.tomato;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

/**
 * 通知的唯一实现：渠道、内容与编号策略都收在这里。
 * Activity（TimerBridge 即时提醒）与 AlarmReceiver（闹钟到点）都调用 {@link #show}；
 * 计时期间的常驻通知（前台服务）走 {@link #buildOngoing}，渠道与编号都单独一套，互不干扰。
 */
public final class NotificationHelper {

    public static final String CH_ID = "focus_timer";
    /** 计时进行中的常驻通知渠道：静音、低打扰 */
    public static final String CH_ONGOING = "focus_ongoing";
    /** 前台服务通知的固定编号，不在 1001–1003 的轮转区间里 */
    public static final int ONGOING_ID = 1000;
    /** 预约专注通知的固定编号：预约只有一条，编号也固定，新的一条顶掉旧的 */
    public static final int SCHEDULE_ID = 1004;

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

    /** 常驻通知渠道：低优先级、无声无震动，避免计时期间反复打扰 */
    public static void ensureOngoingChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CH_ONGOING, "计时进行中",
                NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("计时期间常驻的倒计时通知，只用于保持计时不被系统中断");
        ch.setShowBadge(false);
        ch.enableVibration(false);
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }

    /** 打开 App 的 PendingIntent（到点提醒与常驻通知共用） */
    private static PendingIntent openApp(Context ctx) {
        Intent open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, 7, open, flags);
    }

    /**
     * 预约专注通知上的「开始」：把 App 带到前台，并告诉它「这一轮该开始了」。
     * 只开 Activity —— 计时必须在前台由网页开始，后台启前台服务在 Android 12+ 也会被拦。
     */
    private static PendingIntent startSchedule(Context ctx) {
        Intent open = new Intent(ctx, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra(MainActivity.EXTRA_START, true);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, 8, open, flags);
    }

    /**
     * 预约到点：一条普通提醒，带「开始」动作。
     * 标题 / 正文 / 按钮文案都由网页在排闹钟时给过来（中文用中文、英文用英文），
     * 原生不再单独维护一份语言表。
     */
    public static void showSchedule(Context ctx, String title, String body, String action) {
        ensureChannel(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        String t = (title == null || title.length() == 0) ? "番茄宠物" : title;
        String m = body == null ? "" : body;
        String act = (action == null || action.length() == 0) ? "开始" : action;

        PendingIntent pi = startSchedule(ctx);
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
                .setContentIntent(pi)
                .addAction(new Notification.Action.Builder(
                        Icon.createWithResource(ctx, R.drawable.ic_stat), act, pi).build())
                .setWhen(System.currentTimeMillis())
                .setShowWhen(true);

        try {
            // 预约只存一条：固定编号，再设一次就是替换，不会在通知栏里堆叠
            nm.cancel(SCHEDULE_ID);
            nm.notify(SCHEDULE_ID, b.build());
        } catch (SecurityException ignored) {
            // 通知权限被拒，静默处理
        }
    }

    /**
     * 前台服务的常驻通知：用系统计时器显示剩余时间，锁屏上也能看到还剩多久。
     * 通知栏上带两个动作：暂停 / 继续、结束本轮（由 {@link TimerActionReceiver} 处理，不启服务）。
     */
    public static Notification buildOngoing(Context ctx, TimerStore.Pending p) {
        ensureOngoingChannel(ctx);

        boolean paused = p != null && p.paused;
        String mode = p == null ? "focus" : p.mode;
        String body = p == null ? "" : p.body;

        String label = paused ? "已暂停" : ("focus".equals(mode) ? "专注中" : "休息中");
        String text;
        if (paused) {
            text = "剩余 " + clock(p.remainMs) + " · 点「继续」接着走";
        } else {
            text = (body == null || body.length() == 0) ? "到点会提醒你" : body;
        }

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            // 静音靠渠道的 IMPORTANCE_LOW，这里不再单独关声音
            b = new Notification.Builder(ctx, CH_ONGOING);
        } else {
            b = new Notification.Builder(ctx);
            b.setPriority(Notification.PRIORITY_LOW);
            b.setDefaults(0);
        }
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(label)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(openApp(ctx))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_STOPWATCH);
        if (paused) {
            b.setShowWhen(false).setUsesChronometer(false).setWhen(System.currentTimeMillis());
        } else {
            long endAt = p == null ? 0L : p.endAt;
            b.setShowWhen(true).setWhen(endAt).setUsesChronometer(true).setChronometerCountDown(true);
        }
        b.addAction(action(ctx, paused ? "继续" : "暂停",
                paused ? TimerActionReceiver.ACTION_RESUME : TimerActionReceiver.ACTION_PAUSE, 1));
        b.addAction(action(ctx, "结束本轮", TimerActionReceiver.ACTION_STOP, 2));
        return b.build();
    }

    /** 用最新的落盘状态刷新常驻通知（暂停 / 继续后立刻可见，不用等下一次 tick） */
    public static void updateOngoing(Context ctx, TimerStore.Pending p) {
        if (p == null) {
            cancelOngoing(ctx);
            return;
        }
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.notify(ONGOING_ID, buildOngoing(ctx, p));
        } catch (SecurityException ignored) {
            // 通知权限被拒：计时仍然在跑，只是看不到这条常驻通知
        }
    }

    /** 通知栏动作按钮：直接交给广播接收器，不启动前台服务（后台启动受限也拦不住） */
    private static Notification.Action action(Context ctx, String title, String act, int req) {
        Intent i = new Intent(ctx.getApplicationContext(), TimerActionReceiver.class);
        i.setAction(act);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(ctx.getApplicationContext(), 7200 + req, i, flags);
        Notification.Action.Builder ab = new Notification.Action.Builder(
                Icon.createWithResource(ctx, R.drawable.ic_stat), title, pi);
        return ab.build();
    }

    /** 毫秒 → mm:ss（暂停态的剩余时间要写在正文里） */
    private static String clock(long ms) {
        long sec = Math.max(0L, ms / 1000L);
        return (sec / 60 < 10 ? "0" : "") + (sec / 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60);
    }

    public static void show(Context ctx, String title, String body) {
        ensureChannel(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        int id = nextId();

        PendingIntent cpi = openApp(ctx);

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

    /** 到点 / 取消计时后撤掉常驻通知（前台服务自己 stopForeground 时也会收掉，这里再兜一次） */
    public static void cancelOngoing(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        nm.cancel(ONGOING_ID);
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
        // 预约提醒也不跨会话堆积：新会话据存档里的预约重新决定要不要排
        nm.cancel(SCHEDULE_ID);
    }

    private static int nextId() {
        synchronized (LOCK) {
            int id = ID_BASE + cursor;
            cursor = (cursor + 1) % MAX_LIVE;
            return id;
        }
    }
}
