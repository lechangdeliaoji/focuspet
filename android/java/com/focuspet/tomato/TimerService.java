package com.focuspet.tomato;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/**
 * 计时期间的前台服务。
 * 它只做两件事：
 *   1. 用一条常驻通知把「正在计时」钉在系统里，锁屏 / 切后台 / 进程被回收都不会让计时停摆；
 *   2. 把结束时间写进 {@link TimerStore}，供开机、被强行停止、下次打开 App 时补算与重排。
 * 到点提醒本身仍然交给 {@link AlarmReceiver}（精确闹钟），两条路互为兜底。
 */
public class TimerService extends Service {

    public static final String ACTION_START = "com.focuspet.tomato.TIMER_START";

    private static final String K_END_AT = "endAt";
    private static final String K_MODE = "mode";
    private static final String K_TITLE = "title";
    private static final String K_BODY = "body";

    /** 启动（或刷新）前台服务；endAt 已过期则什么都不做 */
    public static void start(Context ctx, long endAt, String mode, String title, String body) {
        if (endAt <= System.currentTimeMillis()) return;
        Intent i = new Intent(ctx.getApplicationContext(), TimerService.class);
        i.setAction(ACTION_START);
        i.putExtra(K_END_AT, endAt);
        i.putExtra(K_MODE, mode);
        i.putExtra(K_TITLE, title);
        i.putExtra(K_BODY, body);
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                ctx.getApplicationContext().startForegroundService(i);
            } else {
                ctx.getApplicationContext().startService(i);
            }
        } catch (Exception e) {
            // Android 12+ 后台启动前台服务受限 / 各家 ROM 拦截：闹钟仍在，到点通知由 AlarmReceiver 兜底
        }
    }

    public static void stop(Context ctx) {
        try {
            ctx.getApplicationContext().stopService(new Intent(ctx.getApplicationContext(), TimerService.class));
        } catch (Exception ignored) {
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        TimerStore.Pending p = null;

        if (intent != null && intent.getLongExtra(K_END_AT, 0L) > 0L) {
            long endAt = intent.getLongExtra(K_END_AT, 0L);
            String mode = intent.getStringExtra(K_MODE);
            String title = intent.getStringExtra(K_TITLE);
            String body = intent.getStringExtra(K_BODY);
            if (endAt <= System.currentTimeMillis()) {
                TimerStore.clear(this);
                stopSelf();
                return START_NOT_STICKY;
            }
            // 重新排一次就是「在跑」：落盘时会顺手解除暂停
            TimerStore.save(this, endAt, mode, title, body);
            p = TimerStore.load(this);
        } else {
            // 进程被系统回收后由 START_STICKY 重建（intent 为 null）：从落盘状态恢复
            p = TimerStore.load(this);
        }

        if (p == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            startForeground(NotificationHelper.ONGOING_ID, NotificationHelper.buildOngoing(this, p));
        } catch (Exception e) {
            // 常驻通知发不出来（通知权限被拒等）：不硬撑，交给闹钟
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }
}
