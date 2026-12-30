# 🍅 番茄宠物 · FocusPet

一个**真 Android APK**（不是网页套壳 PWA）：番茄钟计时 + 积分 + 虚拟宠物养成 + 商店兑换。
界面用 WebView 承载本地 H5（离线可用、无任何服务器），原生侧补齐网页做不到的能力：**精确闹钟到点通知、震动、计时期间屏幕常亮、常驻后台不丢时间**。

- 安装包：**[FocusPet-v1.0.apk](https://github.com/lechangdeliaoji/focuspet/raw/main/FocusPet-v1.0.apk)**（约 166 KB）
- 包名：`com.focuspet.tomato` / minSdk 24（Android 7.0+）/ targetSdk 34
- 完全离线运行，所有数据只存在手机本地

<p align="center">
  <img src="docs/screenshots/01-focus.png" width="230" alt="专注">
  <img src="docs/screenshots/02-pet.png" width="230" alt="宠物">
  <img src="docs/screenshots/03-shop.png" width="230" alt="商店">
</p>
<p align="center">
  <img src="docs/screenshots/04-onboarding.png" width="230" alt="引导">
  <img src="docs/screenshots/05-backup.png" width="230" alt="备份">
</p>

---

## 一、安装

1. 手机浏览器打开 **[下载链接](https://github.com/lechangdeliaoji/focuspet/raw/main/FocusPet-v1.0.apk)** 直接下载，或用数据线 / 微信文件传输 / 网盘把 `FocusPet-v1.0.apk` 传到手机。
2. 点击安装，若提示「禁止安装未知来源应用」，在弹窗里选择「设置 → 允许来自此来源」再返回继续。
3. 首次启动会请求**通知权限**（Android 13+），请允许 —— 否则到点没有提醒。
4. 想开**精确闹钟**：设置 → 应用 → 番茄宠物 → 闹钟和提醒 → 允许。没有开启也能用，只是系统在省电 / 打盹状态下可能把提醒延后几分钟。

> 装到模拟器：`adb install -r FocusPet-v1.0.apk`
> 卸载重装不会保留数据，换机前先在「我的 → 导出备份」点「复制全部」，把那段文字存好。

---

## 二、核心玩法

### 1. 番茄钟（专注页）

| 模式 | 默认时长 | 说明 |
|---|---|---|
| 专注 | 25 分钟 | 完成后结算积分 |
| 短休息 | 5 分钟 | 每完成 1 个专注后自动切到短休 |
| 长休息 | 15 分钟 | 每完成一轮（`longEvery`，默认 4 个番茄）后切到长休 |

- 圆环是倒计时进度，点「开始专注 / 暂停 / 继续」；⏱ 重置、⏭ 跳过。
- 切到休息模式后需要手动开始；想连轴转就在「我的 → 时长设置 → 结束后自动开始下一段」打开开关。
- 三种时长、`longEvery` 都能在「我的 → 时长设置」里改；今日目标（默认 8 个番茄）在专注页的「今日目标 → 调整目标」里改。
- 计时中手机锁屏或退到后台都不影响：到点由**系统闹钟**发通知 + 震动 + 亮屏，时间不会因为 WebView 被冻结而漂移。
- 到点提醒统一走「专注提醒」通知渠道（高优先级、带提示音与震动）。通知栏最多同时保留 3 条（编号 1001–1003 环形轮转），新的提醒会顶掉最旧的一条；每次冷启动 App 会先清掉上一次会话残留的提醒，不会跨会话堆积。
- 计时期间屏幕保持常亮（可在设置里关声音/震动）。

### 2. 积分规则（激励系统）

| 行为 | 积分 |
|---|---|
| 完成 1 个专注番茄 | **+10** 基础 |
| 时长 ≥ 30 分钟 | +4 |
| 时长 ≥ 45 分钟 | +8 |
| 番茄绑定了任务 | +2 |
| 每第 4 个番茄（一轮循环，`longEvery` 可调） | **+15** 四连击 |
| 勾选完成一条任务 | +5 |
| 每日签到 | +10 基础，连续每多一天再 +2（最多再 +10，即封顶 +20） |
| 当日番茄数达标（默认 8 个） | +20 |

积分只增不减的部分记在 `totalPomodoros / totalFocusMin / streak`，用于等级与统计。

### 3. 宠物（宠物页）

- 开局在小猫 / 小狗里选一只，可以起名字，之后能在「我的 → 宠物」里换毛色和种类。
- 四条状态：**饱食度 / 心情 / 精力 / 清洁**，随时间自然下降（离线也照算，最多累计 72 小时）。
- 四个互动：喂食（打开食物列表，消耗背包里的食物）、玩耍（不消耗道具，精力 ≥15 才玩得动）、抚摸（免费 +心情，15 秒冷却）、洗澡（清洁 +40、心情 -3）。
- 想用买来的玩具，去「商店 → 背包」点玩具的「玩耍」，那才会消耗玩具并拿到它自己的加成（心情 / 精力 / 亲密）。
- **成长阶段**：幼崽期 → 少年期（亲密 100）→ 成年期（260）→ 挚友期（500）。亲密值来自每次专注陪伴与互动。
- 心情好时会笑、摇尾巴；饿了会耷拉耳朵、掉眼泪（SVG 手绘，无图片资源）。

### 4. 商店（商店页）

四个分类：食物 / 玩具 / 服饰 / 背包。

- 食物：苹果片 8、小鱼干 12、磨牙骨 15、温牛奶 18、肉罐头 30、布丁蛋糕 45、豪华牛排 80
- 玩具：小气球 25、毛线球 35、逗猫棒 55、飞盘 60、益智宝箱 90
- 服饰：铃铛项圈 120、红色项圈 150、蓝围巾 260、紫水晶链 420、蝴蝶结 180、鸭舌帽 240、生日帽 300、小皇冠 600、墨镜 500
- 服饰分 `neck / head / eyes` 三个槽位，可同时穿戴；已购的从「背包」里点「穿戴 / 脱下」。
- 积分不够时直接提示还差多少，不会扣分。

### 5. 任务（任务页）

- 输入框回车（或点 +）即建任务；筛选「进行中 / 已完成 / 全部」。
- 点 ▶ 把番茄绑定到这个任务（结算多 +2）；点勾选框标记完成（+5），再点一次可以恢复为进行中。
- 任务卡片显示 `🍅 已用番茄数 / 预计番茄数`；点卡片可改名称、标签和预计番茄数（1 / 2 / 3 / 4 / 6 / 8），也能删除任务。

### 6. 我的（我的页）

等级卡（累计专注分钟 ÷ 60 升 1 级，每 3 级换称号）、每日签到、数据总览（累计番茄 / 累计分钟 / 最长连续 / 完成任务）、最近记录、设置（时长 / 自动开始下一段、宠物设置、声音、震动、导出/导入备份、清空数据）。

---

## 三、数据与备份

- 存储：`localStorage`，键名 `focuspet.state.v1`，只在本机。
- **导出备份**：我的 → 导出备份 → 弹层里是一整段 JSON（就是全部进度），点「复制全部」把这段文字复制进剪贴板，再粘到备忘录 / 网盘 / 聊天窗口保存；如果系统拦下了自动复制，就长按文本框全选后手动复制。安卓端的 WebView 不允许网页写文件，所以这里**只给可复制的文本，不会生成 JSON 文件**。
- **导入备份**：我的 → 导入备份 → 把之前复制的那段 JSON 整段粘贴 → 点「恢复进度」。
- 在电脑浏览器里打开 `index.html` 时，导出会额外直接下载 `focuspet-<日期>.json` 文件；这个行为在安卓 App 里没有。
- 清空数据不可恢复，会二次确认（弹层里点「确认清空」）。

---

## 四、权限

| 权限 | 用途 |
|---|---|
| `POST_NOTIFICATIONS` | 到点通知（Android 13+ 需授权） |
| `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` | 精确到秒的到点提醒 |
| `VIBRATE` | 到点与操作震动 |
| `WAKE_LOCK` | 闹钟触发时唤醒屏幕 |
| `INTERNET` | **不联网**，仅 WebView 常规声明，全部资源都在 APK 内 |

---

## 五、自己构建

工具链不依赖 Gradle / Android Studio，用 aapt2 + javac + d8 + zipalign + apksigner 手工打包。

```bash
export ANDROID_SDK_ROOT="$HOME/Android/Sdk"   # 必填，也可以用 ANDROID_HOME
export JAVA_HOME="/path/to/jdk17"            # 可省略，省略时用 PATH 里的 java/javac/keytool
bash build.sh
```

脚本不写死任何本机绝对路径，全部从环境变量读取：

| 变量 | 是否必需 | 说明 |
|---|---|---|
| `ANDROID_SDK_ROOT`（或 `ANDROID_HOME`） | 必需 | Android SDK 根目录；两个都没设置时脚本会直接报错退出 |
| `ANDROID_BUILD_TOOLS` | 可选 | build-tools 目录；默认取 `$ANDROID_SDK_ROOT/build-tools` 下版本号最大的一个 |
| `ANDROID_PLATFORM` | 可选 | 平台目录名，如 `android-35`；默认取 `platforms` 下版本号最大的一个 |
| `JAVA_HOME` | 可选 | JDK 17+ 根目录；未设置时使用 PATH 里的 `java` / `javac` / `keytool` |
| `PYTHON` | 可选 | Python 3 可执行文件；默认依次找 `python3`、`python` |

「0. 环境检查」阶段会逐项校验，缺 SDK、缺 build-tools、缺平台或缺 JDK/Python 时都会打印明确的错误和补法后退出，不会跑到一半才失败。

脚本会依次：同步 H5 → `aapt2 compile/link` → `javac` → `d8` → 追加 `classes.dex` 与 `assets/www` → `zipalign -p 4` → `apksigner sign`（首次自动生成 `android/debug.keystore`，密码 `focuspet`）→ 校验，产物为 `FocusPet-v1.0.apk`。

### 目录结构

```
focuspet/
├── index.html / styles.css / app.js / pet.js   # H5 界面与全部玩法逻辑
├── icons/                                      # 应用图标（H5 + mipmap 共用）
├── docs/screenshots/                           # README 展示截图
├── android/
│   ├── AndroidManifest.xml
│   ├── java/com/focuspet/tomato/
│   │   ├── MainActivity.java      # WebView 外壳、闹钟/常亮调度；通知一律委托 NotificationHelper
│   │   ├── TimerBridge.java       # JS ↔ 原生（scheduleAlarm / cancelAlarm / notify / vibrate / awake / toast）
│   │   ├── AlarmReceiver.java     # 闹钟到点 → 亮屏 + 通知
│   │   └── NotificationHelper.java # 通知渠道、内容与编号（1001–1003 环形自增，最多并存 3 条）+ 启动时清理残留提醒
│   └── res/                        # 图标、颜色、主题、通知小图标
├── tools/
│   ├── GenIcon.java               # Java2D 生成各密度图标
│   ├── pack.py                    # 往 APK 里追加 dex 与 assets
│   ├── _probe.html                # 布局自检（390×844 iframe 溢出检测）
│   ├── _test.html                 # 玩法冒烟测试（24 项断言）
│   ├── CropShots.java             # 截图裁切成手机宽度（docs 用）
│   ├── gh_push.py                 # 走 Git Data API 推快照（github.com:443 不通时可用）
│   └── gh_release.py              # 建 Release 并上传 APK asset
├── build.sh                        # 手工构建 APK
└── push.sh                         # 一键推到自己的 GitHub 仓库
```

---

## 六、已知限制

- 头像/宠物是手写 SVG，没有位图素材，所以包体极小；换宠物只是换配色与耳朵/口鼻形状。
- 备份在安卓端只能「复制文本」，不会写文件（WebView 沙箱限制）；只有用电脑浏览器打开 `index.html` 时导出才会下载 `.json`。
- 桌面浏览器也能打开 `index.html` 玩，但到点提醒只有页面内的提示音，没有系统通知。
- 应用被系统「强行停止」后，已排定的闹钟会被清除，重新打开 App 恢复计时即可。
