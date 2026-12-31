package com.focuspet.tomato;

import android.Manifest;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * 番茄宠物 —— 原生外壳 Activity
 * 承载本地 H5 界面（assets/www），并把「精确闹钟 / 通知 / 震动 / 常亮」暴露给 JS。
 * 通知栏上的「暂停 / 继续 / 结束本轮」由 {@link TimerActionReceiver} 处理，
 * 处理完广播一次状态，这里再把最新状态推进 WebView，保证两边一致。
 */
public class MainActivity extends Activity {

    private static final int REQ_NOTIF = 1001;
    /** 预约提醒上的「开始」：把 App 带到前台后由网页开始这一轮（不做后台启服务） */
    public static final String EXTRA_START = "fpStartSchedule";

    private WebView web;
    /** 页面加载完成前 evaluateJavascript 会被丢掉，等 onPageFinished 之后再推 */
    private boolean pageReady = false;
    private BroadcastReceiver stateRx;
    /** 沉浸模式是否开着（由网页在切换时告知原生，返回键据此优先退出沉浸） */
    private boolean immersiveOn = false;
    /** 冷启动 / 已在后台时点了预约通知的「开始」：等页面就绪再交给网页 */
    private boolean pendingScheduledStart = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window w = getWindow();
        // 常亮由 H5 在计时期间通过 AndroidTimer.awake() 控制，避免全程亮屏耗电
        w.setStatusBarColor(Color.parseColor("#0A0C10"));
        w.setNavigationBarColor(Color.parseColor("#0A0C10"));

        createChannel();
        // 新会话开始：清掉上次会话遗留的提醒，通知栏不跨会话堆积
        NotificationHelper.clearAll(this);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0A0C10"));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        if (Build.VERSION.SDK_INT >= 21) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }
        web.setBackgroundColor(Color.parseColor("#0A0C10"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                pushState();   // 页面刚起来：先把原生侧的真实状态交给网页（可能已在通知栏暂停过）
                pushSchedule();
                flushScheduledStart();
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new TimerBridge(this), "AndroidTimer");
        web.loadUrl("file:///android_asset/www/index.html");

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT);
        root.addView(web, lp);
        setContentView(root);

        // 从预约通知进来的：等页面就绪后交出「开始这一轮」
        pendingScheduledStart = getIntent() != null && getIntent().getBooleanExtra(EXTRA_START, false);

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        }
    }

    /* ---------------- 通知渠道 ---------------- */
    private void createChannel() {
        NotificationHelper.ensureChannel(this);
    }

    /* ---------------- 闹钟 ---------------- */
    /**
     * 开始/刷新一次计时的系统侧兜底：落盘结束时间 + 排精确闹钟 + 起前台服务。
     * 三件事分开做，任何一环被 ROM 拦掉，另外两环仍然能保证到点提醒或下次打开补算。
     */
    public void scheduleAlarm(long triggerAt, String title, String body, String mode) {
        String t = (title == null || title.length() == 0) ? "专注结束" : title;
        String b = body == null ? "" : body;
        TimerStore.save(this, triggerAt, mode, t, b);
        createChannel();
        AlarmScheduler.arm(this, triggerAt, t, b);
        TimerService.start(this, triggerAt, mode, t, b);
    }

    public void cancelAlarm() {
        AlarmScheduler.cancel(this);
        TimerService.stop(this);
        TimerStore.clear(this);
    }

    /* ---------------- 预约专注 ---------------- */
    /**
     * 预约一次专注：只落盘 + 排一条独立闹钟，不碰正在进行的计时。
     * 与 {@link #scheduleAlarm} 分开：那条管「这一轮什么时候结束」，这条管「下一轮什么时候开始」。
     */
    public void scheduleFocus(long at, String title, String body, String action) {
        if (at <= System.currentTimeMillis()) {
            cancelScheduledFocus();
            return;
        }
        ScheduleStore.save(this, at, System.currentTimeMillis(), title, body, action);
        AlarmScheduler.armSchedule(this, at, title, body, action);
    }

    public void cancelScheduledFocus() {
        AlarmScheduler.cancelSchedule(this);
        ScheduleStore.clear(this);
    }

    /** 预约通知上点了「开始」：把标记交给网页（页面还没就绪就先存着） */
    private void flushScheduledStart() {
        if (!pendingScheduledStart || !pageReady || web == null) return;
        pendingScheduledStart = false;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) {
                    pendingScheduledStart = true;
                    return;
                }
                try {
                    web.evaluateJavascript("window.__fpScheduledStart&&window.__fpScheduledStart()", null);
                } catch (Exception e) {
                    pendingScheduledStart = true;   // 页面刚好在重建：下次 onResume 再给一次
                }
            }
        });
    }

    /** 精确闹钟权限是否可用（Android 12+ 需要用户在系统设置里单独开） */
    public boolean exactAlarmAllowed() {
        return AlarmScheduler.exactAllowed(this);
    }

    /** 跳到系统的「闹钟和提醒」授权页；老系统上直接提示，避免点了没反应 */
    public void openExactAlarmSettings() {
        if (Build.VERSION.SDK_INT < 31) {
            shortToast("当前系统不需要单独开启精确闹钟权限");
            return;
        }
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
            i.setData(Uri.parse("package:" + getPackageName()));
            startActivity(i);
        } catch (Exception e) {
            shortToast("没找到系统设置入口，请到「应用 → 番茄宠物 → 闹钟和提醒」手动开启");
        }
    }

    /* ---------------- 通知 ---------------- */
    public void showNotification(String title, String body) {
        NotificationHelper.show(this, title, body);
    }

    /* ---------------- 震动 / 常亮 / 轻提示 ---------------- */
    public void vibrate(int ms) {
        Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null || !v.hasVibrator()) return;
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                v.vibrate(VibrationEffect.createOneShot(Math.max(5, ms), VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(Math.max(5, ms));
            }
        } catch (Exception e) {
            // ignore
        }
    }

    public void keepAwake(final boolean on) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (on) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            }
        });
    }

    public void shortToast(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, msg == null ? "" : msg, Toast.LENGTH_SHORT).show();
            }
        });
    }

    /* ---------------- 系统分享（导出备份） ---------------- */
    /** 把备份文本交给系统分享面板：微信 / 邮件 / 网盘 / 备忘录都可以接 */
    public void shareText(final String text, final String subject) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_SUBJECT,
                            (subject == null || subject.length() == 0) ? "番茄宠物备份" : subject);
                    send.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                    Intent chooser = Intent.createChooser(send, "导出备份");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(chooser);
                } catch (Exception e) {
                    shortToast("没有可用的分享应用，可以改用「复制全部」");
                }
            }
        });
    }

    /* ---------------- 生命周期 ---------------- */
    /**
     * 回到前台时按落盘状态重排一次：给「刚点了去开启精确闹钟权限」「App 被强行停止后闹钟被清空」
     * 「从最近任务划掉进程」这些情况兜底，H5 侧不需要知道细节。
     * 暂停中的计时不重排闹钟，只把常驻通知恢复成「已暂停」。
     */
    @Override
    protected void onResume() {
        super.onResume();
        registerStateReceiver();
        TimerStore.Pending p = TimerStore.load(this);
        if (p != null) {
            if (p.paused) {
                NotificationHelper.updateOngoing(this, p);
            } else if (p.endAt > System.currentTimeMillis()) {
                AlarmScheduler.arm(this, p.endAt, p.title, p.body);
                TimerService.start(this, p.endAt, p.mode, p.title, p.body);
            } else {
                // 已经到点但通知还没补算：交给 H5 在启动时结算，这里只清原生状态
                TimerService.stop(this);
                TimerStore.clear(this);
            }
        }
        // 预约专注同理：回到前台按落盘状态再排一次（ROM 可能在后台清掉过闹钟）
        ScheduleStore.rearm(this);
        pushState();
        pushSchedule();
        flushScheduledStart();
    }

    /** 已在后台时点预约通知的「开始」：Activity 复用，走这里 */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra(EXTRA_START, false)) {
            pendingScheduledStart = true;
            flushScheduledStart();
        }
    }

    @Override
    protected void onPause() {
        unregisterStateReceiver();
        super.onPause();
    }

    /** 通知栏改过状态后，把最新的原生状态推给网页（网页按 updatedAt 决定采不采纳） */
    private void pushState() {
        if (web == null || !pageReady) return;
        final String json = TimerStore.stateJson(this);
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) return;
                try {
                    web.evaluateJavascript(
                            "window.__fpNativeState&&window.__fpNativeState(" + JSONObject.quote(json) + ")",
                            null);
                } catch (Exception ignored) {
                    // 页面刚好在重建：下一次 onResume / visibilitychange 会再同步一次
                }
            }
        });
    }

    /** 预约状态推给网页（到点触发 / 别的入口清掉预约后，界面那一行要跟着变） */
    private void pushSchedule() {
        if (web == null || !pageReady) return;
        final String json = ScheduleStore.stateJson(this);
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) return;
                try {
                    web.evaluateJavascript(
                            "window.__fpScheduleState&&window.__fpScheduleState(" + JSONObject.quote(json) + ")",
                            null);
                } catch (Exception ignored) {
                    // 页面刚好在重建：下一次 onResume 会再同步一次
                }
            }
        });
    }

    private void registerStateReceiver() {
        if (stateRx != null) return;
        stateRx = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent intent) {
                pushState();
                pushSchedule();
            }
        };
        IntentFilter f = new IntentFilter(TimerActionReceiver.ACTION_STATE);
        f.addAction(TimerActionReceiver.ACTION_SCHED_STATE);
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(stateRx, f, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(stateRx, f);
            }
        } catch (Exception e) {
            stateRx = null;
        }
    }

    private void unregisterStateReceiver() {
        if (stateRx == null) return;
        try {
            unregisterReceiver(stateRx);
        } catch (Exception ignored) {
        }
        stateRx = null;
    }

    @Override
    public void onBackPressed() {
        // 沉浸模式下返回键先退出沉浸，再按一次才是返回上一视图
        if (web != null && immersiveOn) {
            web.evaluateJavascript("window.__fpExitImmersive&&window.__fpExitImmersive()", null);
            return;
        }
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    /** JS 调用：进入 / 退出沉浸模式时同步一次，返回键据此优先退出沉浸 */
    public void setImmersiveFlag(final boolean on) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                immersiveOn = on;
            }
        });
    }

    @Override
    protected void onDestroy() {
        unregisterStateReceiver();
        if (web != null) {
            web.removeJavascriptInterface("AndroidTimer");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
