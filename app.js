/* ============================================================
 * app.js — 番茄宠物 FocusPet
 * 番茄钟 + 时间任务 + 积分经济 + 虚拟宠物养成 + 商店
 * 纯前端，localStorage 持久化
 * ============================================================ */
'use strict';

/* ------------------------------------------------------------
 * 0. 常量表
 * ---------------------------------------------------------- */
const STORE_KEY = 'focuspet.state.v1';
const SNAP_KEY = 'focuspet.snapshots.v1';   // 历史快照另存一处，与主存档分开
const CORRUPT_KEY = 'focuspet.corrupt.v1';  // 读不动的存档原文先存在这里，绝不静默丢
const STATE_VERSION = 8;                    // 存档结构版本：改结构时 +1 并在 MIGRATIONS 里补一条
const SNAP_KEEP = 3;                        // 保留最近 3 份历史快照
const SNAP_GAP = 5 * 60 * 1000;             // 两份快照最短间隔，避免每次保存都写一份
const SNAP_MAX_BYTES = 150 * 1024;          // 单份快照上限，超了就跳过（localStorage 配额有限）
const C = 2 * Math.PI * 96;                 // 圆环周长
const DAY = 86400000;

/** 时长步进规则：专注 15–90（步长 5）、短休 3–15（步长 1）、长休 10–30（步长 5） */
const DUR_RULES = {
  focus: { min: 15, max: 90, step: 5 },
  short: { min: 3, max: 15, step: 1 },
  long: { min: 10, max: 30, step: 5 }
};
const durRule = (mode) => DUR_RULES[mode] || DUR_RULES.focus;
/** 模式名（专注 / 短休 / 长休）：界面文案一律走语言表 */
const modeName = (mode) => T('content.mode.' + (DUR_RULES[mode] ? mode : 'focus'));

/* ------------------------------------------------------------
 * 轮次规则（唯一判据）
 *   timer.round 是「当前这一轮专注的序号」，从 1 开始，每完成一轮 +1。
 *   所以：序号 = longEvery 的那一轮，就是这一循环的最后一轮 ——
 *   它跑完既给「四连击」奖励，也紧接着进长休；两者必须同时发生。
 *   历史上 nextMode 用「自增后的 round % longEvery === 0」判断长休，
 *   等于在第 3 个番茄之后就进长休，而四连击要等到第 4 个，
 *   两处判据差了一轮（bug）。现在统一走 isCycleEndRound：
 *     · 四连击：完成的那一轮 round % every === 0
 *     · 长休：  自增后 (round - 1) % every === 0  ← 同一个式子
 *     · 圆点：  当前处在循环里的第几轮 = ((round - 1) % every) + 1
 *   积分公式与存档结构都没变，历史记录不受影响。
 * ---------------------------------------------------------- */
const cycleEvery = () => Math.max(2, Number(S.settings.longEvery) || 4);
const isCycleEndRound = (round, every) => {
  const n = Math.max(2, Number(every) || 4);
  return Math.round(Number(round) || 1) % n === 0;
};

/** 把任意值收进该模式的合法区间（读档 / 导入 / 步进器共用，幂等） */
function normDur(mode, v) {
  const r = durRule(mode);
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return r.min;
  return Math.max(r.min, Math.min(r.max, n));
}

/** 商品目录：cat=food|toy|wear
 *  名字与说明全部在语言表里（content.shop.<id> = [名字, 说明]），这里只留数据。
 *  —— 于是中英切换不需要改这张表，也不会出现「算出来的名字」与界面语言不一致。 */
const SHOP = [
  // ---------- 食物 ----------
  { id: 'apple',   cat: 'food', emoji: '🍎', price: 8,   eff: { hunger: 6, mood: 1, clean: 2 } },
  { id: 'fish',    cat: 'food', emoji: '🐟', price: 12,  eff: { hunger: 9, mood: 3 } },
  { id: 'bone',    cat: 'food', emoji: '🦴', price: 15,  eff: { hunger: 12, mood: 4 } },
  { id: 'milk',    cat: 'food', emoji: '🥛', price: 18,  eff: { hunger: 10, energy: 12 } },
  { id: 'can',     cat: 'food', emoji: '🥫', price: 30,  eff: { hunger: 26, mood: 5 } },
  { id: 'pudding', cat: 'food', emoji: '🍮', price: 45,  eff: { hunger: 18, mood: 16 } },
  { id: 'steak',   cat: 'food', emoji: '🥩', price: 80,  eff: { hunger: 42, mood: 20, energy: 18 } },

  // ---------- 玩具 ----------
  { id: 'balloon', cat: 'toy',  emoji: '🎈', price: 25,  eff: { mood: 10, bond: 1 } },
  { id: 'yarn',    cat: 'toy',  emoji: '🧶', price: 35,  eff: { mood: 16, energy: -6, bond: 2 } },
  { id: 'wand',    cat: 'toy',  emoji: '🎣', price: 55,  eff: { mood: 22, energy: -9, bond: 3 } },
  { id: 'frisbee', cat: 'toy',  emoji: '🥏', price: 60,  eff: { mood: 24, energy: -14, bond: 3 } },
  { id: 'puzzle',  cat: 'toy',  emoji: '🧩', price: 90,  eff: { mood: 30, energy: -10, bond: 5 } },

  // ---------- 服饰（slot: neck / head / eyes）----------
  { id: 'bell',     cat: 'wear', slot: 'neck', emoji: '🔔', price: 120 },
  { id: 'collar',   cat: 'wear', slot: 'neck', emoji: '🧧', price: 150 },
  { id: 'scarf',    cat: 'wear', slot: 'neck', emoji: '🧣', price: 260 },
  { id: 'necklace', cat: 'wear', slot: 'neck', emoji: '💜', price: 420 },
  { id: 'bow',      cat: 'wear', slot: 'head', emoji: '🎀', price: 180 },
  { id: 'cap',      cat: 'wear', slot: 'head', emoji: '🧢', price: 240 },
  { id: 'partyhat', cat: 'wear', slot: 'head', emoji: '🎉', price: 300 },
  { id: 'crown',    cat: 'wear', slot: 'head', emoji: '👑', price: 600 },
  { id: 'glasses',  cat: 'wear', slot: 'eyes', emoji: '🕶️', price: 500 }
];

/* 内容目录的取词小工具：语言表里用「id → [名字, 说明, …]」的元组存内容文案 */
const cTuple = (group, id) => {
  const v = T('content.' + group + '.' + id);
  return Array.isArray(v) ? v : [];
};
const cName = (group, id) => cTuple(group, id)[0] || id;

/** 小屋可建造物件：按数组顺序解锁（建好前一件才能建下一件）
 *  zone    = 这件物件属于哪个分区（主屋 / 窗边一角 / 后院）
 *  extend  = 建成后把世界往横里长出一段（扩建件）
 *  eff     = 轻微、只做减负的加成；perk = 给玩家看的一句话说明
 *  名字 / 说明 / 加成文案 / 点击台词都在语言表 content.hut.<id> 里：
 *    [名字, 说明, 加成, 点击一句, 宠物一句]
 *  数值克制：全部建完也只是「专注 +2 积分 / 心情衰减 -12% / 清洁衰减 -25% / 精力衰减 -20%」 */
const HUT_ITEMS = [
  { id: 'lamp',  emoji: '💡', price: 4,  zone: 'main', eff: { nightMoodDecay: 0.20 } },
  { id: 'rug',   emoji: '🧶', price: 8,  zone: 'main', eff: { moodDecay: 0.06 } },
  { id: 'plant', emoji: '🪴', price: 12, zone: 'main', eff: { cleanDecay: 0.15 } },
  { id: 'shelf', emoji: '📚', price: 18, zone: 'main', eff: { focusPts: 1 } },
  { id: 'art',   emoji: '🖼️', price: 24, zone: 'main', eff: { sessionMood: 2 } },

  /* ---- 窗边一角：第一段扩建 ---- */
  { id: 'bay',   emoji: '🪟', price: 30, zone: 'bay', extend: 'bay', eff: { energyDecay: 0.10 } },
  { id: 'cushion', emoji: '🛏️', price: 38, zone: 'bay', eff: { energyDecay: 0.10 } },
  { id: 'desk',  emoji: '🪑', price: 48, zone: 'bay', eff: { focusPts: 1 } },

  /* ---- 后院：第二段扩建 ---- */
  { id: 'yard',  emoji: '🪵', price: 60, zone: 'yard', extend: 'yard', eff: { cleanDecay: 0.05 } },
  { id: 'bench', emoji: '🛋️', price: 72, zone: 'yard', eff: { moodDecay: 0.06 } },
  { id: 'pond',  emoji: '💧', price: 86, zone: 'yard', eff: { cleanDecay: 0.05 } },
  { id: 'lantern', emoji: '🏮', price: 100, zone: 'yard', eff: { nightMoodDecay: 0.10 } }
];
const HUT_IDS = HUT_ITEMS.map(it => it.id);
const HUT_TOTAL = HUT_ITEMS.reduce((a, it) => a + it.price, 0);
/* content.hut.<id> 的取词：0 名字 / 1 说明 / 2 加成 / 3 点击一句 / 4 宠物一句 */
const hutName = (id) => cTuple('hut', id)[0] || id;
const hutDesc = (id) => cTuple('hut', id)[1] || '';
const hutPerk = (id) => cTuple('hut', id)[2] || '';
const hutTapLine = (id) => cTuple('hut', id)[3] || '';
const hutSayLine = (id) => cTuple('hut', id)[4] || '';

/** 已解锁分区：主屋常驻，扩建件建成后才多出来 */
function hutZonesOf(built) {
  const list = Array.isArray(built) ? built : [];
  return HutScene.ZONES
    .filter(z => !z.unlock || list.indexOf(z.unlock) >= 0)
    .map(z => z.id);
}

/* ---------- 季节 / 天气（只影响氛围：窗外景色与室内光色） ----------
   季节按真实月份自动切换，不给手动档：少一个设置项，也不会出现
   「夏天挂雪」这种别扭组合。天气跟随日期或手动指定，纯氛围，
   任何数值、产出、加成都不受它影响。 */
const SEASONS = [
  { id: 'spring', emoji: '🌸', months: [3, 4, 5] },
  { id: 'summer', emoji: '🌿', months: [6, 7, 8] },
  { id: 'autumn', emoji: '🍂', months: [9, 10, 11] },
  { id: 'winter', emoji: '❄️', months: [12, 1, 2] }
];
const SEASON_MAP = {};
SEASONS.forEach(s => s.months.forEach(m => { SEASON_MAP[m] = s; }));
const seasonName = (id) => T('content.season.' + id);
const seasonTip = (id) => T('content.seasonTip.' + id);

const WEATHERS = [
  { id: 'auto', emoji: '🗓' },
  { id: 'clear', emoji: '☀️' },
  { id: 'rain', emoji: '🌧' },
  { id: 'snow', emoji: '🌨' }
];
const WEATHER_IDS = WEATHERS.map(w => w.id);
const WEATHER_MAP = {};
WEATHERS.forEach(w => { WEATHER_MAP[w.id] = w; });
const weatherName = (id) => T('content.weather.' + (WEATHER_MAP[id] ? id : 'auto'));
const weatherShort = (id) => T('content.weatherShort.' + (WEATHER_MAP[id] ? id : 'auto'));
const weatherDesc = (id) => T('content.weatherDesc.' + (WEATHER_MAP[id] ? id : 'auto'));

/* ---------- 装饰（墙面 / 地板 / 窗饰） ----------
   只换外观：这里刻意没有 eff 字段，任何一件都不给数值加成，
   避免「为了数值去买外观」。全部用积分购买，可随时换回已拥有的款式。 */
const DECO = {
  wall: [
    { id: 'warm', emoji: '🧱', price: 0 },
    { id: 'mint', emoji: '🌿', price: 120 },
    { id: 'stripe', emoji: '📐', price: 240 }
  ],
  floor: [
    { id: 'wood', emoji: '🪵', price: 0 },
    { id: 'stone', emoji: '🪨', price: 160 },
    { id: 'tatami', emoji: '🟨', price: 300 }
  ],
  win: [
    { id: 'plain', emoji: '🪟', price: 0 },
    { id: 'curtain', emoji: '🪡', price: 180 },
    { id: 'blind', emoji: '🪵', price: 320 }
  ]
};
const DECO_KINDS = ['wall', 'floor', 'win'];
const DECO_DEFAULT = { wall: 'warm', floor: 'wood', win: 'plain' };
/** 装饰文案：content.deco.<kind>.<id> = [名字, 说明] */
const decoKindName = (kind) => T('content.decoKind.' + kind);
const decoName = (kind, id) => cTuple('deco', kind)[0] || id;
const decoDesc = (kind, id) => cTuple('deco', kind)[1] || '';
/** 装饰的键：kind:id —— 存档里只存这一串，校验时一眼看出是哪一件 */
const decoKey = (kind, id) => kind + ':' + id;

/** 宠物阶段（名字在语言表 content.stage.<i>） */
const STAGES = [
  { need: 0,   scale: 1 },
  { need: 100, scale: 1 },
  { need: 260, scale: 1 },
  { need: 500, scale: 1 }
];
const stageName = (i) => T('content.stage.' + (STAGES[i] ? i : 0));

/** 等级称号（按累计专注分钟；名字在语言表 content.title.<i>） */
const TITLE_COUNT = 10;
const titleName = (i) => T('content.title.' + ((i >= 0 && i < TITLE_COUNT) ? i : 0));

/* 任务字段的固定取值：迁移、导入校验、界面三处共用，所以放在最前面
   （load() 在模块求值期就会跑迁移，这里必须早于它声明） */
const PRIOS = ['high', 'mid', 'low'];                 // 优先级：高 / 中 / 低，新任务默认 mid
const prioName = (p) => T('content.prio.' + (PRIOS.indexOf(p) >= 0 ? p : 'mid'));
const PRIO_RANK = { high: 0, mid: 1, low: 2 };         // 排序权重：数字小的排在前面
const MAX_STEPS = 5;                                   // 一个任务最多拆 5 个子步骤
const STEP_MAX_LEN = 40;                               // 单个子步骤的文字上限

/** 默认状态 */
function defaultState() {
  return wirePetRef({
    v: STATE_VERSION,
    createdAt: Date.now(),
    settings: {
      focus: 25, short: 5, long: 15, longEvery: 4,
      autoNext: false, sound: true, vibrate: true, dailyGoal: 8,
      livePet: true,           // 小屋里的动态（走动/打盹）；关掉后宠物静在原位
      immersive: true,         // 开始专注后自动进入沉浸模式（只留圆环与当前任务）
      weather: 'auto',         // 天气：auto 跟随日期 / clear 晴 / rain 雨 / snow 雪（纯氛围）
      nudge: true              // 温和提醒：连续两天没有番茄时，晚上轻声提醒一次
    },
    points: 0,
    totalEarned: 0,
    totalFocusMin: 0,
    totalPomodoros: 0,
    // total = 本轮开始时的总时长（秒）：中途改设置不会影响正在进行的计时
    // ran   = 本轮是否已经跑过（用来区分「开始」与「继续」，避免继续时又自动进沉浸）
    timer: { mode: 'focus', running: false, endAt: null, remain: 25 * 60, total: 25 * 60, ran: false, taskId: null, round: 1 },
    tasks: [],
    logs: [],
    ledger: [],
    daily: {},                 // 按天聚合：{ 'YYYY-MM-DD': {p,m,t,pi,po} }，见 stats.js
    inventory: { fish: 2, yarn: 1 },
    hut: { mat: 0, matTotal: 0, built: [], builtAt: {}, zones: ['main'] },   // 小屋：木料 + 已建成物件（含建造时间）+ 已解锁分区
    deco: defaultDeco(),       // 装饰：墙面 / 地板 / 窗饰的当前款式 + 已购买清单（只换外观）
    // 宠物：最多两只，共用同一份专注产出；activePet 是「现在在屋里的那只」
    // （S.pet 是它的只读快捷方式，由 wirePetRef 挂上，不参与序列化）
    pets: [defaultPet()],
    activePet: 0,
    streak: { lastCheck: null, count: 0, best: 0 },
    ach: { unlocked: {} },     // 成就：{ id: 达成时间戳 | null }，null 表示旧存档补记、时间不详
    book: { months: {} },      // 年鉴：{ 'YYYY-MM': {s,lv,bond,name} }，只存反推不出的「月末宠物状态」
    // 预约专注：只存一条 { at: 开始时间戳, setAt: 设置时间 }；null = 没预约
    schedule: null,
    // 温和提醒的节流状态：lastDay = 最近一次主动提醒的日期（每天最多一次）
    nudge: { lastDay: null },
    goalAward: null,
    onboarded: false
  });
}

/* ------------------------------------------------------------
 * 1. 状态
 * ---------------------------------------------------------- */

/**
 * 存档迁移骨架
 * 键 = 存档里的版本号，函数负责把它升到「键 + 1」并返回新对象。
 * 只是新增字段不需要迁移（下面的默认值合并会补齐），
 * 改字段含义、拆分/合并数据时才在这里补一条。
 */
const MIGRATIONS = {
  /* v1 → v2：新增按天聚合 S.daily。
     logs 只留最近 500 条，画不了 30 天图，所以首次升级时用现有
     logs / tasks.completedAt / ledger 一次性汇总出历史每日数据。*/
  1: (d) => { Daily.rebuild(d); return d; },

  /* v2 → v3：新增 S.hut（小屋）。老存档一律补一间空屋（0 木料、没建任何东西），
     原有积分 / 宠物 / 任务 / 记录一个都不动。 */
  2: (d) => { d.hut = normalizeHut(d.hut); return d; },

  /* v3 → v4：小屋从「一间屋」升级成「可横着长的小世界」。
     新增 hut.zones（分区）与 settings.livePet（屋里动态开关）；
     已建成的物件、木料、积分全部原样保留，分区按建造进度推导。 */
  3: (d) => {
    d.hut = normalizeHut(d.hut);
    d.settings = (d.settings && typeof d.settings === 'object' && !Array.isArray(d.settings)) ? d.settings : {};
    if (typeof d.settings.livePet !== 'boolean') d.settings.livePet = true;
    return d;
  },

  /* v4 → v5：里程碑与年鉴。
     新增 ach（成就达成时间）与 book（月末宠物快照）、hut.builtAt（建造时间）。
     老存档没有这些记录，先用现有 daily / logs / ledger / 小屋进度把「已经达成的成就」
     补记回来：能推出时间的用推导时间，推不出来的记 null（界面标「补记」）。 */
  4: (d) => {
    d.hut = normalizeHut(d.hut);
    d.ach = normalizeAch(d.ach);
    d.book = normalizeBook(d.book);
    try { Daily.ensure(d); } catch (e) { console.warn('成就补记前重建按天统计失败', e); }
    try { Achievements.backfill(d); } catch (e) { console.warn('成就补记失败，本轮跳过', e); }
    return d;
  },

  /* v5 → v6：任务升级成「日常清单」。
     每条任务补上 prio（高/中/低，老任务一律中）、due（截止日期，老任务没有）、
     steps（子步骤，老任务没有）、archived / archivedAt（归档区，老任务里已完成的
     任务不追溯归档，仍留在「已完成」里等下一次清理）。
     已完成的旧任务 completedAt 原样保留，番茄数 done 与预计 est 也一个不动。 */
  5: (d) => {
    d.tasks = normalizeTasks(d.tasks);
    return d;
  },

  /* v6 → v7：小屋这轮「长出季节与同伴」。
     - 宠物从单个 pet 对象升级成 pets 数组（上限两只），activePet 指向当前
       在屋里的那只；老存档原样搬进 pets[0]，四项状态、亲密度、配饰一个不动。
     - 新增 deco（墙面 / 地板 / 窗饰）：一律默认款，不凭空送任何已购买款式。
     - 新增 settings.weather：默认跟随日期；季节不落盘（按月份现算，永远对得上）。
     老存档不补第二只宠物，也不会因为升级多出任何数值。 */
  6: (d) => {
    d.pets = normalizePets(d.pets || d.pet);
    d.activePet = normActivePet(d.activePet, d.pets.length);
    d.deco = normalizeDeco(d.deco);
    d.settings = (d.settings && typeof d.settings === 'object' && !Array.isArray(d.settings)) ? d.settings : {};
    if (WEATHER_IDS.indexOf(d.settings.weather) < 0) d.settings.weather = 'auto';
    delete d.pet;
    return d;
  },

  /* v7 → v8：节奏（预约专注 / 温和提醒）。
     - schedule：预约的下一轮专注，只存一条；老存档一律没有预约（null），不给任何人凭空排闹钟。
     - nudge：温和提醒的节流状态（lastDay），默认没提醒过。
     - settings.nudge：温和提醒开关，默认开；已有用户不会被默认关掉，但也不会立刻收到提醒
       （还要满足「连续两天没有番茄」）。
     其余字段一个不动。 */
  7: (d) => {
    d.schedule = normalizeSchedule(d.schedule);
    d.nudge = normalizeNudge(d.nudge);
    d.settings = (d.settings && typeof d.settings === 'object' && !Array.isArray(d.settings)) ? d.settings : {};
    if (typeof d.settings.nudge !== 'boolean') d.settings.nudge = true;
    return d;
  }
};

/* ---------- 预约专注 / 温和提醒（v8） ----------
   预约只存一条 { at, setAt }：at 是这一轮专注该开始的时刻。
   过期与否不在这里判断（归一化只看形状），由 syncSchedule 在启动 / 回前台时收尾，
   这样导入校验能先提示「这条预约已经过去了」再清掉。
   温和提醒只存「最近一次主动提醒的日期」，用它做「每天最多一次」的节流。 */
function normalizeSchedule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const at = Math.round(Number(raw.at));
  if (!Number.isFinite(at) || at <= 0) return null;
  const setAt = Math.round(Number(raw.setAt));
  return { at: at, setAt: (Number.isFinite(setAt) && setAt > 0) ? setAt : at };
}

function normalizeNudge(raw) {
  const ok = !!raw && typeof raw === 'object' && !Array.isArray(raw);
  const day = (ok && typeof raw.lastDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastDay)) ? raw.lastDay : null;
  return { lastDay: day };
}

/* ---------- 任务数据（v6 起：优先级 / 截止日期 / 子步骤 / 归档） ----------
   所有入口（读档、迁移、导入备份）都走同一套归一化：
   字段缺失补默认值、取值越界修正、坏条目丢弃。幂等，可以反复跑。 */

/** 设置归一化（幂等）：时长收进步进区间、布尔开关补默认值；读档与导入备份共用 */
function normalizeSettings(raw) {
  const base = defaultState().settings;
  const st = { ...base, ...((raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {}) };
  ['focus', 'short', 'long'].forEach(m => { st[m] = normDur(m, st[m]); });
  st.longEvery = Math.max(2, Math.min(12, Math.round(Number(st.longEvery)) || 4));
  st.dailyGoal = Math.max(1, Math.min(100, Math.round(Number(st.dailyGoal)) || 8));
  ['autoNext', 'sound', 'vibrate', 'livePet', 'immersive', 'nudge'].forEach(k => {
    if (typeof st[k] !== 'boolean') st[k] = k === 'autoNext' ? false : true;
  });
  if (WEATHER_IDS.indexOf(st.weather) < 0) st.weather = 'auto';   // 天气只做氛围，取值不认识就跟随日期
  return st;
}

/**
 * 计时器归一化（幂等）：补齐 total（本轮总时长，秒），
 * 老存档没有 total 时按当前设置回填；remain 不合法或超过总时长时收回边界。
 */
function normalizeTimer(raw, st) {
  const base = defaultState().timer;
  const t = { ...base, ...((raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {}) };
  if (['focus', 'short', 'long'].indexOf(t.mode) < 0) t.mode = 'focus';
  const def = (t.mode === 'focus' ? st.focus : t.mode === 'short' ? st.short : st.long) * 60;
  t.total = Math.max(0, Math.round(Number(t.total)) || 0) || def;
  t.remain = Math.max(0, Math.round(Number(t.remain)) || 0);
  if (t.remain > t.total) t.remain = t.total;
  if (!t.running && t.remain <= 0) t.remain = t.total;
  t.round = Math.max(1, Math.round(Number(t.round)) || 1);
  t.ran = t.ran === true;
  if (t.taskId !== undefined && typeof t.taskId !== 'string') t.taskId = null;
  return t;
}

/** 截止日期：只接受「YYYY-MM-DD」且必须是真实存在的日子，其它一律 null（= 没设） */
function normalizeDue(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 1970 || y > 2999 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return s;
}

/** 子步骤：最多 MAX_STEPS 条，空标题/坏对象丢掉；rep 用来给导入校验记「修了几处」 */
function normalizeSteps(raw, rep) {
  const out = [];
  if (!Array.isArray(raw)) {
    if (raw !== undefined && rep) rep.steps += 1;
    return out;
  }
  raw.forEach(s => {
    if (!s || typeof s !== 'object' || Array.isArray(s)) { if (rep) rep.steps += 1; return; }
    const title = typeof s.title === 'string' ? s.title.trim().slice(0, STEP_MAX_LEN) : '';
    if (!title) { if (rep) rep.steps += 1; return; }
    out.push({
      id: (typeof s.id === 'string' && s.id) ? s.id : uid(),
      title,
      done: s.done === true
    });
  });
  if (out.length > MAX_STEPS) {
    out.length = MAX_STEPS;
    if (rep) rep.steps += 1;
  }
  return out;
}

/**
 * 单条任务归一化；rep 是可选的问题计数器（导入备份时用来汇总提示）。
 * 返回 null 表示这条记录根本不成形（不是对象），调用方直接丢掉。
 */
function normalizeTask(raw, rep) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const numIn = (v, lo, hi, def) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def;
  };
  const tsIn = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  };

  let title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 60) : '';
  if (!title) title = '未命名任务';

  const t = {
    id: (typeof raw.id === 'string' && raw.id) ? raw.id : uid(),
    title,
    tag: typeof raw.tag === 'string' ? raw.tag.trim().slice(0, 12) : '',
    est: numIn(raw.est, 1, 20, 1),
    done: numIn(raw.done, 0, 9999, 0),
    completed: raw.completed === true,
    created: tsIn(raw.created) || Date.now(),
    completedAt: null,
    prio: PRIOS.indexOf(raw.prio) >= 0 ? raw.prio : 'mid',
    due: normalizeDue(raw.due),
    steps: normalizeSteps(raw.steps, rep),
    archived: false,
    archivedAt: null
  };
  if (raw.prio !== undefined && PRIOS.indexOf(raw.prio) < 0 && rep) rep.prio += 1;
  if (raw.due !== undefined && raw.due !== null && !t.due && rep) rep.due += 1;
  if (t.completed) t.completedAt = tsIn(raw.completedAt);
  // 归档只对「已完成」有意义：没完成却带归档标记的（手改存档）按未归档处理
  if (raw.archived === true) {
    if (t.completed) {
      t.archived = true;
      t.archivedAt = tsIn(raw.archivedAt) || t.completedAt;
    } else if (rep) {
      rep.archived += 1;
    }
  }
  return t;
}

function normalizeTasks(list) {
  if (!Array.isArray(list)) return [];
  return list.map(x => normalizeTask(x)).filter(Boolean);
}

/** 把任意版本的存档逐级升到 STATE_VERSION；未来版本（更高 v）原样保留 */
function migrate(d) {
  if (!d || typeof d !== 'object') return d;
  let v = Math.floor(Number(d.v) || 0);
  while (v < STATE_VERSION) {
    const up = MIGRATIONS[v];
    if (typeof up === 'function') {
      try { d = up(d) || d; }
      catch (e) { console.warn(`存档迁移 v${v} → v${v + 1} 失败，跳过`, e); }
    }
    v += 1;
    d.v = v;
  }
  // 兜底：v 已经是最新但 daily / hut / ach / book / tasks 缺失或损坏（手改存档、旧快照）时也各补一份
  try { Daily.ensure(d); }
  catch (e) { console.warn('按天统计初始化失败，本轮跳过', e); }
  try { d.tasks = normalizeTasks(d.tasks); }
  catch (e) { console.warn('任务归一化失败，本轮跳过', e); }
  try { d.hut = normalizeHut(d.hut); }
  catch (e) { console.warn('小屋状态初始化失败，本轮跳过', e); }
  try {
    d.pets = normalizePets(d.pets || d.pet);
    d.activePet = normActivePet(d.activePet, d.pets.length);
    delete d.pet;
  } catch (e) { console.warn('宠物状态初始化失败，本轮跳过', e); }
  try { d.deco = normalizeDeco(d.deco); }
  catch (e) { console.warn('装饰状态初始化失败，本轮跳过', e); }
  try { d.ach = normalizeAch(d.ach); }
  catch (e) { console.warn('成就初始化失败，本轮跳过', e); }
  try { d.book = normalizeBook(d.book); }
  catch (e) { console.warn('年鉴初始化失败，本轮跳过', e); }
  try { d.schedule = normalizeSchedule(d.schedule); }
  catch (e) { console.warn('预约专注初始化失败，本轮跳过', e); }
  try { d.nudge = normalizeNudge(d.nudge); }
  catch (e) { console.warn('温和提醒状态初始化失败，本轮跳过', e); }
  return d;
}

/* ---------- 小屋数据 ---------- */
const intIn = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0;
};

/**
 * 小屋状态归一化（幂等）：字段缺失、数值越界、建造记录乱序/含无效 id
 * 都在这里修好，只保留「从第一件开始连续建成」的前缀，避免手改存档
 * 跳过前置物件，出现悬空的建造进度。
 * zones 不信任存档里的值，一律按建造进度重新推导（分区是进度的结果）。
 * builtAt 只保留「确实建成」的物件的合法时间戳（年鉴按它归月）。
 */
function normalizeHut(raw) {
  const out = { mat: 0, matTotal: 0, built: [], builtAt: {}, zones: ['main'] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  out.mat = intIn(raw.mat, 0, 1e6);
  out.matTotal = Math.max(out.mat, intIn(raw.matTotal, 0, 1e7));
  const has = new Set((Array.isArray(raw.built) ? raw.built : [])
    .filter(x => typeof x === 'string'));
  for (let i = 0; i < HUT_IDS.length; i++) {
    if (!has.has(HUT_IDS[i])) break;
    out.built.push(HUT_IDS[i]);
  }
  out.zones = hutZonesOf(out.built);
  const at = (raw.builtAt && typeof raw.builtAt === 'object' && !Array.isArray(raw.builtAt)) ? raw.builtAt : {};
  out.built.forEach(id => {
    const t = Number(at[id]);
    if (Number.isFinite(t) && t > 0) out.builtAt[id] = Math.round(t);
  });
  return out;
}

/* ---------- 季节 / 天气 / 装饰 ---------- */

/** 某个月份（1–12）属于哪个季节；非法值按当前月份算，永远返回一个季节 */
function seasonOf(month) {
  const m = Math.round(Number(month));
  const mm = (Number.isFinite(m) && m >= 1 && m <= 12) ? m : new Date().getMonth() + 1;
  return SEASON_MAP[mm] || SEASONS[0];
}
/** 现在是什么季节：按月自动，换月就换景 */
function seasonNow() { return seasonOf(new Date().getMonth() + 1); }

/** 同一天固定、换天才变的哈希：决定「今天下不下雨/雪」，离线也不用网络 */
function dayHash(t = Date.now()) {
  const d = new Date(t);
  const h = (d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate()) % 97;
  return Math.abs(h);
}

/** 现在是什么天气：手动档优先，否则按日期 + 季节挑一个 */
function weatherNow() {
  const set = (S && S.settings) ? S.settings.weather : 'auto';
  if (set && set !== 'auto' && WEATHER_MAP[set]) return set;
  const s = seasonNow().id;
  const h = dayHash();
  if (s === 'winter') return h % 10 < 5 ? 'snow' : 'clear';   // 冬天一半日子在下雪
  if (s === 'autumn') return h % 10 < 2 ? 'rain' : 'clear';
  return h % 10 < 3 ? 'rain' : 'clear';
}

/** 装饰目录里查一件；不存在返回 null */
function decoById(kind, id) {
  const list = DECO[kind];
  if (!Array.isArray(list)) return null;
  return list.find(it => it.id === id) || null;
}

/** 这件装饰买了没：默认款永远算买过，所以随时能换回来 */
function decoOwned(kind, id) {
  return !!(S && S.deco && Array.isArray(S.deco.owned) && S.deco.owned.indexOf(decoKey(kind, id)) >= 0);
}

/** 默认装饰：三件默认款，且默认就拥有（免费、随时能换回来） */
function defaultDeco() {
  return {
    wall: DECO_DEFAULT.wall, floor: DECO_DEFAULT.floor, win: DECO_DEFAULT.win,
    owned: DECO_KINDS.map(k => decoKey(k, DECO_DEFAULT[k]))
  };
}

/**
 * 装饰归一化（幂等）：不认识的款式丢掉，没买过的不能穿（换回默认款），
 * 默认款永远在已拥有里 —— 于是「随时换回」不需要额外判断。
 */
function normalizeDeco(raw) {
  const out = defaultDeco();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const owned = new Set(out.owned);
  (Array.isArray(raw.owned) ? raw.owned : []).forEach(k => {
    if (typeof k !== 'string') return;
    const parts = k.split(':');
    if (parts.length !== 2 || !decoById(parts[0], parts[1])) return;
    owned.add(decoKey(parts[0], parts[1]));
  });
  out.owned = [];
  DECO_KINDS.forEach(kind => DECO[kind].forEach(it => {
    const k = decoKey(kind, it.id);
    if (owned.has(k)) out.owned.push(k);
  }));
  DECO_KINDS.forEach(kind => {
    const v = raw[kind];
    out[kind] = (typeof v === 'string' && out.owned.indexOf(decoKey(kind, v)) >= 0)
      ? v : DECO_DEFAULT[kind];
  });
  return out;
}

/* ---------- 宠物数据（最多两只） ---------- */
const PET_MAX = 2;

/** 一只宠物的默认状态；新领养的第二只也走这里 */
function defaultPet() {
  const now = Date.now();
  return {
    id: uid(), type: 'cat', variant: 0, name: T('pet.defaultCat'),
    hunger: 82, mood: 80, energy: 78, clean: 76,
    bondTotal: 0, fed: 0, lastTick: now, born: now,
    equipped: { neck: null, head: null, eyes: null }
  };
}

/** 单只宠物归一化：数值收进 0–100，配饰只认商店里真实存在的同槽位商品 */
function normalizePet(raw, idx) {
  const d = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const base = defaultPet();
  const num = (v, lo, hi, def) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def;
  };
  const ts = (v, def) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : def;
  };
  const wear = (slot, v) => {
    if (typeof v !== 'string' || !v) return null;
    const it = SHOP.find(x => x.id === v && x.cat === 'wear' && x.slot === slot);
    return it ? v : null;
  };
  const eq = (d.equipped && typeof d.equipped === 'object' && !Array.isArray(d.equipped)) ? d.equipped : {};
  const name = typeof d.name === 'string' ? d.name.trim().slice(0, 10) : '';
  return {
    id: (typeof d.id === 'string' && d.id) ? d.id : base.id,
    type: d.type === 'dog' ? 'dog' : 'cat',
    variant: Math.max(0, Math.min(3, Math.round(Number(d.variant)) || 0)),
    name: name || (idx ? T('pet.defaultDog') : T('pet.defaultCat')),
    hunger: num(d.hunger, 0, 100, base.hunger),
    mood: num(d.mood, 0, 100, base.mood),
    energy: num(d.energy, 0, 100, base.energy),
    clean: num(d.clean, 0, 100, base.clean),
    bondTotal: num(d.bondTotal, 0, 1e6, 0),
    fed: Math.round(num(d.fed, 0, 1e6, 0)),
    lastTick: ts(d.lastTick, base.lastTick),
    born: ts(d.born, base.born),
    equipped: { neck: wear('neck', eq.neck), head: wear('head', eq.head), eyes: wear('eyes', eq.eyes) }
  };
}

/** 1–2 只：数组原样收，老存档的单个 pet 对象也当成一只 */
function normalizePets(raw) {
  const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
  const out = [];
  for (let i = 0; i < list.length && out.length < PET_MAX; i++) {
    const p = list[i];
    if (!p || typeof p !== 'object' || Array.isArray(p)) continue;
    out.push(normalizePet(p, out.length));
  }
  if (!out.length) out.push(normalizePet(null, 0));
  return out;
}

/** 当前宠物下标：越界一律回到第一只 */
function normActivePet(v, n) {
  const i = Math.floor(Number(v));
  const max = Math.max(1, Number(n) || 1);
  return (Number.isFinite(i) && i >= 0 && i < max) ? i : 0;
}

/** 现在在屋里的那只（S.pet 就是它的只读快捷方式） */
function petNow() {
  const list = (S && Array.isArray(S.pets)) ? S.pets : [];
  return list[S.activePet] || list[0];
}

/** 屋里的另一只；只有一只时返回 null */
function matePet() {
  const list = (S && Array.isArray(S.pets)) ? S.pets : [];
  if (list.length < 2) return null;
  return list[(S.activePet + 1) % list.length] || null;
}

/**
 * S.pet 兼容层：非枚举的只读访问器，老代码（含 stats.js）读 S.pet 拿到的
 * 永远是「当前在屋里的那只」，序列化时又不会重复写一份宠物数据。
 */
function wirePetRef(st) {
  try {
    Object.defineProperty(st, 'pet', {
      configurable: true,
      enumerable: false,
      get() {
        const list = Array.isArray(this.pets) ? this.pets : [];
        return list[this.activePet] || list[0];
      }
    });
  } catch (e) {
    console.warn('S.pet 只读访问器创建失败，改用普通字段', e);
    st.pet = (st.pets || [])[st.activePet] || (st.pets || [])[0];
  }
  return st;
}

/* ---------- 小屋加成 ----------
   每件物件只给「减速 / 微增」，全部建完也压得住：
   专注 +2 积分、完成心情 +2、心情衰减 -12%（夜间 -42%）、清洁 -25%、精力 -20%。
   所有减益类加成合计再封顶 50%，避免以后加物件把衰减压到 0。 */
const PERK_CAP = 0.5;

function hutPerks() {
  const built = (S && Array.isArray(S.hut.built)) ? S.hut.built : [];
  const acc = { focusPts: 0, sessionMood: 0, moodDecay: 0, nightMoodDecay: 0, cleanDecay: 0, energyDecay: 0 };
  HUT_ITEMS.forEach(it => {
    if (built.indexOf(it.id) < 0) return;
    Object.keys(it.eff || {}).forEach(k => {
      if (k in acc) acc[k] += it.eff[k];
    });
  });
  ['moodDecay', 'nightMoodDecay', 'cleanDecay', 'energyDecay'].forEach(k => {
    acc[k] = Math.min(PERK_CAP, Math.max(0, acc[k]));
  });
  return acc;
}

/** 当前生效的小屋加成，给界面用的人话列表 */
function hutPerkSummary() {
  const k = hutPerks();
  const out = [];
  const pct = (v) => Math.round(v * 100) + '%';
  if (k.focusPts) out.push(T('content.perkFocus', { n: k.focusPts }));
  if (k.sessionMood) out.push(T('content.perkMood', { n: k.sessionMood }));
  if (k.moodDecay) out.push(T('content.perkMoodDecay', { p: pct(k.moodDecay) }));
  if (k.nightMoodDecay) out.push(T('content.perkNightDecay', { p: pct(k.nightMoodDecay) }));
  if (k.cleanDecay) out.push(T('content.perkCleanDecay', { p: pct(k.cleanDecay) }));
  if (k.energyDecay) out.push(T('content.perkEnergyDecay', { p: pct(k.energyDecay) }));
  return out;
}

/** 晚上 20 点到次日 6 点：地灯 / 串灯的加成生效，宠物也开始打盹 */
function isNight() {
  const h = new Date().getHours();
  return h >= 20 || h < 6;
}

/** 屋里是否要有动态：用户开关 + 系统「减少动画」任意一个关掉就静止 */
function livePetOn() {
  return S.settings.livePet !== false && !reduceMotion();
}


/** 读取存档时发现的问题，展示在「我的」页 */
let storageWarn = null;   // { key, vars } —— 存键而不是成品文案，切语言时能重算
const errMsg = (e) => (e && e.name ? e.name + (e.message ? ': ' + e.message : '') : String(e));

let S = load();
let petSig = '';

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORE_KEY);
  } catch (e) {
    storageWarn = { key: 'err.storageNoAccess', vars: { e: errMsg(e) } };
    return defaultState();
  }
  if (!raw) return defaultState();
  try {
    const d = migrate(JSON.parse(raw));
    const base = defaultState();
    const settings = normalizeSettings({ ...base.settings, ...(d.settings || {}) });
    const pets = normalizePets(d.pets || d.pet);
    return wirePetRef({
      ...base, ...d,
      settings,
      timer: normalizeTimer({ ...base.timer, ...(d.timer || {}) }, settings),
      pets,
      activePet: normActivePet(d.activePet, pets.length),
      deco: normalizeDeco(d.deco),
      streak: { ...base.streak, ...(d.streak || {}) },
      inventory: d.inventory || base.inventory,
      tasks: normalizeTasks(d.tasks),
      hut: normalizeHut(d.hut),
      ach: normalizeAch(d.ach),
      book: normalizeBook(d.book),
      daily: (d.daily && typeof d.daily === 'object' && !Array.isArray(d.daily)) ? d.daily : base.daily
    });
  } catch (e) {
    console.warn('读取存档失败，使用默认状态', e);
    // 不静默丢数据：把读不动的原文另存一份，并提示用户先导出
    try { localStorage.setItem(CORRUPT_KEY, raw); } catch (e2) { /* 配额满就算了 */ }
    storageWarn = { key: 'err.storageCorrupt', vars: { e: errMsg(e), key: CORRUPT_KEY } };
    return defaultState();
  }
}

/* ------------------------------------------------------------
 * 1.5 保存 / 历史快照
 * ---------------------------------------------------------- */
let saveTimer = null;
let notifiedSaveFail = false;

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { flushSave(); }, 120);
}

function safeStringify(obj) {
  try { return JSON.stringify(obj); }
  catch (e) { return null; }
}

function writeStore(json) {
  try { localStorage.setItem(STORE_KEY, json); return null; }
  catch (e) { return e || new Error('unknown'); }
}

const isQuotaErr = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  || e.code === 22 || e.code === 1014);

function storageErrText(e) {
  if (!e) return T('err.unknown');
  if (isQuotaErr(e)) return T('err.quota');
  return T('err.writeFail', { e: errMsg(e) });
}

/** 立即落盘。失败时先清快照腾地方重试，再明确提示，绝不静默 */
function flushSave() {
  clearTimeout(saveTimer);
  const json = safeStringify(S);
  if (json == null) { notifySaveFail(T('err.noSerialize')); return false; }
  let err = writeStore(json);
  if (!err) { notifiedSaveFail = false; maybeSnapshot(json); return true; }
  if (clearSnapshots()) {
    err = writeStore(json);
    if (!err) {
      notifiedSaveFail = false;
      toast(T('toast.saveTight'), 2800);
      return true;
    }
  }
  notifySaveFail(storageErrText(err));
  return false;
}

function notifySaveFail(msg) {
  if (notifiedSaveFail) return;   // 一次会话只打扰一次，避免每 120ms 弹一遍
  notifiedSaveFail = true;
  openSheet(`
    <h2>${T('sheet.saveFailTitle')}</h2>
    <div class="sub">${esc(msg)}</div>
    <div class="card" style="margin:0">
      <div class="tiny" style="line-height:1.9">${T('sheet.saveFailBody')}</div>
    </div>
    <div class="btn-row">
      <button class="btn" data-close>${T('sheet.ok')}</button>
      <button class="btn primary" id="sfExport">${T('sheet.saveFailExport')}</button>
    </div>`, (el) => {
    el.querySelector('#sfExport').addEventListener('click', () => { closeSheet(); exportData(); });
  });
}

function readSnapshots() {
  let list = [];
  try {
    const raw = localStorage.getItem(SNAP_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        list = arr
          .filter(x => x && typeof x.json === 'string' && Number.isFinite(Number(x.ts)))
          .map(x => ({
            ts: Number(x.ts), v: Number(x.v) || 0,
            size: Number(x.size) || x.json.length,
            points: Number(x.points) || 0, pomodoros: Number(x.pomodoros) || 0,
            json: x.json
          }))
          .slice(0, SNAP_KEEP);
      }
    }
  } catch (e) { console.warn('读取历史快照失败', e); }
  return list;
}

function writeSnapshots(list) {
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(list)); return true; }
  catch (e) { return false; }
}

/** 留一份快照：force=true 时忽略时间间隔（导入/恢复前主动留档） */
function maybeSnapshot(json, force) {
  if (!json) return false;
  if (json.length > SNAP_MAX_BYTES) return false;          // 单份限量，别把配额吃光
  const list = readSnapshots();
  const now = Date.now();
  if (!force && list.length && now - list[0].ts < SNAP_GAP) return false;
  list.unshift({
    ts: now, v: S.v, size: json.length,
    points: Number(S.points) || 0, pomodoros: Number(S.totalPomodoros) || 0,
    json
  });
  while (list.length > SNAP_KEEP) list.pop();
  let ok = writeSnapshots(list);
  while (!ok && list.length > 1) {                          // 配额不够就丢最老的再试
    list.pop();
    ok = writeSnapshots(list);
  }
  if (!ok) { try { localStorage.removeItem(SNAP_KEY); } catch (e) { /* ignore */ } }
  return ok;
}

function clearSnapshots() {
  try {
    if (localStorage.getItem(SNAP_KEY) == null) return false;
    localStorage.removeItem(SNAP_KEY);
    return true;
  } catch (e) { return false; }
}


/* ------------------------------------------------------------
 * 2. 工具
 * ---------------------------------------------------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (n, a = 0, b = 100) => Math.max(a, Math.min(b, n));
const esc = (s) => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** 某个时刻所在那天的 0 点（本地时区）；归档清理按它切天 */
const dayStart = (t = Date.now()) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const fmtClock = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
/* 用函数声明而不是箭头常量：读档时的迁移会用到它，那时箭头常量还没初始化（TDZ） */
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
/** 系统是否要求「减少动画」：滚动等 JS 动效跟随这条偏好 */
const reduceMotion = () => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (e) { return false; }
};

function toast(msg, ms = 1900) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('on'), ms);
}

/* 原生桥：Android 外壳注入 window.AndroidTimer；浏览器中不存在，自动降级为 Web API。
   每次调用时才去取桥对象（而不是启动时抓一次），这样测试页可以注入假桥来验证调用参数 */
const bridge = () => (typeof window.AndroidTimer !== 'undefined' && window.AndroidTimer !== null) ? window.AndroidTimer : null;
const nativeCall = (fn, ...args) => {
  const b = bridge();
  if (!b) return undefined;
  try { return b[fn](...args); } catch (e) { return undefined; }
};
/* 最近一次「网页 → 原生」写入的时间：用来忽略比它更旧的原生状态（避免旧状态把新计时顶掉） */
let nativeStamp = 0;

const Native = {
  get ok() { return bridge() !== null; },
  /** 交给我们托管：精确闹钟 + 前台服务，计时不再依赖页面是否在前台 */
  schedule(ms, title, body, mode) {
    if (!bridge()) return;
    nativeStamp = Date.now();
    nativeCall('scheduleAlarm', Date.now() + Math.max(1500, Math.round(ms)), title, body, mode || 'focus');
  },
  /** 撤销闹钟与前台服务（暂停 / 重置 / 结算时） */
  cancel() {
    nativeStamp = Date.now();
    nativeCall('cancelAlarm');
  },
  /** 读原生侧当前的计时状态（通知栏点过暂停 / 结束之后，网页要跟上） */
  getState() {
    const raw = nativeCall('getTimerState');
    if (typeof raw !== 'string' || !raw) return null;
    try {
      const o = JSON.parse(raw);
      return (o && typeof o === 'object') ? o : null;
    } catch (e) { return null; }
  },
  /** 预约专注：落盘 + 排一条独立的系统闹钟（和计时的闹钟互不干扰） */
  scheduleFocus(at, title, body, action) {
    if (!bridge()) return;
    nativeCall('scheduleFocus', Math.round(at), title, body, action);
  },
  /** 撤销预约（安全、取消、到点后用掉都走这里） */
  cancelScheduledFocus() { nativeCall('cancelScheduledFocus'); },
  /** 原生侧的预约（JSON → 对象）；没有预约时返回 null */
  getSchedule() {
    const raw = nativeCall('getSchedule');
    if (typeof raw !== 'string' || !raw) return null;
    try {
      const o = JSON.parse(raw);
      return (o && typeof o === 'object') ? o : null;
    } catch (e) { return null; }
  },
  /** 系统是否给了精确闹钟权限；非安卓环境视为可用 */
  exactAllowed() { const v = nativeCall('exactAlarmAllowed'); return v === undefined ? true : v !== false; },
  openExactAlarmSettings() { nativeCall('openExactAlarmSettings'); },
  vibrate(p) { nativeCall('vibrate', Array.isArray(p) ? (p[0] || 40) : (Number(p) || 20)); },
  awake(on) { nativeCall('awake', !!on); },
  notify(title, body) { nativeCall('notify', title, body); },
  toast(msg) { nativeCall('toast', msg); },
  /** 沉浸模式状态同步给原生：安卓返回键优先退出沉浸，而不是直接退出 App */
  setImmersive(on) { nativeCall('setImmersiveFlag', !!on); },
  /** 安卓：把备份文本交给系统分享（原生 Intent） */
  shareBackup(text, name) { nativeCall('shareText', String(text), String(name)); }
};

function buzz(p = 18) {
  if (!S.settings.vibrate) return;
  if (Native.ok) { Native.vibrate(p); return; }
  if (navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* ignore */ } }
}

/* 提示音：WebAudio 合成，无需音频文件 */
let actx = null;
function beep(kind = 'end') {
  if (!S.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const notes = kind === 'end' ? [880, 1174.7, 1318.5] : kind === 'coin' ? [1046.5, 1396.9] : [659.3];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t0 = actx.currentTime + i * 0.13;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + 0.36);
    });
  } catch (e) { /* 静默失败 */ }
}

/* 弹层
   openSheet  = 底部抽屉（M3 bottom sheet，玻璃）
   openDialog = 居中弹窗（M3 dialog，玻璃），用于确认类操作
   两者共用同一套遮罩与 #sheetBody，关闭逻辑一致 */
let sheetOpener = null;

function openSheet(html, mount, opts) {
  const mask = $('#mask');
  const sheet = $('#sheet');
  if (!mask.classList.contains('on')) sheetOpener = document.activeElement;
  mask.classList.toggle('dialog', !!(opts && opts.dialog));
  $('#sheetBody').innerHTML = html;
  mask.classList.add('on');
  if (mount) mount($('#sheetBody'));
  /* 弹层的无障碍标签跟着标题走：读屏用户一听就知道现在是什么面板 */
  const h2 = $('#sheetBody').querySelector('h2');
  if (h2 && sheet) {
    h2.id = h2.id || 'sheetTitle';
    sheet.setAttribute('aria-labelledby', h2.id);
  } else if (sheet) {
    sheet.removeAttribute('aria-labelledby');
  }
  /* 背后主区标成 inert：焦点、读屏、点击都不会落到被遮住的页面上 */
  const app = $('#app');
  if (app) { app.setAttribute('inert', ''); app.setAttribute('aria-hidden', 'true'); }
  // 焦点移进弹层：键盘 / 读屏用户不会落在背后的页面上
  if (sheet && sheet.focus) { try { sheet.focus({ preventScroll: true }); } catch (e) { try { sheet.focus(); } catch (e2) { /* 老引擎忽略 */ } } }
}

function openDialog(html, mount) { openSheet(html, mount, { dialog: true }); }

function closeSheet() {
  $('#mask').classList.remove('on', 'dialog');
  const app = $('#app');
  if (app) { app.removeAttribute('inert'); app.removeAttribute('aria-hidden'); }
  const back = sheetOpener;
  sheetOpener = null;
  if (back && back.focus && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}

/** 弹层里的 Tab 循环：焦点到边界时绕回弹层内部，不会跑到背后的页面上 */
function trapTab(e) {
  const sheet = $('#sheet');
  if (!sheet) return;
  const items = $$('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', sheet)
    .filter(el => el.offsetParent !== null || el === document.activeElement);
  if (!items.length) { e.preventDefault(); sheet.focus(); return; }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (!sheet.contains(active)) { e.preventDefault(); first.focus(); return; }
  if (e.shiftKey && (active === first || active === sheet)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
}

/* ------------------------------------------------------------
 * 3. 积分 / 等级
 * ---------------------------------------------------------- */
function addPoints(delta, reason) {
  S.points += delta;
  if (delta > 0) S.totalEarned += delta;
  S.ledger.unshift({ id: uid(), ts: Date.now(), delta, reason, bal: S.points });
  if (S.ledger.length > 400) S.ledger.length = 400;
  Daily.addPoints(S, Date.now(), delta);
  save();
  renderTop();
  return S.points;
}

const levelInfo = () => {
  const m = S.totalFocusMin;
  const lv = Math.floor(m / 60) + 1;
  const into = m % 60;
  return { lv, into, need: 60, title: titleName(Math.min(Math.floor((lv - 1) / 3), TITLE_COUNT - 1)) };
};

/* ------------------------------------------------------------
 * 4. 番茄钟
 * ---------------------------------------------------------- */
const DUR = (mode) => {
  const s = S.settings;
  return (mode === 'focus' ? s.focus : mode === 'short' ? s.short : s.long) * 60;
};
/** 本轮的总时长（秒）：以开始那一刻的快照为准，中途改设置不影响这一轮 */
const sessTotal = (t) => (t && t.total > 0 ? t.total : DUR(t.mode));

function setMode(mode, silent) {
  const t = S.timer;
  if (t.running) { if (!silent) toast(T('toast.pausedFirst')); return; }
  t.mode = mode;
  t.total = DUR(mode);
  t.remain = t.total;
  t.ran = false;
  save();
  renderTimer(); renderChips();
}

/** 改某一模式的时长：只影响「下一轮」，不影响正在进行的计时（本轮总量已快照） */
function applyDur(mode, value) {
  const next = normDur(mode, value);
  const s = S.settings;
  if (s[mode] === next) return false;
  s[mode] = next;
  const t = S.timer;
  // 尚未开始（剩余 = 总量）的这一轮跟着变；已暂停 / 进行中的保持原样
  if (!t.running && t.mode === mode && t.remain === t.total) {
    t.total = next * 60;
    t.remain = t.total;
  }
  save();
  renderTimer(); renderTop();
  return true;
}

/** 步进器：按当前模式 ±一步，撞到边界就提示一下 */
function stepDur(dir) {
  const mode = S.timer.mode;
  const r = durRule(mode);
  const cur = S.settings[mode];
  const next = Math.max(r.min, Math.min(r.max, cur + dir * r.step));
  if (next === cur) {
    toast(dir > 0
      ? T('toast.durMax', { name: modeName(mode), n: r.max })
      : T('toast.durMin', { name: modeName(mode), n: r.min }));
    return;
  }
  applyDur(mode, next);
  buzz(8);
  if (S.timer.running) toast(T('toast.durNext', { n: next, m: Math.round(sessTotal(S.timer) / 60) }), 2400);
}

function startTimer() {
  const t = S.timer;
  const fresh = !t.ran;                     // 本轮还没跑过（不是「继续」）
  if (t.remain <= 0) t.remain = sessTotal(t);
  if (t.mode === 'focus' && !t.taskId) {
    // 没绑任务时自动挑「当前排序下第一条未完成的任务」，避免自由专注漏记
    const first = sortTasks(S.tasks.filter(x => x && !x.completed), taskSort)[0];
    if (first) t.taskId = first.id;
  }
  t.running = true;
  t.ran = true;
  t.endAt = Date.now() + t.remain * 1000;
  save();
  requestWake();
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* ignore */ }
  renderTimer();
  buzz(10);
  handToSystem(t);
  maybeGuideExactAlarm();
  // 全新一轮专注：可选自动进入沉浸模式（继续 / 恢复不重复打扰）
  if (fresh && t.mode === 'focus' && S.settings.immersive !== false) setImmersive(true);
}

/* 把「正在计时」交给系统：精确闹钟（到点通知）+ 前台服务（计时不被回收） */
function handToSystem(t) {
  const focus = t.mode === 'focus';
  Native.schedule(t.endAt - Date.now(),
    focus ? T('notify.focusTitle') : T('notify.breakTitle'),
    focus ? T('notify.focusBody', { name: (petNow() || {}).name || T('notify.petFallback') }) : T('notify.breakBody'),
    t.mode);
}

/* 重排一次系统侧托管：App 冷启动、被强行停止后重新打开、从后台回前台都走这里 */
function resyncTimer() {
  const t = S.timer;
  if (!t.running || !t.endAt) { Native.cancel(); return; }
  handToSystem(t);
}

/* 精确闹钟权限缺失时，只提示一次，并给出直达系统设置的入口（不静默降级） */
const EXACT_TIP_KEY = 'focuspet.exactAlarmTip.v1';

function exactTipDone() {
  try { return localStorage.getItem(EXACT_TIP_KEY) === '1'; } catch (e) { return true; }
}
function markExactTip() {
  try { localStorage.setItem(EXACT_TIP_KEY, '1'); } catch (e) { /* 无痕模式等，忽略 */ }
}

function maybeGuideExactAlarm() {
  if (!Native.ok || exactTipDone() || Native.exactAllowed()) return false;
  markExactTip();
  openSheet(`
    <div class="reward">
      <div class="em">⏰</div>
      <h2>${T('sheet.exactTitle')}</h2>
      <div class="detail" style="text-align:left">${T('sheet.exactBody')}</div>
      <div class="btn-row">
        <button class="btn" data-close>${T('sheet.exactLater')}</button>
        <button class="btn primary" id="goExact">${T('sheet.exactGo')}</button>
      </div>
    </div>`, (el) => {
    el.querySelector('#goExact').addEventListener('click', () => {
      Native.openExactAlarmSettings();
      closeSheet();
      toast(T('toast.exactBack'), 2600);
    });
  });
  return true;
}

function pauseTimer(opt) {
  const t = S.timer;
  if (!t.running) return;
  t.remain = Math.max(0, Math.round((t.endAt - Date.now()) / 1000));
  t.running = false;
  t.endAt = null;
  releaseWake();
  // 从通知栏暂停时原生侧已经是「已暂停」，这里不能再 cancel 掉那条常驻通知
  if (!(opt && opt.fromNative)) Native.cancel();
  save();
  renderTimer();
}

function resetTimer() {
  const t = S.timer;
  t.running = false; t.endAt = null;
  t.ran = false;
  t.total = DUR(t.mode);
  t.remain = t.total;
  releaseWake();
  Native.cancel();
  save();
  renderTimer();
}

function skipSession() {
  const t = S.timer;
  if (t.mode === 'focus') toast(T('toast.skipped'));
  nextMode(false);
  t.running = false; t.endAt = null;
  t.ran = false;
  t.total = DUR(t.mode);
  t.remain = t.total;
  releaseWake(); Native.cancel(); save(); renderTimer(); renderChips();
}

function nextMode(afterFocus) {
  const t = S.timer;
  if (t.mode === 'focus') {
    // t.round 已经在 completeSession 里自增，所以「刚跑完的那一轮」是 round - 1
    const finished = t.round - 1;
    t.mode = (afterFocus && isCycleEndRound(finished, cycleEvery())) ? 'long' : 'short';
  } else {
    t.mode = 'focus';
  }
  t.running = false; t.endAt = null; t.ran = false;
  t.total = DUR(t.mode);
  t.remain = t.total;
}

/** 下一段是什么（专注 / 短休 / 长休）：与 nextMode 的判定保持同一套规则，显示不说谎 */
function upcomingMode() {
  const t = S.timer;
  if (t.mode !== 'focus') return 'focus';
  // 这一轮（round）跑完会不会到长休：就是同一个 isCycleEndRound
  return isCycleEndRound(t.round, cycleEvery()) ? 'long' : 'short';
}

/* ---- 沉浸模式：只留圆环、剩余时间与当前任务，退出按钮固定在顶部 ---- */
function setImmersive(on) {
  const want = !!on;
  const body = document.body;
  if (body.classList.contains('is-immersive') === want) { renderImmersive(); return; }
  body.classList.toggle('is-immersive', want);
  Native.setImmersive(want);
  if (want) {
    // 焦点交给退出按钮：键盘 / 读屏用户不会困在被隐藏的区域里
    const btn = $('#btnImmExit');
    if (btn && btn.focus) {
      try { btn.focus({ preventScroll: true }); } catch (e) { try { btn.focus(); } catch (e2) { /* ignore */ } }
    }
    toast(T('toast.enterImm'), 2600);
  }
  renderImmersive();
}
const immersiveOn = () => document.body.classList.contains('is-immersive');

function renderImmersive() {
  const el = $('#immTask');
  if (!el) return;
  const t = S.tasks.find(x => x.id === S.timer.taskId);
  el.textContent = t ? t.title : T('focus.immTaskFree');
}

/**
 * 原生侧状态回到网页。
 * 通知栏的「暂停 / 继续 / 结束本轮」是原生直接改的状态（网页可能根本没在前台），
 * 所以这里按「原生说了算」把差异补回网页；比本地最近一次写入更旧的状态直接丢掉。
 * ns = { running, paused, endAt, remainMs, mode, updatedAt }
 */
function syncFromNative(ns, opts) {
  if (!ns || typeof ns !== 'object') return false;
  const stamp = Number(ns.updatedAt) || 0;
  if (stamp && stamp < nativeStamp) return false;
  const quiet = !!(opts && opts.quiet);
  const t = S.timer;
  const remainSec = Math.max(0, Math.round((Number(ns.remainMs) || 0) / 1000));

  if (ns.paused) {
    if (!t.running) {
      if (remainSec && t.remain !== remainSec) { t.remain = remainSec; renderTimer(); return true; }
      return false;
    }
    t.running = false;
    t.endAt = null;
    t.remain = remainSec;
    releaseWake();
    save(); renderTimer();
    if (!quiet) toast(T('toast.nativePaused'), 2400);
    return true;
  }

  if (Number(ns.endAt) > 0) {
    if (t.running && Math.abs((t.endAt || 0) - Number(ns.endAt)) <= 1200) return false;
    t.running = true;
    t.endAt = Number(ns.endAt);
    t.remain = Math.max(0, Math.round((t.endAt - Date.now()) / 1000));
    if (['focus', 'short', 'long'].indexOf(ns.mode) >= 0) t.mode = ns.mode;
    requestWake();
    save(); renderTimer();
    if (!quiet) toast(T('toast.nativeResumed'), 2000);
    return true;
  }

  // 原生侧明确「被用户在通知栏结束了本轮」：按未完成处理（到点结束不会带这个标记，走自己的结算）
  if (ns.ended && t.running) {
    t.running = false; t.endAt = null;
    t.ran = false;
    t.total = DUR(t.mode); t.remain = t.total;
    releaseWake();
    save(); renderTimer();
    if (!quiet) toast(T('toast.nativeEnded'), 2400);
    return true;
  }
  return false;
}

/* 原生主动推状态（Activity 在前台时，通知栏一点就同步过来） */
window.__fpNativeState = function (data) {
  let ns = data;
  if (typeof data === 'string') {
    try { ns = JSON.parse(data); } catch (e) { return false; }
  }
  return syncFromNative(ns);
};

/* 安卓返回键：沉浸模式先退出沉浸 */
window.__fpExitImmersive = function () { return setImmersive(false); };

let wakeLock = null;
async function requestWake() {
  Native.awake(true);
  try {
    if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
  } catch (e) { /* 不支持则忽略 */ }
}
function releaseWake() {
  Native.awake(false);
  try { if (wakeLock) { wakeLock.release(); wakeLock = null; } } catch (e) { /* ignore */ }
}

/* 计时心跳 */
function tickTimer() {
  const t = S.timer;
  if (!t.running) return;
  const left = Math.round((t.endAt - Date.now()) / 1000);
  t.remain = Math.max(0, left);
  if (left <= 0) { completeSession(); return; }
  paintTimer();
}

function completeSession() {
  const t = S.timer;
  const mode = t.mode;
  const total = sessTotal(t);              // 以本轮开始时的快照结算，改设置不影响已跑的时长
  const auto = !!S.settings.autoNext;      // 结束后自动开始下一段
  t.running = false; t.endAt = null;
  releaseWake();
  Native.cancel();
  setImmersive(false);                     // 一轮结束：把导航与完整信息还给用户

  let gained = 0;
  if (mode === 'focus') {
    const mins = Math.round(total / 60);
    const isCycleEnd = isCycleEndRound(t.round, cycleEvery());
    const perk = hutPerks();

    let pts = 10;
    const bonus = [];
    // 绑定的任务必须还在、且没完成，才给绑定奖励并记番茄（避免奖励与卡片进度对不上）
    const task = S.tasks.find(x => x.id === t.taskId);
    const liveTask = (task && !task.completed) ? task : null;
    if (mins >= 45) { pts += 8; bonus.push(T('reward.bLong')); }
    else if (mins >= 30) { pts += 4; bonus.push(T('reward.bMid')); }
    if (liveTask) { pts += 2; bonus.push(T('reward.bTask')); }
    // 四连击与长休同边界：这一轮正是循环的最后一轮（见 isCycleEndRound 注释）
    if (isCycleEnd) { pts += 15; bonus.push(T('reward.bCycle')); }
    if (perk.focusPts) { pts += perk.focusPts; bonus.push(T('reward.bHut', { n: perk.focusPts })); }

    if (liveTask) liveTask.done = (liveTask.done || 0) + 1;

    const now = Date.now();
    S.logs.unshift({
      id: uid(), ts: now, day: dayKey(now), type: 'focus',
      minutes: mins, points: pts, task: task ? task.title : null
    });
    if (S.logs.length > 500) S.logs.length = 500;
    Daily.addFocus(S, now, mins);

    S.totalFocusMin += mins;
    S.totalPomodoros += 1;
    // 账本理由属于历史数据（成就用它反推首次购买 / 签到），固定写中文，不随界面语言变
    addPoints(pts, `完成 ${mins} 分钟专注`);
    // 建材与积分同处结算，但各记各的（不进积分账本，也不受积分影响）
    const mat = matGain(mins);
    addMaterials(mat);

    // 宠物陪伴奖励（挂画让这一刻的心情再好一点）
    // 两只宠物各自结算心情与亲密度，但积分 / 木料 / 番茄只有一份 —— 第二只不加产出
    const gainMood = 8 + perk.sessionMood;
    const now2 = Date.now();
    S.pets.forEach(p => {
      p.mood = clamp(p.mood + gainMood);
      p.bondTotal += 2;
      p.lastTick = now2;
    });

    t.round += 1;
    nextMode(true);

    beep('end'); buzz([40, 60, 40]);
    const goalHit = checkGoal();
    checkAch();                       // 成就：轻量浮条，不打断结算
    gained = pts + (goalHit ? 20 : 0);
    if (!auto) {
      showReward({
        pts, bonus, mins, goalHit, mat,
        taskTitle: task ? task.title : '',
        todayN: S.logs.filter(l => l.day === now && l.type === 'focus').length,
        streak: streakInfo().count,
        next: t.mode                    // nextMode(true) 已经把模式切成下一段
      });
    }
    renderAll();
  } else {
    const mins = Math.round(total / 60);
    S.logs.unshift({ id: uid(), ts: Date.now(), day: dayKey(), type: mode, minutes: mins, points: 0 });
    nextMode(false);
    beep('end'); buzz(60);
    if (!auto) toast(T('toast.breakOver'), 2600);
    renderAll();
  }
  save();

  /* 自动续段：直接启动下一段，startTimer 会重排系统闹钟并重新申请屏幕常亮 */
  if (auto) {
    startTimer();
    toast(T('toast.autoNext', {
      gain: gained ? T('toast.autoGain', { n: gained }) : '',
      mode: t.mode === 'focus' ? T('content.mode.focus') : T('content.modeRest'),
      clock: fmtClock(t.remain)
    }), 2600);
  }
}

function checkGoal() {
  const today = dayKey();
  const count = S.logs.filter(l => l.day === today && l.type === 'focus').length;
  if (count >= S.settings.dailyGoal && S.goalAward !== today) {
    S.goalAward = today;
    addPoints(20, '达成今日目标');
    return true;
  }
  return false;
}

/**
 * 一轮结束的回顾卡：本轮时长 / 绑定任务 / 今天第几个番茄 / 连续天数 / 积分与木料，
 * 并给三个去向：再来一轮、去休息、回小屋。
 */
function showReward({ pts, bonus, mins, goalHit, mat, taskTitle, todayN, streak, next }) {
  const gainMat = Number(mat) || 0;
  const gainPts = Number(pts) || 0;
  const n = Math.max(1, Number(todayN) || 1);
  const days = Math.max(0, Number(streak) || 0);
  const nMode = (next === 'long' || next === 'short') ? next : upcomingMode();
  const nName = T('focus.fmNextVal', { name: modeName(nMode), n: S.settings[nMode] });
  openSheet(`
    <div class="reward">
      <div class="em">${goalHit ? '🏆' : '🍅'}</div>
      <h2>${goalHit ? T('reward.titleGoal') : T('reward.title')}</h2>
      <div class="plus">${T('reward.points', { n: gainPts + (goalHit ? 20 : 0) })}</div>
      <div class="mat-line">${T('reward.mat', { n: gainMat })}</div>
      <div class="rv-grid">
        <div class="cell"><span class="k">${T('reward.kDur')}</span><b class="num">${T('reward.durVal', { n: mins })}</b></div>
        <div class="cell"><span class="k">${T('reward.kTask')}</span><b>${taskTitle ? esc(taskTitle) : T('focus.immTaskFree')}</b></div>
        <div class="cell"><span class="k">${T('reward.kNth')}</span><b class="num">${T('reward.nthVal', { n: n })}</b></div>
        <div class="cell"><span class="k">${T('reward.kStreak')}</span><b class="num">${days ? T('reward.streakVal', { n: days }) : T('reward.streakStart')}</b></div>
      </div>
      <div class="detail">
        ${bonus && bonus.length ? bonus.join(' · ') + '<br>' : ''}
        ${goalHit ? `<b style="color:var(--md-custom-gold)">${T('reward.goalLine')}</b><br>` : ''}
        ${T('reward.nextLine', { name: nName })}
      </div>
      <div class="rv-acts">
        <button class="btn primary" id="rwAgain">${T('reward.again')}</button>
        <button class="btn" id="rwBreak">${T('reward.rest')}</button>
        <button class="btn ghost" id="rwHut">${T('reward.hut')}</button>
      </div>
    </div>`, (el) => {
    // 再来一轮：不管当前模式是什么，直接再开一段专注
    el.querySelector('#rwAgain').addEventListener('click', () => {
      closeSheet();
      if (S.timer.mode !== 'focus') setMode('focus', true);
      S.timer.total = DUR('focus');
      S.timer.remain = S.timer.total;
      startTimer();
      toast(T('toast.again', { n: S.settings.focus }), 2000);
    });
    // 去休息：结算时已经把模式切成短休 / 长休，这里直接开始
    el.querySelector('#rwBreak').addEventListener('click', () => {
      closeSheet();
      if (S.timer.mode === 'focus') setMode(nMode, true);
      startTimer();
    });
    el.querySelector('#rwHut').addEventListener('click', () => { closeSheet(); switchView('pet'); });
  });
}

/* ------------------------------------------------------------
 * 4.5 节奏：预约专注 / 每周建议 / 温和提醒
 *
 * 三件事都不动玩法数值，只把「什么时候开始」交还给节律：
 *   · 预约：把「开始」交给系统闹钟（到点提醒里点一下就进来），
 *     原生侧只落盘一条预约、排一条独立闹钟，不新增后台启前台服务的路径；
 *   · 建议：把 daily 里近两周的记录翻译成一句能直接照着做的调整；
 *   · 温和提醒：连续两天没有番茄时，固定时段轻声说一次，每天最多一次，可单独关掉。
 * ---------------------------------------------------------- */

/* ---------- 预约专注 ---------- */

/** 预约比现在至少晚 30 秒：留出「设置 → 关抽屉」的余量，避免刚设好就已经过期 */
const SCHED_MIN_AHEAD = 30000;

const hmText = (hs, ms) => pad(hs) + ':' + pad(ms);
const hmOf = (ts) => { const d = new Date(Number(ts)); return hmText(d.getHours(), d.getMinutes()); };
/** 「今天 09:30」/「明天 09:30」：只看是不是同一个自然日 */
const schedWhen = (at) => T(dayStart(at) === dayStart() ? 'sch.atToday' : 'sch.atTomorrow', { t: hmOf(at) });

/** 设置里的那一行小字：有预约就写时间，没有就写默认说明 */
function renderScheduleRow() {
  const el = $('#schSub');
  if (!el) return;
  const sc = S.schedule;
  el.textContent = sc ? T('sch.set', { when: schedWhen(sc.at) }) : T('me.setScheduleSub');
}

/**
 * 下一条预约：存档与原生两侧一起写。
 * 存档里那条负责「界面看得见、导出备份带得走、重启后能重排」；
 * 原生那条（ScheduleStore + 独立精确闹钟）负责「App 没开着也能到点提醒」。
 * 只存一条：再设一次就是替换，不会堆叠出好几个闹钟。
 */
function setSchedule(at) {
  const t = Math.round(Number(at));
  if (!Number.isFinite(t) || t <= Date.now() + SCHED_MIN_AHEAD) { toast(T('sch.past'), 2800); return false; }
  S.schedule = { at: t, setAt: Date.now() };
  save();
  Native.scheduleFocus(t, T('notify.schedTitle'), T('notify.schedBody'), T('sch.start'));
  renderScheduleRow();
  toast(T('sch.set', { when: schedWhen(t) }), 2600);
  return true;
}

/** 取消预约：两侧一起清（原生没有预约时这次调用是空操作） */
function clearSchedule(opts) {
  const had = !!S.schedule;
  S.schedule = null;
  save();
  Native.cancelScheduledFocus();
  renderScheduleRow();
  if (had && !(opts && opts.silent)) toast(T('sch.off'));
  return had;
}

/**
 * 启动 / 回前台时把两侧对齐：
 *   1) 存档里的预约已经过去 → 清掉两侧，界面不再显示一条不存在的预约；
 *   2) 存档没有、原生有（换了存档 / 清了数据）→ 撤掉原生那条；
 *   3) 存档有、原生没有（被强行停止、重装后导入备份）→ 按存档重排；
 *   4) 两边都有但对不上 → 以存档为准重排。
 * 快到点的（< 2 分钟）交给已经排上的那条闹钟，不在窗口里反复重排。
 * 关机重启走的是 BootReceiver 里的 ScheduleStore.rearm，和这里互补。
 */
function syncSchedule() {
  const sc = S.schedule;
  if (!sc) {
    if (Native.ok && Native.getSchedule()) Native.cancelScheduledFocus();
    renderScheduleRow();
    return false;
  }
  if (sc.at <= Date.now()) {
    S.schedule = null;
    save();
    Native.cancelScheduledFocus();
    renderScheduleRow();
    return false;
  }
  if (sc.at - Date.now() < 120000) return true;
  const nat = normalizeSchedule(Native.getSchedule());
  if (!nat || Math.abs(nat.at - sc.at) > 1000) {
    Native.scheduleFocus(sc.at, T('notify.schedTitle'), T('notify.schedBody'), T('sch.start'));
  }
  return true;
}

/**
 * 预约到点、用户在通知上点了「开始」：原生把 App 带到前台并喊一声，
 * 真正开始这一轮仍然走网页的 startTimer —— 不替用户擅自开计时，也不后台启服务。
 * 正在计时时不打断，只提示一句。
 */
function startScheduledFocus() {
  if (S.timer.running) { toast(T('toast.pausedFirst')); return false; }
  closeSheet();
  setImmersive(false);
  switchView('focus');
  if (S.timer.mode !== 'focus') setMode('focus', true);
  S.timer.total = DUR('focus');
  S.timer.remain = S.timer.total;
  S.schedule = null;                 // 预约是一次性的：开始了就用掉
  save();
  Native.cancelScheduledFocus();
  renderScheduleRow();
  startTimer();
  toast(T('sch.started'), 2400);
  return true;
}

/** 原生侧状态变了（到点触发 / 别的入口清了预约）：重读一次，界面跟着走 */
window.__fpScheduleState = function () {
  const before = S.schedule ? S.schedule.at : 0;
  syncSchedule();
  renderScheduleRow();
  return (S.schedule ? S.schedule.at : 0) !== before;
};

/** 原生把 App 带到前台并点了「开始」 */
window.__fpScheduledStart = function () { return startScheduledFocus(); };

/** 预约面板：选今天 / 明天 + 几点几分；已有预约时可以直接取消 */
function openScheduleSheet() {
  const sc = S.schedule;
  const at = sc ? new Date(sc.at) : null;
  const day = at && dayStart(sc.at) === dayStart() ? 'today' : (at ? 'tomorrow' : 'today');
  // 默认时间：半小时后，向上取整到 5 分钟（新建时用；已有预约就回填那一条）
  const base = at ? new Date(sc.at) : new Date(Date.now() + 30 * 60000);
  if (!at) { base.setSeconds(0, 0); base.setMinutes(Math.ceil(base.getMinutes() / 5) * 5); }
  const val = hmText(base.getHours(), base.getMinutes());
  const dayBtn = (v, label) => `<button data-v="${v}" class="${day === v ? 'on' : ''}" aria-pressed="${day === v ? 'true' : 'false'}">${label}</button>`;
  openSheet(`
    <h2>${T('sch.title')}</h2>
    <div class="sub">${T('sch.sub')}</div>
    <div class="field"><span class="lbl">${T('sch.day')}</span>
      <div class="seg seg3" id="schDay" role="group" aria-label="${T('sch.day')}">
        ${dayBtn('today', T('sch.today'))}${dayBtn('tomorrow', T('sch.tomorrow'))}
      </div>
    </div>
    <div class="field"><label for="schTime">${T('sch.time')}</label>
      <input type="time" id="schTime" value="${val}" step="60" aria-label="${T('sch.timeAria')}">
    </div>
    <div class="card sch-now">
      <div class="between">
        <span class="tiny muted">${T('sch.title')}</span>
        <b class="mono" id="schNow">${sc ? schedWhen(sc.at) : T('sch.none')}</b>
      </div>
    </div>
    <div class="tiny muted" style="margin-top:var(--md-sp-3);line-height:1.7">${T('sch.once')}<br>${T('sch.hint')}${
    (Native.ok && !Native.exactAllowed()) ? '<br>' + T('sch.exactMissing') : ''}</div>
    <div class="btn-row">
      <button class="btn ghost" data-close>${T('sheet.cancel')}</button>
      ${sc ? `<button class="btn danger" id="schClear">${T('sch.clear')}</button>` : ''}
      <button class="btn primary" id="schSave">${T('sch.save')}</button>
    </div>`, (el) => {
    let pick = day;
    el.querySelectorAll('#schDay button').forEach(b => b.addEventListener('click', () => {
      pick = b.dataset.v;
      el.querySelectorAll('#schDay button').forEach(x => {
        const on = x === b;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }));
    const clear = el.querySelector('#schClear');
    if (clear) clear.addEventListener('click', () => { clearSchedule(); closeSheet(); });
    el.querySelector('#schSave').addEventListener('click', () => {
      const parts = String(el.querySelector('#schTime').value || '').split(':');
      const hh = Math.round(Number(parts[0])), mm = Math.round(Number(parts[1]));
      if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
        toast(T('sch.past'), 2400);
        return;
      }
      const d = new Date(dayStart() + (pick === 'tomorrow' ? DAY : 0));
      d.setHours(hh, mm, 0, 0);
      if (setSchedule(d.getTime())) closeSheet();
    });
  });
}

/* ---------- 每周节奏建议 ---------- */

const RHYTHM_DAYS = 14;          // 只看最近两周：够看出规律，又不至于把上个月的状态算进来
/** 数字统一保留一位小数（1.5 / 3），中文「平均 1.5 个番茄」读得通 */
const fmtNum = (v) => String(Math.round(Number(v) * 10) / 10);

/**
 * 节奏建议：只看 daily，产出一条能直接照着做的调整。
 * 判定顺序（先说最该改的那条）：
 *   1) 近两周一个番茄都没有 → 先完成 1 个，不给空话；
 *   2) 某个星期几明显最弱（平均只有最强那天的 60% 以下，且窗口里至少出现 2 次、
 *      不是今天 —— 今天还没走完，按它算会误判）→ 点名那天，并给出当天的目标；
 *   3) 近 7 天比前 7 天掉了 ≥3 个且跌幅 ≥30% → 建议把日目标降下来；
 *   4) 其余：报「最稳的一天 + 日均」，目标保持不变。
 * 返回 { key, suffix?, vars, goal, wd }：文案全在语言表里，测试断言 key 与变量。
 */
function rhythmAdvice(S0, nowTs) {
  const rows = Daily.series(S0, RHYTHM_DAYS, nowTs);
  const total = rows.reduce((a, r) => a + r.p, 0);
  const goal = Math.max(1, Math.round(Number(S0.settings.dailyGoal) || 8));
  if (!total) return { key: 'rhythm.none', vars: {}, goal: goal, wd: -1, total: 0 };

  /* 按星期几（0 = 周一 … 6 = 周日）汇总，和统计区块的星期下标保持一致 */
  const wdSum = [0, 0, 0, 0, 0, 0, 0], wdCnt = [0, 0, 0, 0, 0, 0, 0];
  rows.forEach(r => {
    const w = (r.date.getDay() + 6) % 7;
    wdSum[w] += r.p;
    wdCnt[w] += 1;
  });
  const todayWd = (rows[rows.length - 1].date.getDay() + 6) % 7;
  let bestWd = -1, bestVal = -1, worstWd = -1, worstVal = Infinity;
  for (let w = 0; w < 7; w++) {
    if (wdCnt[w] < 2 || w === todayWd) continue;
    const v = wdSum[w] / wdCnt[w];
    if (v > bestVal) { bestVal = v; bestWd = w; }
    if (v < worstVal) { worstVal = v; worstWd = w; }
  }
  const avg = total / RHYTHM_DAYS;

  /* 2) 最弱的那天：只在差距明显时点名，否则宁可不说 */
  if (worstWd >= 0 && bestVal > 0 && worstVal <= bestVal * 0.6) {
    const g = Math.max(1, Math.min(goal, Math.max(1, Math.round(worstVal))));
    return {
      key: 'rhythm.weak',
      suffix: g < goal ? 'rhythm.dropSuffix' : 'rhythm.holdSuffix',
      vars: { wd: fmtWeekday(worstWd), n: fmtNum(worstVal), b: fmtNum(bestVal), g: g, g0: goal },
      goal: g, wd: worstWd, total: total
    };
  }

  /* 3) 整体下滑：前一周还有不少记录，这一周明显变少 */
  const cur = rows.slice(7).reduce((a, r) => a + r.p, 0);
  const prev = rows.slice(0, 7).reduce((a, r) => a + r.p, 0);
  const diff = prev - cur;
  if (goal > 1 && prev >= 4 && diff >= 3 && diff >= prev * 0.3) {
    const g = Math.max(1, Math.min(goal - 1, Math.round(cur / 7) + 1));
    return { key: 'rhythm.drop', vars: { d: diff, g0: goal, g: g }, goal: g, wd: -1, total: total };
  }

  /* 4) 稳定：报最稳的一天与日均，目标不动 */
  const steadyWd = bestWd >= 0 ? bestWd : todayWd;
  const steadyVal = bestWd >= 0 ? bestVal : avg;
  const g = Math.max(1, Math.min(goal, Math.max(1, Math.round(avg))));
  return {
    key: 'rhythm.steady',
    vars: { a: fmtNum(avg), wd: fmtWeekday(steadyWd), n: fmtNum(steadyVal), g: g, g0: goal },
    goal: g, wd: steadyWd, total: total
  };
}

/** 我的页「这周的节奏」小卡：一句建议 + 一行近两周的底数 */
function renderRhythmCard() {
  const box = $('#rhythmCard');
  if (!box) return;
  const adv = rhythmAdvice(S);
  const text = T(adv.key, adv.vars) + (adv.suffix ? T(adv.suffix, adv.vars) : '');
  box.innerHTML = `
    <div class="rhythm-head">
      <span class="rhythm-em" aria-hidden="true">${adv.key === 'rhythm.none' ? '🌱' : '🗓'}</span>
      <div class="grow">
        <div class="rhythm-title">${T('rhythm.title')}</div>
        <div class="tiny muted">${T('rhythm.sub')}</div>
      </div>
    </div>
    <p class="rhythm-txt">${esc(text)}</p>
    <div class="rhythm-meta">${T('rhythm.meta', { n: RHYTHM_DAYS, p: adv.total, a: fmtNum(adv.total / RHYTHM_DAYS) })}</div>`;
}

/* ---------- 温和提醒 ---------- */

const NUDGE_HOUR = 19;           // 固定时段：19:00 之后第一次遇到就提醒，避免大清早催人

/** 连续两天（昨天 + 前天）一个番茄都没有：只看已经过完的日子，今天不算 */
function nudgeIdle() {
  const rows = Daily.series(S, 3);
  return rows[0].p === 0 && rows[1].p === 0;
}

/** 今天还能不能说：开关开着、确实空了两天、今天还没提醒（或点过「今天先不看」） */
function nudgePending(nowTs) {
  if (S.settings.nudge === false) return false;
  if (!nudgeIdle()) return false;
  const now = Number.isFinite(Number(nowTs)) ? Number(nowTs) : Date.now();
  return (S.nudge ? S.nudge.lastDay : null) !== dayKey(now);
}

/** 主动提醒的时机：pending + 已到固定时段 */
function nudgeDue(nowTs) {
  if (!nudgePending(nowTs)) return false;
  const now = Number.isFinite(Number(nowTs)) ? Number(nowTs) : Date.now();
  return new Date(now).getHours() >= NUDGE_HOUR;
}

/**
 * 记下「今天已经说过一次」：lastDay 落盘，于是「每天最多一次」跨重启也成立
 * （同一天重开 App 不会再催第二遍）。顺手把状态收成规范形状，手改存档也不会写坏。
 */
function markNudgeDay(day) {
  S.nudge = normalizeNudge(S.nudge);
  S.nudge.lastDay = day || dayKey();
  save();
}

/**
 * 主动说一次。nowTs 可注入，方便测试「固定时段」这条规则。
 */
function maybeNudge(nowTs) {
  if (!nudgeDue(nowTs)) { renderNudgeCard(); return false; }
  markNudgeDay(dayKey());
  if (Native.ok) Native.notify(T('nudge.title'), T('nudge.body'));
  toast(T('nudge.body'), 5200);
  renderNudgeCard();
  return true;
}

/** 我的页那条小卡：只在「空了两天 + 今天还没说过」时出现，不弹窗、不挡操作 */
function renderNudgeCard() {
  const box = $('#nudgeCard');
  if (!box) return;
  const show = nudgePending();
  box.hidden = !show;
  if (!show) { box.innerHTML = ''; return; }
  box.innerHTML = `
    <div class="rhythm-head">
      <span class="rhythm-em" aria-hidden="true">🐾</span>
      <div class="grow">
        <div class="rhythm-title">${T('nudge.title')}</div>
        <div class="tiny muted">${T('nudge.sub')}</div>
      </div>
    </div>
    <p class="rhythm-txt">${T('nudge.body')}</p>
    <div class="btn-row" style="margin-top:var(--md-sp-3)">
      <button class="btn" id="nudgeDismiss">${T('nudge.dismiss')}</button>
      <button class="btn primary" id="nudgeStart">${T('sch.start')}</button>
    </div>`;
  box.querySelector('#nudgeDismiss').addEventListener('click', () => {
    markNudgeDay();                  // 今天先不看：明天才可能再出现
    renderNudgeCard();
  });
  box.querySelector('#nudgeStart').addEventListener('click', () => {
    markNudgeDay();                  // 已经回应了：今天不再提醒
    switchView('focus');
    if (!S.timer.running) startTimer();
    renderNudgeCard();
  });
}

/* ------------------------------------------------------------
 * 5. 宠物
 * ---------------------------------------------------------- */
function petMoodFace(p) {
  p = p || petNow();
  if (p.mood >= 70 && p.hunger >= 40) {
    // 夜里会困：状态不算差就先犯困，比「开心」更贴场景
    if (isNight() && p.energy < 88) return 'sleep';
    return 'happy';
  }
  if (p.mood < 35 || p.hunger < 20 || p.clean < 20) return 'sad';
  if (isNight() && p.energy < 70) return 'sleep';
  return 'ok';
}

/** 每只宠物各自按自己的 lastTick 结算衰减；两只互不影响 */
function decayPet() {
  const now = Date.now();
  const perk = hutPerks();
  const night = isNight();
  const moodSlow = Math.min(PERK_CAP, perk.moodDecay + (night ? perk.nightMoodDecay : 0));
  S.pets.forEach(p => {
    const hrs = Math.min((now - (p.lastTick || now)) / 3600000, 72);
    p.lastTick = now;
    if (hrs < 0.002) return;
    p.hunger = clamp(p.hunger - 3.4 * hrs);
    p.mood = clamp(p.mood - 2.6 * (1 - moodSlow) * hrs);
    p.energy = clamp(p.energy - 1.7 * (1 - perk.energyDecay) * hrs);
    p.clean = clamp(p.clean - 1.9 * (1 - perk.cleanDecay) * hrs);
    if (p.hunger < 20) p.mood = clamp(p.mood - 1.4 * hrs);
    if (p.clean < 25) p.mood = clamp(p.mood - 0.8 * hrs);
  });
  save();
}

/**
 * 画屋里的两只：主角是完整形态（走动 / 打盹 / 互动都有），
 * 另一只是缩小形态（不走主角那套关键帧，也不冒 Zzz），
 * 只有一只时不渲染 #petMate。
 */
function renderPet(force) {
  const p = petNow();
  const mate = matePet();
  const face = petMoodFace(p);
  const mSig = mate
    ? [mate.id, mate.type, mate.variant, petMoodFace(mate), mate.equipped.neck, mate.equipped.head, mate.equipped.eyes].join(',')
    : '';
  const sig = [p.id, p.type, p.variant, face, p.equipped.neck, p.equipped.head, p.equipped.eyes, mSig].join('|');
  // 亲密度/阶段/名字与外观无关，必须每次都刷新；下面的早退只用来省掉 SVG 重绘
  renderPetMeta();
  applyPetScene();          // 季节 / 天气 / 布置 / 开关状态每轮都对齐，成本只是几个 CSS 变量
  if (!force && sig === petSig) return;
  petSig = sig;
  $('#petBox').innerHTML = PetSprite.render({
    id: 'petSvg', type: p.type, variant: p.variant, mood: face, equipped: p.equipped
  });
  const mbox = $('#petMate');
  if (mbox) {
    mbox.innerHTML = mate ? PetSprite.render({
      id: 'petSvgMate', type: mate.type, variant: mate.variant, mood: petMoodFace(mate), equipped: mate.equipped
    }) : '';
  }
}

function renderPetMeta() {
  const p = petNow();
  // 阶段与亲密度
  let stage = 0;
  STAGES.forEach((s, i) => { if (p.bondTotal >= s.need) stage = i; });
  const next = STAGES[Math.min(stage + 1, STAGES.length - 1)];
  const cur = STAGES[stage];
  const pct = next.need === cur.need ? 100 : Math.min(100, ((p.bondTotal - cur.need) / (next.need - cur.need)) * 100);
  $('#petStageTxt').textContent = stageName(stage);
  $('#bondBar').style.width = pct + '%';
  $('#bondTxt').textContent = `${Math.floor(p.bondTotal)} / ${next.need}`;
  const bondWrap = $('#bondBarWrap');
  if (bondWrap) bondWrap.setAttribute('aria-valuenow', String(Math.round(pct)));
  $('#petName').innerHTML = `${esc(p.name)} <span class="lv" id="petLv">Lv.${levelInfo().lv}</span>`;
}

function renderPetStats() {
  const p = petNow();
  ['hunger', 'mood', 'energy', 'clean'].forEach(k => {
    const v = Math.round(p[k]);
    const bar = $('#b' + k[0].toUpperCase() + k.slice(1));
    bar.style.width = v + '%';
    if (bar.parentNode) bar.parentNode.setAttribute('aria-valuenow', String(v));
    $('#v' + k[0].toUpperCase() + k.slice(1)).textContent = v;
  });
  const days = Math.max(1, Math.ceil((Date.now() - p.born) / DAY));
  $('#fDays').textContent = T('pet.daysVal', { n: days });
  $('#fFed').textContent = T('pet.fedVal', { n: p.fed });
  $('#fFocus').textContent = T('pet.focusVal', { n: S.totalPomodoros });
  $('#fLike').textContent = p.type === 'dog' ? T('pet.likeDog') : T('pet.likeCat');
  // 衣柜
  const eq = p.equipped;
  const list = Object.keys(eq).filter(k => eq[k]).map(k => {
    const it = SHOP.find(x => x.id === eq[k]);
    return it ? `<span class="tag" style="margin-right:6px">${it.emoji} ${cName('shop', it.id)}</span>` : '';
  }).join('');
  $('#wearing').innerHTML = list
    ? `<div class="between"><span>${list}</span><button class="use-btn" id="unwearAll">${T('pet.unwearAll')}</button></div>`
    : `<div class="between"><span class="muted tiny">${T('pet.noWear')}</span><span style="font-size:22px;opacity:.35" aria-hidden="true">👕</span></div>`;
  const ub = $('#unwearAll');
  if (ub) ub.addEventListener('click', () => {
    petNow().equipped = { neck: null, head: null, eyes: null };
    save(); renderPet(true); renderPetStats(); renderShop(); toast(T('toast.unwearAll'));
  });
}

function floatEmoji(em) {
  const room = $('#petRoom');
  const d = document.createElement('div');
  d.className = 'pet-float';
  d.textContent = em;
  d.style.left = (35 + Math.random() * 30) + '%';
  d.style.top = (45 + Math.random() * 12) + '%';
  room.appendChild(d);
  setTimeout(() => d.remove(), 1600);
}

function petAnim(cls, ms = 900) {
  const b = $('#petBox');
  b.classList.add(cls);
  setTimeout(() => b.classList.remove(cls), ms);
}

let lastPetTime = 0;
function petAction(act) {
  const p = petNow();
  if (act === 'feed') { openFeedSheet(); return; }

  if (act === 'play') {
    if (p.energy < 15) { toast(T('toast.petTired')); petAnim('shake'); return; }
    p.mood = clamp(p.mood + 14);
    p.energy = clamp(p.energy - 10);
    p.hunger = clamp(p.hunger - 3);
    p.clean = clamp(p.clean - 4);
    p.bondTotal += 2;
    petAnim('dance', 1300);
    floatEmoji('💫'); floatEmoji('🎾');
    say(randomSay('play'));
    beep('coin'); buzz(15);
  } else if (act === 'pet') {
    const now = Date.now();
    if (now - lastPetTime < 15000) { toast(T('toast.petHugged', { n: Math.ceil((15000 - (now - lastPetTime)) / 1000) })); return; }
    lastPetTime = now;
    p.mood = clamp(p.mood + 5);
    p.bondTotal += 1;
    petAnim('jump');
    floatEmoji('💗');
    say(randomSay('pet'));
    buzz(10);
  } else if (act === 'bath') {
    p.clean = clamp(p.clean + 40);
    p.mood = clamp(p.mood - 3);
    p.bondTotal += 1;
    petAnim('shake', 700);
    floatEmoji('🫧'); floatEmoji('✨');
    toast(T('toast.bath', { name: p.name }));
    beep('coin');
  }
  save();
  renderPet(true); renderPetStats(); renderPetPick();
  checkAch();
}

/* 宠物台词：语言表 say.<kind> 里是一组句子，随机抽一句（切语言后自然就换了） */
const randomSay = (k) => {
  const arr = TA('say.' + k);
  return arr.length ? arr[Math.floor(Math.random() * arr.length)] : '';
};

let sayTimer = null;
function say(text, ms = 3200) {
  if (!text) return;
  const room = $('#petRoom');
  const old = room.querySelector('.bubble');
  if (old) old.remove();
  const b = document.createElement('div');
  b.className = 'bubble';
  b.textContent = text;
  room.appendChild(b);
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => b.remove(), ms);
}

/* ---------- 两只宠物：切换 / 领养 / 互动 ----------
   两只各自结算状态，但共用同一份专注产出（积分、木料、番茄都不翻倍），
   互动只冒一句气泡，不改任何数值。 */
const PAIR_COUNT = 5;
/** 屋里两只靠近时的一句对话气泡（只有一只时什么也不做） */
function petInteract(force) {
  const a = petNow();
  const b = matePet();
  if (!a || !b) return null;
  if (!force && !livePetOn()) return null;
  const idx = Math.floor(Math.random() * PAIR_COUNT);
  const line = T('pair.' + idx, { a: a.name, b: b.name });
  say(line, 3800);
  floatEmoji('💞');
  buzz(8);
  return line;
}

/** 宠物切换条：一只一行胶囊，两只时多一个「领养」入口（上限 2 只） */
function renderPetPick() {
  const box = $('#petPick');
  if (!box) return;
  const chips = S.pets.map((p, i) => {
    const on = i === S.activePet;
    return `<button class="pp-chip${on ? ' on' : ''}" data-pp="${i}" aria-pressed="${on ? 'true' : 'false'}">
      <span class="em" aria-hidden="true">${p.type === 'dog' ? '🐶' : '🐱'}</span>
      <span class="nm">${esc(p.name)}</span>
      <span class="mo">${Math.round(p.mood)}</span>
    </button>`;
  }).join('');
  box.innerHTML = chips + (S.pets.length < PET_MAX
    ? `<button class="pp-chip add" data-pp="adopt"><span class="em" aria-hidden="true">＋</span><span class="nm">${T('pet.adopt')}</span></button>`
    : '');
}

/** 切换当前在屋里的主角：状态面板、衣柜、场景一起跟着换 */
function switchPet(i) {
  const n = Math.max(0, Math.min(S.pets.length - 1, Math.round(Number(i)) || 0));
  if (n === S.activePet) return false;
  S.activePet = n;
  petSig = '';
  save();
  renderPet(true); renderPetStats(); renderPetPick(); renderShop();
  toast(T('toast.nowHome', { name: petNow().name }));
  buzz(10);
  return true;
}

/** 领养第二只（上限 2 只）：状态独立，收益不翻倍 */
function adoptPet(opts) {
  if (S.pets.length >= PET_MAX) { toast(T('toast.petMax', { n: PET_MAX })); return null; }
  const o = opts || {};
  const p = normalizePet({
    type: o.type === 'dog' ? 'dog' : 'cat',
    variant: Math.max(0, Math.min(3, Math.round(Number(o.variant)) || 0)),
    name: o.name, born: Date.now(), lastTick: Date.now()
  }, S.pets.length);
  S.pets.push(p);
  S.activePet = S.pets.length - 1;
  petSig = '';
  save();
  renderPet(true); renderPetStats(); renderPetPick(); renderHut();
  beep('coin'); buzz([12, 30, 12]);
  return p;
}

/** 领养面板：类型 / 毛色 / 名字，和首次引导同一套交互 */
function openAdoptSheet() {
  if (S.pets.length >= PET_MAX) { toast(T('toast.petMax', { n: PET_MAX })); return; }
  const furs = [T('pet.fur0'), T('pet.fur1'), T('pet.fur2'), T('pet.fur3')];
  openSheet(`
    <h2>${T('pet.adoptTitle')}</h2>
    <div class="sub">${T('pet.adoptSub')}</div>
    <div class="pet-choice" id="adoptType">
      <button data-t="cat" class="on"><span class="em">🐱</span><span class="nm">${T('pet.catName')}</span><div class="ds">${T('pet.catDesc')}</div></button>
      <button data-t="dog"><span class="em">🐶</span><span class="nm">${T('pet.dogName')}</span><div class="ds">${T('pet.dogDesc')}</div></button>
    </div>
    <div class="field"><label>${T('pet.fur')}</label>
      <div class="seg seg4" id="adoptVar">
        ${furs.map((n, i) => `<button data-n="${i}" class="${i === 1 ? 'on' : ''}">${n}</button>`).join('')}
      </div>
    </div>
    <div class="field"><label for="adoptName">${T('pet.nameLabel')}</label><input id="adoptName" value="${T('pet.defaultDog')}" maxlength="10" placeholder="${T('pet.defaultDog')}"></div>
    <div class="btn-row"><button class="btn" data-close>${T('pet.thinkAgain')}</button><button class="btn primary" id="adoptOk">${T('pet.adoptOk')}</button></div>`, (el) => {
    let type = 'cat', variant = 1;
    el.querySelectorAll('#adoptType button').forEach(b => b.addEventListener('click', () => {
      type = b.dataset.t;
      el.querySelectorAll('#adoptType button').forEach(x => x.classList.toggle('on', x === b));
      el.querySelector('#adoptName').value = type === 'dog' ? T('pet.defaultDog') : T('pet.defaultCat');
    }));
    el.querySelectorAll('#adoptVar button').forEach(b => b.addEventListener('click', () => {
      variant = +b.dataset.n;
      el.querySelectorAll('#adoptVar button').forEach(x => x.classList.toggle('on', x === b));
    }));
    el.querySelector('#adoptOk').addEventListener('click', () => {
      const nm = el.querySelector('#adoptName').value.trim();
      const p = adoptPet({ type, variant, name: nm });
      if (!p) return;
      closeSheet();
      renderAll();
      toast(T('toast.adopted', { name: p.name }), 2400);
      setTimeout(() => petInteract(true), 900);
    });
  });
}

/* ------------------------------------------------------------
 * 5.2 季节 / 天气 / 装饰（只影响外观）
 * ---------------------------------------------------------- */

/** 买一件装饰：积分够、没买过才成；买完直接换上（外观，无数值） */
function buyDeco(kind, id) {
  const it = decoById(kind, id);
  if (!it) return false;
  if (decoOwned(kind, id)) { setDeco(kind, id); return false; }
  if (S.points < it.price) {
    toast(T('toast.decoBuyShort', { n: it.price - S.points }));
    return false;
  }
  // 账本理由固定中文：它是历史数据，成就靠 /^购买/ 反推首次购买
  addPoints(-it.price, `购买装饰 ${decoName(kind, id)}`);
  S.deco.owned.push(decoKey(kind, id));
  S.deco[kind] = id;                 // 买完立刻换上，不用再点一次
  save();
  applyPetScene(); renderDecoCard(); renderShop(); renderMe();
  beep('coin'); buzz([10, 24, 10]);
  toast(T('toast.decoBought', { emoji: it.emoji, name: decoName(kind, id) }));
  return true;
}

/** 切换装饰：只能换到已拥有的款式（默认款永远拥有，所以随时能换回来） */
function setDeco(kind, id) {
  if (!decoById(kind, id)) return false;
  if (!decoOwned(kind, id)) { toast(T('toast.decoOwned')); return false; }
  if (S.deco[kind] === id) return false;
  S.deco[kind] = id;
  save();
  applyPetScene(); renderDecoCard(); renderMe();
  buzz(8);
  toast(T('toast.decoSet', { name: decoName(kind, id) }));
  return true;
}

/** 设天气：auto / clear / rain / snow，纯氛围，不动任何数值 */
function setWeather(id) {
  if (WEATHER_IDS.indexOf(id) < 0) return false;
  S.settings.weather = id;
  save();
  applyPetScene(); renderDecoCard(); renderMe();
  toast(id === 'auto' ? T('toast.weatherAuto') : T('toast.weatherSet', { name: weatherName(id) }), 1800);
  return true;
}

/** 宠物页的「小屋布置」卡片：一眼看清现在的季节 / 天气 / 用的什么款 */
function renderDecoCard() {
  const box = $('#decoCard');
  if (!box) return;
  const sea = seasonNow();
  const wx = weatherNow();
  const now = $('#decoNow');
  if (now) now.textContent = `${sea.emoji} ${seasonName(sea.id)} · ${(WEATHER_MAP[wx] || WEATHER_MAP.clear).emoji} ${weatherName(wx)}`;
  const kinds = DECO_KINDS.map(kind => {
    const it = decoById(kind, S.deco[kind]) || DECO[kind][0];
    return `<span class="deco-tag">${it.emoji} ${decoName(kind, it.id)}</span>`;
  }).join('');
  box.innerHTML = `
    <div class="deco-line"><span class="muted tiny">${T('content.decoKind.season')}</span><b>${sea.emoji} ${seasonName(sea.id)}</b><span class="tiny muted">${T('sheet.decoAuto')}</span></div>
    <div class="deco-line"><span class="muted tiny">${T('sheet.decoWeather')}</span><b>${weatherName(wx)}</b><span class="tiny muted">${S.settings.weather === 'auto' ? T('content.weather.auto') : T('sheet.decoManual')}</span></div>
    <div class="deco-tags">${kinds}</div>
    <button class="use-btn" id="openDeco">${T('sheet.decoOpen')}</button>
    <div class="tiny muted" style="margin-top:8px;line-height:1.7">${T('sheet.decoNote')}</div>`;
  const b = box.querySelector('#openDeco');
  if (b) b.addEventListener('click', openDecoSheet);
}

/** 布置面板：天气开关 + 三类装饰（未买显示价格，已买点一下就换） */
function openDecoSheet() {
  const sea = seasonNow();
  const wx = weatherNow();
  const wxRows = WEATHERS.map(w => {
    const on = w.id === 'auto' ? S.settings.weather === 'auto' : (S.settings.weather === w.id);
    return `<button data-wx="${w.id}" class="${on ? 'on' : ''}" aria-pressed="${on ? 'true' : 'false'}">${w.emoji} ${weatherShort(w.id)}</button>`;
  }).join('');
  const groups = DECO_KINDS.map(kind => {
    const rows = DECO[kind].map(it => {
      const owned = decoOwned(kind, it.id);
      const cur = S.deco[kind] === it.id;
      return `<div class="deco-row${cur ? ' cur' : ''}">
        <span class="deco-em">${it.emoji}</span>
        <span class="grow">
          <span class="nm">${decoName(kind, it.id)}</span>
          <span class="ct">${decoDesc(kind, it.id)}</span>
        </span>
        ${cur ? `<span class="deco-cur">${T('sheet.decoUsing')}</span>`
          : owned ? `<button class="use-btn" data-deco="${kind}:${it.id}">${T('sheet.decoPutOn')}</button>`
            : `<button class="use-btn gold" data-buydeco="${kind}:${it.id}"${S.points < it.price ? ' disabled' : ''}>🪙 ${it.price}</button>`}
      </div>`;
    }).join('');
    return `<div class="deco-group"><div class="deco-group-h"><span>${decoKindName(kind)}</span><span class="tiny muted">${T('sheet.decoCount', { n: DECO[kind].length })}</span></div>${rows}</div>`;
  }).join('');

  openSheet(`
    <h2>${T('pet.decoTitle')}</h2>
    <div class="sub">${T('sheet.decoSub', { emoji: sea.emoji, sea: seasonName(sea.id), wx: weatherName(wx) })}</div>
    <div class="field"><span class="lbl">${T('sheet.decoWeatherLabel')}</span>
      <div class="seg seg4" id="wxSeg" role="group" aria-label="${T('sheet.decoWeatherLabel')}">${wxRows}</div>
    </div>
    ${groups}
    <div class="btn-row"><button class="btn" data-close>${T('sheet.done')}</button></div>`, (el) => {
    el.querySelectorAll('#wxSeg [data-wx]').forEach(b => b.addEventListener('click', () => {
      setWeather(b.dataset.wx);
      openDecoSheet();
    }));
    el.querySelectorAll('[data-deco]').forEach(b => b.addEventListener('click', () => {
      const p = b.dataset.deco.split(':');
      setDeco(p[0], p[1]);
      openDecoSheet();
    }));
    el.querySelectorAll('[data-buydeco]').forEach(b => b.addEventListener('click', () => {
      const p = b.dataset.buydeco.split(':');
      buyDeco(p[0], p[1]);
      openDecoSheet();
    }));
  });
}

/* 喂食弹层 */
function openFeedSheet() {
  const foods = SHOP.filter(i => i.cat === 'food');
  const rows = foods.map(f => {
    const n = S.inventory[f.id] || 0;
    return `<div class="inv-item">
      <span class="em">${f.emoji}</span>
      <span class="grow"><span class="nm">${cName('shop', f.id)}</span><span class="ct" style="display:block">${T('shop.hold', { n: n, desc: cTuple('shop', f.id)[1] || '' })}</span></span>
      ${n > 0
        ? `<button class="use-btn" data-feed="${f.id}">${T('shop.feedItBtn')}</button>`
        : `<button class="use-btn gold" data-buy="${f.id}">${T('shop.buyBtn', { p: f.price })}</button>`}
    </div>`;
  }).join('');

  openSheet(`
    <h2>${T('shop.buyTitle')}</h2>
    <div class="sub">${T('shop.buySub', { n: Object.values(S.inventory).reduce((a, b) => a + b, 0) })}</div>
    <div>${rows}</div>
    <div class="btn-row"><button class="btn" data-close>${T('shop.close')}</button></div>
  `, (el) => {
    el.querySelectorAll('[data-feed]').forEach(btn => {
      btn.addEventListener('click', () => { useFood(btn.dataset.feed); closeSheet(); });
    });
    el.querySelectorAll('[data-buy]').forEach(btn => {
      btn.addEventListener('click', () => { buyItem(btn.dataset.buy); openFeedSheet(); });
    });
  });
}

function useFood(id) {
  const item = SHOP.find(x => x.id === id);
  if (!item || (S.inventory[id] || 0) <= 0) { toast(T('toast.noFood')); return; }
  S.inventory[id] -= 1;
  if (S.inventory[id] <= 0) delete S.inventory[id];
  const p = petNow();
  Object.keys(item.eff).forEach(k => {
    if (k === 'bond') p.bondTotal += item.eff[k];
    else p[k] = clamp(p[k] + item.eff[k]);
  });
  p.fed += 1;
  p.lastTick = Date.now();
  petAnim('eat', 1000);
  floatEmoji(item.emoji);
  say(randomSay('pet'));
  beep('coin'); buzz(12);
  toast(T('toast.ate', { name: p.name, food: cName('shop', item.id), emoji: item.emoji }));
  save();
  renderPet(true); renderPetStats(); renderShop(); renderFeedIfOpen(); renderPetPick();
  checkAch();
}

function renderFeedIfOpen() {
  const sheet = $('#sheetBody');
  if (sheet && sheet.querySelector('[data-feed]')) openFeedSheet();
}

/* ------------------------------------------------------------
 * 5.5 小屋：材料产出 / 建造 / 场景
 * ---------------------------------------------------------- */

/** 一次专注产出多少木料：25 分钟 2 个，30+ 分钟 3 个，45+ 分钟 4 个 */
function matGain(mins) {
  const m = Math.max(0, Number(mins) || 0);
  return 2 + (m >= 30 ? 1 : 0) + (m >= 45 ? 1 : 0);
}

/** 建材入账：与积分各记各的，不进积分账本 */
function addMaterials(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  const h = S.hut;
  if (n > 0) { h.mat += n; h.matTotal += n; }
  save();
  renderTop();
  return h.mat;
}

/** 下一件可以建的物件（全部建完返回 null） */
function hutNextItem() {
  return HUT_ITEMS.find(it => S.hut.built.indexOf(it.id) < 0) || null;
}

/** 建造：必须按顺序 + 木料够，成功才扣料并入档 */
function buildHutItem(id) {
  const it = HUT_ITEMS.find(x => x.id === id);
  if (!it) return false;
  const h = S.hut;
  if (h.built.indexOf(id) >= 0) { toast(T('toast.builtAlready')); return false; }
  const next = hutNextItem();
  if (!next || next.id !== id) {
    toast(next ? T('toast.buildOrder', { name: hutName(next.id) }) : T('toast.hutFull'));
    return false;
  }
  if (h.mat < it.price) { toast(T('toast.matShort', { n: it.price - h.mat })); return false; }

  h.mat -= it.price;
  h.built.push(id);
  if (!h.builtAt || typeof h.builtAt !== 'object') h.builtAt = {};
  h.builtAt[id] = Date.now();             // 年鉴按建造时间归月
  h.zones = hutZonesOf(h.built);          // 扩建件建成 → 世界多出一段
  save();
  renderTop();
  renderHut();
  checkAch();
  beep('coin'); buzz([12, 30, 12]);
  petAnim('jump', 700);
  floatEmoji(it.emoji);
  say(hutSayLine(it.id) || T('content.thanks'));
  if (it.extend) {
    toast(T('toast.builtExtend', { name: hutName(it.id) }), 2800);
    setTimeout(() => scrollHutTo(it.extend), 120);
  } else {
    toast(T('toast.built', { name: hutName(it.id) }), 2200);
  }
  return true;
}

/** 扩建后把视野滑到新分区（一次性，不是循环定时器） */
function scrollHutTo(zoneId) {
  const wrap = $('#hutWorld');
  if (!wrap || !hutView) return;
  const box = (hutView.boxes || []).find(z => z.id === zoneId);
  if (!box) return;
  const target = Math.max(0, Math.round(wrap.scrollWidth * (box.x / hutView.world)) - 8);
  try { wrap.scrollTo({ left: target, behavior: reduceMotion() ? 'auto' : 'smooth' }); }
  catch (e) { wrap.scrollLeft = target; }
}

/** 点场景里已建成的物件：抖一下 + 一句话 */
function hutTap(id) {
  const it = HUT_ITEMS.find(x => x.id === id);
  if (!it) return;
  const scene = $('#hutScene');
  const g = scene && scene.querySelector(`[data-item="${id}"]`);
  if (g) { g.classList.add('tap'); setTimeout(() => g.classList.remove('tap'), 520); }
  toast(hutTapLine(id) || hutName(id), 2200);
  buzz(8);
}

/** 最近一次场景渲染的世界信息（宽度 / 分区 / 落点），供滚动与宠物定位用 */
let hutView = null;

/** 场景 + 宠物落点 + 建造面板一起刷新 */
function renderHut() {
  const info = HutScene.render($('#hutScene'), S.hut.built);
  if (info) hutView = info;
  const canvas = $('#hutCanvas');
  if (canvas && hutView) canvas.style.setProperty('--hut-w', String(hutView.world));
  applyPetScene();
  renderHutPanel();
}

/**
 * 把世界坐标换算成舞台上的百分比交给 CSS：
 * 宠物靠 --pet-x-* 决定「走到哪」，没建的东西对应落点收回主屋中间，
 * 于是同一套 keyframes 在空屋和全建好的屋里都能用。
 */
function applyPetScene() {
  const stage = $('#petStage');
  const box = $('#petBox');
  if (!stage || !box || !hutView) return;
  const W = hutView.world || 330;
  const sp = hutView.spots || {};
  const has = (id) => S.hut.built.indexOf(id) >= 0;
  const home = sp.home != null ? sp.home : W / 2;
  const pct = (x) => (Math.max(0, Math.min(W, x)) / W * 100).toFixed(2) + '%';
  const put = (key, x) => stage.style.setProperty('--pet-x-' + key, pct(x));

  put('home', home);
  put('rug', has('rug') ? sp.rug : home);
  put('lamp', has('lamp') ? sp.lamp : home);
  put('plant', has('plant') ? sp.plant : home);
  put('bay', has('cushion') ? sp.cushion : home);
  put('yard', has('bench') ? sp.bench : home);
  // 睡窝优先选「看得见」的地毯，其次才是窗边软垫
  put('bed', has('rug') ? sp.rug : has('cushion') ? sp.cushion : home);

  const night = isNight();
  box.classList.toggle('live-night', night);
  box.classList.toggle('live-off', !livePetOn());
  /* 另一只：跟着同一个世界坐标走，只是缩小、不冒 Zzz；只有一只时隐藏 */
  const mbox = $('#petMate');
  if (mbox) {
    mbox.classList.toggle('live-night', night);
    mbox.classList.toggle('live-off', !livePetOn());
    mbox.setAttribute('aria-hidden', matePet() ? 'false' : 'true');
  }
  stage.dataset.world = String(W);
  stage.dataset.night = night ? '1' : '0';
  /* 季节 / 天气 / 装饰全部走 data-* + CSS 变量：换一次只是几个属性，不重画场景 */
  stage.dataset.season = seasonNow().id;
  stage.dataset.weather = weatherNow();
  stage.dataset.wall = S.deco.wall;
  stage.dataset.floor = S.deco.floor;
  stage.dataset.win = S.deco.win;
}

function renderHutPanel() {
  const box = $('#hutBuild');
  if (!box) return;
  const h = S.hut;
  const next = hutNextItem();
  const done = h.built.length;
  const prog = $('#hutProgress');
  if (prog) prog.textContent = `${done} / ${HUT_ITEMS.length}`;

  /* 按分区成组：主屋 → 窗边一角 → 后院，让「中期目标」一眼看得见 */
  const rows = [];
  let curZone = '';
  HUT_ITEMS.forEach(it => {
    if (it.zone !== curZone) {
      curZone = it.zone;
      const zone = HutScene.ZONES.find(z => z.id === curZone) || { id: curZone, unlock: null };
      const items = HUT_ITEMS.filter(x => x.zone === curZone);
      const builtN = items.filter(x => h.built.indexOf(x.id) >= 0).length;
      const locked = h.zones.indexOf(curZone) < 0;
      const unlockId = (HUT_ITEMS.find(x => x.id === zone.unlock) || {}).id;
      rows.push(`<div class="hut-group${locked ? ' lock' : ''}">
        <span>${T('content.zone.' + zone.id)}</span>
        <span>${locked ? T('sheet.hutUnlockAfter', { name: unlockId ? hutName(unlockId) : T('sheet.hutPrevItem') })
          : `${builtN} / ${items.length}`}</span>
      </div>`);
    }
    const built = h.built.indexOf(it.id) >= 0;
    const isNext = !!next && next.id === it.id;
    const short = isNext && h.mat < it.price ? T('sheet.hutLackShort', { n: it.price - h.mat }) : '';
    let right;
    if (built) right = `<span class="hut-done">${T('sheet.hutBuilt')}</span>`;
    else if (isNext) right = `<button class="use-btn" data-build="${it.id}"${h.mat < it.price ? ' disabled' : ''}>${T('sheet.hutBuild', { n: it.price })}</button>`;
    else right = `<span class="hut-lock">${T('sheet.hutLocked')}</span>`;
    rows.push(`<div class="hut-row${built ? ' done' : ''}${isNext ? ' next' : ''}"${built ? ` data-taprow="${it.id}"` : ''}>
      <span class="hut-em">${it.emoji}</span>
      <span class="grow">
        <span class="nm">${hutName(it.id)}</span>
        <span class="ct">${hutDesc(it.id)}${short}</span>
        <span class="perk">${built ? '✓ ' : ''}${hutPerk(it.id)}</span>
      </span>
      ${right}
    </div>`);
  });

  const perks = hutPerkSummary();
  const lack = next ? Math.max(0, next.price - h.mat) : 0;
  const hint = !next ? T('sheet.hutHintFull')
    : lack > 0 ? T('sheet.hutHintLack', { n: lack, name: hutName(next.id) })
      : T('sheet.hutHintReady', { name: hutName(next.id) });
  box.innerHTML = `
    ${done ? '' : emptyBox('🪵', T('empty.hut'), T('empty.hutBtn'), 'earnMat')}
    <div class="hut-top">
      <div class="hut-bal"><span class="ico" aria-hidden="true"></span><b>${h.mat}</b><span class="tiny">${T('top.mat')}</span></div>
      <div class="tiny muted">${T('sheet.hutMeta', { total: h.matTotal, done: done, n: HUT_ITEMS.length })}</div>
    </div>
    <div>${rows.join('')}</div>
    <div class="hut-perks${perks.length ? '' : ' muted'}">
      <b>${T('sheet.hutPerks')}</b>
      <span>${perks.length ? perks.join(' · ') : T('sheet.hutPerksNone')}</span>
    </div>
    <div class="tiny muted" style="margin-top:10px;line-height:1.7">${hint}<br>
      ${T('sheet.hutFoot', { total: HUT_TOTAL })}</div>`;
}

/* ------------------------------------------------------------
 * 6. 任务（日常清单：优先级 / 截止日期 / 子步骤 / 归档）
 * ---------------------------------------------------------- */

/** 排序：优先级（高→中→低，同级新建的在前）/ 创建时间（新的在前）/ 预计时长（短的在前） */
function sortTasks(items, mode) {
  const arr = (Array.isArray(items) ? items : []).slice();
  const byNew = (a, b) => (Number(b.created) || 0) - (Number(a.created) || 0);
  if (mode === 'created') arr.sort(byNew);
  else if (mode === 'est') arr.sort((a, b) => (Number(a.est) || 0) - (Number(b.est) || 0) || byNew(a, b));
  else arr.sort((a, b) => {
    const ra = PRIO_RANK[a.prio] === undefined ? PRIO_RANK.mid : PRIO_RANK[a.prio];
    const rb = PRIO_RANK[b.prio] === undefined ? PRIO_RANK.mid : PRIO_RANK[b.prio];
    return ra - rb || byNew(a, b);
  });
  return arr;
}

/** 截止日期离今天还有几天、该用哪种标记；没设截止返回 null */
function dueInfo(t) {
  if (!t || !t.due) return null;
  const p = String(t.due).split('-').map(Number);
  if (p.length !== 3 || !Number.isFinite(p[0])) return null;
  const dueDay = new Date(p[0], p[1] - 1, p[2]).getTime();
  if (!Number.isFinite(dueDay)) return null;
  const diff = Math.round((dueDay - dayStart()) / DAY);   // 负数=已过，0=今天
  if (diff < 0) return { diff, cls: 'over', text: T('tasks.dueOver', { n: -diff }) };
  if (diff === 0) return { diff, cls: 'soon', text: T('tasks.dueToday') };
  if (diff === 1) return { diff, cls: 'soon', text: T('tasks.dueTomorrow') };
  if (diff === 2) return { diff, cls: 'soon', text: T('tasks.dueAfter') };
  return { diff, cls: 'far', text: T('tasks.dueDate', { m: p[1], d: p[2] }) };
}

/** 勾选 / 取消勾选：完成时记一笔到当天聚合，取消时按原完成日期撤回（可能跨天） */
function setTaskCompleted(t, on) {
  if (!t || t.completed === !!on) return false;
  if (on) {
    t.completed = true;
    t.completedAt = Date.now();
    Daily.addTask(S, t.completedAt, 1);
  } else {
    if (t.completedAt) Daily.addTask(S, t.completedAt, -1);
    t.completed = false;
    t.completedAt = null;
    t.archived = false;        // 恢复出来的任务不该还挂在归档区
    t.archivedAt = null;
  }
  return true;
}

/** 归档：只对已完成的任务生效 */
function archiveTask(t) {
  if (!t || !t.completed || t.archived) return false;
  t.archived = true;
  t.archivedAt = Date.now();
  return true;
}

/** 从归档区恢复成「进行中」（= 取消完成 + 出归档） */
function restoreTask(t) {
  if (!t || !t.archived) return false;
  return setTaskCompleted(t, false);
}

/**
 * 自动归档：昨天及更早完成的任务进归档区（归档时间记完成时间，不编新日期）；
 * 当天完成的留在「已完成」里，方便当天回看。没有任何改动时不写盘。
 */
function archiveSweep() {
  const start = dayStart();
  let n = 0;
  S.tasks.forEach(t => {
    if (!t || !t.completed || t.archived) return;
    if (t.completedAt && t.completedAt < start) {
      t.archived = true;
      t.archivedAt = t.completedAt;
      n += 1;
    }
  });
  if (n) save();
  return n;
}

function addTask(title, opts = {}) {
  title = String(title || '').trim();
  if (!title) { toast(T('toast.emptyTask')); return; }
  const t = {
    id: uid(), title: title.slice(0, 60), tag: opts.tag || '',
    est: Math.max(1, Math.round(Number(opts.est) || 1)),
    done: 0, completed: false, created: Date.now(), completedAt: null,
    prio: PRIOS.indexOf(opts.prio) >= 0 ? opts.prio : 'mid',      // 新任务默认中优先级
    due: normalizeDue(opts.due) || null,
    steps: normalizeSteps(opts.steps),
    archived: false, archivedAt: null
  };
  S.tasks.unshift(t);
  save();
  renderTasks();
  toast(T('toast.taskAdded'));
  return t;
}

let taskFilter = 'active';     // all | active | done | archived
let taskSort = 'prio';         // prio | created | est

const TASK_FILTERS = {
  all: () => true,
  active: t => !t.completed,
  done: t => t.completed && !t.archived,
  archived: t => !!t.archived
};
const TASK_EMPTY = {
  all: { em: '🗂', key: 'tasks.emptyAll' },
  active: { em: '🌿', key: 'tasks.emptyActive' },
  done: { em: '✅', key: 'tasks.emptyDone' },
  archived: { em: '📦', key: 'tasks.emptyArchived' }
};

/** 单条任务卡片：优先级 / 标签 / 截止标记 / 番茄进度 / 子步骤 / 快捷开始 */
function taskRow(t) {
  const est = Math.max(1, Number(t.est) || 1);
  const done = Math.max(0, Number(t.done) || 0);
  const pct = Math.min(100, Math.round(done / est * 100));
  const due = dueInfo(t);
  const steps = Array.isArray(t.steps) ? t.steps : [];
  const stepDone = steps.filter(s => s && s.done).length;
  const pomo = T('tasks.pomo', { done: done, est: est });
  return `
    <div class="task${t.completed ? ' done' : ''}${t.archived ? ' archived' : ''}${due && due.diff < 0 && !t.completed ? ' overdue' : ''}"
         data-id="${t.id}" role="listitem">
      <button class="check" data-check="${t.id}" aria-pressed="${t.completed ? 'true' : 'false'}"
              aria-label="${t.completed ? T('tasks.checkOnAria') : T('tasks.checkOffAria')}：${esc(t.title)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6"/></svg>
      </button>
      <div class="grow" data-open="${t.id}">
        <div class="t">${esc(t.title)}</div>
        <div class="meta">
          <span class="prio prio-${t.prio || 'mid'}">${prioName(t.prio)}</span>
          ${t.tag ? `<span class="tag">${esc(t.tag)}</span>` : ''}
          ${due ? `<span class="due ${due.cls}">${due.text}</span>` : ''}
          <span class="pomo-badge">${pomo}</span>
          ${steps.length ? `<span class="step-badge">${T('tasks.stepBadge', { d: stepDone, n: steps.length })}</span>` : ''}
          ${t.archived ? `<span class="step-badge">${T('tasks.archivedBadge')}</span>` : ''}
        </div>
        <div class="task-prog" role="progressbar" aria-label="${pomo}"
             aria-valuemin="0" aria-valuemax="${est}" aria-valuenow="${Math.min(done, est)}"><i style="width:${pct}%"></i></div>
      </div>
      ${t.completed ? '' : `<button class="play" data-play="${t.id}" aria-label="${T('tasks.playAria')}：${esc(t.title)}">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg></button>`}
    </div>`;
}

/** 空状态：一句说明 + 一个下一步按钮（按钮统一走 data-empty，by bind 里的委托处理） */
function emptyBox(em, text, btnText, act) {
  return `<div class="empty">
    <span class="em" aria-hidden="true">${em}</span>
    <p class="empty-tx">${text}</p>
    ${btnText ? `<button class="empty-btn" data-empty="${act}">${btnText}</button>` : ''}
  </div>`;
}

/** 空状态里的「下一步」：都只做一次跳转 / 起一个番茄，不改任何数值 */
function emptyAction(act) {
  if (act === 'newTask') {
    switchView('tasks');
    const inp = $('#quickInput');
    if (inp) setTimeout(() => { try { inp.focus(); } catch (e) { /* 老引擎忽略 */ } }, 280);
    return;
  }
  switchView('focus');
  if (act === 'startFocus' && !S.timer.running) startTimer();
}

function renderTasks() {
  const list = $('#taskList');
  if (!list) return;
  archiveSweep();
  const keep = TASK_FILTERS[taskFilter] || TASK_FILTERS.active;
  const items = sortTasks(S.tasks.filter(t => t && keep(t)), taskSort);

  if (!items.length) {
    const e = TASK_EMPTY[taskFilter] || TASK_EMPTY.active;
    // 只有「全部 / 进行中」才给「新建任务」；已完成 / 归档区是空的时候没什么可做的
    const canAdd = taskFilter === 'all' || taskFilter === 'active';
    list.innerHTML = emptyBox(e.em, T(e.key), canAdd ? T('tasks.newTask') : '', 'newTask');
    return;
  }
  list.innerHTML = items.map(taskRow).join('');

  list.querySelectorAll('[data-check]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation(); toggleTask(b.dataset.check);
  }));
  list.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation(); focusOnTask(b.dataset.play);
  }));
  list.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openTaskDetail(b.dataset.open)));
}

function toggleTask(id) {
  const t = S.tasks.find(x => x.id === id);
  if (!t) return;
  if (t.completed) {
    const fromArchive = !!t.archived;
    setTaskCompleted(t, false);
    save(); renderTasks(); renderMe(); renderPick();
    toast(fromArchive ? T('toast.taskUnarchived') : T('toast.taskUndone'));
    return;
  }
  setTaskCompleted(t, true);
  addPoints(5, `完成任务：${t.title}`);
  if (S.timer.taskId === id) S.timer.taskId = null;
  buzz([10, 30, 10]); beep('coin');
  toast(T('toast.taskDone'), 2400);
  save(); renderTasks(); renderTop(); renderMe(); renderPick();
}

/** 快捷开始：绑定这条任务并立刻开始一段专注（正在计时时只切换绑定，不打断当前计时） */
function focusOnTask(id) {
  const t = S.tasks.find(x => x.id === id);
  if (!t) return;
  if (t.completed) { toast(T('toast.taskClosed')); return; }
  const wasRunning = !!S.timer.running;
  S.timer.taskId = id;
  if (!wasRunning) {
    if (S.timer.mode !== 'focus') setMode('focus', true);
    S.timer.total = DUR('focus');
    S.timer.remain = S.timer.total;
  }
  save();
  switchView('focus');
  renderTimer(); renderPick(); renderTasks();
  if (wasRunning) {
    toast(S.timer.mode === 'focus' ? T('toast.bindRunning', { title: t.title }) : T('toast.bindLater'), 2400);
    return;
  }
  startTimer();
  toast(T('toast.focusStart', { title: t.title }), 2200);
}

/** 任务详情：名称 / 标签 / 优先级 / 预计番茄 / 截止日期 / 子步骤 / 归档与恢复 */
function openTaskDetail(id) {
  const t = S.tasks.find(x => x.id === id);
  if (!t) return;
  let steps = (Array.isArray(t.steps) ? t.steps : []).map(s => ({ id: s.id, title: s.title, done: !!s.done }));
  const created = fmtDateTime(t.created);
  openSheet(`
    <h2>${T('tasks.detailTitle')}</h2>
    <div class="sub">${T('tasks.detailSub', {
      at: created,
      state: t.completed ? (t.archived ? T('tasks.stateArchived') : T('tasks.stateDone')) : '',
      n: t.done || 0
    })}</div>
    <div class="field"><label for="edTitle">${T('tasks.fieldTitle')}</label><input id="edTitle" value="${esc(t.title)}" maxlength="60"></div>
    <div class="field"><label for="edTag">${T('tasks.fieldTag')}</label><input id="edTag" value="${esc(t.tag || '')}" placeholder="${T('tasks.tagPh')}" maxlength="12"></div>
    <div class="field"><span class="lbl">${T('tasks.fieldPrio')}</span>
      <div class="seg seg3" id="edPrio" role="group" aria-label="${T('tasks.fieldPrio')}">
        ${PRIOS.map(p => `<button data-p="${p}" class="${(t.prio || 'mid') === p ? 'on' : ''}" aria-pressed="${(t.prio || 'mid') === p ? 'true' : 'false'}">${prioName(p)}</button>`).join('')}
      </div>
    </div>
    <div class="field"><span class="lbl">${T('tasks.fieldEst')}</span>
      <div class="seg seg3" id="edEst" role="group" aria-label="${T('tasks.fieldEst')}">
        ${[1, 2, 3, 4, 6, 8].map(n => `<button data-n="${n}" class="${t.est === n ? 'on' : ''}" aria-pressed="${t.est === n ? 'true' : 'false'}">${n}</button>`).join('')}
      </div>
    </div>
    <div class="field"><label for="edDue">${T('tasks.fieldDue')}</label>
      <div class="row-inputs">
        <input type="date" id="edDue" value="${esc(t.due || '')}">
        <button class="use-btn ghost" id="dueClear" type="button">${T('tasks.clear')}</button>
      </div>
      <div class="tiny muted" style="margin-top:6px">${T('tasks.dueNote')}</div>
    </div>
    <div class="field"><span class="lbl">${T('tasks.fieldSteps', { n: MAX_STEPS })}</span>
      <div class="steps" id="edSteps"></div>
      <div class="step-add">
        <input id="stepInput" maxlength="${STEP_MAX_LEN}" placeholder="${T('tasks.stepPh')}" enterkeyhint="done" aria-label="${T('tasks.stepPh')}">
        <button id="stepAdd" type="button" aria-label="${T('tasks.stepAddAria')}">+</button>
      </div>
    </div>
    <div class="btn-row">
      <button class="btn danger" id="delTask">${T('tasks.del')}</button>
      ${t.archived
        ? `<button class="btn ghost" id="restoreTask">${T('tasks.restore')}</button>`
        : t.completed
          ? `<button class="btn ghost" id="archTask">${T('tasks.archive')}</button>`
          : `<button class="btn ghost" id="completeTask">${T('tasks.complete')}</button>`}
      <button class="btn primary" id="saveTask">${T('tasks.save')}</button>
    </div>`, (el) => {
    let est = t.est, prio = t.prio || 'mid';

    function paintSteps() {
      const box = el.querySelector('#edSteps');
      if (!box) return;
      box.innerHTML = steps.length
        ? steps.map((s, i) => `
          <div class="step-row">
            <button class="step-check${s.done ? ' on' : ''}" data-step="${i}" aria-pressed="${s.done ? 'true' : 'false'}"
                    aria-label="${s.done ? T('tasks.stepCheckOn') : T('tasks.stepCheckOff')}：${esc(s.title)}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6"/></svg>
            </button>
            <span class="step-tx${s.done ? ' on' : ''}">${esc(s.title)}</span>
            <button class="step-del" data-stepdel="${i}" aria-label="${T('tasks.stepDelAria')}：${esc(s.title)}">✕</button>
          </div>`).join('')
        : `<div class="tiny muted" style="padding:2px 0 8px">${T('tasks.stepsEmpty', { n: MAX_STEPS })}</div>`;
      box.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.step;
        if (!steps[i]) return;
        steps[i].done = !steps[i].done;
        paintSteps();
      }));
      box.querySelectorAll('[data-stepdel]').forEach(b => b.addEventListener('click', () => {
        steps.splice(+b.dataset.stepdel, 1);
        paintSteps();
      }));
    }
    paintSteps();

    function addStep() {
      const inp = el.querySelector('#stepInput');
      const v = inp.value.trim();
      if (!v) { inp.focus(); return; }
      if (steps.length >= MAX_STEPS) { toast(T('toast.stepsMax', { n: MAX_STEPS })); return; }
      steps.push({ id: uid(), title: v.slice(0, STEP_MAX_LEN), done: false });
      inp.value = '';
      paintSteps();
      inp.focus();
    }
    el.querySelector('#stepAdd').addEventListener('click', addStep);
    el.querySelector('#stepInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); addStep(); }
    });

    el.querySelectorAll('#edEst button').forEach(b => b.addEventListener('click', () => {
      est = +b.dataset.n;
      el.querySelectorAll('#edEst button').forEach(x => x.classList.toggle('on', x === b));
    }));
    el.querySelectorAll('#edPrio button').forEach(b => b.addEventListener('click', () => {
      prio = b.dataset.p;
      el.querySelectorAll('#edPrio button').forEach(x => x.classList.toggle('on', x === b));
    }));
    el.querySelector('#dueClear').addEventListener('click', () => { el.querySelector('#edDue').value = ''; });

    el.querySelector('#delTask').addEventListener('click', () => {
      S.tasks = S.tasks.filter(x => x.id !== id);
      if (S.timer.taskId === id) S.timer.taskId = null;
      save(); closeSheet(); renderTasks(); renderPick(); renderTop(); renderMe(); toast(T('toast.taskDeleted'));
    });
    const arch = el.querySelector('#archTask');
    if (arch) arch.addEventListener('click', () => {
      archiveTask(t);
      save(); closeSheet(); renderTasks();
      toast(T('toast.taskArchived'));
    });
    const back = el.querySelector('#restoreTask');
    if (back) back.addEventListener('click', () => {
      restoreTask(t);
      save(); closeSheet(); renderTasks(); renderMe();
      toast(T('toast.taskRestored'));
    });
    const doneBtn = el.querySelector('#completeTask');
    if (doneBtn) doneBtn.addEventListener('click', () => { closeSheet(); toggleTask(id); });

    el.querySelector('#saveTask').addEventListener('click', () => {
      const ti = el.querySelector('#edTitle').value.trim();
      if (!ti) { toast(T('toast.taskEmptyName')); return; }
      t.title = ti.slice(0, 60);
      t.tag = el.querySelector('#edTag').value.trim().slice(0, 12);
      t.est = est;
      t.prio = prio;
      t.due = normalizeDue(el.querySelector('#edDue').value);
      t.steps = steps.slice(0, MAX_STEPS).map(s => ({ id: s.id, title: s.title, done: !!s.done }));
      save(); closeSheet(); renderTasks(); renderPick(); toast(T('toast.saved'));
    });
  });
}

/* ------------------------------------------------------------
 * 7. 商店
 * ---------------------------------------------------------- */
let shopCat = 'food';

function renderShop() {
  $('#shopPoints').textContent = S.points;
  const today = dayKey();
  const income = S.ledger.filter(l => dayKey(l.ts) === today && l.delta > 0).reduce((a, b) => a + b.delta, 0);
  $('#shopTodayIncome').textContent = '+' + income;
  $$('#shopTabs button').forEach(b => {
    const on = b.dataset.cat === shopCat;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  const body = $('#shopBody');
  if (shopCat === 'bag') { body.innerHTML = renderBag(); bindBag(); return; }

  const items = SHOP.filter(i => i.cat === shopCat);
  body.innerHTML = `<div class="grid">${items.map(it => {
    const owned = S.inventory[it.id] || 0;
    const equipped = it.cat === 'wear' && petNow().equipped[it.slot] === it.id;
    const canAfford = S.points >= it.price;
    const nm = cName('shop', it.id);
    const label = equipped ? T('shop.worn')
      : (owned && it.cat === 'wear') ? T('shop.buyAgain', { p: it.price })
        : '🪙 ' + it.price;
    return `<div class="item ${equipped ? 'eq' : ''}">
      ${owned ? `<span class="badge">×${owned}</span>` : ''}
      <div class="emoji">${it.emoji}</div>
      <div class="nm">${nm}</div>
      <div class="ds">${cTuple('shop', it.id)[1] || ''}</div>
      <button class="buy ${equipped ? 'own' : ''}${canAfford || owned ? '' : ' short'}" data-buy="${it.id}"
              aria-label="${nm} · ${label}">
        ${label}
      </button>
    </div>`;
  }).join('')}</div>`;
  body.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => buyItem(b.dataset.buy)));
}

function renderBag() {
  const entries = Object.keys(S.inventory).filter(k => S.inventory[k] > 0);
  if (!entries.length) return `<div class="empty"><span class="em" aria-hidden="true">🎒</span>${T('shop.bagEmpty')}</div>`;
  const grouped = { food: [], toy: [], wear: [] };
  entries.forEach(k => {
    const it = SHOP.find(x => x.id === k);
    if (it) grouped[it.cat].push({ ...it, count: S.inventory[k] });
  });
  const titles = { food: '🍖 ' + T('shop.catFood'), toy: '🎾 ' + T('shop.catToy'), wear: '🎀 ' + T('shop.catWear') };
  return Object.keys(grouped).filter(k => grouped[k].length).map(cat => `
    <h3 class="sec">${titles[cat]}</h3>
    <div class="card">
      ${grouped[cat].map(it => {
        const equipped = cat === 'wear' && petNow().equipped[it.slot] === it.id;
        return `<div class="inv-item">
          <span class="em" aria-hidden="true">${it.emoji}</span>
          <span class="grow"><span class="nm">${cName('shop', it.id)}</span><span class="ct" style="display:block">×${it.count} · ${cTuple('shop', it.id)[1] || ''}</span></span>
          ${cat === 'wear'
            ? `<button class="use-btn" data-equip="${it.id}">${equipped ? T('shop.takeOff') : T('shop.wear')}</button>`
            : `<button class="use-btn" data-use="${it.id}">${cat === 'food' ? T('shop.feedIt') : T('shop.playIt')}</button>`}
        </div>`;
      }).join('')}
    </div>`).join('');
}

function bindBag() {
  $$('#shopBody [data-use]').forEach(b => b.addEventListener('click', () => {
    const it = SHOP.find(x => x.id === b.dataset.use);
    if (!it) return;
    if (it.cat === 'food') useFood(it.id);
    else useToy(it.id);
    renderShop();
  }));
  $$('#shopBody [data-equip]').forEach(b => b.addEventListener('click', () => {
    const it = SHOP.find(x => x.id === b.dataset.equip);
    if (!it) return;
    const eq = petNow().equipped;
    eq[it.slot] = eq[it.slot] === it.id ? null : it.id;
    save();
    renderPet(true); renderPetStats(); renderShop();
    toast(eq[it.slot]
      ? T('toast.wore', { name: petNow().name, item: cName('shop', it.id) })
      : T('toast.tookOff', { item: cName('shop', it.id) }));
    buzz(8);
  }));
}

function useToy(id) {
  const it = SHOP.find(x => x.id === id);
  if (!it || (S.inventory[id] || 0) <= 0) return;
  if (petNow().energy < 15) { toast(T('toast.toyTired')); return; }
  S.inventory[id] -= 1;
  if (S.inventory[id] <= 0) delete S.inventory[id];
  const p = petNow();
  Object.keys(it.eff).forEach(k => {
    if (k === 'bond') p.bondTotal += it.eff[k];
    else p[k] = clamp(p[k] + it.eff[k]);
  });
  petAnim('dance', 1300);
  floatEmoji(it.emoji);
  say(randomSay('play'));
  toast(T('toast.toyPlay', { name: p.name, mood: it.eff.mood || 0 }));
  beep('coin');
  save(); renderPet(true); renderPetStats(); renderPetPick();
  checkAch();
}

function buyItem(id) {
  const it = SHOP.find(x => x.id === id);
  if (!it) return;
  if (S.points < it.price) { toast(T('toast.buyShort', { n: it.price - S.points })); return; }
  // 账本理由固定中文（历史数据 + 成就反推）
  addPoints(-it.price, `购买 ${cName('shop', id)}`);
  S.inventory[id] = (S.inventory[id] || 0) + 1;
  save();
  beep('coin'); buzz(8);
  toast(T('toast.bought', { emoji: it.emoji, name: cName('shop', id) }));
  checkAch();
  renderShop(); renderPetStats();
}

/* ------------------------------------------------------------
 * 8. 我的 / 签到 / 设置
 * ---------------------------------------------------------- */
function streakInfo() {
  const st = S.streak;
  if (!st.lastCheck) return { count: 0, alive: false };
  const diff = Math.floor((new Date(dayKey()).getTime() - new Date(st.lastCheck).getTime()) / DAY);
  return { count: diff <= 1 ? st.count : 0, alive: diff <= 1, checkedToday: st.lastCheck === dayKey() };
}

function signIn() {
  const today = dayKey();
  const st = S.streak;
  if (st.lastCheck === today) { toast(T('toast.signedToday')); return; }
  const y = dayKey(Date.now() - DAY);
  st.count = st.lastCheck === y ? st.count + 1 : 1;
  st.lastCheck = today;
  st.best = Math.max(st.best, st.count);
  const bonus = Math.min(st.count - 1, 5) * 2;
  const pts = 10 + bonus;
  // 账本理由固定中文：历史记录 + 成就按 /^签到/ 反推首次签到
  addPoints(pts, `签到 · 连续 ${st.count} 天`);
  checkAch();
  beep('coin'); buzz([12, 40, 12]);
  toast(T('toast.signOk', { p: pts })
    + (bonus ? T('toast.signBonus', { n: st.count, bonus: bonus }) : ''), 2400);
  renderMe(); renderTop();
}

function renderMe() {
  const lv = levelInfo();
  $('#meLvTxt').textContent = T('me.lvLine', { title: lv.title, lv: lv.lv });
  $('#meLvSub').textContent = T('me.focusTotal', { n: S.totalFocusMin });
  $('#meLvNeed').textContent = T('me.needMin', { n: lv.need - lv.into });
  $('#meLvBar').style.width = (lv.into / lv.need * 100) + '%';
  const lvWrap = $('#meLvBarWrap');
  if (lvWrap) lvWrap.setAttribute('aria-valuenow', String(lv.into));

  const si = streakInfo();
  const btn = $('#btnSign');
  btn.classList.toggle('signed', si.checkedToday);
  if (si.checkedToday) {
    btn.textContent = T('me.signDone', { n: si.count });
    $('#meSignState').textContent = T('me.signStreak', { n: si.count });
  } else {
    btn.textContent = si.alive ? T('me.signBtn', { p: 10 + Math.min(si.count, 5) * 2 }) : T('me.signBtn', { p: 10 });
    $('#meSignState').textContent = si.count ? T('me.signBroken', { n: si.count }) : '';
  }

  $('#sTotalPomo').textContent = S.totalPomodoros;
  $('#sTotalMin').innerHTML = S.totalFocusMin + `<small>${T('me.unitMin')}</small>`;
  $('#sStreak').innerHTML = Math.max(S.streak.best, si.count) + `<small>${T('me.unitDay')}</small>`;
  $('#sTasks').textContent = S.tasks.filter(t => t.completed).length;

  const logs = S.logs.slice(0, 8);
  $('#logList').innerHTML = logs.length ? logs.map(l => `
    <div class="li" style="cursor:default">
      <span class="ic" aria-hidden="true">${l.type === 'focus' ? '🍅' : l.type === 'short' ? '☕' : '🌿'}</span>
      <span class="tx">${l.type === 'focus' ? (l.task ? esc(l.task) : T('me.logFree')) : T('me.logBreak')}
        <small>${T('me.logSub', { at: fmtDateTime(l.ts), n: l.minutes })}</small></span>
      <span class="tiny" style="color:${l.points ? 'var(--md-custom-gold)' : 'var(--md-on-surface-variant)'};font-weight:700">${l.points ? '+' + l.points : '—'}</span>
    </div>`).join('') : emptyBox('🍅', T('empty.logs'), T('empty.logsBtn'), 'startFocus');

  $('#durSub').textContent = T('me.setDurSub', {
    f: S.settings.focus, s: S.settings.short, l: S.settings.long
  });
  $('#petSub').textContent = T('me.setPetSub', { n: S.pets.length, name: petNow().name });
  const decoSub = $('#decoSub');
  if (decoSub) {
    const sea = seasonNow();
    decoSub.textContent = T('me.setDecoSub', {
      sea: seasonName(sea.id), weather: weatherName(weatherNow()), wall: decoName('wall', S.deco.wall)
    });
  }
  const dispSub = $('#displaySub');
  if (dispSub) {
    dispSub.textContent = T('me.setDisplaySub', {
      lang: langName(langNow()), fs: T('fsName.' + fontTierNow())
    });
  }
  $('#swSound').classList.toggle('on', S.settings.sound);
  $('#swVibrate').classList.toggle('on', S.settings.vibrate);
  $('#swSound').setAttribute('aria-checked', S.settings.sound ? 'true' : 'false');
  $('#swVibrate').setAttribute('aria-checked', S.settings.vibrate ? 'true' : 'false');
  const swLive = $('#swLive');
  if (swLive) {
    swLive.classList.toggle('on', S.settings.livePet !== false);
    swLive.setAttribute('aria-checked', S.settings.livePet !== false ? 'true' : 'false');
  }
  const swImm = $('#swImm');
  if (swImm) {
    swImm.classList.toggle('on', S.settings.immersive !== false);
    swImm.setAttribute('aria-checked', S.settings.immersive !== false ? 'true' : 'false');
  }
  const swNudge = $('#swNudge');
  if (swNudge) {
    swNudge.classList.toggle('on', S.settings.nudge !== false);
    swNudge.setAttribute('aria-checked', S.settings.nudge !== false ? 'true' : 'false');
  }

  // 节奏：预约那一行的小字 + 本周建议 + 温和提醒小卡
  renderScheduleRow();
  renderRhythmCard();
  renderNudgeCard();

  // 7 / 30 天统计区块（逻辑在 stats.js）
  Stats.render($('#statsBody'), S);

  // 成就与年鉴（数据在 stats.js 推导，这里只负责画）
  renderAch();
  renderBookPreview();

  // 存档出问题时的醒目提示，不让它只躺在控制台里（存的是键，切语言后会跟着变）
  const warn = $('#storageWarn');
  if (warn) {
    warn.hidden = !storageWarn;
    if (storageWarn) $('#storageWarnTxt').textContent = T(storageWarn.key, storageWarn.vars);
  }
}

/* ------------------------------------------------------------
 * 8.5 成就与里程碑 / 年鉴
 * ---------------------------------------------------------- */

/* 时长与日期的格式化统一在 i18n.js（fmtMin / fmtDateMid），随语言切换 */

/* 成就文案来自语言表：id（first_focus 这种）→ ach.n.firstFocus / ach.d.firstFocus */
const achKey = (id) => String(id).replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());
const achName = (a) => T('ach.n.' + achKey(a && a.id));
const achDesc = (a) => T('ach.d.' + achKey(a && a.id));
const achCatName = (id) => T('ach.cat.' + id);

/** 达成时间：null = 旧存档补记、时间不详（short 用于窄徽章） */
function fmtAchTs(ts, short) {
  if (ts === null || ts === undefined) return T(short ? 'ach.backfill' : 'ach.backfillFull');
  const d = new Date(Number(ts));
  if (!Number.isFinite(d.getTime())) return T(short ? 'ach.backfill' : 'ach.backfillFull');
  return fmtDateMid(ts, d.getFullYear() !== new Date().getFullYear());
}

/** 任何可能推进成就的动作后调用：新达成的入档 + 一条轻量浮条（不弹窗、不打断） */
function checkAch() {
  let fresh = [];
  try { fresh = Achievements.check(S); }
  catch (e) { console.warn('成就检查失败', e); }
  if (!fresh.length) return [];
  save();
  achPop(fresh);
  renderAch();
  renderBookPreview();
  return fresh;
}

/* 轻量反馈：顶部一条玻璃浮条，多个成就排队播放（最多先说一条，后面带计数） */
let achQueue = [];
let achTimer = null;

function achPop(list) {
  if (!list || !list.length) return 0;
  achQueue = achQueue.concat(list);
  pumpAchPop();
  return achQueue.length;
}

function pumpAchPop() {
  const el = $('#achPop');
  if (!el || achTimer) return;
  const a = achQueue.shift();
  if (!a) { el.classList.remove('on'); return; }
  const rest = achQueue.length;
  el.innerHTML = `<span class="em" aria-hidden="true">${a.emoji}</span>
    <span class="tx"><b>${T('ach.pop')}</b><small>${esc(achName(a))}${rest ? T('ach.popMore', { n: rest }) : ''}</small></span>`;
  el.classList.add('on');
  beep('coin');
  achTimer = setTimeout(() => {
    el.classList.remove('on');
    achTimer = null;
    if (achQueue.length) setTimeout(pumpAchPop, 240);
  }, 2600);
}

/** 我的页：成就徽章墙（已达成显示达成时间，未达成显示进度） */
function renderAch() {
  const box = $('#achBody');
  if (!box) return;
  const sum = Achievements.summary(S);
  const cnt = $('#achCount');
  if (cnt) cnt.textContent = `${sum.got} / ${sum.total}`;
  box.innerHTML = (sum.got ? '' : emptyBox('🏅', T('empty.ach'), T('empty.achBtn'), 'startFocus')) + Achievements.CATS.map(cat => {
    const items = Achievements.ALL.filter(a => a.cat === cat.id);
    if (!items.length) return '';
    const rows = items.map(a => {
      const got = Achievements.unlockedAt(S, a.id);
      const on = got !== undefined;
      const cur = Achievements.cur(S, a);
      const pct = Math.min(100, Math.round(Math.min(cur, a.need) / a.need * 100));
      return `<button class="ach${on ? ' on' : ''}" data-ach="${a.id}"
        aria-label="${esc(achName(a))}${on ? T('ach.done') : T('ach.cur', { cur: cur, need: a.need })}">
        <span class="ach-em" aria-hidden="true">${a.emoji}</span>
        <span class="ach-tx">
          <b>${esc(achName(a))}</b>
          <small>${on ? fmtAchTs(got, true) : `${Math.min(cur, a.need)} / ${a.need}`}</small>
        </span>
        ${on ? '<span class="ach-tick" aria-hidden="true">✓</span>'
          : `<span class="ach-track" aria-hidden="true"><i style="width:${pct}%"></i></span>`}
      </button>`;
    }).join('');
    return `<div class="ach-group">
      <div class="ach-cat">${achCatName(cat.id)}</div>
      <div class="ach-grid">${rows}</div>
    </div>`;
  }).join('');
  box.querySelectorAll('[data-ach]').forEach(b => {
    b.addEventListener('click', () => openAchSheet(b.dataset.ach));
  });
}

function openAchSheet(id) {
  const a = Achievements.get(id);
  if (!a) return;
  const got = Achievements.unlockedAt(S, id);
  const on = got !== undefined;
  const cur = Math.min(Achievements.cur(S, a), a.need);
  openSheet(`
    <h2>${esc(achName(a))}</h2>
    <div class="sub">${achCatName(a.cat)} · ${esc(achDesc(a))}</div>
    <div class="card" style="margin:0">
      <div class="ach-detail-em" aria-hidden="true">${a.emoji}</div>
      <div class="between" style="margin-top:12px"><span class="tiny muted">${T('ach.status')}</span><b>${on ? T('ach.on') : T('ach.off')}</b></div>
      <div class="between" style="margin-top:8px"><span class="tiny muted">${T('ach.progress')}</span><b>${cur} / ${a.need}</b></div>
      <div class="between" style="margin-top:8px"><span class="tiny muted">${T('ach.gotAt')}</span><b>${on ? fmtAchTs(got) : '—'}</b></div>
      <div class="bar" style="margin-top:14px" role="progressbar" aria-label="${T('ach.progressAria')}"
           aria-valuemin="0" aria-valuemax="${a.need}" aria-valuenow="${cur}"><i style="width:${Math.round(cur / a.need * 100)}%"></i></div>
    </div>
    <div class="btn-row"><button class="btn" data-close>${T('sheet.close')}</button></div>`);
}

/** 我的页：年鉴入口（本月小结 + 最近几个月） */
function renderBookPreview() {
  const box = $('#bookPreview');
  if (!box) return;
  const now = Yearbook.month(S, Yearbook.current());
  const all = Yearbook.months(S);
  const recent = all.slice().reverse().filter(k => k !== now.key).slice(0, 4);
  box.innerHTML = `
    <div class="between">
      <div class="grow">
        <div style="font-weight:600">${T('book.previewPomo', { label: now.label, n: now.p })}</div>
        <div class="tiny muted">${T('book.previewSub', { dur: fmtMin(now.m), days: now.active })}${now.best ? T('book.previewBest', { d: Number(now.best.k.slice(8)), n: now.best.p }) : ''}</div>
      </div>
      <button class="use-btn" id="openBook">${T('book.open')}</button>
    </div>
    ${recent.length ? `<div class="book-mini" role="group" aria-label="${T('book.recentAria')}">${recent.map(k => `<button class="mini" data-bm="${k}">${fmtMonthShort(Number(k.slice(5)))}</button>`).join('')}</div>` : ''}
    <div class="tiny muted" style="margin-top:10px;line-height:1.7">${all.length > 1
      ? T('book.more', { n: all.length })
      : T('book.first')}</div>`;
  const open = box.querySelector('#openBook');
  if (open) open.addEventListener('click', () => openBookSheet(now.key));
  box.querySelectorAll('[data-bm]').forEach(b => {
    b.addEventListener('click', () => openBookSheet(b.dataset.bm));
  });
}

/* ---------- 年鉴：一个月一页，可前后翻 ---------- */
let bookKey = null;

function bookHeatHtml(mm) {
  const pads = Array.from({ length: mm.lead }, () => '<span class="heat-pad" aria-hidden="true"></span>').join('');
  const cells = mm.heat.map(d => {
    const tip = T('book.heatTip', { key: d.key, p: d.p }) + (d.m ? T('book.heatMin', { m: d.m }) : '');
    return `<i class="h${d.level}${d.future ? ' fut' : ''}" title="${esc(tip)}" aria-label="${esc(tip)}"></i>`;
  }).join('');
  const wd = [0, 1, 2, 3, 4, 5, 6].map(i => `<span>${fmtHeatWd(i)}</span>`).join('');
  return `<div class="heat">
    <div class="heat-wd" aria-hidden="true">${wd}</div>
    <div class="heat-grid" role="img" aria-label="${T('book.heatAria', { label: mm.label })}">${pads}${cells}</div>
  </div>`;
}

function bookPetHtml(mm) {
  const p = mm.pet;
  const cur = mm.key >= Yearbook.current();
  if (!p.known && !p.lv) return '';
  const name = p.name || T('pet.thenHint');
  const head = `${esc(name)}${p.stage ? ' · ' + esc(p.stage) : ''} · Lv.${p.lv}`;
  const sub = p.known
    ? (cur ? T('pet.current') : T('pet.monthEnd'))
    : T('pet.stageLost');
  return `<div class="book-pet">
    <span class="em" aria-hidden="true">${S.pet.type === 'dog' ? '🐶' : '🐱'}</span>
    <span class="grow">
      <span class="nm">${head}</span>
      <span class="ct">${sub}</span>
    </span>
  </div>`;
}

function bookHtml(mm) {
  const firstK = Yearbook.first(S);
  const atFirst = mm.key <= firstK;
  const atCur = mm.key >= Yearbook.current();
  const head = `<div class="book-head">
    <button class="book-nav" data-mstep="-1" aria-label="${T('book.prev')}"${atFirst ? ' disabled' : ''}>‹</button>
    <div class="book-title"><b>${mm.label}</b><small>${atCur ? T('book.current') : T('book.review')}</small></div>
    <button class="book-nav" data-mstep="1" aria-label="${T('book.next')}"${atCur ? ' disabled' : ''}>›</button>
  </div>`;

  if (!mm.hasData) {
    return `<h2>${T('book.title')}</h2>
      <div class="sub">${T('book.sub')}</div>
      ${head}
      <div class="book-empty">
        <span class="em" aria-hidden="true">🕯️</span>
        <b>${T('book.emptyTitle')}</b>
        <div class="tiny">${T('book.emptyBody')}</div>
      </div>
      <div class="book-foot tiny muted">${T('book.foot')}</div>
      <div class="btn-row"><button class="btn" data-close>${T('sheet.close')}</button></div>`;
  }

  const bestTxt = mm.best
    ? T('book.bestFmt', {
      m: Number(mm.best.k.slice(5, 7)), d: Number(mm.best.k.slice(8)),
      p: mm.best.p, n: mm.best.m
    })
    : T('book.bestNone');
  /* 统计卡里的时长要短：< 60 分钟直接给分钟，否则给一位小数的小时（精确值放在下面的小字里） */
  const durNum = mm.m < 60 ? mm.m : Math.round(mm.m / 6) / 10;
  const durUnit = mm.m < 60 ? T('me.unitMin') : T('book.hourUnit');
  const built = mm.built.length
    ? mm.built.map(b => `<span class="tag">${b.emoji} ${esc(b.name)}</span>`).join(' ')
    : `<span class="tiny muted">${T('book.noBuilt')}</span>`;
  const unlocked = mm.unlocked.length
    ? mm.unlocked.map(a => `<span class="tag">${a.emoji} ${esc(a.name)}</span>`).join(' ')
    : `<span class="tiny muted">${T('book.noAch')}</span>`;

  return `<h2>${T('book.title')}</h2>
    <div class="sub">${T('book.sub')}</div>
    ${head}
    <div class="book-stats">
      <div><b>${mm.p}</b><span>${T('book.pomos')}</span></div>
      <div><b>${durNum}</b><span>${durUnit}${T('book.focus')}</span></div>
      <div><b>${mm.active}</b><span>${T('book.activeDays')}</span></div>
    </div>
    <div class="tiny muted" style="margin:0 0 12px">${mm.best
    ? T('book.best', { at: bestTxt, total: fmtMin(mm.m) })
    : T('book.bestNone')}</div>
    ${bookHeatHtml(mm)}
    <div class="book-sec"><b>${T('book.builtSec')}</b><div class="book-chips">${built}</div></div>
    <div class="book-sec"><b>${T('book.achSec')}</b><div class="book-chips">${unlocked}</div></div>
    <div class="book-sec"><b>${T('book.petSec')}</b>${bookPetHtml(mm)}</div>
    <div class="book-foot tiny muted">${T('book.foot')}</div>
    <div class="btn-row"><button class="btn" data-close>${T('sheet.close')}</button></div>`;
}

function openBookSheet(key) {
  const mm = Yearbook.month(S, key || bookKey || Yearbook.current());
  bookKey = mm.key;
  openSheet(bookHtml(mm), (el) => {
    el.querySelectorAll('[data-mstep]').forEach(b => b.addEventListener('click', () => {
      if (b.disabled) return;
      openBookSheet(Yearbook.shift(bookKey, Number(b.dataset.mstep)));
    }));
  });
}

function openDurationSheet() {
  openSheet(`
    <h2>${T('sheet.durTitle')}</h2>
    <div class="sub">${T('sheet.durSub')}</div>
    <div class="field"><span class="lbl">${T('sheet.durFocus')}</span>
      <div class="seg seg4" data-key="focus" role="group" aria-label="${T('sheet.durFocus')}">${[15, 20, 25, 30, 45, 60, 90].map(n => `<button data-n="${n}" class="${S.settings.focus === n ? 'on' : ''}" aria-pressed="${S.settings.focus === n ? 'true' : 'false'}">${n}</button>`).join('')}</div>
    </div>
    <div class="field"><span class="lbl">${T('sheet.durShort')}</span>
      <div class="seg seg3" data-key="short" role="group" aria-label="${T('sheet.durShort')}">${[3, 5, 8, 10, 15].map(n => `<button data-n="${n}" class="${S.settings.short === n ? 'on' : ''}" aria-pressed="${S.settings.short === n ? 'true' : 'false'}">${n}</button>`).join('')}</div>
    </div>
    <div class="field"><span class="lbl">${T('sheet.durLong')}</span>
      <div class="seg seg3" data-key="long" role="group" aria-label="${T('sheet.durLong')}">${[10, 15, 20, 25, 30].map(n => `<button data-n="${n}" class="${S.settings.long === n ? 'on' : ''}" aria-pressed="${S.settings.long === n ? 'true' : 'false'}">${n}</button>`).join('')}</div>
    </div>
    <div class="field"><span class="lbl">${T('sheet.durEvery')}</span>
      <div class="seg" data-key="longEvery" role="group" aria-label="${T('sheet.durEvery')}">${[2, 3, 4, 5].map(n => `<button data-n="${n}" class="${S.settings.longEvery === n ? 'on' : ''}" aria-pressed="${S.settings.longEvery === n ? 'true' : 'false'}">${n}</button>`).join('')}</div>
    </div>
    <div class="li" style="border:0;padding-left:0"><span class="ic" aria-hidden="true">🔁</span><span class="tx">${T('sheet.autoNext')}<small>${T('sheet.autoNextSub')}</small></span>
      <div class="switch ${S.settings.autoNext ? 'on' : ''}" id="swAuto" role="switch" aria-checked="${S.settings.autoNext ? 'true' : 'false'}"
           aria-label="${T('sheet.autoNextAria')}" tabindex="0"><i></i></div></div>
    <div class="btn-row"><button class="btn primary" data-close>${T('sheet.done')}</button></div>`, (el) => {
    el.querySelectorAll('.seg').forEach(seg => {
      seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        const key = seg.dataset.key;
        if (key === 'longEvery') {
          S.settings.longEvery = +b.dataset.n;
          save(); renderTimer();
        } else {
          applyDur(key, +b.dataset.n);      // 与专注页步进器同一条路径
        }
        seg.querySelectorAll('button').forEach(x => {
          const on = +x.dataset.n === +S.settings[key];
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderMe(); renderTop();
      }));
    });
    const swAuto = el.querySelector('#swAuto');
    const toggleAuto = () => {
      S.settings.autoNext = !S.settings.autoNext;
      swAuto.classList.toggle('on', S.settings.autoNext);
      swAuto.setAttribute('aria-checked', S.settings.autoNext ? 'true' : 'false');
      save();
    };
    swAuto.addEventListener('click', toggleAuto);
    swAuto.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleAuto(); }
    });
  });
}

/** 「显示与语言」：语言（跟随系统 / 中文 / English）+ 字号三档 */
function openDisplaySheet() {
  const seg = (id, items, cur, label) => `
    <div class="seg${items.length > 3 ? ' seg4' : ' seg3'}" id="${id}" role="group" aria-label="${label}">
      ${items.map(it => `<button data-v="${it.v}" class="${cur === it.v ? 'on' : ''}" aria-pressed="${cur === it.v ? 'true' : 'false'}">${it.n}</button>`).join('')}
    </div>`;
  openSheet(`
    <h2>${T('sheet.displayTitle')}</h2>
    <div class="sub">${T('sheet.displaySub')}</div>
    <div class="field"><span class="lbl">${T('sheet.langLabel')}</span>
      ${seg('langSeg', [
    { v: 'auto', n: T('sheet.langSys') },
    { v: 'zh', n: T('sheet.langZh') },
    { v: 'en', n: T('sheet.langEn') }
  ], langPrefNow(), T('sheet.langLabel'))}
    </div>
    <div class="field"><span class="lbl">${T('sheet.fsLabel')}</span>
      ${seg('fsSeg', FS_IDS.map(v => ({ v: v, n: T('fsName.' + v) })), fontTierNow(), T('sheet.fsLabel'))}
      <div class="tiny muted" style="margin-top:8px;line-height:1.7">${T('sheet.fsNote')}</div>
    </div>
    <div class="tiny muted" style="line-height:1.7">${T('sheet.langCur', { name: langName(langNow()) })}</div>
    <div class="btn-row"><button class="btn primary" data-close>${T('sheet.done')}</button></div>`, (el) => {
    el.querySelectorAll('#langSeg button').forEach(b => b.addEventListener('click', () => {
      const lang = setLang(b.dataset.v);
      toast(T('toast.langSet', { name: langName(lang) }), 1800);
      openDisplaySheet();          // 重开一次让两张分段控件都按新语言重画
    }));
    el.querySelectorAll('#fsSeg button').forEach(b => b.addEventListener('click', () => {
      setFontTier(b.dataset.v);
      toast(T('toast.fsSet', { tier: T('fsName.' + b.dataset.v) }), 1600);
      openDisplaySheet();
    }));
  });
}

function openPetSheet() {
  const p = petNow();
  const furs = [T('pet.fur0'), T('pet.fur1'), T('pet.fur2'), T('pet.fur3')];
  openSheet(`
    <h2>${T('pet.petSetTitle')}</h2>
    <div class="sub">${T('pet.petSetSub', { name: p.name })}</div>
    <div class="field"><label for="pn">${T('pet.nameLabel')}</label><input id="pn" value="${esc(p.name)}" maxlength="10"></div>
    <div class="field"><span class="lbl">${T('pet.fur')}</span>
      <div class="seg" id="pv" role="group" aria-label="${T('pet.fur')}">
        ${furs.map((n, i) => `<button data-n="${i}" class="${p.variant === i ? 'on' : ''}" aria-pressed="${p.variant === i ? 'true' : 'false'}">${n}</button>`).join('')}
      </div>
    </div>
    <div class="field"><span class="lbl">${T('pet.typeLabel')}</span>
      <div class="seg" id="pt" role="group" aria-label="${T('pet.typeLabel')}">
        <button data-n="cat" class="${p.type === 'cat' ? 'on' : ''}" aria-pressed="${p.type === 'cat' ? 'true' : 'false'}">🐱 ${T('pet.catName')}</button>
        <button data-n="dog" class="${p.type === 'dog' ? 'on' : ''}" aria-pressed="${p.type === 'dog' ? 'true' : 'false'}">🐶 ${T('pet.dogName')}</button>
      </div>
    </div>
    <div class="btn-row"><button class="btn" data-close>${T('pet.cancel')}</button><button class="btn primary" id="petSave">${T('pet.save')}</button></div>`, (el) => {
    let variant = p.variant, type = p.type;
    el.querySelectorAll('#pv button').forEach(b => b.addEventListener('click', () => {
      variant = +b.dataset.n;
      el.querySelectorAll('#pv button').forEach(x => x.classList.toggle('on', x === b));
    }));
    el.querySelectorAll('#pt button').forEach(b => b.addEventListener('click', () => {
      type = b.dataset.n;
      el.querySelectorAll('#pt button').forEach(x => x.classList.toggle('on', x === b));
    }));
    el.querySelector('#petSave').addEventListener('click', () => {
      const nm = el.querySelector('#pn').value.trim() || T('notify.petFallback');
      const t = petNow();
      t.name = nm; t.variant = variant; t.type = type;
      save(); closeSheet();
      renderPet(true); renderPetStats(); renderPetPick(); renderMe(); toast(T('toast.updated'));
    });
  });
}

/* ---------- 导出 ---------- */
function exportData() {
  const json = JSON.stringify(S, null, 2);
  const name = `focuspet-${dayKey()}.json`;
  /* 安卓：走系统分享（原生 Intent），可发给微信/邮箱/网盘；网页：下载 .json */
  if (Native.ok) {
    Native.shareBackup(json, name);
  } else {
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e) { /* 下载被拦时下面还能手动复制 */ }
  }
  openSheet(`
    <h2>${T('sheet.backTitle')}</h2>
    <p class="sub">${Native.ok ? T('sheet.backAndroid') : T('sheet.backWeb')}</p>
    <textarea id="expBox" class="backup-box" readonly spellcheck="false" aria-label="${T('sheet.backTitle')}">${esc(json)}</textarea>
    <div class="btn-row">
      <button class="btn ghost" id="expClose">${T('sheet.close')}</button>
      ${Native.ok ? `<button class="btn" id="expShare">${T('sheet.shareAgain')}</button>` : ''}
      <button class="btn primary" id="expCopy">${T('sheet.copyAll')}</button>
    </div>
  `, (body) => {
    body.querySelector('#expClose').addEventListener('click', closeSheet);
    const sh = body.querySelector('#expShare');
    if (sh) sh.addEventListener('click', () => Native.shareBackup(json, name));
    body.querySelector('#expCopy').addEventListener('click', () => {
      const ta = body.querySelector('#expBox');
      ta.removeAttribute('readonly');
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.setAttribute('readonly', 'readonly');
      toast(ok ? T('sheet.copied') : T('sheet.copyManual'));
    });
  });
  return json;
}

/* ---------- 导入校验 ---------- */
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * 校验一份备份文本。
 * 返回 { ok, problems[], warns[], data }
 *   problems = 结构性问题 → 整份拒绝，绝不导入一半
 *   warns    = 可自动修正的问题（越界数值、脏条目），导入后明确告知
 * 注意：会就地修正 data 里越界的数值，所以调用方拿到的是清理过的副本。
 */
function validateBackup(raw) {
  const problems = [], warns = [];
  // 字段名保持技术写法（points / settings.focus），括号里给一个人话注解
  const vLabel = (k) => T('v.fieldFmt', { k: k, g: T('vField.' + k) || k });
  if (typeof raw !== 'string') return { ok: false, problems: [T('v.notText')], warns };
  const txt = raw.trim();
  if (!txt) return { ok: false, problems: [T('v.empty')], warns };
  let d;
  try { d = JSON.parse(txt); }
  catch (e) { return { ok: false, problems: [T('v.badJson', { e: (e && e.message) ? e.message : T('err.unknown') })], warns }; }
  if (!isObj(d)) return { ok: false, problems: [T('v.notObject')], warns };

  /* 1) 版本 */
  const v = Number(d.v);
  if (!Number.isFinite(v) || v < 0) warns.push(T('v.noVersion'));
  else if (v > STATE_VERSION) warns.push(T('v.newerVersion', { v: v, cur: STATE_VERSION }));

  /* 2) 必填结构 */
  /* 宠物：v7 起是 pets 数组（1–2 只）；只带老版单个 pet 的备份也认 */
  let petsIn = null;
  if (Array.isArray(d.pets)) petsIn = d.pets;
  else if (isObj(d.pet)) petsIn = [d.pet];
  if (petsIn === null) problems.push(T('v.noPets'));
  else if (d.pets !== undefined && !Array.isArray(d.pets)) problems.push(T('v.petsNotArray'));
  if (!isObj(d.timer)) problems.push(T('v.noTimer'));
  if (d.settings !== undefined && !isObj(d.settings)) problems.push(T('v.settingsNotObject'));
  ['tasks', 'logs', 'ledger'].forEach(k => {
    if (d[k] !== undefined && !Array.isArray(d[k])) {
      problems.push(T('v.fieldNotArray', { k: k, t: d[k] === null ? 'null' : typeof d[k] }));
    }
  });
  if (d.daily !== undefined && !isObj(d.daily)) {
    warns.push(T('v.dailyBad'));
    delete d.daily;
  }
  if (d.timer && d.timer.mode !== undefined && ['focus', 'short', 'long'].indexOf(d.timer.mode) < 0) {
    problems.push(T('v.modeBad', { v: JSON.stringify(d.timer.mode) }));
  }

  /* 3) 数值合理性：非数字判坏，越界修正并提示 */
  const clampNum = (owner, key, label, lo, hi, int) => {
    if (!owner || owner[key] === undefined) return;
    let n = Number(owner[key]);
    if (!Number.isFinite(n)) { problems.push(T('v.notNumber', { label: label, v: JSON.stringify(owner[key]) })); return; }
    if (int) n = Math.round(n);
    if (n < lo || n > hi) {
      warns.push(T('v.clamped', { label: label, v: n, lo: lo, hi: hi, fix: n < lo ? lo : hi }));
      n = n < lo ? lo : hi;
    }
    owner[key] = n;
  };
  clampNum(d, 'points', vLabel('points'), -1e6, 1e7, true);
  clampNum(d, 'totalEarned', vLabel('totalEarned'), 0, 1e8, true);
  clampNum(d, 'totalFocusMin', vLabel('totalFocusMin'), 0, 1e7, true);
  clampNum(d, 'totalPomodoros', vLabel('totalPomodoros'), 0, 1e6, true);
  if (isObj(d.settings)) {
    clampNum(d.settings, 'focus', vLabel('focus'), 1, 180, true);
    clampNum(d.settings, 'short', vLabel('short'), 1, 180, true);
    clampNum(d.settings, 'long', vLabel('long'), 1, 180, true);
    clampNum(d.settings, 'longEvery', vLabel('longEvery'), 1, 12, true);
    clampNum(d.settings, 'dailyGoal', vLabel('dailyGoal'), 1, 100, true);
  }
  /* 宠物：逐只校验（最多两只，多出来的会在下面裁掉并提示） */
  if (petsIn) {
    petsIn.forEach((p, i) => {
      if (!isObj(p)) return;
      ['hunger', 'mood', 'energy', 'clean'].forEach(k => clampNum(p, k, T('v.petField', { i: i + 1, k: vLabel(k) }), 0, 100));
      clampNum(p, 'bondTotal', T('v.petBond', { i: i + 1 }), 0, 1e6);
      if (p.equipped !== undefined && !isObj(p.equipped)) {
        warns.push(T('v.petEquipBad', { i: i + 1 }));
        p.equipped = {};
      }
    });
    if (petsIn.length > PET_MAX) warns.push(T('v.petsTooMany', { n: petsIn.length, max: PET_MAX }));
  }
  if (isObj(d.settings) && d.settings.weather !== undefined && WEATHER_IDS.indexOf(d.settings.weather) < 0) {
    warns.push(T('v.weatherBad'));
    d.settings.weather = 'auto';
  }
  if (isObj(d.settings) && d.settings.livePet !== undefined && typeof d.settings.livePet !== 'boolean') {
    warns.push(T('v.liveBad'));
    d.settings.livePet = true;
  }
  if (isObj(d.settings) && d.settings.immersive !== undefined && typeof d.settings.immersive !== 'boolean') {
    warns.push(T('v.immBad'));
    d.settings.immersive = true;
  }
  /* v8：温和提醒开关不是布尔值时按开启处理（与 livePet / immersive 同一条口径） */
  if (isObj(d.settings) && d.settings.nudge !== undefined && typeof d.settings.nudge !== 'boolean') {
    warns.push(T('v.nudgeFlagBad'));
    d.settings.nudge = true;
  }
  /* v8：预约专注 / 温和提醒状态。预约已经过去的直接清掉（不然导出再导入会带回一条死预约） */
  if (d.schedule !== undefined && d.schedule !== null) {
    const sc = normalizeSchedule(d.schedule);
    if (!sc) {
      warns.push(T('v.schedBad'));
      d.schedule = null;
    } else if (sc.at <= Date.now()) {
      warns.push(T('v.schedPast', { at: fmtStamp(sc.at) }));
      d.schedule = null;
    } else {
      d.schedule = sc;
    }
  }
  if (d.nudge !== undefined && !isObj(d.nudge)) {
    warns.push(T('v.nudgeBad'));
    delete d.nudge;
  }
  // 时长不在专注页步进器区间内的，导入后会被收回区间，这里说明一下
  if (isObj(d.settings)) {
    ['focus', 'short', 'long'].forEach(m => {
      const r = durRule(m);
      const n = Number(d.settings[m]);
      if (Number.isFinite(n) && (n < r.min || n > r.max)) {
        warns.push(T('v.durOut', { m: m, name: modeName(m), n: n, min: r.min, max: r.max }));
        d.settings[m] = Math.max(r.min, Math.min(r.max, Math.round(n)));
      }
    });
  }

  if (problems.length) return { ok: false, problems, warns, data: null };

  /* 4) 明细清理：坏掉的单条丢掉并说明，不让一条脏数据卡住整份备份 */
  const clean = (arr, label, cap, keep) => {
    if (!Array.isArray(arr)) return [];
    let dropped = 0;
    const out = arr.filter(x => {
      const ok = keep(x);
      if (!ok) dropped += 1;
      return ok;
    });
    if (dropped) warns.push(T('v.rowsDropped', { label: label, n: dropped }));
    if (out.length > cap) {
      warns.push(T('v.rowsCapped', { label: label, n: cap }));
      out.length = cap;
    }
    return out;
  };
  d.logs = clean(d.logs, vLabel('logs'), 500,
    x => isObj(x) && Number.isFinite(Number(x.ts)) && typeof x.type === 'string');
  d.ledger = clean(d.ledger, vLabel('ledger'), 400,
    x => isObj(x) && Number.isFinite(Number(x.ts)) && Number.isFinite(Number(x.delta)));
  d.tasks = clean(d.tasks, vLabel('tasks'), 500,
    x => isObj(x) && typeof x.title === 'string' && x.title.trim().length > 0);
  /* 任务的新字段（v6）：优先级 / 截止日期 / 子步骤 / 归档，逐条归一化并汇总提示 */
  if (d.tasks.length) {
    const rep = { prio: 0, due: 0, steps: 0, archived: 0 };
    d.tasks = d.tasks.map(x => normalizeTask(x, rep)).filter(Boolean);
    if (rep.prio) warns.push(T('v.prioBad', { n: rep.prio }));
    if (rep.due) warns.push(T('v.dueBad', { n: rep.due }));
    if (rep.steps) warns.push(T('v.stepsBad', { n: rep.steps, max: MAX_STEPS }));
    if (rep.archived) warns.push(T('v.archivedBad', { n: rep.archived }));
  }
  if (isObj(d.inventory)) {
    const inv = {};
    Object.keys(d.inventory).forEach(k => {
      const n = Math.round(Number(d.inventory[k]));
      if (Number.isFinite(n) && n > 0) inv[k] = n;
    });
    d.inventory = inv;
  }
  if (d.hut !== undefined) {
    if (!isObj(d.hut)) {
      warns.push(T('v.hutBad'));
      delete d.hut;
    } else {
      const had = Array.isArray(d.hut.built) ? d.hut.built.length : 0;
      const hadZones = Array.isArray(d.hut.zones) ? d.hut.zones.slice() : null;
      d.hut = normalizeHut(d.hut);
      if (d.hut.built.length !== had) warns.push(T('v.hutOrder'));
      if (hadZones !== null && hadZones.join('|') !== d.hut.zones.join('|')) {
        warns.push(T('v.hutZone'));
      }
    }
  }

  /* 宠物：归一到 1–2 只；只有老版单个 pet 的备份也在这里变成 pets（v7） */
  if (petsIn) {
    const had = petsIn.filter(isObj).length;
    d.pets = normalizePets(petsIn);
    delete d.pet;
    if (!had) warns.push(T('v.noPetData'));
    else if (d.pets.length !== Math.min(had, PET_MAX)) {
      warns.push(T('v.petDropped', { n: had - d.pets.length }));
    }
    const ap = Math.floor(Number(d.activePet));
    if (d.activePet !== undefined && (!Number.isFinite(ap) || ap < 0 || ap >= d.pets.length)) {
      warns.push(T('v.activePetBad'));
    }
    d.activePet = normActivePet(d.activePet, d.pets.length);
  }

  /* 装饰：只认目录里的款式；用着没买过的款 → 换回默认款 */
  if (d.deco !== undefined && !isObj(d.deco)) {
    warns.push(T('v.decoBad'));
    delete d.deco;
  }
  if (d.deco !== undefined) {
    const rawOwned = Array.isArray(d.deco.owned) ? d.deco.owned.length : 0;
    const kept = normalizeDeco(d.deco);
    if (rawOwned && kept.owned.length < rawOwned) warns.push(T('v.decoUnknown'));
    if (DECO_KINDS.some(k => typeof d.deco[k] === 'string' && d.deco[k] !== kept[k])) {
      warns.push(T('v.decoNotOwned'));
    }
    d.deco = kept;
  }

  /* 成就：不认识的 id 丢掉，时间戳不合法改记「补记（时间不详）」 */
  if (d.ach !== undefined) {
    if (!isObj(d.ach) || (d.ach.unlocked !== undefined && !isObj(d.ach.unlocked))) {
      warns.push(T('v.achBad'));
      delete d.ach;
    } else {
      const raw = isObj(d.ach.unlocked) ? d.ach.unlocked : {};
      const kept = normalizeAch(d.ach);
      const names = Object.keys(raw);
      const lost = names.length - Object.keys(kept.unlocked).length;
      if (lost > 0) warns.push(T('v.achUnknown', { n: lost }));
      let badTime = 0;
      Object.keys(kept.unlocked).forEach(id => {
        if (kept.unlocked[id] === null && raw[id] !== null) badTime += 1;
      });
      if (badTime) warns.push(T('v.achBadTime', { n: badTime }));
      d.ach = kept;
    }
  }

  /* 年鉴：月份键与字段都归一化，多余的旧月份直接裁掉 */
  if (d.book !== undefined) {
    if (!isObj(d.book) || (d.book.months !== undefined && !isObj(d.book.months))) {
      warns.push(T('v.bookBad'));
      delete d.book;
    } else {
      const had = isObj(d.book.months) ? Object.keys(d.book.months).length : 0;
      const kept = normalizeBook(d.book);
      if (Object.keys(kept.months).length !== had) warns.push(T('v.bookUnknown'));
      d.book = kept;
    }
  }

  return { ok: true, problems, warns, data: d };
}

/** 把校验过的数据写进 S（覆盖式），并立即落盘 */
function applyImported(d) {
  const base = defaultState();
  const st = migrate(d);
  const settings = normalizeSettings({ ...base.settings, ...(st.settings || {}) });
  const pets = normalizePets(st.pets || st.pet);
  S = wirePetRef({
    ...base, ...st,
    settings,
    timer: normalizeTimer({ ...base.timer, ...(st.timer || {}), running: false, endAt: null }, settings),
    pets,
    activePet: normActivePet(st.activePet, pets.length),
    deco: normalizeDeco(st.deco),
    streak: { ...base.streak, ...(st.streak || {}) },
    inventory: st.inventory || base.inventory,
    hut: normalizeHut(st.hut),
    ach: normalizeAch(st.ach),
    book: normalizeBook(st.book),
    schedule: normalizeSchedule(st.schedule),
    nudge: normalizeNudge(st.nudge),
    tasks: normalizeTasks(st.tasks),
    logs: Array.isArray(st.logs) ? st.logs : [],
    ledger: Array.isArray(st.ledger) ? st.ledger : []
  });
  Daily.ensure(S);
  S.timer.total = DUR(S.timer.mode);
  S.timer.remain = S.timer.total;
  petSig = '';
  flushSave();
  // 导入的备份里可能带着一条预约：原生侧要跟着重排（过期的会被 syncSchedule 清掉）
  try { syncSchedule(); } catch (e) { console.warn('导入后重排预约失败', e); }
  renderAll();
  return S;
}

/** 导入一份备份文本；返回 validateBackup 的结果，便于调用方展示问题 */
function importText(txt) {
  const res = validateBackup(txt);
  if (!res.ok) return res;                       // 数据一点都没动
  maybeSnapshot(safeStringify(S), true);          // 覆盖前先把当前进度留档
  applyImported(res.data);
  closeSheet();
  toast(res.warns.length ? T('sheet.impOkWarn', { n: res.warns.length }) : T('sheet.impOkClean'), 2600);
  return res;
}

function openImportSheet(prefill, res) {
  const probHtml = res && res.problems && res.problems.length
    ? `<div class="tiny" style="color:var(--md-error);margin-bottom:6px">${T('sheet.impProblems', { n: res.problems.length })}</div>
       <ul class="issues">${res.problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`
    : '';
  const warnHtml = res && res.warns && res.warns.length
    ? `<div class="tiny muted" style="margin:10px 0 4px">${T('sheet.impWarns')}</div>
       <ul class="issues warn">${res.warns.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`
    : '';
  openSheet(`
    <h2>${T('sheet.impTitle')}</h2>
    <p class="sub">${T('sheet.impSub')}</p>
    ${probHtml}${warnHtml}
    <textarea id="impBox" class="backup-box" placeholder='{"points":120,"pet":{...}}' spellcheck="false" aria-label="${T('sheet.impTitle')}">${esc(prefill || '')}</textarea>
    <div class="btn-row">
      <button class="btn ghost" id="impCancel">${T('sheet.cancel')}</button>
      <button class="btn primary" id="impOk">${T('sheet.impOk')}</button>
    </div>
  `, (body) => {
    body.querySelector('#impCancel').addEventListener('click', closeSheet);
    body.querySelector('#impOk').addEventListener('click', () => {
      const txt = body.querySelector('#impBox').value.trim();
      if (!txt) { toast(T('sheet.impPasteFirst')); return; }
      const r = importText(txt);
      if (!r.ok) openImportSheet(txt, r);   // 出错时保留已粘贴内容，标出坏在哪
    });
  });
}

/* ---------- 历史快照 ---------- */
/* 时间与相对时间的格式化在 i18n.js（fmtStamp），随语言切换 */
function agoTxt(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return T('sheet.agoJust');
  if (m < 60) return T('sheet.agoMin', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return T('sheet.agoHour', { n: h });
  return T('sheet.agoDay', { n: Math.floor(h / 24) });
}

function showIssues(title, res) {
  openSheet(`
    <h2>${esc(title)}</h2>
    <div class="sub">${T('sheet.untouched')}</div>
    <ul class="issues">${(res.problems || []).map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <div class="btn-row"><button class="btn" data-close>${T('sheet.ok')}</button></div>`);
}

function openSnapshotSheet() {
  const list = readSnapshots();
  if (!list.length) {
    openSheet(`
      <h2>${T('sheet.snapTitle')}</h2>
      <div class="sub">${T('sheet.snapEmpty', { gap: Math.round(SNAP_GAP / 60000), keep: SNAP_KEEP })}</div>
      <div class="btn-row"><button class="btn" data-close>${T('sheet.close')}</button></div>`);
    return;
  }
  const rows = list.map(it => `
    <div class="inv-item">
      <span class="em" aria-hidden="true">🕒</span>
      <span class="grow">
        <span class="nm">${T('sheet.snapRow', { at: fmtStamp(it.ts), ago: agoTxt(it.ts) })}</span>
        <span class="ct" style="display:block">${T('sheet.snapMeta', {
    kb: Math.max(1, Math.round(it.size / 1024)), p: it.points, n: it.pomodoros
  })}</span>
      </span>
      <button class="use-btn" data-restore="${it.ts}">${T('sheet.restore')}</button>
      <button class="use-btn ghost" data-drop="${it.ts}">${T('sheet.drop')}</button>
    </div>`).join('');
  openSheet(`
    <h2>${T('sheet.snapTitle')}</h2>
    <div class="sub">${T('sheet.snapSub', { keep: SNAP_KEEP, kb: Math.round(SNAP_MAX_BYTES / 1024) })}</div>
    <div>${rows}</div>
    <div class="btn-row"><button class="btn" data-close>${T('sheet.close')}</button></div>`, (el) => {
    el.querySelectorAll('[data-restore]').forEach(b => b.addEventListener('click', () => confirmRestore(Number(b.dataset.restore))));
    el.querySelectorAll('[data-drop]').forEach(b => b.addEventListener('click', () => {
      const ts = Number(b.dataset.drop);
      if (!writeSnapshots(readSnapshots().filter(x => x.ts !== ts))) clearSnapshots();
      toast(T('sheet.snapDropped'));
      openSnapshotSheet();
    }));
  });
}

function confirmRestore(ts) {
  const it = readSnapshots().find(x => x.ts === ts);
  if (!it) { toast(T('sheet.snapGone')); return; }
  openDialog(`
    <h2>${T('sheet.restoreTitle', { at: fmtStamp(ts) })}</h2>
    <div class="sub">${T('sheet.restoreSub', { p: it.points, n: it.pomodoros })}</div>
    <div class="btn-row">
      <button class="btn" data-close>${T('sheet.cancel')}</button>
      <button class="btn primary" id="doRestore">${T('sheet.restoreOk')}</button>
    </div>`, (el) => {
    el.querySelector('#doRestore').addEventListener('click', () => {
      const res = validateBackup(it.json);
      if (!res.ok) { showIssues(T('sheet.broken'), res); return; }
      maybeSnapshot(safeStringify(S), true);
      applyImported(res.data);
      closeSheet();
      toast(T('sheet.restored', { at: fmtStamp(ts) }), 2600);
    });
  });
}


/* ------------------------------------------------------------
 * 9. 渲染层
 * ---------------------------------------------------------- */

function renderTop() {
  $('#pointsNum').textContent = S.points;
  const matNum = $('#matNum');
  if (matNum) matNum.textContent = S.hut.mat;
  const today = dayKey();
  const todayLogs = S.logs.filter(l => l.day === today && l.type === 'focus');
  const todayMin = todayLogs.reduce((a, b) => a + b.minutes, 0);
  const si = streakInfo();
  $('#streakLine').textContent = si.count
    ? T('focus.streak', { n: si.count, m: todayLogs.length })
    : T('focus.streakFirst', { m: todayLogs.length });
  $('#todayPomo').textContent = todayLogs.length;
  $('#todayMin').innerHTML = todayMin + `<small>${T('focus.minUnit')}</small>`;
  const earned = S.ledger.filter(l => dayKey(l.ts) === today && l.delta > 0).reduce((a, b) => a + b.delta, 0);
  $('#todayPts').textContent = '+' + earned;
  $('#greet').textContent = greeting();
}

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return T('focus.greet0');
  if (h < 11) return T('focus.greet1');
  if (h < 14) return T('focus.greet2');
  if (h < 19) return T('focus.greet3');
  if (h < 23) return T('focus.greet4');
  return T('focus.greet5');
}

function paintTimer() {
  const t = S.timer;
  const total = sessTotal(t);
  const left = Math.max(0, t.remain);
  $('#timeText').textContent = fmtClock(left);
  const pct = total ? (1 - left / total) : 0;
  const prog = $('#dialProg');
  prog.style.strokeDashoffset = String(C * (1 - Math.min(1, Math.max(0, pct))));
  prog.setAttribute('stroke', t.mode === 'focus' ? 'url(#gFocus)' : 'url(#gBreak)');
  $('#stateText').textContent =
    t.running ? (t.mode === 'focus' ? T('focus.stateFocus') : T('focus.stateBreak')) :
      left < total ? T('focus.statePaused') : (t.mode === 'focus' ? T('focus.stateReady') : T('focus.stateRest'));
  document.title = t.running
    ? T('focus.titleTpl', { clock: fmtClock(left), mode: t.mode === 'focus' ? T('content.mode.focus') : T('content.modeRest') })
    : T('app.title');
}

function renderTimer() {
  const t = S.timer;
  const btn = $('#btnMain');
  if (t.running) btn.textContent = T('focus.pause');
  else if (t.remain < sessTotal(t)) btn.textContent = T('focus.resume');
  else btn.textContent = t.mode === 'focus' ? T('focus.start') : T('focus.startBreak');
  paintTimer();
  renderChips();
  renderRound();
  renderPick();
  renderDur();
  renderFocusMeta();
}

/** 时长步进器：数字是「当前模式的设置值」；正在计时时提示本轮仍按快照走 */
function renderDur() {
  const num = $('#durNum');
  if (!num) return;
  const mode = S.timer.mode;
  const r = durRule(mode);
  num.textContent = S.settings[mode];
  const hint = $('#durHint');
  if (!hint) return;
  const totalMin = Math.round(sessTotal(S.timer) / 60);
  const locked = !!S.timer.running && totalMin !== S.settings[mode];
  hint.textContent = locked
    ? T('focus.durHintLock', { n: totalMin })
    : T('focus.durHint', { name: modeName(mode), min: r.min, max: r.max });
  hint.classList.toggle('lock', locked);
}

/** 今日已完成 N / 目标 M + 下一段是什么 */
function renderFocusMeta() {
  const done = S.logs.filter(l => l.day === dayKey() && l.type === 'focus').length;
  const goal = S.settings.dailyGoal;
  const today = $('#fmToday');
  if (today) today.textContent = T('focus.fmTodayVal', { d: done, g: goal });
  const nx = $('#fmNext');
  if (nx) {
    const m = upcomingMode();
    nx.textContent = T('focus.fmNextVal', { name: modeName(m), n: S.settings[m] });
  }
  // 今天还没有番茄：给一句说明 + 一个下一步，别让进度区空着（正在计时 / 暂停时不用催）
  const fe = $('#focusEmpty');
  if (fe) {
    if (done > 0 || S.timer.running || S.timer.remain < sessTotal(S.timer)) fe.hidden = true;
    else {
      const key = T('empty.focus');
      if (fe.dataset.k !== key) {
        fe.innerHTML = emptyBox('🍅', key, T('empty.focusBtn'), 'startFocus');
        fe.dataset.k = key;
      }
      fe.hidden = false;
    }
  }
  renderImmersive();
}

function renderChips() {
  $$('#modeChips .chip').forEach(b => {
    const m = b.dataset.mode;
    const on = m === S.timer.mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = `${modeName(m)} ${S.settings[m]}`;
  });
}

function renderRound() {
  const n = cycleEvery();
  // 循环里的第几轮：与长休 / 四连击共用 isCycleEndRound 那一套序号
  const cur = ((S.timer.round - 1) % n) + 1;
  const dots = $('#roundDots');
  if (dots) {
    dots.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < cur ? 'on' : ''}"></i>`).join('');
    dots.setAttribute('aria-label', T('focus.roundVal', { i: cur, n: n }));
  }
  const goal = S.settings.dailyGoal;
  const done = S.logs.filter(l => l.day === dayKey() && l.type === 'focus').length;
  $('#goalTxt').textContent = `${done} / ${goal}`;
  $('#goalBar').style.width = Math.min(100, done / goal * 100) + '%';
  const wrap = $('#goalBarWrap');
  if (wrap) {
    wrap.setAttribute('aria-valuemax', String(goal));
    wrap.setAttribute('aria-valuenow', String(Math.min(done, goal)));
  }
}

function renderPick() {
  const t = S.tasks.find(x => x.id === S.timer.taskId);
  $('#pickTitle').textContent = t ? t.title : T('focus.pickTitleFree');
  $('#pickDot').style.background = t ? 'var(--tomato)' : 'var(--mint)';
  const k = $('#pickHint');
  if (k) {
    k.textContent = t
      ? T('focus.pickTask', { d: t.done || 0, e: t.est || 1 })
      : T('focus.pickHint');
  }
}

function renderAll() {
  renderTop(); renderTimer(); renderTasks(); renderPet(true); renderPetPick(); renderPetStats();
  renderHut(); renderDecoCard(); renderShop(); renderMe();
}

/* 视图切换 */
function switchView(v) {
  if (v !== 'focus') setImmersive(false);      // 离开专注页一定退出沉浸，导航不会再被藏住
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $$('#tabbar .tab').forEach(b => {
    const on = b.dataset.v === v;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
  if (v === 'shop') renderShop();
  if (v === 'pet') { decayPet(); renderPet(true); renderPetPick(); renderPetStats(); renderHut(); renderDecoCard(); }
  if (v === 'me') renderMe();
}

/* ------------------------------------------------------------
 * 10. 事件绑定
 * ---------------------------------------------------------- */
function bind() {
  // 底栏
  $$('#tabbar .tab').forEach(b => b.addEventListener('click', () => switchView(b.dataset.v)));

  // 模式
  $$('#modeChips .chip').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

  // 时长步进：只改设置（下一轮生效），不动正在跑的计时
  $('#durMinus').addEventListener('click', () => stepDur(-1));
  $('#durPlus').addEventListener('click', () => stepDur(1));

  // 沉浸模式：进入后唯一的出口就是这个按钮（Esc 也行）
  $('#btnImmExit').addEventListener('click', () => {
    setImmersive(false);
    toast(T('toast.exitImm'), 1600);
  });

  // 主按钮
  $('#btnMain').addEventListener('click', () => { S.timer.running ? pauseTimer() : startTimer(); renderTimer(); });
  // 专注页重置：只把当前这一轮计时归零，不动存档、不弹确认
  $('#btnTimerReset').addEventListener('click', () => { resetTimer(); toast(T('toast.resetTimer')); });
  $('#btnSkip').addEventListener('click', () => skipSession());

  // 任务选择
  $('#taskPick').addEventListener('click', openTaskPicker);
  $('#jumpTasks').addEventListener('click', () => switchView('tasks'));
  $('#jumpShop').addEventListener('click', () => switchView('shop'));
  $('#btnGoal').addEventListener('click', openGoalSheet);

  // 快速添加
  $('#quickBtn').addEventListener('click', () => { addTask($('#quickInput').value); $('#quickInput').value = ''; });
  $('#quickInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') { addTask($('#quickInput').value); $('#quickInput').value = ''; }
  });
  $$('#taskFilters button').forEach(b => b.addEventListener('click', () => {
    taskFilter = b.dataset.f;
    $$('#taskFilters button').forEach(x => {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderTasks();
  }));
  $$('#taskSortSeg button').forEach(b => b.addEventListener('click', () => {
    taskSort = b.dataset.s;
    $$('#taskSortSeg button').forEach(x => {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderTasks();
  }));

  // 宠物互动
  $$('#petRoom .actions button').forEach(b => b.addEventListener('click', () => petAction(b.dataset.act)));
  $('#petStage').addEventListener('click', () => petAction('pet'));

  // 宠物切换 / 领养：一条胶囊对应一只，adopt 打开领养面板
  $('#petPick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pp]');
    if (!b) return;
    if (b.dataset.pp === 'adopt') { openAdoptSheet(); return; }
    switchPet(Number(b.dataset.pp));
  });

  // 小屋：点场景里的物件 / 建造面板
  $('#hutScene').addEventListener('click', (e) => {
    const g = e.target.closest('[data-item]');
    if (!g) return;
    e.stopPropagation();
    hutTap(g.dataset.item);
  });
  $('#hutBuild').addEventListener('click', (e) => {
    const b = e.target.closest('[data-build]');
    if (b && !b.disabled) { buildHutItem(b.dataset.build); return; }
    const r = e.target.closest('[data-taprow]');
    if (r) hutTap(r.dataset.taprow);
  });

  // 空状态里的「下一步」：任务 / 专注 / 小屋 / 成就 / 记录共用一套委托
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-empty]');
    if (b) emptyAction(b.dataset.empty);
  });

  // 商店分类
  $$('#shopTabs button').forEach(b => b.addEventListener('click', () => { shopCat = b.dataset.cat; renderShop(); }));

  // 我的
  $('#btnSign').addEventListener('click', signIn);
  $('#setDur').addEventListener('click', openDurationSheet);
  $('#setDisplay').addEventListener('click', openDisplaySheet);
  $('#setSchedule').addEventListener('click', openScheduleSheet);
  // 温和提醒：单独开关，关掉后连「小卡」一起收起（不是只关通知）
  $('#swNudge').addEventListener('click', (e) => {
    const on = S.settings.nudge !== false;
    S.settings.nudge = !on;
    e.currentTarget.classList.toggle('on', S.settings.nudge);
    e.currentTarget.setAttribute('aria-checked', S.settings.nudge ? 'true' : 'false');
    save();
    toast(S.settings.nudge ? T('nudge.on') : T('nudge.off'), 2200);
    renderNudgeCard();
  });
  $('#swImm').addEventListener('click', (e) => {
    S.settings.immersive = !S.settings.immersive;
    e.currentTarget.classList.toggle('on', S.settings.immersive);
    e.currentTarget.setAttribute('aria-checked', S.settings.immersive ? 'true' : 'false');
    save();
    toast(S.settings.immersive ? T('toast.immToggleOn') : T('toast.immToggleOff'), 2200);
  });
  $('#setPet').addEventListener('click', openPetSheet);
  $('#setDeco').addEventListener('click', () => { renderDecoCard(); openDecoSheet(); });
  $('#swSound').addEventListener('click', (e) => {
    S.settings.sound = !S.settings.sound;
    e.currentTarget.classList.toggle('on', S.settings.sound);
    e.currentTarget.setAttribute('aria-checked', S.settings.sound ? 'true' : 'false');
    save();
    if (S.settings.sound) beep('coin');
  });
  $('#swVibrate').addEventListener('click', (e) => {
    S.settings.vibrate = !S.settings.vibrate;
    e.currentTarget.classList.toggle('on', S.settings.vibrate);
    e.currentTarget.setAttribute('aria-checked', S.settings.vibrate ? 'true' : 'false');
    save();
    if (S.settings.vibrate) buzz(20);
  });
  $('#swLive').addEventListener('click', (e) => {
    S.settings.livePet = !S.settings.livePet;
    e.currentTarget.classList.toggle('on', S.settings.livePet);
    e.currentTarget.setAttribute('aria-checked', S.settings.livePet ? 'true' : 'false');
    save();
    applyPetScene();
    toast(S.settings.livePet ? T('toast.liveOn') : T('toast.liveOff'));
  });
  $('#btnExport').addEventListener('click', exportData);
  $('#btnImport').addEventListener('click', () => openImportSheet());
  $('#btnSnapshots').addEventListener('click', openSnapshotSheet);
  // 设置页清空所有数据：破坏性操作，必须二次确认
  $('#btnClearAll').addEventListener('click', () => {
    openDialog(`
      <h2>${T('sheet.clearTitle')}</h2>
      <div class="sub">${T('sheet.clearBody')}</div>
      <div class="btn-row"><button class="btn" data-close>${T('sheet.cancel')}</button>
      <button class="btn danger" id="doClearAll">${T('sheet.clearOk')}</button></div>`, (el) => {
      el.querySelector('#doClearAll').addEventListener('click', () => {
        Native.cancel();
        releaseWake();
        try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
        clearSnapshots();
        location.reload();
      });
    });
  });

  // 弹层关闭
  $('#mask').addEventListener('click', (e) => {
    if (e.target.id === 'mask' || e.target.hasAttribute('data-close')) closeSheet();
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-close]');
    if (t && $('#mask').classList.contains('on')) closeSheet();
  });

  // 键盘可达性：开关支持 Enter / 空格；Esc 关闭弹层，再按一次退出沉浸
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('#mask').classList.contains('on')) { closeSheet(); return; }
      if (immersiveOn()) { setImmersive(false); return; }
      return;
    }
    // 弹层打开时 Tab 只在弹层里循环：不会跑到背后被遮住的页面上
    if (e.key === 'Tab' && $('#mask').classList.contains('on')) {
      trapTab(e);
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const sw = e.target && e.target.closest ? e.target.closest('[role="switch"]') : null;
    if (!sw) return;
    e.preventDefault();
    sw.click();
  });

  // 切后台回来：校正时间，并重排一次系统侧托管（各家 ROM 可能清掉闹钟/前台服务）
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      decayPet();
      // 原生侧可能被通知栏改过状态：先把差异补回来，再决定要不要重排闹钟
      const ns = Native.getState();
      if (ns) syncFromNative(ns);
      if (S.timer.running) {
        tickTimer();
        if (S.timer.running) resyncTimer();
      }
      // 预约：到点的清理掉、被 ROM 清掉闹钟的补排回去；温和提醒顺路看一眼
      try { syncSchedule(); } catch (e) { /* 忽略 */ }
      renderTimer(); renderPet(true); renderPetStats(); renderTop();
      renderMe();
      try { maybeNudge(); } catch (e) { /* 忽略 */ }
    }
  });
}

function openTaskPicker() {
  const items = sortTasks(S.tasks.filter(t => t && !t.completed), taskSort);
  openSheet(`
    <h2>${T('tasks.pickerTitle')}</h2>
    <div class="sub">${T('tasks.pickerSub')}</div>
    <div class="list" style="margin-top:0;border:0;background:none">
      <button class="li" data-pick="" style="border-radius:14px;background:var(--card);border:1px solid var(--line);margin-bottom:8px">
        <span class="ic" aria-hidden="true">🌿</span><span class="tx">${T('tasks.free')}<small>${T('tasks.freeSub')}</small></span>
        ${!S.timer.taskId ? '<span style="color:var(--md-secondary)" aria-hidden="true">✓</span>' : ''}</button>
      ${items.map(t => `<button class="li" data-pick="${t.id}" style="border-radius:14px;background:var(--card);border:1px solid var(--line);margin-bottom:8px">
        <span class="ic" aria-hidden="true">🍅</span><span class="tx">${esc(t.title)}<small>${T('tasks.pickerItemSub', { d: t.done || 0, e: t.est || 1 })}${t.tag ? ' · ' + esc(t.tag) : ''}</small></span>
        ${S.timer.taskId === t.id ? '<span style="color:var(--md-secondary)" aria-hidden="true">✓</span>' : ''}</button>`).join('')}
    </div>
    ${items.length ? '' : `<div class="empty" style="padding:18px">${T('tasks.pickerEmpty')}</div>`}
    <div class="btn-row"><button class="btn" data-close>${T('sheet.cancel')}</button>
      <button class="btn primary" id="newT">${T('tasks.newTask')}</button></div>`, (el) => {
    el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      S.timer.taskId = b.dataset.pick || null;
      save(); closeSheet(); renderPick(); renderTimer();
      toast(S.timer.taskId ? T('toast.bindSet') : T('toast.bindFree'));
    }));
    el.querySelector('#newT').addEventListener('click', () => {
      closeSheet(); switchView('tasks'); setTimeout(() => $('#quickInput').focus(), 260);
    });
  });
}

function openGoalSheet() {
  openSheet(`
    <h2>${T('tasks.goalTitle')}</h2>
    <div class="sub">${T('tasks.goalSub')}</div>
    <div class="seg seg4" id="gseg" role="group" aria-label="${T('tasks.goalTitle')}">${[2, 3, 4, 6, 8, 10, 12].map(n => `<button data-n="${n}" class="${S.settings.dailyGoal === n ? 'on' : ''}" aria-pressed="${S.settings.dailyGoal === n ? 'true' : 'false'}">${n}</button>`).join('')}</div>
    <div class="btn-row"><button class="btn primary" data-close>${T('tasks.goalOk')}</button></div>`, (el) => {
    el.querySelectorAll('#gseg button').forEach(b => b.addEventListener('click', () => {
      S.settings.dailyGoal = +b.dataset.n;
      el.querySelectorAll('#gseg button').forEach(x => {
        const on = x === b;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      // 注意：不清空 goalAward，「当天已领 +20」的标记必须保留，否则调整目标后可反复领取
      save(); renderRound(); renderTop();
    }));
  });
}

/* ------------------------------------------------------------
 * 11. 启动
 * ---------------------------------------------------------- */
function boot() {
  // 先把静态文案按当前语言 / 字号铺一遍，再画动态区块（避免一帧中文闪一下）
  applyI18n(document);
  bind();
  // 语言 / 字号变了：重铺静态文案 + 重画所有动态区块
  window.__fpLocaleChanged = () => { applyI18n(document); renderAll(); };

  // 跨月了：给上个月留一条「月末的它」（年鉴里唯一反推不出来的数据，其余全部现算）
  try { if (Yearbook.touchMonths(S)) flushSave(); }
  catch (e) { console.warn('年鉴月度快照失败，本轮跳过', e); }

  // 结算掉线期间结束的计时；原生侧可能被通知栏改过（暂停 / 结束），以原生为准
  const nsBoot = Native.getState();
  if (nsBoot && nsBoot.paused) {
    syncFromNative(nsBoot, { quiet: true });      // 别把用户暂停的闹钟又排回去
  } else if (S.timer.running && S.timer.endAt && Date.now() >= S.timer.endAt) {
    completeSession();
  } else if (S.timer.running) {
    S.timer.remain = Math.max(0, Math.round((S.timer.endAt - Date.now()) / 1000));
    // 被系统回收 / 被强行停止过：闹钟和前台服务都已被清空，这里按存档重排一次
    resyncTimer();
  } else if (nsBoot && Number(nsBoot.endAt) > 0) {
    syncFromNative(nsBoot, { quiet: true });      // 网页这边丢了计时，但原生还在跑
  } else {
    // 页面认为没在计时，原生侧可能还留着上一次的闹钟/常驻通知，清掉
    Native.cancel();
  }

  // 预约专注：把「存档里那条」和「原生那条闹钟」对齐（过期就清、缺了就补排）
  try { syncSchedule(); }
  catch (e) { console.warn('预约专注对齐失败，本轮跳过', e); }

  decayPet();
  // 跨天回来：昨天及更早完成的任务自动进归档区
  try { archiveSweep(); }
  catch (e) { console.warn('任务归档清理失败，本轮跳过', e); }
  renderAll();
  checkAch();     // 兜底：导入 / 手改存档进来但还没记成就的，这一次补齐
  // 温和提醒：冷启动时先看一眼（固定时段内才真的会出声）
  try { maybeNudge(); }
  catch (e) { console.warn('温和提醒检查失败，本轮跳过', e); }

  // 每 250ms 心跳
  setInterval(tickTimer, 250);
  // 温和提醒每分钟看一次：跨过固定时段、或刚好跨天时都能接上（每天最多一次）
  setInterval(() => { try { maybeNudge(); } catch (e) { /* 忽略 */ } }, 60000);
  // 宠物状态每 45 秒衰减
  setInterval(() => { decayPet(); renderPetStats(); renderPet(false); }, 45000);

  // 首次引导
  if (!S.onboarded) setTimeout(openOnboarding, 500);

  // 宠物随机说话；两只时偶尔互相搭一句（只冒气泡，不改任何数值）
  setInterval(() => {
    if (document.getElementById('view-pet').classList.contains('active') && Math.random() < 0.5) {
      const p = petNow();
      if (S.pets.length > 1 && Math.random() < 0.45) { petInteract(); return; }
      if (p.hunger < 30) say(randomSay('hungry'));
      else if (p.mood < 40) say(randomSay('sad'));
      else if (p.mood > 80 && Math.random() < 0.6) say(randomSay('happy'));
    }
  }, 22000);
}

/* 首次引导：3 屏（做什么 / 换到什么 / 选宠物），可整段跳过。
   前两屏只讲规则不给选项，第 3 屏才让选类型与名字 —— 少一屏信息，多一步顿挫感。
   跳过时保留默认宠物（团子 / 小猫），直接进专注页。 */
const ONB_STEPS = 3;

function openOnboarding() {
  let step = 0;
  let type = 'cat';
  let name = petNow().name;
  const arts = ['🍅', '🪵', '🐾'];

  const dots = (i) => `<span class="ob-dots" role="img" aria-label="${T('onb.step', { i: i + 1, n: ONB_STEPS })}">${
    Array.from({ length: ONB_STEPS }, (_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>`;
  const top = (i) => `<div class="ob-top">${dots(i)}<button class="ob-skip" id="obSkip">${T('onb.skip')}</button></div>`;

  /** 记下引导已完成，落盘后进宠物页（跳过与完成都走这里） */
  function done(hello) {
    S.onboarded = true;
    save(); closeSheet();
    renderAll();
    switchView('pet');
    if (hello) setTimeout(() => say(T('sheet.onboardHello', { name: petNow().name })), 700);
  }

  function skip() {
    const first = S.pets[0] || petNow();
    first.type = 'cat';
    done(false);
  }

  function draw() {
    if (step < 2) {
      const isFirst = step === 0;
      openSheet(`
        <div class="onboard">
          ${top(step)}
          <div class="ob-art" aria-hidden="true">${arts[step]}</div>
          <h2>${T(isFirst ? 'onb.s1Title' : 'onb.s2Title')}</h2>
          <div class="sub">${T(isFirst ? 'onb.s1Body' : 'onb.s2Body')}</div>
          ${isFirst ? '' : `<p class="ob-note">🔒 ${T('onb.s2Local')}</p>`}
          <div class="btn-row">
            ${isFirst ? '' : `<button class="btn ghost" id="obBack">${T('onb.back')}</button>`}
            <button class="btn primary" id="obNext" style="flex:1">${T('onb.next')}</button>
          </div>
        </div>`, (el) => {
        el.querySelector('#obSkip').addEventListener('click', skip);
        const back = el.querySelector('#obBack');
        if (back) back.addEventListener('click', () => { step -= 1; draw(); });
        el.querySelector('#obNext').addEventListener('click', () => { step += 1; draw(); });
      });
      return;
    }

    openSheet(`
      <div class="onboard">
        ${top(2)}
        <div class="ob-art" aria-hidden="true">${arts[2]}</div>
        <h2>${T('onb.s3Title')}</h2>
        <div class="sub">${T('onb.s3Body')}</div>
        <div class="pet-choice" id="pc">
          <button data-t="cat" class="${type === 'cat' ? 'on' : ''}"><span class="em">🐱</span><span class="nm">${T('pet.catName')}</span><div class="ds">${T('pet.catDesc')}</div></button>
          <button data-t="dog" class="${type === 'dog' ? 'on' : ''}"><span class="em">🐶</span><span class="nm">${T('pet.dogName')}</span><div class="ds">${T('pet.dogDesc')}</div></button>
        </div>
        <div class="field"><label for="obName">${T('sheet.onboardName')}</label><input id="obName" value="${esc(name)}" maxlength="10" placeholder="${T('pet.defaultCat')}"></div>
        <div class="btn-row">
          <button class="btn ghost" id="obBack">${T('onb.back')}</button>
          <button class="btn primary" id="obDone" style="flex:1">${T('sheet.onboardStart')}</button>
        </div>
      </div>`, (el) => {
      el.querySelector('#obSkip').addEventListener('click', skip);
      el.querySelector('#obBack').addEventListener('click', () => { step -= 1; draw(); });
      el.querySelectorAll('#pc button').forEach(b => b.addEventListener('click', () => {
        type = b.dataset.t;
        el.querySelectorAll('#pc button').forEach(x => x.classList.toggle('on', x === b));
        el.querySelector('#obName').value = type === 'dog' ? T('pet.defaultDog') : T('pet.defaultCat');
      }));
      el.querySelector('#obDone').addEventListener('click', () => {
        const first = S.pets[0] || petNow();
        first.type = type;
        first.name = el.querySelector('#obName').value.trim() || (type === 'dog' ? T('pet.defaultDog') : T('pet.defaultCat'));
        done(true);
      });
    });
  }

  draw();
}

/* 调试接口：供桌面浏览器 / 自动化冒烟测试调用，不参与玩法逻辑 */
try {
  window.__fp = {
    get S() { return S; },
    addTask: addTask, startTimer: startTimer, pauseTimer: pauseTimer, resetTimer: resetTimer,
    skipSession: skipSession, tickTimer: tickTimer, completeSession: completeSession,
    buyItem: buyItem, useFood: useFood, useToy: useToy, petAction: petAction,
    signIn: signIn, levelInfo: levelInfo, exportData: exportData,
    HUT_ITEMS: HUT_ITEMS, HUT_TOTAL: HUT_TOTAL, matGain: matGain, addMaterials: addMaterials,
    hutNextItem: hutNextItem, buildHutItem: buildHutItem, hutTap: hutTap, hutZonesOf: hutZonesOf,
    hutPerks: hutPerks, hutPerkSummary: hutPerkSummary, isNight: isNight, livePetOn: livePetOn,
    renderHut: renderHut, normalizeHut: normalizeHut, HutScene: HutScene,
    applyPetScene: applyPetScene, scrollHutTo: scrollHutTo,
    SEASONS: SEASONS, WEATHERS: WEATHERS, seasonNow: seasonNow, seasonOf: seasonOf,
    weatherNow: weatherNow, weatherName: weatherName, setWeather: setWeather, dayHash: dayHash,
    DECO: DECO, DECO_KINDS: DECO_KINDS, decoById: decoById, decoOwned: decoOwned,
    normalizeDeco: normalizeDeco, defaultDeco: defaultDeco, decoKey: decoKey,
    buyDeco: buyDeco, setDeco: setDeco, openDecoSheet: openDecoSheet, renderDecoCard: renderDecoCard,
    PET_MAX: PET_MAX, petNow: petNow, matePet: matePet, normalizePet: normalizePet,
    normalizePets: normalizePets, wirePetRef: wirePetRef, normActivePet: normActivePet,
    switchPet: switchPet, adoptPet: adoptPet, openAdoptSheet: openAdoptSheet,
    petInteract: petInteract, renderPetPick: renderPetPick, petMoodFace: petMoodFace,
    importText: importText, openImportSheet: openImportSheet,
    validateBackup: validateBackup, applyImported: applyImported,
    /* 节奏：预约 / 建议 / 温和提醒（测试直接打这些入口） */
    STATE_VERSION: STATE_VERSION,
    setSchedule: setSchedule, clearSchedule: clearSchedule, syncSchedule: syncSchedule,
    startScheduledFocus: startScheduledFocus, openScheduleSheet: openScheduleSheet,
    renderScheduleRow: renderScheduleRow, scheduleText: () => (S.schedule ? schedWhen(S.schedule.at) : T('sch.none')),
    normalizeSchedule: normalizeSchedule, normalizeNudge: normalizeNudge,
    rhythmAdvice: rhythmAdvice, renderRhythmCard: renderRhythmCard, RHYTHM_DAYS: RHYTHM_DAYS,
    nudgeIdle: nudgeIdle, nudgeDue: nudgeDue, nudgePending: nudgePending,
    maybeNudge: maybeNudge, renderNudgeCard: renderNudgeCard, NUDGE_HOUR: NUDGE_HOUR,
    readSnapshots: readSnapshots, maybeSnapshot: maybeSnapshot, openSnapshotSheet: openSnapshotSheet,
    flushSave: flushSave, clearSnapshots: clearSnapshots,
    Daily: Daily, Stats: Stats,
    Achievements: Achievements, Yearbook: Yearbook,
    normalizeAch: normalizeAch, normalizeBook: normalizeBook,
    checkAch: checkAch, achPop: achPop, renderAch: renderAch,
    openAchSheet: openAchSheet, openBookSheet: openBookSheet,
    get bookKey() { return bookKey; },
    decayPet: decayPet, closeSheet: closeSheet, switchView: switchView, save: save,
    SHOP: SHOP, DUR: DUR,
    PRIOS: PRIOS, MAX_STEPS: MAX_STEPS,
    normalizeTask: normalizeTask, normalizeTasks: normalizeTasks, normalizeDue: normalizeDue,
    normalizeSteps: normalizeSteps, sortTasks: sortTasks, dueInfo: dueInfo,
    archiveSweep: archiveSweep, archiveTask: archiveTask, restoreTask: restoreTask,
    setTaskCompleted: setTaskCompleted, toggleTask: toggleTask, focusOnTask: focusOnTask,
    openTaskDetail: openTaskDetail, renderTasks: renderTasks,
    get taskFilter() { return taskFilter; },
    get taskSort() { return taskSort; },
    set taskFilter(v) { taskFilter = v; },
    set taskSort(v) { taskSort = v; },
    resyncTimer: resyncTimer, maybeGuideExactAlarm: maybeGuideExactAlarm, Native: Native,
    DUR_RULES: DUR_RULES, durRule: durRule, normDur: normDur, sessTotal: sessTotal,
    applyDur: applyDur, stepDur: stepDur, normalizeSettings: normalizeSettings,
    normalizeTimer: normalizeTimer, upcomingMode: upcomingMode,
    setImmersive: setImmersive, immersiveOn: immersiveOn, renderImmersive: renderImmersive,
    syncFromNative: syncFromNative, showReward: showReward,
    renderDur: renderDur, renderFocusMeta: renderFocusMeta,
    renderTimer: renderTimer, renderPick: renderPick, renderRound: renderRound,
    paintTimer: paintTimer, setMode: setMode,
    /* 语言 / 字号 / 轮次规则：测试直接读同一份实现 */
    T: T, TA: TA, I18N: I18N, I18N_MISSING: I18N_MISSING,
    applyI18n: applyI18n, setLang: setLang, setFontTier: setFontTier,
    langNow: langNow, langPrefNow: langPrefNow, fontTierNow: fontTierNow, langName: langName,
    openDisplaySheet: openDisplaySheet, openDurationSheet: openDurationSheet,
    renderAll: renderAll, openFeedSheet: openFeedSheet, openGoalSheet: openGoalSheet,
    openTaskPicker: openTaskPicker, openPetSheet: openPetSheet, openOnboarding: openOnboarding,
    fmtMin: fmtMin, fmtDateMid: fmtDateMid, fmtDateTime: fmtDateTime, fmtStamp: fmtStamp,
    fmtMonthLabel: fmtMonthLabel, fmtWeekday: fmtWeekday, trapTab: trapTab,
    isCycleEndRound: isCycleEndRound, cycleEvery: cycleEvery, renderMe: renderMe,
    achName: achName, achDesc: achDesc, shopName: (id) => cName('shop', id),
    hutName: hutName, decoName: decoName, seasonName: seasonName, weatherShort: weatherShort
  };
} catch (e) { /* ignore */ }

document.addEventListener('DOMContentLoaded', boot);
