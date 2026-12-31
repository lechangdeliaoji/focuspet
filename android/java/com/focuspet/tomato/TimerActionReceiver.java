package com.focuspet.tomato;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 通知栏上「暂停 / 继续 / 结束本轮」的唯一实现。
 *
 * 三个动作都只做三件轻活：改 {@link TimerStore} 的落盘状态、撤/排系统闹钟、刷新常驻通知。
 * 刻意不启动前台服务：Android 12+ 对「后台启动前台服务」限制很严，而这些操作
 * 在服务还活着时只需要 notify() 就能更新通知；进程被杀掉后，落盘状态 + 闹钟仍然兜底。
 */
public class TimerActionReceiver extends BroadcastReceiver {

    public static final String ACTION_PAUSE = "com.focuspet.tomato.TIMER_PAUSE";
    public static final String ACTION_RESUME = "com.focuspet.tomato.TIMER_RESUME";
    public static final String ACTION_STOP = "com.focuspet.tomato.TIMER_STOP";
    /** 状态变了：Activity 在前台时收到它，把新状态推进 WebView */
    public static final String ACTION_STATE = "com.focuspet.tomato.TIMER_STATE";
    /** 预约状态变了（到点用掉 / 被清掉）：Activity 在前台时收到它，让界面擦掉那一行 */
    public static final String ACTION_SCHED_STATE = "com.focuspet.tomato.SCHEDULE_STATE";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_PAUSE.equals(action)) {
            pause(ctx);
        } else if (ACTION_RESUME.equals(action)) {
            resume(ctx);
        } else if (ACTION_STOP.equals(action)) {
            stop(ctx);
        } else {
            return;
        }
        broadcastState(ctx);
    }

    /** 暂停：剩余时间收进落盘，撤掉闹钟（不撤常驻通知，改成「已暂停」） */
    static void pause(Context ctx) {
        TimerStore.Pending p = TimerStore.load(ctx);
        if (p == null || p.paused) return;
        long remain = p.endAt - System.currentTimeMillis();
        if (remain <= 0L) {
            // 已经到点了：按结束处理，避免留下一条「暂停 00:00」
            stop(ctx);
            return;
        }
        AlarmScheduler.cancel(ctx);
        TimerStore.savePaused(ctx, remain, p.mode, p.title, p.body);
        NotificationHelper.updateOngoing(ctx, TimerStore.load(ctx));
    }

    /** 继续：从现在起重新算结束时间，闹钟与倒计时通知一起恢复 */
    static void resume(Context ctx) {
        TimerStore.Pending p = TimerStore.load(ctx);
        if (p == null || !p.paused) return;
        long endAt = System.currentTimeMillis() + Math.max(1000L, p.remainMs);
        TimerStore.save(ctx, endAt, p.mode, p.title, p.body);
        AlarmScheduler.arm(ctx, endAt, p.title, p.body);
        NotificationHelper.updateOngoing(ctx, TimerStore.load(ctx));
    }

    /** 结束本轮：闹钟、落盘状态、常驻通知、前台服务一起收掉（不计分，交由网页按未完成处理） */
    static void stop(Context ctx) {
        AlarmScheduler.cancel(ctx);
        TimerStore.markEnded(ctx);
        NotificationHelper.cancelOngoing(ctx);
        TimerService.stop(ctx);
    }

    /** 通知在前台的 Activity：让它把新状态推给网页，界面与通知栏保持一致 */
    static void broadcastState(Context ctx) {
        try {
            Intent i = new Intent(ACTION_STATE);
            i.setPackage(ctx.getPackageName());
            ctx.sendBroadcast(i);
        } catch (Exception ignored) {
            // 广播失败不影响计时：网页下次回前台会主动拉一次
        }
    }

    /** 预约状态变了（到点用掉 / 被取消）：让前台的网页重读一次预约 */
    static void broadcastScheduleState(Context ctx) {
        try {
            Intent i = new Intent(ACTION_SCHED_STATE);
            i.setPackage(ctx.getPackageName());
            ctx.sendBroadcast(i);
        } catch (Exception ignored) {
            // 同上：网页下次回前台 / 启动时会自己对齐
        }
    }
}
