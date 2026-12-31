package com.focuspet.tomato;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * 系统闹钟的唯一实现：排、撤、以及「精确闹钟权限是否可用」的判定。
 * Activity（H5 调用）、BootReceiver（开机重排）都走这里，保证每种闹钟只维护一个 PendingIntent。
 *
 * 这里管两条闹钟，彼此完全独立（不同接收器、不同 requestCode、不同 action）：
 *   · 计时到点：{@link AlarmReceiver}，一次计时一条，{@link #arm} / {@link #cancel}；
 *   · 预约开始：{@link ScheduleReceiver}，只存一条，{@link #armSchedule} / {@link #cancelSchedule}。
 */
public final class AlarmScheduler {

    private static final int REQ = 4211;
    private static final String ACTION = "com.focuspet.tomato.ALARM";
    /** 预约专注：另一个 requestCode，互不覆盖 */
    private static final int REQ_SCHEDULE = 4212;
    private static final String ACTION_SCHEDULE = "com.focuspet.tomato.SCHEDULE_ALARM";

    private AlarmScheduler() {
    }

    /** Android 12+ 才需要「闹钟和提醒」权限；更老的系统默认就是精确的 */
    public static boolean exactAllowed(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am == null || am.canScheduleExactAlarms();
    }

    public static PendingIntent pendingIntent(Context ctx, String title, String body) {
        Intent i = new Intent(ctx.getApplicationContext(), AlarmReceiver.class);
        i.setAction(ACTION);
        i.putExtra("title", title == null ? "专注结束" : title);
        i.putExtra("body", body == null ? "" : body);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx.getApplicationContext(), REQ, i, flags);
    }

    public static PendingIntent scheduleIntent(Context ctx, String title, String body, String action) {
        Intent i = new Intent(ctx.getApplicationContext(), ScheduleReceiver.class);
        i.setAction(ACTION_SCHEDULE);
        i.putExtra("title", title == null ? "" : title);
        i.putExtra("body", body == null ? "" : body);
        i.putExtra("action", action == null ? "" : action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx.getApplicationContext(), REQ_SCHEDULE, i, flags);
    }

    /**
     * 排一次到点闹钟。没有精确闹钟权限时退化成 setAndAllowWhileIdle（可能晚几分钟），
     * 但不会静默不管：H5 会看到 {@link #exactAllowed} 为 false 并引导用户去开启。
     */
    public static void arm(Context ctx, long triggerAt, String title, String body) {
        armAt(ctx, pendingIntent(ctx, title, body), triggerAt);
    }

    /** 排（或替换）那条预约闹钟；预约永远只有一条，所以这里天然不会堆叠 */
    public static void armSchedule(Context ctx, long triggerAt, String title, String body, String action) {
        armAt(ctx, scheduleIntent(ctx, title, body, action), triggerAt);
    }

    private static void armAt(Context ctx, PendingIntent pi, long triggerAt) {
        if (triggerAt <= 0L) return;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {
            if (!exactAllowed(ctx)) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            } else {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
            }
        } catch (SecurityException e) {
            fallback(am, triggerAt, pi);
        } catch (Exception e) {
            // 部分 ROM 在权限被撤销的瞬间会抛别的异常，兜底成非精确闹钟
            fallback(am, triggerAt, pi);
        }
    }

    private static void fallback(AlarmManager am, long triggerAt, PendingIntent pi) {
        try {
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        } catch (Exception ignored) {
            // 连非精确闹钟都排不上，只能等 App 打开时补算
        }
    }

    public static void cancel(Context ctx) {
        cancelIntent(ctx, pendingIntent(ctx, null, null));
    }

    public static void cancelSchedule(Context ctx) {
        cancelIntent(ctx, scheduleIntent(ctx, null, null, null));
    }

    private static void cancelIntent(Context ctx, PendingIntent pi) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(pi);
        pi.cancel();
    }
}
