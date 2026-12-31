package com.focuspet.tomato;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 预约专注到点：发一条带「开始」动作通知，并把这条预约用掉（只存一条，不堆叠）。
 *
 * 刻意不在这里启动前台服务：Android 12+ 对后台启动前台服务限制很严，
 * 而且「开始这一轮专注」必须由用户点「开始」、App 到前台后由网页开始，
 * 原生不替用户擅自开计时。通知上的「开始」只是一个 Activity 深链，
 * 到前台后网页调 {@code window.__fpScheduledStart()} 再走正常的 startTimer。
 */
public class ScheduleReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String title = intent == null ? null : intent.getStringExtra("title");
        String body = intent == null ? null : intent.getStringExtra("body");
        String action = intent == null ? null : intent.getStringExtra("action");
        // 进程被回收后重排 / 旧版本排下的闹钟可能没有附带文案：退回落盘里那一份
        if (title == null || title.length() == 0) title = ScheduleStore.title(ctx);
        if (body == null) body = ScheduleStore.body(ctx);
        if (action == null || action.length() == 0) action = ScheduleStore.action(ctx);

        // 到点即用掉：界面与导出备份里不再留着一条已经过去的预约
        ScheduleStore.clear(ctx);

        NotificationHelper.showSchedule(ctx, title, body, action);
        // 让在前台的网页把「预约」这一行擦掉（没在前台时下次回前台会自己对齐）
        TimerActionReceiver.broadcastScheduleState(ctx);
    }
}
