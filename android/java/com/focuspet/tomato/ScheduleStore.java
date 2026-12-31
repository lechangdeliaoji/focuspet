package com.focuspet.tomato;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * 预约专注的原生落盘，只存一条：什么时候开始 + 当时通知上的文案。
 *
 * 网页侧（localStorage）也留一份，用于界面显示与导出备份；原生这一份只干两件事：
 *   1. 让 App 没开着也能到点提醒（{@link AlarmScheduler#armSchedule} 排的是独立闹钟，
 *      和计时的那个 PendingIntent 互不干扰）；
 *   2. 关机重启 / 应用更新后把闹钟排回去（{@link #rearm}，由 {@link BootReceiver} 调）。
 *
 * 文案（标题 / 正文 / 按钮）在排闹钟时一并存下来，这样重启后重排出来的通知
 * 仍然是用户当时的语言，不需要原生这边再维护一份语言表。
 */
public final class ScheduleStore {

    private static final String FILE = "focuspet.schedule";
    private static final String K_AT = "at";
    private static final String K_SET = "setAt";
    private static final String K_TITLE = "title";
    private static final String K_BODY = "body";
    private static final String K_ACTION = "action";

    private ScheduleStore() {
    }

    private static SharedPreferences sp(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    public static void save(Context ctx, long at, long setAt, String title, String body, String action) {
        sp(ctx).edit()
                .putLong(K_AT, at)
                .putLong(K_SET, setAt > 0L ? setAt : System.currentTimeMillis())
                .putString(K_TITLE, title == null ? "" : title)
                .putString(K_BODY, body == null ? "" : body)
                .putString(K_ACTION, action == null ? "" : action)
                .apply();
    }

    /** 预约的开始时刻；没有预约时是 0 */
    public static long at(Context ctx) {
        return sp(ctx).getLong(K_AT, 0L);
    }

    public static String title(Context ctx) {
        return sp(ctx).getString(K_TITLE, "");
    }

    public static String body(Context ctx) {
        return sp(ctx).getString(K_BODY, "");
    }

    public static String action(Context ctx) {
        return sp(ctx).getString(K_ACTION, "");
    }

    public static void clear(Context ctx) {
        sp(ctx).edit().clear().apply();
    }

    /**
     * 按落盘的预约重排一次闹钟（开机 / 应用更新 / 回到前台都会调）。
     * 没有未来预约时什么都不做，返回 false。
     */
    public static boolean rearm(Context ctx) {
        long at = at(ctx);
        if (at <= System.currentTimeMillis()) return false;
        AlarmScheduler.armSchedule(ctx, at, title(ctx), body(ctx), action(ctx));
        return true;
    }

    /** 给网页看的预约快照（JSON 字符串）；没有预约时返回空串 */
    public static String stateJson(Context ctx) {
        long at = at(ctx);
        if (at <= 0L) return "";
        JSONObject o = new JSONObject();
        try {
            o.put("at", at);
            o.put("setAt", sp(ctx).getLong(K_SET, 0L));
        } catch (JSONException e) {
            return "";
        }
        return o.toString();
    }
}
