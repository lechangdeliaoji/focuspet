package com.focuspet.tomato;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * 计时状态的原生落盘。
 * H5 的进度存在 localStorage 里，但「进程被回收 / 设备重启 / 被强行停止」时原生侧也要知道
 * 这次计时什么时候结束，才能把闹钟重排回去、把前台服务恢复起来，并在 App 下次打开时补算。
 *
 * 通知栏上的「暂停 / 继续 / 结束本轮」也写在这里，并带一个 updatedAt：
 * 网页侧拿它判断这条状态是不是比本地刚写进去的更旧，避免延迟到达的旧消息把新计时顶掉。
 */
public final class TimerStore {

    private static final String FILE = "focuspet.timer";
    private static final String K_RUNNING = "running";
    private static final String K_PAUSED = "paused";
    private static final String K_END_AT = "endAt";
    private static final String K_REMAIN = "remainMs";
    private static final String K_MODE = "mode";
    private static final String K_TITLE = "title";
    private static final String K_BODY = "body";
    private static final String K_UPDATED = "updatedAt";
    private static final String K_ENDED = "ended";

    /** 一次未完成的计时（可能在跑，也可能被暂停） */
    public static final class Pending {
        public final boolean paused;
        public final long endAt;      // 暂停中为 0
        public final long remainMs;   // 暂停时的剩余毫秒
        public final long updatedAt;
        public final String mode;
        public final String title;
        public final String body;

        Pending(boolean paused, long endAt, long remainMs, long updatedAt,
                String mode, String title, String body) {
            this.paused = paused;
            this.endAt = endAt;
            this.remainMs = remainMs;
            this.updatedAt = updatedAt;
            this.mode = mode == null ? "focus" : mode;
            this.title = title == null ? "专注结束" : title;
            this.body = body == null ? "" : body;
        }
    }

    private TimerStore() {
    }

    private static SharedPreferences sp(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    /** 开始 / 刷新一次计时：一定会解除暂停 */
    public static void save(Context ctx, long endAt, String mode, String title, String body) {
        sp(ctx).edit()
                .putBoolean(K_RUNNING, true)
                .putBoolean(K_PAUSED, false)
                .putBoolean(K_ENDED, false)
                .putLong(K_END_AT, endAt)
                .putLong(K_REMAIN, 0L)
                .putString(K_MODE, mode == null ? "focus" : mode)
                .putString(K_TITLE, title == null ? "专注结束" : title)
                .putString(K_BODY, body == null ? "" : body)
                .putLong(K_UPDATED, System.currentTimeMillis())
                .apply();
    }

    /** 在通知栏点了暂停：结束时间收进 remainMs，闹钟由调用方撤掉 */
    public static void savePaused(Context ctx, long remainMs, String mode, String title, String body) {
        sp(ctx).edit()
                .putBoolean(K_RUNNING, true)
                .putBoolean(K_PAUSED, true)
                .putBoolean(K_ENDED, false)
                .putLong(K_END_AT, 0L)
                .putLong(K_REMAIN, Math.max(0L, remainMs))
                .putString(K_MODE, mode == null ? "focus" : mode)
                .putString(K_TITLE, title == null ? "专注结束" : title)
                .putString(K_BODY, body == null ? "" : body)
                .putLong(K_UPDATED, System.currentTimeMillis())
                .apply();
    }

    /**
     * 在通知栏点了「结束本轮」：留一条「已被用户结束」的痕迹。
     * 网页据此把这轮当作未完成处理；到点结束（闹钟）走的是 clear()，不能混为一谈，
     * 否则网页会漏记一颗番茄。
     */
    public static void markEnded(Context ctx) {
        sp(ctx).edit()
                .putBoolean(K_RUNNING, false)
                .putBoolean(K_PAUSED, false)
                .putBoolean(K_ENDED, true)
                .putLong(K_END_AT, 0L)
                .putLong(K_REMAIN, 0L)
                .putLong(K_UPDATED, System.currentTimeMillis())
                .apply();
    }

    /** 没有未完成的计时时返回 null；暂停中的算「未完成」 */
    public static Pending load(Context ctx) {
        SharedPreferences p = sp(ctx);
        if (!p.getBoolean(K_RUNNING, false)) return null;
        boolean paused = p.getBoolean(K_PAUSED, false);
        long endAt = p.getLong(K_END_AT, 0L);
        long remain = p.getLong(K_REMAIN, 0L);
        if (paused) {
            if (remain <= 0L) return null;
        } else if (endAt <= 0L) {
            return null;
        }
        return new Pending(paused, paused ? 0L : endAt, paused ? remain : 0L,
                p.getLong(K_UPDATED, 0L), p.getString(K_MODE, "focus"),
                p.getString(K_TITLE, "专注结束"), p.getString(K_BODY, ""));
    }

    public static long endAt(Context ctx) {
        Pending p = load(ctx);
        return p == null ? 0L : p.endAt;
    }

    public static void clear(Context ctx) {
        sp(ctx).edit().clear().apply();
    }

    /**
     * 给网页看的状态快照（JSON 字符串）。
     * ended=true 只表示「用户在通知栏点了结束本轮」，到点结束走 clear()，不会带这个标记。
     */
    public static String stateJson(Context ctx) {
        SharedPreferences p = sp(ctx);
        Pending pend = load(ctx);
        boolean running = pend != null;
        boolean ended = !running && p.getBoolean(K_ENDED, false);
        JSONObject o = new JSONObject();
        try {
            o.put("running", running);
            o.put("paused", running && pend.paused);
            o.put("ended", ended);
            o.put("endAt", running ? pend.endAt : 0L);
            o.put("remainMs", running ? pend.remainMs : 0L);
            o.put("mode", running ? pend.mode : p.getString(K_MODE, "focus"));
            o.put("title", running ? pend.title : "");
            o.put("body", running ? pend.body : "");
            o.put("updatedAt", running || ended ? p.getLong(K_UPDATED, 0L) : 0L);
        } catch (JSONException e) {
            return "{}";
        }
        return o.toString();
    }
}
