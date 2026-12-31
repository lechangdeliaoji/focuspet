package com.focuspet.tomato;

import android.webkit.JavascriptInterface;

/**
 * JS ←→ 原生 桥接对象，注入名为 AndroidTimer
 */
public class TimerBridge {

    private final MainActivity act;

    public TimerBridge(MainActivity a) {
        this.act = a;
    }

    /** 设定倒计时闹钟（到点由广播接收器发通知），同时把计时交给前台服务托管 */
    @JavascriptInterface
    public void scheduleAlarm(final long triggerAt, final String title, final String body, final String mode) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.scheduleAlarm(triggerAt, title, body, mode);
            }
        });
    }

    @JavascriptInterface
    public void cancelAlarm() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.cancelAlarm();
            }
        });
    }

    /**
     * 预约专注：落盘一条预约 + 排一条独立闹钟（到点由 ScheduleReceiver 发通知）。
     * action 是通知上那个按钮的文案，由网页按当前语言给过来。
     */
    @JavascriptInterface
    public void scheduleFocus(final long at, final String title, final String body, final String action) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.scheduleFocus(at, title, body, action);
            }
        });
    }

    @JavascriptInterface
    public void cancelScheduledFocus() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.cancelScheduledFocus();
            }
        });
    }

    /** 原生侧当前的预约（JSON；没有预约时是空串），网页启动 / 回前台时对齐用 */
    @JavascriptInterface
    public String getSchedule() {
        return ScheduleStore.stateJson(act);
    }

    /**
     * 原生侧当前的计时状态（JSON）。
     * 网页在回到前台 / 冷启动时拉一次，跟上通知栏里做过的暂停、继续、结束本轮。
     */
    @JavascriptInterface
    public String getTimerState() {
        return TimerStore.stateJson(act);
    }

    /** 沉浸模式开关同步给原生：返回键优先退出沉浸，而不是直接退出 App */
    @JavascriptInterface
    public void setImmersiveFlag(final boolean on) {
        act.setImmersiveFlag(on);
    }

    /** 精确闹钟权限是否可用；H5 拿它决定是否弹「去开启」的一次性说明 */
    @JavascriptInterface
    public boolean exactAlarmAllowed() {
        return act.exactAlarmAllowed();
    }

    /** 跳到系统「闹钟和提醒」授权页 */
    @JavascriptInterface
    public void openExactAlarmSettings() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.openExactAlarmSettings();
            }
        });
    }

    /** 立即发一条通知（用于测试/即时提醒） */
    @JavascriptInterface
    public void notify(final String title, final String body) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.showNotification(title, body);
            }
        });
    }

    @JavascriptInterface
    public void vibrate(final int ms) {
        act.vibrate(ms);
    }

    @JavascriptInterface
    public void awake(final boolean on) {
        act.keepAwake(on);
    }

    @JavascriptInterface
    public void toast(final String msg) {
        act.shortToast(msg);
    }

    /** 导出备份：调起系统分享，把备份文本发出去 */
    @JavascriptInterface
    public void shareText(final String text, final String subject) {
        act.shareText(text, subject);
    }

    @JavascriptInterface
    public String platform() {
        return "android";
    }

    @JavascriptInterface
    public String version() {
        return "1.0";
    }
}
