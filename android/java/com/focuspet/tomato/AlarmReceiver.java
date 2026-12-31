package com.focuspet.tomato;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

/** 闹钟到点：发通知 + 唤醒屏幕 + 收掉常驻通知与前台服务 */
public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");

        // 闹钟可能在进程被回收后才触发，落盘状态是更可靠的兜底
        TimerStore.Pending p = TimerStore.load(ctx);
        if ((title == null || title.length() == 0) && p != null) title = p.title;
        if ((body == null || body.length() == 0) && p != null) body = p.body;
        if (title == null) title = "专注结束";
        if (body == null) body = "起来活动一下，宠物在等你 🐾";

        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            try {
                wl = pm.newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                        "focuspet:alarm");
                wl.acquire(5000);
            } catch (Exception e) {
                wl = null;
            }
        }

        NotificationHelper.show(ctx, title, body);

        // 到点即收尾：常驻通知撤掉、前台服务停掉、落盘状态清空（积分由 H5 下次打开时补算）
        NotificationHelper.cancelOngoing(ctx);
        TimerService.stop(ctx);
        TimerStore.clear(ctx);

        if (wl != null) {
            try {
                if (wl.isHeld()) wl.release();
            } catch (Exception ignored) {
            }
        }
    }
}
