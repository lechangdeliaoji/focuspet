/* ============================================================
 * stats.js — 按天聚合 + 7/30 天统计 + 成就 / 年鉴  番茄宠物 FocusPet
 *   Daily：按天保存 番茄数 / 专注分钟 / 完成任务数 / 积分收支
 *   Stats：我的页统计区块（纯 CSS 柱状图，不联网、不引第三方库）
 *   Achievements / Yearbook：里程碑与月度回忆（能从 daily / logs / ledger 推的一律推导）
 * 引入顺序：pet.js → stats.js → app.js
 * ============================================================ */
'use strict';

/* 日聚合最多保留多少天（超出丢最老的，避免无限膨胀） */
const DAILY_KEEP = 400;

const _p2 = (n) => String(n).padStart(2, '0');
const sKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${_p2(d.getMonth() + 1)}-${_p2(d.getDate())}`;
};
const sInt = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
};
/** 一天的空聚合：p=番茄数 m=专注分钟 t=完成任务 pi=积分收入 po=积分支出 */
const emptyDay = () => ({ p: 0, m: 0, t: 0, pi: 0, po: 0 });

/** 取（缺则建）某天在 S.daily 里的桶 */
function bucket(S, ts) {
  if (!S.daily || typeof S.daily !== 'object' || Array.isArray(S.daily)) S.daily = {};
  const k = sKey(Number.isFinite(Number(ts)) ? Number(ts) : Date.now());
  let d = S.daily[k];
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    d = emptyDay();
    S.daily[k] = d;
  }
  return d;
}

/** 只保留最近 DAILY_KEEP 天（键是 YYYY-MM-DD，字典序即时间序） */
function pruneDaily(obj) {
  const keys = Object.keys(obj).sort();
  if (keys.length > DAILY_KEEP) keys.slice(0, keys.length - DAILY_KEEP).forEach(k => delete obj[k]);
  return obj;
}

/* ---------- 按天聚合数据层 ---------- */
const Daily = {
  /** 保证 state.daily 可用；缺失/损坏时用历史记录重建一次（幂等） */
  ensure(S) {
    if (!S || typeof S !== 'object') return {};
    const d = S.daily;
    const bad = !d || typeof d !== 'object' || Array.isArray(d);
    const hasHistory = (Array.isArray(S.logs) && S.logs.length > 0)
      || (Array.isArray(S.ledger) && S.ledger.length > 0)
      || (Array.isArray(S.tasks) && S.tasks.some(t => t && t.completed));
    if (bad) return S.daily = pruneDaily({});
    if (!Object.keys(d).length && hasHistory) return this.rebuild(S);
    return d;
  },

  /** 用现有 logs / tasks / ledger 一次性汇总历史（首次加载迁移时调用） */
  rebuild(S) {
    const daily = {};
    const bump = (ts, fn) => {
      const t = Number(ts);
      if (!Number.isFinite(t)) return;
      const k = sKey(t);
      const d = daily[k] || (daily[k] = emptyDay());
      fn(d);
    };
    (Array.isArray(S.logs) ? S.logs : []).forEach(l => {
      if (!l || typeof l !== 'object' || l.type !== 'focus') return;
      const m = Math.max(0, Math.min(600, sInt(l.minutes)));
      bump(l.ts, d => { d.p += 1; d.m += m; });
    });
    (Array.isArray(S.tasks) ? S.tasks : []).forEach(t => {
      if (t && t.completed) bump(t.completedAt, d => { d.t += 1; });
    });
    (Array.isArray(S.ledger) ? S.ledger : []).forEach(l => {
      if (!l || typeof l !== 'object') return;
      const delta = sInt(l.delta);
      if (!delta) return;
      bump(l.ts, d => { if (delta > 0) d.pi += delta; else d.po += -delta; });
    });
    S.daily = pruneDaily(daily);
    return S.daily;
  },

  /** 记一个完成的番茄 */
  addFocus(S, ts, minutes) {
    const d = bucket(S, ts);
    d.p += 1;
    d.m += Math.max(0, sInt(minutes));
    return d;
  },

  /** 记一次任务完成 / 撤销（delta = +1 / -1） */
  addTask(S, ts, delta) {
    const d = bucket(S, ts);
    d.t = Math.max(0, d.t + sInt(delta));
    return d;
  },

  /** 记一笔积分收支 */
  addPoints(S, ts, delta) {
    const d = bucket(S, ts);
    const v = sInt(delta);
    if (v > 0) d.pi += v;
    else if (v < 0) d.po += -v;
    return d;
  },

  /** 某一天的聚合（默认今天，返回副本） */
  day(S, ts) {
    const k = sKey(Number.isFinite(Number(ts)) ? Number(ts) : Date.now());
    const d = S.daily && S.daily[k];
    return d ? Object.assign(emptyDay(), d) : emptyDay();
  },

  /** 最近 n 天（含今天），从旧到新；nowTs 可注入「今天是哪天」，便于测试与补算 */
  series(S, n, nowTs) {
    n = Math.max(1, n || 7);
    const out = [];
    const base = new Date(Number.isFinite(Number(nowTs)) ? Number(nowTs) : Date.now());
    base.setHours(0, 0, 0, 0);
    for (let i = n - 1; i >= 0; i--) {
      const date = new Date(base.getTime() - i * 86400000);
      const k = sKey(date.getTime());
      const d = (S.daily && S.daily[k]) || null;
      out.push({
        key: k, date,
        p: d ? sInt(d.p) : 0, m: d ? sInt(d.m) : 0,
        t: d ? sInt(d.t) : 0, pi: d ? sInt(d.pi) : 0, po: d ? sInt(d.po) : 0
      });
    }
    return out;
  },

  /** 最近 n 天（offset=0）或再往前 offset 天那一段的合计 */
  total(S, n, offset) {
    n = Math.max(1, n || 7);
    offset = Math.max(0, offset || 0);
    const rows = this.series(S, n + offset);
    const part = offset > 0 ? rows.slice(0, n) : rows;
    const t = emptyDay();
    part.forEach(d => { t.p += d.p; t.m += d.m; t.t += d.t; t.pi += d.pi; t.po += d.po; });
    return t;
  }
};

/* ---------- 我的页：7 天 / 30 天统计 ---------- */
const Stats = (() => {
  let range = 7;   // 当前视图：7 或 30

  /* 时长文案统一走 i18n（fmtMin），随语言切换 */
  const fmtDur = (m) => fmtMin(m);

  function html(S) {
    const series = Daily.series(S, range);
    const max = Math.max(1, ...series.map(d => d.p));
    const sumP = series.reduce((a, d) => a + d.p, 0);
    const sumM = series.reduce((a, d) => a + d.m, 0);
    const sumT = series.reduce((a, d) => a + d.t, 0);
    const sumIn = series.reduce((a, d) => a + d.pi, 0);
    const sumOut = series.reduce((a, d) => a + d.po, 0);
    const today = series[series.length - 1];
    let best = series[0];
    series.forEach(d => { if (d.p > best.p) best = d; });

    /* 本周（近 7 天）对比上周（再往前 7 天） */
    const cur7 = Daily.total(S, 7, 0);
    const prev7 = Daily.total(S, 7, 7);
    const diff = cur7.p - prev7.p;
    const pct = prev7.p ? Math.round(diff / prev7.p * 100) : (cur7.p ? 100 : 0);
    const noData = !prev7.p && !cur7.p;
    const diffColor = diff > 0 ? 'var(--md-secondary)' : diff < 0 ? 'var(--md-error)' : 'var(--md-on-surface-variant)';

    const cols = series.map((d, i) => {
      const last = i === series.length - 1;
      const h = d.p ? Math.max(8, Math.round(d.p / max * 100)) : 3;
      const showV = range === 7 || d.p > 0;
      const label = range === 7
        ? (last ? T('stats.today') : fmtWeekday((d.date.getDay() + 6) % 7))
        : ((i % 5 === 0 || last) ? `${d.date.getMonth() + 1}/${d.date.getDate()}` : '');
      const tip = T('stats.tip', {
        key: d.key, p: d.p, m: d.m, t: d.t, pi: d.pi, po: d.po
      });
      return `<div class="col${last ? ' now' : ''}" title="${esc(tip)}">`
        + `<div class="cv">${showV && d.p ? d.p : ''}</div>`
        + `<div class="cb"><i class="${d.p ? '' : 'zero'}" style="height:${h}%"></i></div>`
        + `<div class="cl">${label}</div></div>`;
    }).join('');

    return `
      <div class="between" style="margin-bottom:14px">
        <div class="seg small" id="statsSeg" role="group" aria-label="${T('me.statsTitle')}">
          <button data-d="7" class="${range === 7 ? 'on' : ''}" aria-pressed="${range === 7 ? 'true' : 'false'}">${T('stats.d7')}</button>
          <button data-d="30" class="${range === 30 ? 'on' : ''}" aria-pressed="${range === 30 ? 'true' : 'false'}">${T('stats.d30')}</button>
        </div>
        <div class="tiny muted">${T('stats.rangePomo', { n: range, p: sumP })}</div>
      </div>
      <div class="chart${range === 30 ? ' d30' : ''}">${cols}</div>
      <div class="tiny muted" style="margin-top:8px;text-align:center;line-height:1.7">
        ${T('stats.sumLine', { n: range, dur: fmtDur(sumM), t: sumT, pi: sumIn, po: sumOut })}
      </div>
      <div class="stat-grid" style="margin-top:14px">
        <div class="stat-card acc">
          <div class="n">${today.p}<small>${T('stats.unitPomo')}</small></div>
          <div class="l">${T('stats.todayPomo')}${sumP ? T('stats.avg', { v: (sumP / range).toFixed(1) }) : ''}</div>
        </div>
        <div class="stat-card">
          <div class="n">${best.p}<small>${T('stats.unitPomo')}</small></div>
          <div class="l">${T('stats.bestDay')}${best.p ? T('stats.bestAt', { m: best.date.getMonth() + 1, d: best.date.getDate() }) : ''}</div>
        </div>
        <div class="stat-card">
          <div class="n" style="font-size:calc(17px * var(--fp-fs))">${fmtDur(cur7.m)}</div>
          <div class="l">${T('stats.weekTotal')}</div>
        </div>
        <div class="stat-card">
          <div class="n" style="font-size:calc(17px * var(--fp-fs));color:${diffColor}">${noData ? '—' : (diff > 0 ? '+' : '') + diff}<small>${noData ? '' : T('stats.unitPomo')}</small></div>
          <div class="l">${T('stats.compare')}${noData ? T('stats.noData') : (prev7.p ? ` · ${pct > 0 ? '+' : ''}${pct}%` : T('stats.prevNone'))}</div>
        </div>
      </div>`;
  }

  function render(el, S) {
    if (!el || !S) return;
    Daily.ensure(S);
    el.innerHTML = html(S);
    const seg = el.querySelector('#statsSeg');
    if (seg) {
      seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        const n = Number(b.dataset.d) === 30 ? 30 : 7;
        if (n === range) return;
        range = n;
        render(el, S);
      }));
    }
  }

  return {
    render,
    get range() { return range; },
    set range(v) { range = Number(v) === 30 ? 30 : 7; }
  };
})();

/* ============================================================
 * 14 成就与年鉴
 *
 * 设计原则：
 *   · 成就只存「达成时间」这一份数据（S.ach.unlocked），进度一律现算；
 *   · 旧存档补记时能推出时间的就推（按天聚合 / 日志 / 账本 / 建造时间），
 *     推不出来的存 null，界面标「补记」而不是编一个日期；
 *   · 年鉴全部由 daily / hut.builtAt / 成就时间推导，只有「月末宠物状态」
 *     无法反推，才按月留一条极小的快照（S.book.months）。
 * ============================================================ */

const _m2 = (n) => String(n).padStart(2, '0');
/** 时间戳 → 'YYYY-MM' */
const monthOf = (ts) => {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}-${_m2(d.getMonth() + 1)}`;
};
/** 'YYYY-MM' 前后平移 delta 个月 */
const monthShift = (key, delta) => {
  const y = Number(String(key).slice(0, 4)) || 1970;
  const m = Number(String(key).slice(5, 7)) || 1;
  const d = new Date(y, m - 1 + sInt(delta), 1);
  return `${d.getFullYear()}-${_m2(d.getMonth() + 1)}`;
};
/** 'YYYY-MM-DD' → 当天本地中午的时间戳（补记时用的近似时刻） */
const dayNoon = (k) => {
  const y = Number(String(k).slice(0, 4)), m = Number(String(k).slice(5, 7)), d = Number(String(k).slice(8, 10));
  return new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
};
const dayPlus = (k) => {
  const t = dayNoon(k);
  return Number.isFinite(t) ? sKey(t + 86400000) : '';
};

/** 按天聚合的有效条目，从旧到新（只读，不建桶） */
function dailyRows(S) {
  const d = S && S.daily;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return [];
  return Object.keys(d)
    .filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()
    .map(k => {
      const it = d[k] || {};
      return { k, p: sInt(it.p), m: sInt(it.m), t: sInt(it.t) };
    });
}

/** 有专注记录的最长连续天数（连续天数成就的判定依据） */
function maxRun(S) {
  let best = 0, run = 0, prev = '';
  dailyRows(S).forEach(r => {
    if (!r.p) { run = 0; prev = ''; return; }
    run = (prev && dayPlus(prev) === r.k) ? run + 1 : 1;
    prev = r.k;
    if (run > best) best = run;
  });
  return best;
}

/** 单日某项聚合的最大值（单日时长 / 单日番茄成就） */
function maxDaily(S, field) {
  let best = 0;
  dailyRows(S).forEach(r => { if (r[field] > best) best = r[field]; });
  return best;
}

/** 累计番茄首次达到 need 的那一天 */
function tsCumPomo(S, need) {
  let acc = 0;
  const rows = dailyRows(S);
  for (let i = 0; i < rows.length; i++) {
    acc += rows[i].p;
    if (acc >= need) return dayNoon(rows[i].k);
  }
  return null;
}

/** 单日某个字段首次达到 need 的那一天 */
function tsDayAt(S, field, need) {
  const rows = dailyRows(S);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][field] >= need) return dayNoon(rows[i].k);
  }
  return null;
}

/** 连续天数首次达到 need 的那一天 */
function tsRun(S, need) {
  let run = 0, prev = '';
  const rows = dailyRows(S);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r.p) { run = 0; prev = ''; continue; }
    run = (prev && dayPlus(prev) === r.k) ? run + 1 : 1;
    prev = r.k;
    if (run >= need) return dayNoon(r.k);
  }
  return null;
}

/** 第一条「专注」记录的原始时间（没有日志就用最早有番茄的那天中午） */
function firstFocusTs(S) {
  let best = null;
  (Array.isArray(S.logs) ? S.logs : []).forEach(l => {
    if (!l || l.type !== 'focus') return;
    const t = Number(l.ts);
    if (Number.isFinite(t) && t > 0 && (best === null || t < best)) best = t;
  });
  if (best !== null) return best;
  const rows = dailyRows(S).filter(r => r.p > 0);
  return rows.length ? dayNoon(rows[0].k) : null;
}

/** 账本里第一条匹配理由的时间（购买 / 签到这类「首次使用」可推导） */
function firstLedgerTs(S, re) {
  let best = null;
  (Array.isArray(S.ledger) ? S.ledger : []).forEach(l => {
    if (!l || typeof l.reason !== 'string' || !re.test(l.reason)) return;
    const t = Number(l.ts);
    if (Number.isFinite(t) && t > 0 && (best === null || t < best)) best = t;
  });
  return best;
}

function hutBuilt(S) {
  const b = S && S.hut && S.hut.built;
  return Array.isArray(b) ? b.filter(x => typeof x === 'string') : [];
}

/** 某件小屋物件的建造时间（旧存档没有记录 → null） */
function builtTs(S, id) {
  const at = S && S.hut && S.hut.builtAt;
  if (!at || typeof at !== 'object' || !id) return null;
  const t = Number(at[id]);
  return Number.isFinite(t) && t > 0 ? t : null;
}

const hasSigned = (S) => !!(S && S.streak && (S.streak.lastCheck || sInt(S.streak.best) > 0));

/* ---------------- 成就目录（16 个，六类） ---------------- */

const ACH_CATS = [
  { id: 'first' },
  { id: 'pomo' },
  { id: 'streak' },
  { id: 'day' },
  { id: 'hut' },
  { id: 'pet' }
];

/* 名字与说明在语言表 ach.n.<id> / ach.d.<id>（id 里的下划线去掉后驼峰化，见 app.js 的 achKey）
   cur  = 当前进度（现算，不入档）
   when = 旧存档补记时能推导出的达成时间（推不出返回 null）
   need = 门槛，cur >= need 即达成 */
const ACHIEVEMENTS = [
  { id: 'first_focus', cat: 'first', emoji: '🍅', need: 1,
    cur: (S) => sInt(S.totalPomodoros), when: (S) => firstFocusTs(S) },

  { id: 'first_build', cat: 'first', emoji: '🔨', need: 1,
    cur: (S) => hutBuilt(S).length, when: (S) => builtTs(S, hutBuilt(S)[0]) },

  { id: 'first_shop', cat: 'first', emoji: '🛍️', need: 1,
    cur: (S) => (firstLedgerTs(S, /^购买/) === null ? 0 : 1),
    when: (S) => firstLedgerTs(S, /^购买/) },

  { id: 'first_sign', cat: 'first', emoji: '📅', need: 1,
    cur: (S) => (hasSigned(S) ? 1 : 0), when: (S) => firstLedgerTs(S, /^签到/) },

  { id: 'pomo_10', cat: 'pomo', emoji: '🍅', need: 10,
    cur: (S) => sInt(S.totalPomodoros), when: (S) => tsCumPomo(S, 10) },

  { id: 'pomo_50', cat: 'pomo', emoji: '🌶️', need: 50,
    cur: (S) => sInt(S.totalPomodoros), when: (S) => tsCumPomo(S, 50) },

  { id: 'pomo_200', cat: 'pomo', emoji: '🏆', need: 200,
    cur: (S) => sInt(S.totalPomodoros), when: (S) => tsCumPomo(S, 200) },

  { id: 'streak_3', cat: 'streak', emoji: '🔥', need: 3,
    cur: (S) => maxRun(S), when: (S) => tsRun(S, 3) },

  { id: 'streak_7', cat: 'streak', emoji: '🔥', need: 7,
    cur: (S) => maxRun(S), when: (S) => tsRun(S, 7) },

  { id: 'streak_30', cat: 'streak', emoji: '🌅', need: 30,
    cur: (S) => maxRun(S), when: (S) => tsRun(S, 30) },

  { id: 'day_120', cat: 'day', emoji: '⏳', need: 120,
    cur: (S) => maxDaily(S, 'm'), when: (S) => tsDayAt(S, 'm', 120) },

  { id: 'day_8', cat: 'day', emoji: '📚', need: 8,
    cur: (S) => maxDaily(S, 'p'), when: (S) => tsDayAt(S, 'p', 8) },

  { id: 'hut_5', cat: 'hut', emoji: '🏠', need: 5,
    cur: (S) => hutBuilt(S).length, when: (S) => builtTs(S, hutBuilt(S)[4]) },

  { id: 'hut_12', cat: 'hut', emoji: '🏡', need: 12,
    cur: (S) => hutBuilt(S).length, when: (S) => builtTs(S, hutBuilt(S)[11]) },

  { id: 'pet_grown', cat: 'pet', emoji: '🐾', need: 260,
    cur: (S) => sInt(S.pet && S.pet.bondTotal), when: () => null },

  { id: 'pet_bond', cat: 'pet', emoji: '💞', need: 500,
    cur: (S) => sInt(S.pet && S.pet.bondTotal), when: () => null }
];

/* 成就文案：id → 语言表里的键（first_focus → firstFocus） */
const achKeyOf = (id) => String(id).replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());
const achNameOf = (id) => T('ach.n.' + achKeyOf(id));
const achDescOf = (id) => T('ach.d.' + achKeyOf(id));
const achCatNameOf = (id) => T('ach.cat.' + id);

/** 成就存档归一化：只认目录里的 id；时间戳非法/缺失记为 null（补记 · 时间不详） */
function normalizeAch(raw) {
  const out = { unlocked: {} };
  const box = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw.unlocked : null;
  if (!box || typeof box !== 'object' || Array.isArray(box)) return out;
  ACHIEVEMENTS.forEach(a => {
    if (!(a.id in box)) return;
    const v = box[a.id];
    const n = (v === null || v === undefined) ? NaN : Number(v);
    // 只接受像样的毫秒时间戳（1973 年以后），手改出来的 0/1/true 一律按「时间不详」
    out.unlocked[a.id] = (Number.isFinite(n) && n > 1e11) ? Math.round(n) : null;
  });
  return out;
}

/** 月度宠物快照最多留多少份（一份一个月，很小，但不能无限长） */
const BOOK_KEEP = 36;

/** 年鉴快照归一化：键必须是 YYYY-MM，字段全部夹到合理范围 */
function normalizeBook(raw) {
  const out = { months: {} };
  const box = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw.months : null;
  if (!box || typeof box !== 'object' || Array.isArray(box)) return out;
  Object.keys(box).sort().slice(-BOOK_KEEP).forEach(k => {
    if (!/^\d{4}-\d{2}$/.test(k)) return;
    const it = box[k];
    if (!it || typeof it !== 'object' || Array.isArray(it)) return;
    out.months[k] = {
      s: Math.max(0, Math.min(3, sInt(it.s))),
      lv: Math.max(1, Math.min(999, sInt(it.lv) || 1)),
      bond: Math.max(0, Math.min(1e6, sInt(it.bond))),
      name: typeof it.name === 'string' ? it.name.slice(0, 10) : ''
    };
  });
  return out;
}

const Achievements = {
  ALL: ACHIEVEMENTS,
  CATS: ACH_CATS,

  get(id) { return ACHIEVEMENTS.find(a => a.id === id) || null; },

  /** 已达成时间：undefined = 未达成；null = 补记但时间不详 */
  unlockedAt(S, id) {
    const box = S && S.ach && S.ach.unlocked;
    if (!box || typeof box !== 'object') return undefined;
    return Object.prototype.hasOwnProperty.call(box, id) ? box[id] : undefined;
  },

  isOn(S, id) { return this.unlockedAt(S, id) !== undefined; },

  /** 当前进度（现算，不入档） */
  cur(S, a) {
    try {
      const n = sInt(a.cur(S));
      return n < 0 ? 0 : n;
    } catch (e) { return 0; }
  },

  summary(S) {
    let got = 0;
    ACHIEVEMENTS.forEach(a => { if (this.isOn(S, a.id)) got += 1; });
    return { got, total: ACHIEVEMENTS.length };
  },

  /** 实时检查：新达成的写入当前时间，返回新达成的成就（用于轻量反馈） */
  check(S) {
    if (!S || typeof S !== 'object') return [];
    S.ach = normalizeAch(S.ach);
    const fresh = [];
    ACHIEVEMENTS.forEach(a => {
      if (this.isOn(S, a.id)) return;
      if (this.cur(S, a) < a.need) return;
      S.ach.unlocked[a.id] = Date.now();
      fresh.push(a);
    });
    return fresh;
  },

  /** 旧存档补记：能推出时间的用推导值，推不出来留 null，返回补记条数 */
  backfill(S) {
    if (!S || typeof S !== 'object') return 0;
    S.ach = normalizeAch(S.ach);
    let n = 0;
    ACHIEVEMENTS.forEach(a => {
      if (this.isOn(S, a.id)) return;
      if (this.cur(S, a) < a.need) return;
      let ts = null;
      try { ts = a.when ? a.when(S) : null; } catch (e) { ts = null; }
      const t = Number(ts);
      S.ach.unlocked[a.id] = (Number.isFinite(t) && t > 0) ? Math.round(t) : null;
      n += 1;
    });
    return n;
  }
};

/* ---------------- 年鉴：每个月一页 ---------------- */

/** 宠物阶段名（阶段名在语言表 content.stage.<i>） */
function stageNameOf(i) {
  const n = Math.max(0, Math.min(3, sInt(i)));
  return T('content.stage.' + n);
}

function curStageIndex(S) {
  const b = sInt(S && S.pet && S.pet.bondTotal);
  let idx = 0;
  try {
    if (typeof STAGES !== 'undefined' && Array.isArray(STAGES)) {
      STAGES.forEach((s, i) => { if (b >= s.need) idx = i; });
    }
  } catch (e) { /* 尚未加载 */ }
  return idx;
}

function lvOfMinutes(min) { return Math.floor(Math.max(0, sInt(min)) / 60) + 1; }

const Yearbook = {
  key: monthOf,
  current() { return monthOf(Date.now()); },
  shift: monthShift,

  /** 这个存档里出现过的月份（含本月），从旧到新 */
  months(S) {
    const set = {};
    const put = (k) => { if (/^\d{4}-\d{2}$/.test(k)) set[k] = 1; };
    dailyRows(S).forEach(r => { if (r.p || r.m) put(r.k.slice(0, 7)); });
    hutBuilt(S).forEach(id => { const t = builtTs(S, id); if (t) put(monthOf(t)); });
    const un = (S && S.ach && S.ach.unlocked) || {};
    Object.keys(un).forEach(id => { if (un[id]) put(monthOf(un[id])); });
    const bm = (S && S.book && S.book.months) || {};
    Object.keys(bm).forEach(put);
    put(this.current());
    return Object.keys(set).sort();
  },

  /** 最早可翻的月份（存档创建月，或更早的记录月） */
  first(S) {
    const all = this.months(S);
    const created = monthOf(Number(S && S.createdAt) || Date.now());
    return all.length ? (all[0] < created ? all[0] : created) : created;
  },

  /** 末页永远是本月；跨月翻页时夹在 [first, 本月] 之间 */
  clamp(S, key) {
    const cur = this.current();
    let k = /^\d{4}-\d{2}$/.test(String(key)) ? String(key) : cur;
    if (k > cur) k = cur;
    const lo = this.first(S);
    if (k < lo) k = lo;
    return k;
  },

  /** 某个月的回忆页数据（全部推导，不读额外存储） */
  month(S, key) {
    const k = this.clamp(S, key);
    const y = Number(k.slice(0, 4)), mo = Number(k.slice(5, 7));
    const dim = new Date(y, mo, 0).getDate();
    const todayK = sKey(Date.now());

    let p = 0, m = 0, t = 0, active = 0, best = null;
    const byDay = {};
    dailyRows(S).forEach(r => {
      if (r.k.slice(0, 7) !== k) return;
      byDay[Number(r.k.slice(8, 10))] = r;
      p += r.p; m += r.m; t += r.t;
      if (r.p > 0) {
        active += 1;
        if (!best || r.p > best.p || (r.p === best.p && r.m > best.m)) best = { k: r.k, p: r.p, m: r.m };
      }
    });

    const heat = [];
    for (let d = 1; d <= dim; d++) {
      const dayK = `${k}-${_m2(d)}`;
      const row = byDay[d];
      const v = row ? row.p : 0;
      heat.push({
        d, key: dayK, p: v, m: row ? row.m : 0,
        level: v >= 6 ? 3 : v >= 3 ? 2 : v >= 1 ? 1 : 0,
        future: dayK > todayK
      });
    }
    const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;   // 周一开头

    const built = [];
    hutBuilt(S).forEach(id => {
      const ts = builtTs(S, id);
      if (!ts || monthOf(ts) !== k) return;
      let it = null;
      try { it = typeof HUT_ITEMS !== 'undefined' ? HUT_ITEMS.find(x => x.id === id) : null; } catch (e) { it = null; }
      built.push({ id, ts, name: it ? hutName(id) : id, emoji: it ? it.emoji : '🏠' });
    });
    built.sort((a, b) => a.ts - b.ts);

    const unlocked = [];
    const un = (S && S.ach && S.ach.unlocked) || {};
    Object.keys(un).forEach(id => {
      const ts = Number(un[id]);
      if (!ts || monthOf(ts) !== k) return;
      const a = Achievements.get(id);
      if (a) unlocked.push({ id, ts, name: achNameOf(id), emoji: a.emoji });
    });
    unlocked.sort((a, b) => a.ts - b.ts);

    const snap = (S && S.book && S.book.months && S.book.months[k]) || null;
    let pet;
    if (snap) {
      pet = { known: true, name: snap.name || '', stage: stageNameOf(snap.s), lv: snap.lv, bond: snap.bond };
    } else if (k === this.current()) {
      pet = {
        known: true, derived: true, name: (S && S.pet && S.pet.name) || '',
        stage: stageNameOf(curStageIndex(S)), lv: lvOfMinutes(S && S.totalFocusMin),
        bond: sInt(S && S.pet && S.pet.bondTotal)
      };
    } else {
      let cum = 0;
      dailyRows(S).forEach(r => { if (r.k.slice(0, 7) <= k) cum += r.m; });
      pet = { known: false, derived: true, name: '', stage: '', lv: lvOfMinutes(cum), bond: null };
    }

    return {
      key: k, year: y, month: mo,
      label: fmtMonthLabel(y, mo), short: fmtMonthShort(mo),
      p, m, t, active, best, heat, lead,
      built, unlocked, pet,
      hasData: p > 0 || built.length > 0 || unlocked.length > 0
    };
  },

  /** 跨月时给上个月留一份「月末的它」（唯一反推不出来的数据） */
  touchMonths(S) {
    if (!S || typeof S !== 'object') return false;
    S.book = normalizeBook(S.book);
    const now = new Date();
    const prev = monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime());
    if (prev >= this.current()) return false;
    if (S.book.months[prev]) return false;
    if (prev < monthOf(Number(S.createdAt) || Date.now())) return false;
    const pet = S.pet || {};
    S.book.months[prev] = {
      s: curStageIndex(S),
      lv: lvOfMinutes(S.totalFocusMin),
      bond: sInt(pet.bondTotal),
      name: String(pet.name || '').slice(0, 10)
    };
    S.book = normalizeBook(S.book);
    return true;
  }
};
