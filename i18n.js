/* ============================================================
 * i18n.js — 番茄宠物 文案表 / 语言切换 / 字号档位  FocusPet
 *
 * 只做三件事，不引任何第三方库：
 *   1. 语言表：I18N.zh / I18N.en 两棵树，键是语义化的（focus.start 这种），
 *      界面文案一律从表里取（T('key', {变量})），代码里不再直接写中文文案。
 *   2. 语言相关的格式：日期（月日 / 年月 / 星期）与时长（分钟 / 小时 / 天）
 *      随语言切换；数据本身（任务标题、记账理由、宠物名）不翻译。
 *   3. 显示偏好：语言（跟随系统 / 中文 / English）与字号档位（标准 / 较大 / 最大），
 *      存在独立的 focuspet.prefs.v1 里 —— 不进主存档，不占存档结构版本。
 *
 * 原生 DOM 的静态文案走属性：
 *   data-i18n="key"        写 textContent
 *   data-i18n-aria="key"   写 aria-label
 *   data-i18n-title="key"  写 title
 *   data-i18n-ph="key"     写 placeholder
 *
 * 引入顺序：i18n.js → pet.js → stats.js → app.js
 * ============================================================ */
'use strict';

/* ------------------------------------------------------------
 * 1. 语言表
 * ---------------------------------------------------------- */
const I18N = {
  zh: {
    /* ---- 应用 / 导航 ---- */
    app: { name: '番茄宠物', title: '番茄宠物 · FocusPet', tagline: 'FOCUS · PET', offline: '番茄宠物 v1.1 · 本地离线运行' },
    a11y: { skip: '跳到主内容' },
    nav: { focus: '专注', tasks: '任务', pet: '宠物', shop: '商店', me: '我的', aria: '主导航' },
    top: { mat: '小屋木料', points: '积分' },

    /* ---- 专注页 ---- */
    focus: {
      immExit: '退出沉浸', immExitAria: '退出沉浸模式',
      greet0: '还没睡？先专注一小会儿吧',
      greet1: '早上好，今天从第一个番茄开始',
      greet2: '中午好，吃饱再干活',
      greet3: '下午好，来一段心流吧',
      greet4: '晚上好，收个尾就休息',
      greet5: '夜深了，专注完早点睡',
      streak: '🔥 连续 {n} 天 · 今日 {m} 个番茄',
      streakFirst: '🔥 今天开始第一天 · 今日 {m} 个番茄',
      chipsAria: '计时模式',
      durAria: '本轮时长（分钟）',
      durMinus: '缩短本轮时长', durPlus: '延长本轮时长',
      minUnit: '分',
      durHint: '{name} · {min}–{max}',
      durHintLock: '本轮 {n} 分 · 改动下一轮生效',
      dialAria: '番茄钟计时',
      stateReady: '准备开始', stateFocus: '专注中', stateBreak: '休息中',
      statePaused: '已暂停', stateRest: '随时休息',
      immTaskFree: '自由专注', immTaskHint: '当前任务 · 结束会记在这一条上',
      reset: '重置', resetAria: '重置当前计时',
      skip: '跳过', skipAria: '跳过当前阶段',
      start: '开始专注', startBreak: '开始休息', pause: '暂停', resume: '继续',
      fmDone: '今日已完成', fmNext: '下一段',
      fmNextVal: '{name} {n} 分',
      fmTodayVal: '{d} / {g} 个',
      stripPomo: '今日番茄', stripMin: '专注时长', stripPts: '今日积分',
      stripMinVal: '{n} 分',
      secTask: '当前任务', allTasks: '全部任务 ›',
      pickAria: '选择要专注的任务',
      pickHint: '正在专注',
      pickTitleFree: '未选择任务（自由专注）',
      pickTask: '正在专注 · 已投入 {d} / 预计 {e} 个番茄',
      goalTitle: '今日目标', goalBonus: '达成目标额外奖励 +20 分',
      goalAdjust: '调整目标', goalAria: '今日目标进度',
      roundAria: '本轮进度', roundVal: '第 {i} / {n} 轮',
      titleTpl: '{clock} · {mode}'
    },

    /* ---- 任务页 ---- */
    tasks: {
      title: '时间任务', sub: '给每件事设定时长，完成后拿积分奖励',
      quickPh: '要专注做什么？', quickAria: '新任务名称', addAria: '添加任务',
      filtersAria: '任务筛选',
      fAll: '全部', fActive: '进行中', fDone: '已完成', fArchived: '已归档',
      sort: '排序', sortAria: '排序方式',
      sPrio: '优先级', sCreated: '创建时间', sEst: '预计时长',
      emptyAll: '还没有任务，先写一个吧',
      emptyActive: '进行中的任务清空了，休息一下',
      emptyDone: '今天还没有完成的任务',
      emptyArchived: '归档区是空的',
      pomo: '已投入 {done} 个番茄 / 预计 {est} 个',
      stepBadge: '步骤 {d}/{n}',
      archivedBadge: '已归档',
      checkOnAria: '恢复为进行中', checkOffAria: '标记完成',
      playAria: '开始专注',
      dueOver: '逾期 {n} 天', dueToday: '今天截止', dueTomorrow: '明天截止',
      dueAfter: '后天截止', dueDate: '{m} 月 {d} 日',
      detailTitle: '任务详情',
      detailSub: '创建于 {at}{state} · 已投入 {n} 个番茄',
      stateArchived: ' · 已归档', stateDone: ' · 已完成',
      fieldTitle: '任务名称', fieldTag: '标签（可留空）', tagPh: '学习 / 工作 / 阅读',
      fieldPrio: '优先级', fieldEst: '预计番茄数', fieldDue: '截止日期（可选）',
      clear: '清除', dueNote: '只在列表里标「今天截止 / 逾期 N 天」，过期不扣积分',
      fieldSteps: '子步骤（最多 {n} 个）', stepPh: '加一个子步骤…', stepAddAria: '添加子步骤',
      stepsEmpty: '还没有子步骤，可以拆成最多 {n} 步',
      stepCheckOn: '取消勾选', stepCheckOff: '勾选', stepDelAria: '删除子步骤',
      del: '删除', restore: '恢复', archive: '归档', complete: '完成', save: '保存',
      pickerTitle: '选一个任务', pickerSub: '这一轮专注结束后，这个任务会 +1 个番茄',
      free: '自由专注', freeSub: '不绑定任务', pickerEmpty: '还没有进行中的任务',
      newTask: '新建任务',
      pickerItemSub: '已投入 {d} 个番茄 / 预计 {e} 个',
      goalTitle: '今日目标', goalSub: '今天打算完成几个番茄？达成后有 +20 积分奖励',
      goalOk: '知道了'
    },

    /* ---- 宠物页 ---- */
    pet: {
      title: '我的小宠物',
      sub: '专注赚积分与木料 → 养它、装扮它，把小屋一点点建起来',
      pickAria: '切换查看的宠物', adopt: '领养',
      stageLv: 'Lv.{n}', bondAria: '亲密度',
      hunger: '饱食度', mood: '心情', energy: '精力', clean: '清洁',
      actFeed: '喂食', actPlay: '玩耍', actPet: '抚摸', actBath: '洗澡',
      hutTitle: '小屋建造', decoTitle: '小屋布置', wardrobe: '衣柜 · 穿戴中',
      toShop: '去商店 ›', profile: '它的小档案',
      daysLabel: '陪伴天数', fedLabel: '累计投喂', focusLabel: '一起专注', likeLabel: '它最喜欢',
      daysVal: '{n} 天', fedVal: '{n} 次', focusVal: '{n} 个番茄',
      likeDog: '飞盘 + 磨牙骨', likeCat: '毛线球 + 小鱼干',
      unwearAll: '全部脱下', noWear: '还没给它打扮过，去商店挑一件吧',
      slotNeck: '颈部', slotHead: '头部', slotEyes: '眼睛',
      adoptTitle: '再养一只',
      adoptSub: '两只各自有饱食度 / 心情 / 精力 / 清洁，会各自在屋里活动；积分与木料仍然只有一份',
      catName: '小猫', catDesc: '傲娇又黏人', dogName: '小狗', dogDesc: '热情小跟班',
      fur: '毛色', fur0: '奶油', fur1: '银灰', fur2: '墨黑', fur3: '橘色',
      nameLabel: '它叫什么', thinkAgain: '再想想', adoptOk: '领养它',
      petSetTitle: '宠物设置',
      petSetSub: '改的是现在在屋里的这只（{name}）；换名字、换毛色，随时都可以',
      typeLabel: '宠物类型（切换不会清空数据）', cancel: '取消', save: '保存',
      thenHint: '它', current: '现在的它', monthEnd: '月末时的它（自动留存）',
      stageLost: '阶段未留存 · 等级按累计专注分钟推算',
      defaultCat: '团子', defaultDog: '豆豆'
    },

    /* ---- 商店页 ---- */
    shop: {
      title: '宠物商店', sub: '用专注赚来的积分，换它开心的样子',
      myPoints: '我的积分', todayEarn: '今日已赚',
      tabsAria: '商品分类', listAria: '商品列表',
      catFood: '食物', catToy: '玩具', catWear: '服饰', catBag: '背包',
      worn: '已穿戴', buyAgain: '再买一件 · {p}', price: '{p}',
      bagEmpty: '背包空空的<br>去商店囤点货吧',
      takeOff: '脱下', wear: '穿戴', feedIt: '喂食', playIt: '玩耍',
      buyTitle: '喂点什么好呢',
      buySub: '食物可以在「商店 · 食物」里囤货 · 背包共 {n} 件',
      hold: '持有 {n} 个 · {desc}', feedItBtn: '喂它', buyBtn: '{p} 买', close: '关闭'
    },

    /* ---- 我的页 ---- */
    me: {
      title: '我的', sub: '数据都在本机，不上传任何服务器',
      warnTitle: '⚠️ 存档提醒',
      lvLine: '{title} · Lv.{lv}', focusTotal: '累计专注 {n} 分钟',
      signed: '已签到', nextLevel: '距离下一级', needMin: '还需 {n} 分钟',
      lvAria: '等级进度',
      signBtn: '每日签到 +{p}', signDone: '今日已签到 · 连续 {n} 天',
      signStreak: '🔥 连续 {n} 天', signBroken: '🔥 已断签（上次 {n} 天）',
      overview: '数据总览',
      sPomo: '累计番茄', sMin: '累计专注', sStreak: '最长连续', sTasks: '完成任务',
      unitMin: '分', unitDay: '天',
      achTitle: '成就与里程碑', bookTitle: '年鉴 · 回忆', statsTitle: '专注统计', logsTitle: '最近记录',
      settings: '设置',
      setDur: '时长设置', setDurSub: '专注 {f} · 短休 {s} · 长休 {l}',
      setImm: '沉浸模式', setImmSub: '开始专注后自动进入，只留圆环与当前任务',
      setImmAria: '开始专注后自动进入沉浸模式',
      setSound: '声音提醒', setSoundSub: '结束时的提示音', setSoundAria: '声音提醒',
      setVibrate: '震动反馈', setVibrateSub: '手机支持时生效', setVibrateAria: '震动反馈',
      setLive: '小屋动态', setLiveSub: '宠物在屋里走动、打盹；系统「减少动画」时自动静止',
      setLiveAria: '小屋动态',
      setPet: '宠物设置', setPetSub: '{n} 只 · 现在是 {name}',
      setDeco: '季节与布置', setDecoSub: '{sea} · {weather} · {wall}',
      setExport: '导出备份', setExportSub: '安卓走系统分享，网页版下载 .json',
      setImport: '导入备份', setImportSub: '粘贴备份文本，会先校验再恢复',
      setSnap: '恢复历史快照', setSnapSub: '自动保留最近 3 份，回退误操作',
      setClear: '清空所有数据', setClearSub: '删除全部记录与存档，不可恢复',
      setDisplay: '显示与语言', setDisplaySub: '{lang} · {fs}',
      setSchedule: '预约专注', setScheduleSub: '到点用系统闹钟提醒，可选今天 / 明天',
      setNudge: '温和提醒', setNudgeSub: '连续两天没有番茄时，晚上轻声提醒一次，可关掉',
      setNudgeAria: '温和提醒',
      logFree: '自由专注', logBreak: '休息', noLogs: '还没有记录',
      logSub: '{at} · {n} 分钟'
    },

    /* ---- 预约专注 ---- */
    sch: {
      title: '预约专注',
      sub: '到点由系统闹钟提醒，通知上有「开始」，一点就进这一轮专注',
      day: '哪一天', today: '今天', tomorrow: '明天',
      time: '几点', timeAria: '预约开始时间',
      none: '还没有预约',
      hint: '只留一条预约：再设一次会替换掉上一条。',
      save: '预约', clear: '取消预约', start: '开始',
      atToday: '今天 {t}', atTomorrow: '明天 {t}',
      past: '这个时间已经过了，换一个或选明天',
      set: '已预约：{when}',
      off: '已取消预约',
      once: '到点提醒一次；点「开始」后这条预约就清掉',
      exactMissing: '系统还没给精确闹钟权限，到点可能晚几分钟',
      started: '预约的专注开始了'
    },

    /* ---- 每周节奏建议 ---- */
    rhythm: {
      title: '这周的节奏',
      sub: '只看最近两周的记录，给一条能直接做的调整',
      none: '还没有足够的记录。先完成 1 个番茄，两周后这里会给出属于你的节奏。',
      weak: '你可能断在{wd}：那天平均 {n} 个番茄，其它天 {b} 个。',
      dropSuffix: '把当天的目标先设成 {g} 个试试。',
      holdSuffix: '那天就按 {g} 个安排，不用追平其它天。',
      drop: '最近 7 天比前 7 天少了 {d} 个番茄。把日目标从 {g0} 个调到 {g} 个，先稳住再往上加。',
      steady: '近两周平均每天 {a} 个番茄，最稳的是{wd}（那天平均 {n} 个）。把目标保持在 {g} 个刚好。',
      meta: '近 {n} 天 {p} 个番茄 · 日均 {a} 个'
    },

    /* ---- 温和提醒 ---- */
    nudge: {
      title: '小提醒',
      body: '这两天没有番茄，它一直都在。想回来的时候，从 1 个番茄开始就好。',
      sub: '不是要求，只是一声招呼。可以随时关掉。',
      dismiss: '今天先不看',
      off: '已关掉温和提醒',
      on: '已打开温和提醒'
    },

    /* ---- 首次引导（3 屏，可跳过；第 3 屏才选宠物类型与名字） ---- */
    onb: {
      skip: '跳过', next: '下一步', back: '上一步',
      step: '第 {i} / {n} 屏',
      s1Title: '专注 25 分钟，就是一个番茄',
      s1Body: '挑一件事，点「开始专注」。计时走完，这一颗番茄就算完成，中间的休息也是流程的一部分。',
      s2Title: '番茄换积分和木料',
      s2Body: '每完成一个番茄都会得到积分与木料：积分换食物、玩具和衣服，木料一件件把屋子建起来。',
      s2Local: '所有数据只存在这台手机里，不上传任何服务器。',
      s3Title: '选一只陪着你的它',
      s3Body: '它会陪你专注、慢慢长大。名字和样子之后随时能改。'
    },

    /* ---- 空状态：一句说明 + 一个下一步 ---- */
    empty: {
      focus: '今天还没有番茄。第一段从 25 分钟开始，它会一直陪着你。',
      focusBtn: '开始第一个番茄',
      ach: '还没有解锁成就。完成第一个番茄，这里就会亮起第一枚。',
      achBtn: '去专注',
      hut: '小屋还是空的。完成番茄就有木料，先建第一件家当吧。',
      hutBtn: '去赚木料',
      logs: '还没有专注记录。完成一个番茄，这里会写下第一条。',
      logsBtn: '去专注'
    },

    /* ---- 成就 / 年鉴 ---- */
    ach: {
      pop: '成就达成', popMore: ' · 还有 {n} 个',
      backfill: '补记', backfillFull: '补记 · 时间不详',
      status: '状态', progress: '进度', gotAt: '达成时间',
      on: '已达成', off: '进行中', progressAria: '达成进度',
      cur: ' · 进度 {cur} / {need}', done: ' · 已达成',
      cat: {
        first: '第一次', pomo: '累计番茄', streak: '连续天数',
        day: '单日专注', hut: '建屋进度', pet: '宠物成长'
      },
      n: {
        firstFocus: '第一颗番茄', firstBuild: '第一件家当', firstShop: '第一次逛街', firstSign: '第一次签到',
        pomo10: '十颗番茄', pomo50: '五十颗番茄', pomo200: '两百颗番茄',
        streak3: '三日不断', streak7: '七日成习', streak30: '三十日长跑',
        day120: '单日两小时', day8: '单日八颗',
        hut5: '主屋落成', hut12: '小屋满堂',
        petGrown: '长大一岁', petBond: '挚友期'
      },
      d: {
        firstFocus: '完成第一个番茄，专注从这一刻开始',
        firstBuild: '在小屋里建成第一件物件',
        firstShop: '在宠物商店买下第一件东西',
        firstSign: '在「我的」里签到一次',
        pomo10: '累计完成 10 个番茄',
        pomo50: '累计完成 50 个番茄',
        pomo200: '累计完成 200 个番茄，把专注变成习惯',
        streak3: '连续 3 天都有专注记录',
        streak7: '连续 7 天都有专注记录',
        streak30: '连续 30 天都有专注记录',
        day120: '一天之内专注满 120 分钟',
        day8: '一天之内完成 8 个番茄',
        hut5: '主屋的 5 件全部建成',
        hut12: '12 件物件全部建成，小屋再也没有空地',
        petGrown: '宠物进入成年期（亲密度 260）',
        petBond: '亲密度达到 500，成为彼此的挚友'
      }
    },
    book: {
      title: '年鉴 · 回忆', sub: '一个月一页，把坚持留下的痕迹摊开来看',
      prev: '上一个月', next: '下一个月',
      current: '这个月正在发生', review: '回看',
      emptyTitle: '这个月还是一片留白',
      emptyBody: '没有专注记录，也没有新建成或解锁的东西。<br>留白也是回忆的一部分，翻到别的月份看看吧。',
      foot: '按天记录保留最近 400 天，更早的月份会显示为留白。',
      pomos: '个番茄', activeDays: '活跃天', focus: '专注',
      best: '最好的一天 · {at}　合计 {total}', bestNone: '这个月还没有番茄',
      bestFmt: '{m} 月 {d} 日 · {p} 个番茄 · {n} 分钟',
      builtSec: '建成 / 解锁', achSec: '这个月的成就', petSec: '那时的它',
      noBuilt: '这个月没有新建成的东西', noAch: '这个月没有新的成就',
      open: '打开年鉴', recentAria: '最近几个月',
      monthChip: '{m} 月', hourUnit: '小时',
      previewPomo: '{label} · {n} 个番茄',
      previewSub: '{dur}专注 · 活跃 {days} 天',
      previewBest: ' · 最好的一天 {d} 日（{n} 个）',
      more: '已经留下 {n} 个月的记录，可以按月翻回去看。',
      first: '每过一个月，这里就会多一页可以翻回去的回忆。',
      heatAria: '{label}专注热力图',
      heatTip: '{key} · {p} 个番茄',
      heatMin: ' · {m} 分钟'
    },

    /* ---- 抽屉 / 弹窗 ---- */
    sheet: {
      sheetAria: '弹出面板',
      cancel: '取消', close: '关闭', done: '完成', ok: '知道了', confirm: '确认',
      durTitle: '时长设置', durSub: '专注页也能直接步进调整；改变从下一轮开始生效',
      durFocus: '专注时长（分钟 15–90）', durShort: '短休息（分钟 3–15）', durLong: '长休息（分钟 10–30）',
      durEvery: '每几个番茄进入长休息',
      autoNext: '结束后自动开始下一段', autoNextSub: '专注完直接进休息，反之亦然',
      autoNextAria: '结束后自动开始下一段',
      displayTitle: '显示与语言', displaySub: '语言跟随系统时，换系统语言 App 也跟着换',
      langLabel: '语言', langSys: '跟随系统', langZh: '简体中文', langEn: 'English',
      fsLabel: '字号', fsStd: '标准', fsLg: '较大', fsXl: '最大',
      fsNote: '字号走 M3 字号阶梯整体放大，与系统字体缩放叠加；调完各页面都不会裁切。',
      langCur: '当前语言：{name}',
      backTitle: '数据备份',
      backAndroid: '已调起系统分享，可发送到微信 / 邮件 / 网盘。下面的文字是同内容备份，长按全选也能复制。',
      backWeb: '已下载 json 文件。下面的文字是同内容备份，长按全选复制可存进备忘录。',
      shareAgain: '再分享一次', copyAll: '复制全部',
      copied: '已复制到剪贴板 ✅', copyManual: '长按文本框全选后复制',
      impTitle: '导入备份', impSub: '把之前复制的那段备份文字整段粘贴进来。',
      impPlaceholder: '{"points":120,"pet":{...}}',
      impOk: '恢复进度', impPasteFirst: '先粘贴备份内容',
      impProblems: '这份备份有 {n} 处问题，未做任何改动：',
      impWarns: '其它提示：',
      impOkWarn: '导入成功（自动修正了 {n} 处问题）', impOkClean: '导入成功，进度已恢复',
      snapTitle: '历史快照',
      snapEmpty: '还没有快照。每次保存进度时，若距上一份超过 {gap} 分钟，就会自动留一份，最多 {keep} 份。',
      snapSub: '自动保留最近 {keep} 份（每份上限 {kb} KB）。恢复前会先把当前进度也存一份，点错了还能退回来。',
      snapRow: '{at} · {ago}',
      snapMeta: '{kb} KB · {p} 积分 · {n} 个番茄',
      restore: '恢复', drop: '删除', snapDropped: '已删除这份快照', snapGone: '这份快照已经不在了',
      restoreTitle: '恢复到 {at}？',
      restoreSub: '这份快照：{p} 积分 · {n} 个番茄。当前进度会被覆盖，但会先自动留一份快照。',
      restoreOk: '确认恢复', restored: '已恢复到 {at} 的进度',
      broken: '这份快照已损坏，无法恢复',
      untouched: '当前进度没有被改动。',
      agoJust: '刚刚', agoMin: '{n} 分钟前', agoHour: '{n} 小时前', agoDay: '{n} 天前',
      saveFailTitle: '⚠️ 进度没能保存',
      saveFailBody: '应用不会崩溃，但新进度只存在内存里，关掉就没了。建议：<br>1. 先「导出备份」留一份文字；<br>2. 到「恢复历史快照」删掉不要的旧快照腾空间；<br>3. 浏览器无痕模式 / 配额极小时，换普通窗口打开。',
      saveFailExport: '马上导出',
      exactTitle: '让到点提醒更准时',
      exactBody: '系统还没给「番茄宠物」精确闹钟权限，到点提醒可能被推迟几分钟，锁屏时尤其明显。<br>开启「闹钟和提醒」后，每次到点都会准时提醒。',
      exactLater: '先这样', exactGo: '去开启',
      clearTitle: '清空所有数据？',
      clearBody: '将删除本机全部番茄记录、专注时长、积分、任务、宠物状态与商店物品，并清空自动保存的历史快照；计时也会一并停止。清空后无法恢复，建议先做「导出备份」。',
      clearOk: '确认清空',
      onboardTitle: '欢迎来到番茄宠物',
      onboardSub: '专注 25 分钟 → 赚积分 → 养大你的小宠物',
      onboardName: '给它起个名字', onboardStart: '开始养它',
      onboardHello: '我叫{name}，以后请多指教！',
      /* 小屋建造面板 */
      hutUnlockAfter: '建成「{name}」后解锁', hutPrevItem: '前一件',
      hutLackShort: ' · 还差 {n} 木料', hutBuilt: '已建成', hutBuild: '{n} 建造',
      hutLocked: '未解锁',
      hutHintFull: '小屋已经建满啦，好好享受你们的成果',
      hutHintLack: '再攒 {n} 木料就能建「{name}」',
      hutHintReady: '木料够了，可以建「{name}」',
      hutMeta: '累计产出 {total} · 已建成 {done}/{n}',
      hutPerks: '小屋加成', hutPerksNone: '还没有加成，先建第一件吧',
      hutFoot: '每个番茄产出 2–4 木料（专注越久越多），只用来建小屋，和积分分开算。全屋 {total} 木料，扩建件建成后小屋会横向长出新的分区。',
      /* 小屋布置面板 */
      decoAuto: '按月份自动', decoManual: '手动', decoOpen: '布置 · 换风格',
      decoNote: '墙面 / 地板 / 窗饰只换外观，不给任何数值加成；买过的随时能换回来。',
      decoUsing: '使用中', decoPutOn: '换上', decoCount: '{n} 款 · 纯外观',
      decoSub: '{emoji} {sea}（按月份自动）· 今天{wx} · 换风格只用积分，不给数值加成',
      decoWeather: '天气', decoWeatherLabel: '天气（氛围）'
    },

    /* ---- 内容目录（商店 / 小屋 / 装饰 / 季节 / 天气 / 阶段 / 称号 / 优先级 / 模式） ---- */
    content: {
      mode: { focus: '专注', short: '短休', long: '长休' },
      modeRest: '休息',
      prio: { high: '高', mid: '中', low: '低' },
      prioNone: '中',
      stage: { 0: '幼崽期', 1: '少年期', 2: '成年期', 3: '挚友期' },
      title: {
        0: '专注学徒', 1: '时间猎手', 2: '心流新手', 3: '番茄工匠', 4: '静默行者',
        5: '深度专注者', 6: '专注大师', 7: '心流宗师', 8: '时间领主', 9: '番茄之神'
      },
      season: { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' },
      seasonTip: {
        spring: '窗外抽了新芽', summer: '日头把墙晒得发亮',
        autumn: '风把叶子吹到窗台', winter: '窗上结了一层薄霜'
      },
      weather: { auto: '跟随日期', clear: '晴', rain: '雨', snow: '雪' },
      weatherShort: { auto: '跟随', clear: '晴', rain: '雨', snow: '雪' },
      weatherDesc: {
        auto: '按今天的日期决定', clear: '窗外干干净净',
        rain: '玻璃上挂着小水痕', snow: '雪粒慢慢往下飘'
      },
      zone: { main: '主屋', bay: '窗边一角', yard: '后院' },
      decoKind: { wall: '墙面', floor: '地板', win: '窗饰', season: '季节' },
      deco: {
        wall: { warm: ['暖沙墙', '小屋原本的样子'], mint: ['薄荷墙', '像把春天刷在墙上'], stripe: ['细条纹墙', '一条一条，很有秩序'] },
        floor: { wood: ['原木地板', '踩上去有点暖'], stone: ['青石板', '凉一点，稳一点'], tatami: ['榻榻米', '铺开就是一片草色'] },
        win: { plain: ['素窗', '什么也不挂，看得最远'], curtain: ['薄纱窗帘', '风一吹就轻轻动'], blind: ['木质百叶', '把光切成一条条'] }
      },
      shop: {
        apple: ['苹果片', '清爽小零嘴'], fish: ['小鱼干', '最基础的口粮'], bone: ['磨牙骨', '越啃越开心'],
        milk: ['温牛奶', '饱腹又提神'], can: ['肉罐头', '香到打滚'], pudding: ['布丁蛋糕', '甜食就是快乐'],
        steak: ['豪华牛排', '一顿顶一天'],
        balloon: ['小气球', '轻飘飘的快乐'], yarn: ['毛线球', '滚来滚去停不下'], wand: ['逗猫棒', '蹦跶半小时'],
        frisbee: ['飞盘', '跑到喘气也开心'], puzzle: ['益智宝箱', '聪明宠物的最爱'],
        bell: ['铃铛项圈', '走路叮当响'], collar: ['红色项圈', '经典款，显白'], scarf: ['蓝围巾', '冬天也要暖'],
        necklace: ['紫水晶链', '贵气逼人'], bow: ['蝴蝶结', '甜妹必备'], cap: ['鸭舌帽', '街头小酷仔'],
        partyhat: ['生日帽', '每天都是纪念日'], crown: ['小皇冠', '你家的主子'], glasses: ['墨镜', '气场全开']
      },
      hut: {
        lamp: ['暖光地灯', '夜里也有光陪着你', '夜间心情衰减 -20%', '地灯暖暖的，屋里一下亮了起来', '这盏灯好暖和～'],
        rug: ['棉绒地毯', '踩上去软软的', '心情衰减 -6%', '地毯软软的，趴着最舒服', '我要在地毯上打个滚'],
        plant: ['窗边盆栽', '屋里也有点绿意', '清洁衰减 -15%', '叶子被风吹得晃了晃', '这盆草闻起来清清凉凉的'],
        shelf: ['木作书架', '把读过的书摆上去', '每次专注 +1 积分', '书架上有几本你翻旧的书', '上面的书…我能啃吗？'],
        art: ['墙面挂画', '墙上也有了风景', '完成专注心情 +2', '画里是你们一起看过的夜色', '这幅画好像我们的小屋'],
        bay: ['窗边一角', '把墙往窗外扩出一段，多一扇落地窗', '精力衰减 -10%', '这一角晒得到光，风也进得来', '这里能看到更远的夜色'],
        cushion: ['窗边软垫', '晒着光打盹的位置', '精力衰减再 -10%', '垫子被晒得暖烘烘的', '我要在这睡到天亮'],
        desk: ['小书桌', '摊开书本的角落，你忙它就在旁边', '每次专注 +1 积分', '桌上摊着你没看完的那一页', '你写你的，我趴我的'],
        yard: ['后院围栏', '推开侧门就是一小块草地', '清洁衰减 -5%', '篱笆外是草和风', '外面好大！我能跑吗？'],
        bench: ['后院长椅', '干完活一起坐会儿', '心情衰减再 -6%', '木椅被晒得温温的', '这个位置刚刚好'],
        pond: ['后院水塘', '一小汪水，映得出月亮', '清洁衰减再 -5%', '水面上有月亮的碎片', '水里有个我，脏兮兮的'],
        lantern: ['后院串灯', '一串小灯，天黑就亮', '夜间心情衰减再 -10%', '一串小灯在风里轻轻晃', '晚上坐这儿最舒服']
      },
      perkFocus: '专注 +{n} 积分', perkMood: '完成专注心情 +{n}',
      perkMoodDecay: '心情衰减 -{p}', perkNightDecay: '夜间心情衰减 -{p}',
      perkCleanDecay: '清洁衰减 -{p}', perkEnergyDecay: '精力衰减 -{p}',
      thanks: '谢谢你给我建的新家'
    },

    /* ---- 提示 / 错误 ---- */
    notify: {
      focusTitle: '专注完成 🍅',
      focusBody: '起来活动一下，{name}在等你投喂 🐾',
      breakTitle: '休息结束 ☕',
      breakBody: '准备好再来一个番茄了吗？',
      schedTitle: '该专注了 🍅',
      schedBody: '预约的时间到了 · 点「开始」直接进入这一轮',
      petFallback: '宠物'
    },
    toast: {
      pausedFirst: '先暂停当前计时',
      skipped: '已跳过本次专注（不计分）',
      enterImm: '已进入沉浸模式 · 点右上角「退出沉浸」回来',
      exitImm: '已退出沉浸模式',
      resetTimer: '已重置当前计时',
      durMax: '{name}最长 {n} 分钟', durMin: '{name}最短 {n} 分钟',
      durNext: '下一轮起 {n} 分钟（本轮仍按 {m} 分钟走）',
      breakOver: '休息结束，准备好再专注一次吗？',
      autoNext: '{gain}已自动开始{mode} {clock}',
      autoGain: '+{n} 积分 · ',
      again: '又开了 {n} 分钟专注',
      nativePaused: '已在通知栏暂停 · 点「继续」接着走',
      nativeResumed: '已从通知栏继续计时',
      nativeEnded: '已在通知栏结束本轮（不计分）',
      exactBack: '开启后回到 App，闹钟会自动重排',
      saveTight: '存储空间紧张，已清理历史快照后保存成功',
      petTired: '它太累了，让它休息一会儿吧',
      petHugged: '它已经在你怀里了，{n} 秒后再摸摸',
      bath: '{name} 洗得香香的（清洁 +40，心情 -3）',
      noFood: '背包里没有这个了',
      ate: '{name} 吃掉了{food} {emoji}',
      unwearAll: '已经全部脱下',
      nowHome: '现在是 {name} 在屋里',
      petMax: '最多养 {n} 只啦',
      adopted: '领养成功：{name} 搬进小屋了',
      decoOwned: '这款还没买，先攒积分吧',
      decoBuyShort: '还差 {n} 积分，再专注一会儿吧',
      decoBought: '已换上{emoji} {name}',
      decoSet: '已换上{name}',
      weatherAuto: '天气跟随日期', weatherSet: '天气已切到{name}',
      built: '建好了：{name}', builtExtend: '扩建完成：{name} · 左右滑动看看新的空间',
      builtAlready: '这件已经建好了', buildOrder: '先建「{name}」吧，屋子要一步步来',
      hutFull: '小屋已经建满了', matShort: '木料还差 {n} 个，再专注几个番茄吧',
      emptyTask: '先写点什么吧', taskAdded: '任务已添加',
      taskDone: '任务完成 +5 积分 · 明天自动进归档',
      taskUndone: '已恢复为进行中', taskUnarchived: '已从归档恢复到进行中',
      taskClosed: '这条任务已经完成了',
      bindRunning: '已绑定到正在专注的计时：{title}',
      bindLater: '这段休息结束后就专注这个任务',
      focusStart: '开始专注：{title}',
      taskDeleted: '任务已删除', taskArchived: '已归档，可在「已归档」里找回', taskRestored: '已恢复到进行中',
      taskEmptyName: '名称不能为空', saved: '已保存',
      stepsMax: '子步骤最多 {n} 个',
      signedToday: '今天已经签到过啦',
      signOk: '签到成功 +{p} 积分', signBonus: '（连续 {n} 天加成 +{bonus}）',
      wore: '已为 {name} 穿上{item}', tookOff: '已脱下{item}',
      toyTired: '它太累了，先歇歇', toyPlay: '${name} 玩得很开心（心情 +{mood}）',
      buyShort: '还差 {n} 积分，再专注一会儿吧', bought: '已购买 {emoji} {name}',
      immToggleOn: '开始专注后会进入沉浸模式', immToggleOff: '开始专注后保持完整界面',
      liveOn: '小屋里的动态已打开', liveOff: '小屋里的动态已关闭，宠物会安静待着',
      langSet: '界面语言已切换到{name}', fsSet: '字号已切到{tier}',
      bindSet: '已绑定任务', bindFree: '已切换为自由专注', updated: '已更新'
    },

    err: {
      storageNoAccess: '无法访问本地存储（{e}），本次进度不会被保存。',
      storageCorrupt: '存档内容损坏（{e}）。原始内容已原样另存到 {key}，未覆盖；建议先「导出备份」留档，再到「恢复历史快照」里找回上一版进度。',
      unknown: '未知错误',
      quota: '本地存储空间已满（localStorage 配额用尽）',
      writeFail: '写入本地存储失败（{e}）',
      noSerialize: '进度里有无法序列化的内容，没能保存'
    },

    /* 导入校验里出现的字段名注解（技术名保持原样，括号里是给用户看的） */
    vField: {
      points: '积分', totalEarned: '累计获得积分', totalFocusMin: '累计专注分钟',
      totalPomodoros: '累计番茄', focus: '专注时长', short: '短休时长', long: '长休时长',
      longEvery: '长休间隔', dailyGoal: '每日目标', hunger: '饱食度', mood: '心情',
      energy: '精力', clean: '清洁', bondTotal: '亲密度', logs: '专注记录',
      ledger: '积分账本', tasks: '任务', schedule: '预约专注', nudge: '温和提醒'
    },

    /* 导入校验：问题（整份拒绝）/ 提示（可自动修正） */
    v: {
      fieldFmt: '{k}（{g}）',
      petBond: '第 {i} 只的亲密度',
      notText: '内容不是文本',
      empty: '内容为空，先把备份文字粘贴进来',
      badJson: '不是合法的 JSON（{e}）',
      notObject: '顶层必须是 JSON 对象（{ … }）',
      noVersion: '没有合法的版本号，按 v0 处理',
      newerVersion: '备份来自更新的版本 v{v}（本机 v{cur}），不认识的字段会被忽略',
      noPets: '缺少 pets（宠物数据）',
      petsNotArray: 'pets 应该是数组',
      noTimer: '缺少 timer（计时器数据）',
      settingsNotObject: 'settings 应该是对象',
      fieldNotArray: '{k} 应该是数组，实际是 {t}',
      dailyBad: 'daily（按天统计）格式异常，会按历史记录重建',
      modeBad: 'timer.mode 取值非法（{v}）',
      notNumber: '{label} 不是有效数字（{v}）',
      clamped: '{label} 为 {v}，超出 {lo}~{hi}，已修正为 {fix}',
      petField: '第 {i} 只的 {k}',
      petEquipBad: '第 {i} 只的配饰格式异常，已清空',
      petsTooMany: '备份里有 {n} 只宠物，最多保留 {max} 只',
      weatherBad: 'settings.weather（天气）取值不认识，已改为跟随日期',
      liveBad: 'settings.livePet（小屋动态）不是布尔值，已按开启处理',
      immBad: 'settings.immersive（沉浸模式）不是布尔值，已按开启处理',
      nudgeFlagBad: 'settings.nudge（温和提醒开关）不是布尔值，已按开启处理',
      durOut: 'settings.{m}（{name}时长）为 {n} 分钟，超出 {min}~{max}，已修正',
      rowsDropped: '{label} 里有 {n} 条记录格式不对，已忽略',
      rowsCapped: '{label} 超过 {n} 条，只保留最新的 {n} 条',
      prioBad: '有 {n} 条任务的优先级无法识别，已按「中」处理',
      dueBad: '有 {n} 条任务的截止日期格式不对，已清空',
      stepsBad: '有 {n} 条任务的子步骤超出 {max} 个或格式不对，已裁剪',
      archivedBad: '有 {n} 条任务没完成却带着归档标记，已按未归档处理',
      hutBad: 'hut（小屋）格式异常，已重置为空屋',
      hutOrder: '小屋的建造记录不连续或含无效项，已按顺序修正',
      hutZone: '小屋的分区与建造进度对不上，已按建造顺序重新推导',
      noPetData: '备份里没有可用的宠物数据，已补一只小猫',
      petDropped: '宠物数据有 {n} 条格式不对，已忽略',
      activePetBad: 'activePet（当前在屋里的宠物）超出范围，已切回第一只',
      decoBad: 'deco（装饰）格式异常，已恢复默认款',
      decoUnknown: '装饰里有不认识的款式，已忽略',
      decoNotOwned: '有墙面 / 地板 / 窗饰还没买过就被使用，已换回默认款',
      achBad: 'ach（成就）格式异常，已按未达成处理',
      achUnknown: '成就里有 {n} 条不认识的记录，已忽略',
      achBadTime: '成就有 {n} 条达成时间不合法，已按「补记」处理',
      bookBad: 'book（年鉴）格式异常，已重置为空',
      bookUnknown: '年鉴里有格式不对的月份，已忽略',
      schedBad: 'schedule（预约专注）格式异常，已清空',
      schedPast: '预约时间 {at} 已经过去，已清空',
      nudgeBad: 'nudge（温和提醒状态）格式异常，已重置'
    },

    /* ---- 言语 / 气泡 ---- */
    say: {
      play: ['再来一次！', '好好玩～', '我还能跑！', '这是我今天最开心的时刻'],
      pet: ['呼噜呼噜…', '再摸一会儿嘛', '就喜欢你这样', '嗯…舒服'],
      hungry: ['肚子饿扁了…', '有小鱼干吗？', '我闻到香味了'],
      happy: ['今天也陪着你专注啦', '你在做事，我就安静趴着', '有你在真好'],
      sad: ['有点无聊…', '能陪我玩一下吗', '你是不是忘了我在等你']
    },
    pair: [
      '{b}凑过去，和{a}挤在了一块儿',
      '{a}：一起晒会儿光？　{b}：好呀',
      '{b}把脑袋搭在{a}身上，谁也不想动',
      '{a}舔了舔{b}的耳朵，{b}假装没发现',
      '{b}：你先睡，我守着。　{a}：……那我也睡'
    ],

    /* ---- 奖励 / 结算 ---- */
    reward: {
      title: '这一轮完成了', titleGoal: '今日目标达成！',
      points: '+{n} 积分', mat: '+{n} 木料 · 小屋建材',
      kDur: '本轮时长', kTask: '绑定任务', kNth: '今天第几个番茄', kStreak: '连续天数',
      durVal: '{n} 分钟', nthVal: '第 {n} 个', streakVal: '{n} 天', streakStart: '从今天开始',
      goalLine: '额外奖励：达成今日目标 +20',
      nextLine: '下一段是 {name}',
      again: '再来一轮', rest: '去休息', hut: '回小屋',
      bLong: '长时段 +8', bMid: '中时段 +4', bTask: '任务绑定 +2',
      bCycle: '四连击 +15', bHut: '小屋加成 +{n}'
    },

    /* ---- 统计区块（stats.js） ---- */
    stats: {
      d7: '7 天', d30: '30 天',
      rangePomo: '近 {n} 天 <b>{p}</b> 个番茄',
      sumLine: '近 {n} 天 {dur} · 完成 {t} 个任务<br>积分 +{pi} / −{po}',
      todayPomo: '今天番茄', avg: ' · 日均 {v}',
      bestDay: '最好的一天', bestAt: ' · {m}/{d}',
      weekTotal: '近 7 天总时长',
      compare: '与上周对比', noData: ' · 暂无数据', prevNone: ' · 上周无记录',
      unitPomo: '个',
      today: '今天', weekday: '周{a}',
      tip: '{key} · {p} 个番茄 · {m} 分钟 · 任务 {t} · 积分 +{pi}/-{po}'
    },

    /* ---- 单位 / 格式 ---- */
    fmt: {
      min: '{n} 分钟', hour: '{n} 小时', hourMin: '{h} 小时 {m} 分',
      pomoOne: '{n} 个番茄', pomoMany: '{n} 个番茄',
      dayOne: '{n} 天', dayMany: '{n} 天', times: '{n} 次',
      hmmStamp: '{h}:{m}', dateTime: '{md} {hm}',
      fullDate: '{y} 年 {m} 月 {d} 日', monthDay: '{m} 月 {d} 日',
      monthLabel: '{y} 年 {m} 月', monthShort: '{m} 月',
      wd: ['一', '二', '三', '四', '五', '六', '日']
    },

    /* ---- 设置：语言 / 字号的名字 ---- */
    langName: { zh: '简体中文', en: 'English' },
    fsName: { std: '标准字号', lg: '较大字号', xl: '最大字号' }
  },

  /* ============================================================
   * English
   * ============================================================ */
  en: {
    app: { name: 'FocusPet', title: 'FocusPet · Pomodoro pet', tagline: 'FOCUS · PET', offline: 'FocusPet v1.1 · runs offline' },
    a11y: { skip: 'Skip to main content' },
    nav: { focus: 'Focus', tasks: 'Tasks', pet: 'Pet', shop: 'Shop', me: 'Me', aria: 'Main navigation' },
    top: { mat: 'Hut wood', points: 'Points' },

    focus: {
      immExit: 'Exit', immExitAria: 'Exit immersive mode',
      greet0: 'Still awake? One short session, then rest',
      greet1: 'Good morning. Start with your first pomodoro',
      greet2: 'Midday. Eat first, then focus',
      greet3: 'Good afternoon. Time for a flow session',
      greet4: 'Good evening. Wrap up and rest',
      greet5: 'It is late. Focus once, then sleep',
      streak: '🔥 {n}-day streak · {m} pomodoros today',
      streakFirst: '🔥 Day one · {m} pomodoros today',
      chipsAria: 'Timer mode',
      durAria: 'Session length in minutes',
      durMinus: 'Decrease session length', durPlus: 'Increase session length',
      minUnit: 'min',
      durHint: '{name} · {min}–{max}',
      durHintLock: '{n} min this round · applies next round',
      dialAria: 'Pomodoro timer',
      stateReady: 'Ready', stateFocus: 'Focusing', stateBreak: 'On break',
      statePaused: 'Paused', stateRest: 'Ready to rest',
      immTaskFree: 'Free focus', immTaskHint: 'Current task · this session is logged here',
      reset: 'Reset', resetAria: 'Reset current timer',
      skip: 'Skip', skipAria: 'Skip current stage',
      start: 'Start focus', startBreak: 'Start break', pause: 'Pause', resume: 'Resume',
      fmDone: 'Done today', fmNext: 'Up next',
      fmNextVal: '{name} {n} min',
      fmTodayVal: '{d} / {g}',
      stripPomo: 'Pomodoros', stripMin: 'Focus time', stripPts: 'Points today',
      stripMinVal: '{n} min',
      secTask: 'Current task', allTasks: 'All tasks ›',
      pickAria: 'Choose a task to focus on',
      pickHint: 'Focusing on',
      pickTitleFree: 'No task (free focus)',
      pickTask: 'Focusing · {d} of {e} pomodoros done',
      goalTitle: 'Daily goal', goalBonus: 'Goal bonus +20 points',
      goalAdjust: 'Adjust goal', goalAria: 'Daily goal progress',
      roundAria: 'Round progress', roundVal: 'Round {i} of {n}',
      titleTpl: '{clock} · {mode}'
    },

    tasks: {
      title: 'Timed tasks', sub: 'Give each task a length, earn points when it is done',
      quickPh: 'What will you focus on?', quickAria: 'New task name', addAria: 'Add task',
      filtersAria: 'Task filter',
      fAll: 'All', fActive: 'Active', fDone: 'Done', fArchived: 'Archived',
      sort: 'Sort', sortAria: 'Sort by',
      sPrio: 'Priority', sCreated: 'Created', sEst: 'Length',
      emptyAll: 'No tasks yet. Add the first one',
      emptyActive: 'No active tasks. Take a break',
      emptyDone: 'Nothing finished today yet',
      emptyArchived: 'The archive is empty',
      pomo: '{done} of {est} pomodoros',
      stepBadge: 'Steps {d}/{n}',
      archivedBadge: 'Archived',
      checkOnAria: 'Mark as active', checkOffAria: 'Mark as done',
      playAria: 'Start focus on',
      dueOver: '{n} days overdue', dueToday: 'Due today', dueTomorrow: 'Due tomorrow',
      dueAfter: 'Due in 2 days', dueDate: '{m}/{d}',
      detailTitle: 'Task details',
      detailSub: 'Created {at}{state} · {n} pomodoros',
      stateArchived: ' · archived', stateDone: ' · done',
      fieldTitle: 'Task name', fieldTag: 'Tag (optional)', tagPh: 'Study / Work / Reading',
      fieldPrio: 'Priority', fieldEst: 'Pomodoros planned', fieldDue: 'Due date (optional)',
      clear: 'Clear', dueNote: 'Only marks “due today / overdue” in the list. Late tasks never cost points',
      fieldSteps: 'Steps (max {n})', stepPh: 'Add a step…', stepAddAria: 'Add step',
      stepsEmpty: 'No steps yet. You can split it into up to {n} steps',
      stepCheckOn: 'Uncheck', stepCheckOff: 'Check', stepDelAria: 'Delete step',
      del: 'Delete', restore: 'Restore', archive: 'Archive', complete: 'Complete', save: 'Save',
      pickerTitle: 'Pick a task', pickerSub: 'This task gains one pomodoro when the session ends',
      free: 'Free focus', freeSub: 'No task bound', pickerEmpty: 'No active tasks',
      newTask: 'New task',
      pickerItemSub: '{d} of {e} pomodoros',
      goalTitle: 'Daily goal', goalSub: 'How many pomodoros today? Reaching it gives +20 points',
      goalOk: 'Got it'
    },

    pet: {
      title: 'My little pet',
      sub: 'Focus to earn points and wood → feed it, dress it, grow the hut room by room',
      pickAria: 'Switch the pet in view', adopt: 'Adopt',
      stageLv: 'Lv.{n}', bondAria: 'Bond',
      hunger: 'Fullness', mood: 'Mood', energy: 'Energy', clean: 'Clean',
      actFeed: 'Feed', actPlay: 'Play', actPet: 'Pet', actBath: 'Bath',
      hutTitle: 'Hut building', decoTitle: 'Hut decor', wardrobe: 'Wardrobe · worn',
      toShop: 'Go shopping ›', profile: 'Pet profile',
      daysLabel: 'Days together', fedLabel: 'Times fed', focusLabel: 'Pomodoros together', likeLabel: 'Favourites',
      daysVal: '{n} days', fedVal: '{n} times', focusVal: '{n} pomodoros',
      likeDog: 'Frisbee + Chew bone', likeCat: 'Yarn ball + Dried fish',
      unwearAll: 'Take all off', noWear: 'Nothing on yet. Pick something in the shop',
      slotNeck: 'Neck', slotHead: 'Head', slotEyes: 'Eyes',
      adoptTitle: 'Adopt another one',
      adoptSub: 'Each pet has its own fullness / mood / energy / clean and moves on its own; points and wood still come in one share',
      catName: 'Cat', catDesc: 'Aloof but clingy', dogName: 'Dog', dogDesc: 'Your eager shadow',
      fur: 'Fur', fur0: 'Cream', fur1: 'Silver', fur2: 'Ink', fur3: 'Ginger',
      nameLabel: 'Name', thinkAgain: 'Not yet', adoptOk: 'Adopt',
      petSetTitle: 'Pet settings',
      petSetSub: 'Changes the pet now in the room ({name}). Rename or refur any time',
      typeLabel: 'Pet type (switching keeps all data)', cancel: 'Cancel', save: 'Save',
      thenHint: 'It', current: 'Current pet', monthEnd: 'Pet at month end (auto saved)',
      stageLost: 'Stage not recorded · level estimated from total focus minutes',
      defaultCat: 'Momo', defaultDog: 'Pippo'
    },

    shop: {
      title: 'Pet shop', sub: 'Spend the points you focused for on a happier pet',
      myPoints: 'My points', todayEarn: 'Earned today',
      tabsAria: 'Item categories', listAria: 'Item list',
      catFood: 'Food', catToy: 'Toys', catWear: 'Outfits', catBag: 'Bag',
      worn: 'Worn', buyAgain: 'Buy another · {p}', price: '{p}',
      bagEmpty: 'Your bag is empty<br>Stock up in the shop',
      takeOff: 'Take off', wear: 'Wear', feedIt: 'Feed', playIt: 'Play',
      buyTitle: 'What shall we eat',
      buySub: 'Stock food up in Shop · Food · {n} items in the bag',
      hold: '{n} owned · {desc}', feedItBtn: 'Feed it', buyBtn: 'Buy {p}', close: 'Close'
    },

    me: {
      title: 'Me', sub: 'Everything stays on this device. No server involved',
      warnTitle: '⚠️ Save warning',
      lvLine: '{title} · Lv.{lv}', focusTotal: '{n} min focused in total',
      signed: 'Signed in', nextLevel: 'Next level in', needMin: '{n} min to go',
      lvAria: 'Level progress',
      signBtn: 'Daily check-in +{p}', signDone: 'Signed in today · {n}-day streak',
      signStreak: '🔥 {n}-day streak', signBroken: '🔥 Streak broken (was {n} days)',
      overview: 'Overview',
      sPomo: 'Pomodoros', sMin: 'Focus time', sStreak: 'Best streak', sTasks: 'Tasks done',
      unitMin: 'min', unitDay: 'd',
      achTitle: 'Achievements', bookTitle: 'Yearbook · memories', statsTitle: 'Focus stats', logsTitle: 'Recent sessions',
      settings: 'Settings',
      setDur: 'Durations', setDurSub: 'Focus {f} · Short {s} · Long {l}',
      setImm: 'Immersive mode', setImmSub: 'Enter after starting focus: only the ring and the task stay',
      setImmAria: 'Enter immersive mode after starting focus',
      setSound: 'Sound', setSoundSub: 'Chime when a session ends', setSoundAria: 'Sound alert',
      setVibrate: 'Vibration', setVibrateSub: 'Works when the phone supports it', setVibrateAria: 'Vibration feedback',
      setLive: 'Room motion', setLiveSub: 'Pet walks and naps; stops when the system asks to reduce motion',
      setLiveAria: 'Room motion',
      setPet: 'Pet settings', setPetSub: '{n} pet(s) · now {name}',
      setDeco: 'Season & decor', setDecoSub: '{sea} · {weather} · {wall}',
      setExport: 'Export backup', setExportSub: 'Share sheet on Android, .json download on the web',
      setImport: 'Import backup', setImportSub: 'Paste a backup; it is validated before restoring',
      setSnap: 'Restore a snapshot', setSnapSub: 'Keeps the latest 3 automatically to undo a slip',
      setClear: 'Erase all data', setClearSub: 'Deletes every record and save. Cannot be undone',
      setDisplay: 'Language & text size', setDisplaySub: '{lang} · {fs}',
      setSchedule: 'Scheduled focus', setScheduleSub: 'A system alarm reminds you; today or tomorrow',
      setNudge: 'Gentle nudge', setNudgeSub: 'Two days without a pomodoro: one quiet evening reminder. Can be turned off',
      setNudgeAria: 'Gentle nudge',
      logFree: 'Free focus', logBreak: 'Break', noLogs: 'No sessions yet',
      logSub: '{at} · {n} min'
    },

    sch: {
      title: 'Scheduled focus',
      sub: 'An alarm fires at that time; the notification has a Start action that opens this session',
      day: 'Day', today: 'Today', tomorrow: 'Tomorrow',
      time: 'Time', timeAria: 'Scheduled start time',
      none: 'Nothing scheduled',
      hint: 'One slot only: scheduling again replaces the previous one.',
      save: 'Schedule', clear: 'Cancel schedule', start: 'Start',
      atToday: 'Today {t}', atTomorrow: 'Tomorrow {t}',
      past: 'That time has already passed. Pick a later time or tomorrow',
      set: 'Scheduled: {when}',
      off: 'Schedule cancelled',
      once: 'One reminder; the slot clears once you start',
      exactMissing: 'Exact alarms are not allowed yet, so it may be a few minutes late',
      started: 'Your scheduled session began'
    },

    rhythm: {
      title: 'Your rhythm this week',
      sub: 'Built from the last two weeks only, so it is one change you can actually make',
      none: 'Not enough records yet. Finish one pomodoro and check back in two weeks.',
      weak: 'You tend to drop on {wd}: {n} pomodoros on average, {b} on other days.',
      dropSuffix: 'Try a goal of {g} for that day.',
      holdSuffix: 'Keep that day at {g}; no need to catch up with the others.',
      drop: 'The last 7 days are {d} pomodoros fewer than the week before. Lower the daily goal from {g0} to {g} and steady it first.',
      steady: 'About {a} pomodoros a day over two weeks; steadiest on {wd} ({n} a day). A goal of {g} fits.',
      meta: '{p} pomodoros in the last {n} days · {a} a day'
    },

    nudge: {
      title: 'A small nudge',
      body: 'Two quiet days. It is still here. Whenever you feel like it, one pomodoro is enough.',
      sub: 'Not a demand, just a hello. Turn it off whenever you want.',
      dismiss: 'Not today',
      off: 'Gentle nudge turned off',
      on: 'Gentle nudge turned on'
    },

    onb: {
      skip: 'Skip', next: 'Next', back: 'Back',
      step: 'Screen {i} of {n}',
      s1Title: 'One 25-minute focus is one tomato',
      s1Body: 'Pick one thing and tap Start. When the timer ends the tomato counts — the breaks are part of the loop too.',
      s2Title: 'Tomatoes earn points and wood',
      s2Body: 'Every finished tomato gives points and wood: points buy food, toys and clothes, wood builds the little house piece by piece.',
      s2Local: 'Everything stays on this phone. Nothing is uploaded.',
      s3Title: 'Pick the one that stays with you',
      s3Body: 'It focuses with you and grows along the way. Name and look can be changed any time.'
    },

    empty: {
      focus: 'No tomato yet today. Start the first 25 minutes — it stays with you.',
      focusBtn: 'Start the first tomato',
      ach: 'No achievement unlocked yet. Your first tomato lights up the first badge.',
      achBtn: 'Go focus',
      hut: 'The house is still empty. Finish a tomato to earn wood, then build the first piece.',
      hutBtn: 'Earn wood',
      logs: 'No focus records yet. The first finished tomato shows up here.',
      logsBtn: 'Go focus'
    },

    ach: {
      pop: 'Achievement', popMore: ' · {n} more',
      backfill: 'Backfilled', backfillFull: 'Backfilled · date unknown',
      status: 'Status', progress: 'Progress', gotAt: 'Unlocked',
      on: 'Unlocked', off: 'In progress', progressAria: 'Achievement progress',
      cur: ' · {cur} / {need}', done: ' · unlocked',
      cat: {
        first: 'Firsts', pomo: 'Pomodoros', streak: 'Streaks',
        day: 'Single day', hut: 'Hut progress', pet: 'Pet growth'
      },
      n: {
        firstFocus: 'First pomodoro', firstBuild: 'First furniture', firstShop: 'First shopping trip', firstSign: 'First check-in',
        pomo10: 'Ten pomodoros', pomo50: 'Fifty pomodoros', pomo200: 'Two hundred pomodoros',
        streak3: 'Three days in a row', streak7: 'Seven days in a row', streak30: 'Thirty day run',
        day120: 'Two hours in a day', day8: 'Eight in a day',
        hut5: 'Main room done', hut12: 'Hut complete',
        petGrown: 'One year older', petBond: 'Best friends'
      },
      d: {
        firstFocus: 'Finish your first pomodoro; focus starts here',
        firstBuild: 'Build the first item in the hut',
        firstShop: 'Buy the first thing in the pet shop',
        firstSign: 'Check in once on the Me page',
        pomo10: 'Finish 10 pomodoros in total',
        pomo50: 'Finish 50 pomodoros in total',
        pomo200: 'Finish 200 pomodoros and make focus a habit',
        streak3: 'Focus on 3 days in a row',
        streak7: 'Focus on 7 days in a row',
        streak30: 'Focus on 30 days in a row',
        day120: 'Focus 120 minutes within one day',
        day8: 'Finish 8 pomodoros within one day',
        hut5: 'All 5 main room items built',
        hut12: 'All 12 items built; no empty space left',
        petGrown: 'Your pet reaches adulthood (bond 260)',
        petBond: 'Bond reaches 500 and you become best friends'
      }
    },
    book: {
      title: 'Yearbook · memories', sub: 'One page per month, the marks your persistence left',
      prev: 'Previous month', next: 'Next month',
      current: 'Happening now', review: 'Review',
      emptyTitle: 'This month is still blank',
      emptyBody: 'No focus records, nothing built or unlocked.<br>A blank page is also a memory. Try another month.',
      foot: 'Daily records keep the latest 400 days; older months show as blank.',
      pomos: 'pomodoros', activeDays: 'active days', focus: 'focus',
      best: 'Best day · {at}　total {total}', bestNone: 'No pomodoros this month',
      bestFmt: '{m}/{d} · {p} pomodoros · {n} min',
      builtSec: 'Built / unlocked', achSec: 'Achievements this month', petSec: 'The pet back then',
      noBuilt: 'Nothing built this month', noAch: 'No new achievements this month',
      open: 'Open yearbook', recentAria: 'Recent months',
      monthChip: '{m}', hourUnit: 'h',
      previewPomo: '{label} · {n} pomodoros',
      previewSub: '{dur} focus · {days} active days',
      previewBest: ' · best day {d} ({n})',
      more: '{n} months kept so far. Flip back any time.',
      first: 'Every month adds one page you can flip back to.',
      heatAria: '{label} focus heatmap',
      heatTip: '{key} · {p} pomodoros',
      heatMin: ' · {m} min'
    },

    sheet: {
      sheetAria: 'Pop-up panel',
      cancel: 'Cancel', close: 'Close', done: 'Done', ok: 'Got it', confirm: 'Confirm',
      durTitle: 'Durations', durSub: 'You can also step the length on the focus page; changes apply from the next round',
      durFocus: 'Focus (minutes 15–90)', durShort: 'Short break (minutes 3–15)', durLong: 'Long break (minutes 10–30)',
      durEvery: 'Long break after this many pomodoros',
      autoNext: 'Start the next stage automatically', autoNextSub: 'Focus flows into a break, and the other way round',
      autoNextAria: 'Start the next stage automatically',
      displayTitle: 'Language & text size', displaySub: 'With “follow system”, the app switches with your system language',
      langLabel: 'Language', langSys: 'Follow system', langZh: '简体中文', langEn: 'English',
      fsLabel: 'Text size', fsStd: 'Standard', fsLg: 'Large', fsXl: 'Largest',
      fsNote: 'Text sizes scale through the M3 type scale and stack with system font scaling. Nothing gets clipped.',
      langCur: 'Current language: {name}',
      backTitle: 'Data backup',
      backAndroid: 'The share sheet is open: send it to chat, mail or drive. The text below is the same backup; select all to copy.',
      backWeb: 'The json file was downloaded. The text below is the same backup; select all and copy it into a note.',
      shareAgain: 'Share again', copyAll: 'Copy all',
      copied: 'Copied to clipboard ✅', copyManual: 'Long-press the box and select all to copy',
      impTitle: 'Import backup', impSub: 'Paste the whole backup text you copied earlier.',
      impPlaceholder: '{"points":120,"pet":{...}}',
      impOk: 'Restore progress', impPasteFirst: 'Paste the backup first',
      impProblems: 'This backup has {n} problem(s). Nothing was changed:',
      impWarns: 'Other notes:',
      impOkWarn: 'Imported, with {n} auto-fixes', impOkClean: 'Imported. Progress restored',
      snapTitle: 'Snapshots',
      snapEmpty: 'No snapshots yet. A snapshot is saved when the last one is older than {gap} minutes, up to {keep} in total.',
      snapSub: 'Keeps the latest {keep} snapshots (max {kb} KB each). Current progress is saved first, so a mis-tap can be undone.',
      snapRow: '{at} · {ago}',
      snapMeta: '{kb} KB · {p} points · {n} pomodoros',
      restore: 'Restore', drop: 'Delete', snapDropped: 'Snapshot deleted', snapGone: 'That snapshot is gone',
      restoreTitle: 'Restore {at}?',
      restoreSub: 'This snapshot: {p} points · {n} pomodoros. Current progress is overwritten, but a snapshot is saved first.',
      restoreOk: 'Restore it', restored: 'Restored the progress from {at}',
      broken: 'This snapshot is damaged and cannot be restored',
      untouched: 'Current progress was not changed.',
      agoJust: 'just now', agoMin: '{n} min ago', agoHour: '{n} h ago', agoDay: '{n} d ago',
      saveFailTitle: '⚠️ Could not save',
      saveFailBody: 'The app keeps running, but new progress only lives in memory and is lost when you close it. Suggestions:<br>1. Use “Export backup” to keep a text copy;<br>2. Delete old snapshots in “Restore a snapshot” to free space;<br>3. In private mode or with a tiny quota, open it in a normal window.',
      saveFailExport: 'Export now',
      exactTitle: 'Make reminders on time',
      exactBody: 'The system has not granted exact alarm permission to FocusPet, so reminders can be delayed by minutes, especially on the lock screen.<br>Turn on “Alarms & reminders” and every session ends on time.',
      exactLater: 'Not now', exactGo: 'Open settings',
      clearTitle: 'Erase all data?',
      clearBody: 'This deletes every pomodoro record, focus time, point, task, pet state and shop item on this device, clears the automatic snapshots and stops the timer. It cannot be undone, so export a backup first.',
      clearOk: 'Erase everything',
      onboardTitle: 'Welcome to FocusPet',
      onboardSub: 'Focus 25 minutes → earn points → raise your little pet',
      onboardName: 'Give it a name', onboardStart: 'Start raising it',
      onboardHello: 'I am {name}. Nice to meet you!',
      hutUnlockAfter: 'Unlocks after building “{name}”', hutPrevItem: 'the previous item',
      hutLackShort: ' · {n} wood short', hutBuilt: 'Built', hutBuild: 'Build {n}',
      hutLocked: 'Locked',
      hutHintFull: 'The hut is complete. Enjoy what you built together',
      hutHintLack: '{n} more wood and you can build “{name}”',
      hutHintReady: 'Enough wood to build “{name}”',
      hutMeta: 'Collected {total} · built {done}/{n}',
      hutPerks: 'Hut bonuses', hutPerksNone: 'No bonus yet. Build the first item',
      hutFoot: 'Each pomodoro yields 2–4 wood (longer focus, more wood). Wood only builds the hut and is kept apart from points. The whole hut costs {total} wood; extensions grow new sections sideways.',
      decoAuto: 'follows the month', decoManual: 'manual', decoOpen: 'Style · change decor',
      decoNote: 'Wall, floor and window only change looks, never numbers. Anything bought can be switched back any time.',
      decoUsing: 'In use', decoPutOn: 'Use', decoCount: '{n} styles · looks only',
      decoSub: '{emoji} {sea} (follows the month) · today {wx} · styles cost points only and give no bonus',
      decoWeather: 'Weather', decoWeatherLabel: 'Weather (mood)'
    },

    content: {
      mode: { focus: 'Focus', short: 'Short break', long: 'Long break' },
      modeRest: 'Break',
      prio: { high: 'High', mid: 'Mid', low: 'Low' },
      prioNone: 'Mid',
      stage: { 0: 'Baby', 1: 'Young', 2: 'Adult', 3: 'Best friend' },
      title: {
        0: 'Focus apprentice', 1: 'Time hunter', 2: 'Flow novice', 3: 'Pomodoro artisan', 4: 'Silent walker',
        5: 'Deep focuser', 6: 'Focus master', 7: 'Flow master', 8: 'Time lord', 9: 'Pomodoro deity'
      },
      season: { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' },
      seasonTip: {
        spring: 'New buds outside the window', summer: 'Sunlight makes the wall glow',
        autumn: 'Wind blows leaves onto the sill', winter: 'A thin frost on the glass'
      },
      weather: { auto: 'Follow date', clear: 'Clear', rain: 'Rain', snow: 'Snow' },
      weatherShort: { auto: 'Auto', clear: 'Clear', rain: 'Rain', snow: 'Snow' },
      weatherDesc: {
        auto: 'Decided by today’s date', clear: 'A clean view outside',
        rain: 'Little trails on the glass', snow: 'Flakes drifting down'
      },
      zone: { main: 'Main room', bay: 'Window nook', yard: 'Backyard' },
      decoKind: { wall: 'Wall', floor: 'Floor', win: 'Window', season: 'Season' },
      deco: {
        wall: { warm: ['Warm sand', 'How the hut always looked'], mint: ['Mint wall', 'Spring painted on the wall'], stripe: ['Fine stripes', 'Line by line, in order'] },
        floor: { wood: ['Oak floor', 'Warm underfoot'], stone: ['Stone tiles', 'Cooler, steadier'], tatami: ['Tatami', 'A spread of grass green'] },
        win: { plain: ['Plain window', 'Nothing hung, the longest view'], curtain: ['Sheer curtain', 'Moves with the slightest breeze'], blind: ['Wooden blinds', 'Slices the light into lines'] }
      },
      shop: {
        apple: ['Apple slices', 'A fresh little snack'], fish: ['Dried fish', 'The most basic ration'], bone: ['Chew bone', 'The more you chew, the happier'],
        milk: ['Warm milk', 'Filling and refreshing'], can: ['Meat can', 'So tasty you roll over'], pudding: ['Pudding cake', 'Sweets are pure joy'],
        steak: ['Deluxe steak', 'One meal covers a whole day'],
        balloon: ['Little balloon', 'Light, floaty joy'], yarn: ['Yarn ball', 'Rolls and never stops'], wand: ['Teaser wand', 'Half an hour of bouncing'],
        frisbee: ['Frisbee', 'Panting but happy'], puzzle: ['Puzzle box', 'A clever pet’s favourite'],
        bell: ['Bell collar', 'Jingles when walking'], collar: ['Red collar', 'A classic that pops'], scarf: ['Blue scarf', 'Warm even in winter'],
        necklace: ['Amethyst chain', 'Impossibly fancy'], bow: ['Ribbon bow', 'Sweet and cute'], cap: ['Baseball cap', 'Street-side cool'],
        partyhat: ['Party hat', 'Every day is an anniversary'], crown: ['Little crown', 'The ruler of this house'], glasses: ['Sunglasses', 'Full attitude']
      },
      hut: {
        lamp: ['Warm floor lamp', 'Light to keep you company at night', 'Night mood decay -20%', 'The lamp is warm; the room lights up', 'This lamp is so cosy~'],
        rug: ['Cotton rug', 'Soft underfoot', 'Mood decay -6%', 'The rug is soft; the best place to flop', 'I want to roll on the rug'],
        plant: ['Window plant', 'A bit of green indoors', 'Clean decay -15%', 'The leaves sway in the breeze', 'This plant smells cool and fresh'],
        shelf: ['Wooden shelf', 'Put the books you read up there', '+1 point per focus session', 'Some of these books look well read', 'Can I chew the books on it?'],
        art: ['Wall painting', 'A view on the wall too', '+2 mood when a session ends', 'The painting shows a night you both watched', 'This looks like our hut'],
        bay: ['Window nook', 'Push the wall out for one more window', 'Energy decay -10%', 'This corner catches light and air', 'I can see further from here'],
        cushion: ['Nook cushion', 'A sunny spot for a nap', 'Energy decay another -10%', 'The cushion is warm from the sun', 'I will sleep here until dawn'],
        desk: ['Little desk', 'A corner for books; you work, it stays close', '+1 point per focus session', 'Your half-read page is still open', 'You write, I flop'],
        yard: ['Backyard fence', 'A small lawn behind the side door', 'Clean decay -5%', 'Grass and wind beyond the fence', 'It is so big out there! Can I run?'],
        bench: ['Yard bench', 'Sit together when the work is done', 'Mood decay another -6%', 'The wooden bench is warm from the sun', 'This seat is just right'],
        pond: ['Yard pond', 'A little water that holds the moon', 'Clean decay another -5%', 'Pieces of moonlight on the water', 'There is a dirty me in the water'],
        lantern: ['String lights', 'Little lights that come on at dusk', 'Night mood decay another -10%', 'The lights sway gently in the wind', 'Best seat in the evening']
      },
      perkFocus: 'Focus +{n} points', perkMood: '+{n} mood per session',
      perkMoodDecay: 'Mood decay -{p}', perkNightDecay: 'Night mood decay -{p}',
      perkCleanDecay: 'Clean decay -{p}', perkEnergyDecay: 'Energy decay -{p}',
      thanks: 'Thanks for the new home'
    },

    notify: {
      focusTitle: 'Focus done 🍅',
      focusBody: 'Stand up and stretch. {name} is waiting to be fed 🐾',
      breakTitle: 'Break over ☕',
      breakBody: 'Ready for another pomodoro?',
      schedTitle: 'Time to focus 🍅',
      schedBody: 'Your scheduled slot is here · tap Start to jump in',
      petFallback: 'your pet'
    },
    toast: {
      pausedFirst: 'Pause the current timer first',
      skipped: 'Focus skipped (no points)',
      enterImm: 'Immersive mode on · tap Exit at the top right to come back',
      exitImm: 'Immersive mode off',
      resetTimer: 'Timer reset',
      durMax: '{name} max is {n} min', durMin: '{name} min is {n} min',
      durNext: 'Next round {n} min (this round stays {m} min)',
      breakOver: 'Break over. Ready for another focus?',
      autoNext: '{gain}auto-started {mode} {clock}',
      autoGain: '+{n} points · ',
      again: 'Started another {n} min focus',
      nativePaused: 'Paused from the notification · tap Resume to continue',
      nativeResumed: 'Resumed from the notification',
      nativeEnded: 'Session ended from the notification (no points)',
      exactBack: 'Come back to the app and the alarm is rescheduled',
      saveTight: 'Storage was tight; old snapshots were cleared and the save succeeded',
      petTired: 'It is too tired. Let it rest a while',
      petHugged: 'Already in your arms. Pet again in {n} s',
      bath: '{name} smells lovely (clean +40, mood -3)',
      noFood: 'None of that in the bag',
      ate: '{name} ate {food} {emoji}',
      unwearAll: 'All taken off',
      nowHome: '{name} is in the room now',
      petMax: 'You can keep {n} at most',
      adopted: 'Adopted: {name} moved in',
      decoOwned: 'Not bought yet. Save some points first',
      decoBuyShort: '{n} points short. Focus a bit more',
      decoBought: 'Switched to {emoji} {name}',
      decoSet: 'Switched to {name}',
      weatherAuto: 'Weather follows the date', weatherSet: 'Weather set to {name}',
      built: 'Built: {name}', builtExtend: 'Expanded: {name} · swipe to see the new space',
      builtAlready: 'That is already built', buildOrder: 'Build “{name}” first; the hut grows step by step',
      hutFull: 'The hut is fully built', matShort: 'You need {n} more wood. A few more pomodoros',
      emptyTask: 'Write something first', taskAdded: 'Task added',
      taskDone: 'Task done +5 points · archived tomorrow',
      taskUndone: 'Back to active', taskUnarchived: 'Restored from the archive',
      taskClosed: 'That task is already done',
      bindRunning: 'Bound to the running session: {title}',
      bindLater: 'This task starts after the break',
      focusStart: 'Focusing on: {title}',
      taskDeleted: 'Task deleted', taskArchived: 'Archived. Find it under Archived', taskRestored: 'Restored to active',
      taskEmptyName: 'The name cannot be empty', saved: 'Saved',
      stepsMax: 'At most {n} steps',
      signedToday: 'Already checked in today',
      signOk: 'Checked in +{p} points', signBonus: ' ({n}-day streak bonus +{bonus})',
      wore: '{name} is wearing {item}', tookOff: 'Took off {item}',
      toyTired: 'It is too tired. Let it rest', toyPlay: '{name} had great fun (mood +{mood})',
      buyShort: '{n} points short. Focus a bit more', bought: 'Bought {emoji} {name}',
      immToggleOn: 'Focus starts in immersive mode', immToggleOff: 'Focus keeps the full interface',
      liveOn: 'Room motion is on', liveOff: 'Room motion is off; the pet stays still',
      langSet: 'Language switched to {name}', fsSet: 'Text size set to {tier}',
      bindSet: 'Task bound', bindFree: 'Switched to free focus', updated: 'Updated'
    },

    err: {
      storageNoAccess: 'Cannot reach local storage ({e}). This session will not be saved.',
      storageCorrupt: 'The save is damaged ({e}). The raw text was copied to {key} untouched. Export a backup first, then restore an earlier snapshot.',
      unknown: 'Unknown error',
      quota: 'Local storage is full (localStorage quota reached)',
      writeFail: 'Writing to local storage failed ({e})',
      noSerialize: 'Some progress cannot be serialised, so nothing was saved'
    },

    vField: {
      points: 'points', totalEarned: 'points earned', totalFocusMin: 'focus minutes',
      totalPomodoros: 'pomodoros', focus: 'focus length', short: 'short break', long: 'long break',
      longEvery: 'long break interval', dailyGoal: 'daily goal', hunger: 'fullness', mood: 'mood',
      energy: 'energy', clean: 'clean', bondTotal: 'bond', logs: 'focus records',
      ledger: 'points ledger', tasks: 'tasks', schedule: 'scheduled focus', nudge: 'gentle nudge'
    },

    v: {
      fieldFmt: '{k} ({g})',
      petField: 'pet {i} · {k}',
      petBond: 'pet {i} · bond',
      notText: 'The content is not text',
      empty: 'It is empty. Paste the backup text first',
      badJson: 'Not valid JSON ({e})',
      notObject: 'The top level must be a JSON object ({ … })',
      noVersion: 'No valid version number; treated as v0',
      newerVersion: 'The backup comes from a newer version v{v} (this device v{cur}); unknown fields are ignored',
      noPets: 'pets (pet data) is missing',
      petsNotArray: 'pets should be an array',
      noTimer: 'timer (timer data) is missing',
      settingsNotObject: 'settings should be an object',
      fieldNotArray: '{k} should be an array, found {t}',
      dailyBad: 'daily has a bad shape; it will be rebuilt from the history',
      modeBad: 'timer.mode has an illegal value ({v})',
      notNumber: '{label} is not a valid number ({v})',
      clamped: '{label} was {v}, outside {lo}~{hi}; fixed to {fix}',
      petEquipBad: 'Pet {i} had bad accessories; they were cleared',
      petsTooMany: 'The backup has {n} pets; at most {max} are kept',
      weatherBad: 'settings.weather is unknown; it now follows the date',
      liveBad: 'settings.livePet is not a boolean; treated as on',
      immBad: 'settings.immersive is not a boolean; treated as on',
      nudgeFlagBad: 'settings.nudge is not a boolean; treated as on',
      durOut: 'settings.{m} ({name}) was {n} min, outside {min}~{max}; fixed',
      rowsDropped: '{n} entries in {label} had a bad shape and were ignored',
      rowsCapped: '{label} had more than {n} entries; only the newest {n} are kept',
      prioBad: '{n} tasks had an unknown priority; treated as Mid',
      dueBad: '{n} tasks had a bad due date; cleared',
      stepsBad: '{n} tasks had more than {max} steps or bad steps; trimmed',
      archivedBad: '{n} unfinished tasks carried an archive flag; treated as active',
      hutBad: 'hut has a bad shape; reset to an empty hut',
      hutOrder: 'The hut build order was broken or had unknown items; repaired',
      hutZone: 'Hut zones did not match the build order; recomputed',
      noPetData: 'No usable pet data in the backup; a cat was added',
      petDropped: '{n} pets had a bad shape and were ignored',
      activePetBad: 'activePet was out of range; switched to the first pet',
      decoBad: 'deco has a bad shape; defaults restored',
      decoUnknown: 'Unknown decor styles were ignored',
      decoNotOwned: 'A wall / floor / window was used without being bought; reverted to default',
      achBad: 'ach has a bad shape; treated as nothing unlocked',
      achUnknown: '{n} unknown achievement records were ignored',
      achBadTime: '{n} achievements had an invalid time; marked as backfilled',
      bookBad: 'book has a bad shape; reset to empty',
      bookUnknown: 'Months with a bad shape were ignored in the yearbook',
      schedBad: 'schedule has a bad shape; cleared',
      schedPast: 'The scheduled time {at} has already passed; cleared',
      nudgeBad: 'nudge has a bad shape; reset'
    },

    say: {
      play: ['Again!', 'So much fun~', 'I can still run!', 'Best moment of my day'],
      pet: ['Purr purr…', 'A little longer', 'I like this', 'Mm… nice'],
      hungry: ['I am starving…', 'Any dried fish?', 'I can smell something'],
      happy: ['I focused with you today', 'I stay quiet while you work', 'Glad you are here'],
      sad: ['A bit bored…', 'Can we play a little?', 'Did you forget I am waiting?']
    },
    pair: [
      '{b} comes over and squeezes in next to {a}',
      '{a}: Sunbathing together?　{b}: Sure',
      '{b} rests its head on {a}; neither wants to move',
      '{a} licks {b}’s ear; {b} pretends not to notice',
      '{b}: You sleep first, I will watch.　{a}: …then I will sleep too'
    ],

    reward: {
      title: 'Round complete', titleGoal: 'Daily goal reached!',
      points: '+{n} points', mat: '+{n} wood · hut material',
      kDur: 'Round length', kTask: 'Bound task', kNth: 'Pomodoro today', kStreak: 'Streak',
      durVal: '{n} min', nthVal: 'No. {n}', streakVal: '{n} days', streakStart: 'Starts today',
      goalLine: 'Bonus: daily goal reached +20',
      nextLine: 'Up next: {name}',
      again: 'Another round', rest: 'Take a break', hut: 'Back to the hut',
      bLong: 'Long session +8', bMid: 'Medium session +4', bTask: 'Task bound +2',
      bCycle: 'Quad combo +15', bHut: 'Hut bonus +{n}'
    },

    stats: {
      d7: '7 days', d30: '30 days',
      rangePomo: 'Last {n} days: <b>{p}</b> pomodoros',
      sumLine: 'Last {n} days: {dur} · {t} tasks<br>Points +{pi} / −{po}',
      todayPomo: 'Today', avg: ' · avg {v}',
      bestDay: 'Best day', bestAt: ' · {m}/{d}',
      weekTotal: 'Last 7 days total',
      compare: 'vs last week', noData: ' · no data yet', prevNone: ' · none last week',
      unitPomo: '',
      today: 'Today', weekday: '{a}',
      tip: '{key} · {p} pomodoros · {m} min · {t} tasks · points +{pi}/-{po}'
    },

    fmt: {
      min: '{n} min', hour: '{n} h', hourMin: '{h} h {m} m',
      pomoOne: '{n} pomodoro', pomoMany: '{n} pomodoros',
      dayOne: '{n} day', dayMany: '{n} days', times: '{n} times',
      hmmStamp: '{h}:{m}', dateTime: '{md} {hm}',
      fullDate: '{m}/{d}/{y}', monthDay: '{m}/{d}',
      monthLabel: '{m}/{y}', monthShort: '{m}',
      wd: ['M', 'T', 'W', 'T', 'F', 'S', 'S']
    },

    langName: { zh: '简体中文', en: 'English' },
    fsName: { std: 'Standard', lg: 'Large', xl: 'Largest' }
  }
};

/* ------------------------------------------------------------
 * 2. 语言 / 字号偏好
 * ---------------------------------------------------------- */
const PREF_KEY = 'focuspet.prefs.v1';
const LANG_IDS = ['zh', 'en'];
const FS_IDS = ['std', 'lg', 'xl'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EN_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** 找不到的键记在这里：测试据此断言语言表没有漏项 */
const I18N_MISSING = Object.create(null);

let LANG = 'zh';
let LANG_PREF = 'auto';      // auto | zh | en
let FS_TIER = 'std';         // std | lg | xl

function systemLang() {
  let nav = '';
  try {
    nav = String((navigator.languages && navigator.languages[0]) || navigator.language || '');
  } catch (e) { nav = ''; }
  return /^zh\b/i.test(nav) ? 'zh' : 'en';
}

function readPrefs() {
  let raw = null;
  try { raw = localStorage.getItem(PREF_KEY); } catch (e) { return; }
  let d = null;
  try { d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
  LANG_PREF = (d.lang === 'zh' || d.lang === 'en') ? d.lang : 'auto';
  FS_TIER = FS_IDS.indexOf(d.fs) >= 0 ? d.fs : 'std';
  LANG = LANG_PREF === 'auto' ? systemLang() : LANG_PREF;
}

function writePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ lang: LANG_PREF, fs: FS_TIER }));
  } catch (e) { /* 无痕模式 / 配额满：偏好没存住也不影响本次使用 */ }
}

/** 把偏好同步到 <html>：data-lang 给 CSS 用，data-fs 给字号阶梯用 */
function syncDocument() {
  const el = document.documentElement;
  try {
    el.setAttribute('data-fs', FS_TIER);
    el.setAttribute('data-lang', LANG);
    el.setAttribute('lang', LANG === 'zh' ? 'zh-CN' : 'en');
  } catch (e) { /* ignore */ }
}

/* ------------------------------------------------------------
 * 3. 取词 / 格式化
 * ---------------------------------------------------------- */
function pickIn(dict, path) {
  let cur = dict;
  const parts = String(path).split('.');
  for (let i = 0; i < parts.length; i++) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[parts[i]];
  }
  return cur;
}

/** 取一条文案；缺英文时回落中文，两边都没有就返回键名并记一笔 */
function T(key, vars) {
  let v = pickIn(I18N[LANG], key);
  if (v === undefined) v = pickIn(I18N.zh, key);
  if (v === undefined) { I18N_MISSING[key] = 1; return key; }
  if (typeof v !== 'string') return v;
  if (!vars) return v;
  return v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

/** 取一个数组（随机台词这类）；缺失返回空数组 */
function TA(key) {
  const v = T(key);
  return Array.isArray(v) ? v : [];
}

/** 单复数：英文才分，中文永远用 one */
function TN(n, keyOne, keyMany) {
  const many = Number(n) === 1 ? keyOne : keyMany;
  return T(many, { n: n });
}

const _fp2 = (n) => String(n).padStart(2, '0');

/** 时长：< 60 分钟给分钟，否则给小时（与原来的口径一致，只是换了语言） */
function fmtMin(ms) {
  const m = Math.max(0, Math.round(Number(ms) || 0));
  if (m < 60) return T('fmt.min', { n: m });
  if (m % 60) return T('fmt.hourMin', { h: Math.floor(m / 60), m: m % 60 });
  return T('fmt.hour', { n: Math.floor(m / 60) });
}

/** 年月日：中文「2026 年 1 月 3 日」，英文「Jan 3, 2026」 */
function fmtFullDate(ts) {
  const d = new Date(Number(ts));
  if (!Number.isFinite(d.getTime())) return '';
  if (LANG === 'en') return EN_MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  return T('fmt.fullDate', { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
}

/** 月日：中文「1 月 3 日」，英文「Jan 3」 */
function fmtMonthDay(ts) {
  const d = new Date(Number(ts));
  if (!Number.isFinite(d.getTime())) return '';
  if (LANG === 'en') return EN_MONTHS[d.getMonth()] + ' ' + d.getDate();
  return T('fmt.monthDay', { m: d.getMonth() + 1, d: d.getDate() });
}

/** 日期 + 时刻：中文「01/03 14:05」，英文「Jan 3, 14:05」 */
function fmtDateTime(ts) {
  const d = new Date(Number(ts));
  if (!Number.isFinite(d.getTime())) return '';
  const hm = _fp2(d.getHours()) + ':' + _fp2(d.getMinutes());
  if (LANG === 'en') return EN_MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + hm;
  return _fp2(d.getMonth() + 1) + '/' + _fp2(d.getDate()) + ' ' + hm;
}

/** 紧凑时刻（历史快照）：中文「1/3 09:05」，英文「Jan 3 09:05」 */
function fmtStamp(ts) {
  const d = new Date(Number(ts));
  if (!Number.isFinite(d.getTime())) return '';
  const hm = _fp2(d.getHours()) + ':' + _fp2(d.getMinutes());
  if (LANG === 'en') return EN_MONTHS[d.getMonth()] + ' ' + d.getDate() + ' ' + hm;
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
}

/** 月日（可带年）：中文「1 月 3 日」，英文「Jan 3」 */
function fmtDateMid(ts, withYear) {
  const d = new Date(Number(ts));
  if (!Number.isFinite(d.getTime())) return '';
  if (LANG === 'en') return EN_MONTHS[d.getMonth()] + ' ' + d.getDate() + (withYear ? ', ' + d.getFullYear() : '');
  return withYear
    ? T('fmt.fullDate', { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() })
    : T('fmt.monthDay', { m: d.getMonth() + 1, d: d.getDate() });
}

/** 年月标题：「2026 年 1 月」/「Jan 2026」 */
function fmtMonthLabel(y, mo) {
  if (LANG === 'en') return EN_MONTHS[(Number(mo) || 1) - 1] + ' ' + y;
  return T('fmt.monthLabel', { y: y, m: mo });
}

/** 月份短名：「1 月」/「Jan」 */
function fmtMonthShort(mo) {
  if (LANG === 'en') return EN_MONTHS[(Number(mo) || 1) - 1];
  return T('fmt.monthShort', { m: mo });
}

/** 星期名（周一开头，i=0..6）：中文「周一」，英文「Mon」 */
function fmtWeekday(i) {
  const k = ((Number(i) || 0) % 7 + 7) % 7;
  if (LANG === 'en') return EN_WEEKDAYS[k];
  return T('stats.weekday', { a: T('fmt.wd.' + k) });
}

/** 热力图的单字星期（中文一二三…，英文 M T W…） */
function fmtHeatWd(i) {
  return T('fmt.wd.' + i);
}

/* ------------------------------------------------------------
 * 4. 静态 DOM 应用 / 切换
 * ---------------------------------------------------------- */
function applyI18n(root) {
  const scope = root || document;
  const nodes = scope.querySelectorAll('[data-i18n],[data-i18n-aria],[data-i18n-title],[data-i18n-ph]');
  Array.prototype.forEach.call(nodes, (el) => {
    const k = el.getAttribute('data-i18n');
    if (k) el.textContent = T(k);
    const a = el.getAttribute('data-i18n-aria');
    if (a) el.setAttribute('aria-label', T(a));
    const ti = el.getAttribute('data-i18n-title');
    if (ti) el.setAttribute('title', T(ti));
    const ph = el.getAttribute('data-i18n-ph');
    if (ph) el.setAttribute('placeholder', T(ph));
  });
  const title = scope.querySelector ? scope.querySelector('title') : null;
  if (title) title.textContent = T('app.title');
}

/** 当前语言的显示名 */
function langName(id) { return T('langName.' + (LANG_IDS.indexOf(id) >= 0 ? id : LANG)); }

/** 切换语言：auto 跟随系统；改完让 app.js 重画所有动态区块 */
function setLang(pref) {
  LANG_PREF = (pref === 'zh' || pref === 'en') ? pref : 'auto';
  LANG = LANG_PREF === 'auto' ? systemLang() : LANG_PREF;
  writePrefs();
  syncDocument();
  applyI18n(document);
  repaint();
  return LANG;
}

/** 切换字号档位：只改 data-fs，字号阶梯全部由 CSS 变量接管 */
function setFontTier(tier) {
  FS_TIER = FS_IDS.indexOf(tier) >= 0 ? tier : 'std';
  writePrefs();
  syncDocument();
  repaint();
  return FS_TIER;
}

/** 语言 / 字号变了：让 app.js 重画所有动态区块（它自己注册回调） */
function repaint() {
  if (typeof window.__fpLocaleChanged === 'function') window.__fpLocaleChanged();
}

function langNow() { return LANG; }
function langPrefNow() { return LANG_PREF; }
function fontTierNow() { return FS_TIER; }

/* 启动：先读偏好，再同步 <html>；静止文案在 app.js boot 里应用（那时动态内容还没画） */
readPrefs();
syncDocument();

/* 语言偏好是「跟随系统」时，系统语言一切换就立刻跟上（安卓改语言后回到 App 即生效） */
try {
  window.addEventListener('languagechange', () => {
    if (LANG_PREF !== 'auto') return;
    const next = systemLang();
    if (next === LANG) return;
    LANG = next;
    syncDocument();
    applyI18n(document);
    repaint();
  });
} catch (e) { /* 老引擎没有这个事件，忽略 */ }

