package com.focuspet.tomato;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 开机 / 应用更新后，系统会把所有闹钟清空，前台服务也不会自动回来。
 * 这里按 {@link TimerStore} 里落盘的结束时间把两者都重排一次，
 * 并按 {@link ScheduleStore} 把那条「预约专注」的闹钟也排回去（两者互不影响）。
 */
public class BootReceiver extends BroadcastReceiver {

    /** 部分国产 ROM 用的是快启动广播，一起接住 */
    private static final String ACTION_QUICKBOOT = "android.intent.action.QUICKBOOT_POWERON";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !ACTION_QUICKBOOT.equals(action)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            return;
        }

        // 预约专注和计时是两条独立的闹钟：先各自重排，任何一边没有都不影响另一边
        ScheduleStore.rearm(ctx);

        TimerStore.Pending p = TimerStore.load(ctx);
        if (p == null) return;

        long now = System.currentTimeMillis();
        if (p.endAt <= now) {
            // 关机期间就到点了：不补发通知，留着状态让 App 下次打开时补算（结算积分、切下一段）
            return;
        }

        AlarmScheduler.arm(ctx, p.endAt, p.title, p.body);
        TimerService.start(ctx, p.endAt, p.mode, p.title, p.body);
    }
}
