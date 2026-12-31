/* ============================================================
 * pet.js — 宠物 SVG 精灵（猫 / 狗）+ 配饰 + 动画
 *          + HutScene 小屋场景（墙 / 地面 / 窗 / 光源 / 可建造物件）
 * 纯手绘 SVG，无外部资源，可离线运行
 * ============================================================ */
const PetSprite = (function () {
  /* 选择器统一走 .pet-svg 而不是 #petSvg：屋里可以同时有两只宠物，
     id 只能有一个，class 才能让两套精灵都吃到同一份表情/呼吸规则 */
  const CSS = `
.pet-svg{overflow:visible;display:block;margin:0 auto}
.pet-svg .breath{animation:petBreath 3.6s ease-in-out infinite;transform-origin:100px 190px}
.pet-svg .head-g{animation:petHead 3.6s ease-in-out infinite;transform-origin:100px 120px}
@keyframes petBreath{0%,100%{transform:scale(1,1)}50%{transform:scale(1.02,1.035)}}
@keyframes petHead{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-2px) rotate(-.6deg)}}
.pet-svg .tail{animation:petWag 2.4s ease-in-out infinite;transform-origin:150px 162px}
@keyframes petWag{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(12deg)}}
.pet-svg .eyes{animation:petBlink 5.4s infinite;transform-box:fill-box;transform-origin:center}
@keyframes petBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.12)}}
.pet-svg .pet-shadow-in{animation:petShadow 3.6s ease-in-out infinite}
@keyframes petShadow{0%,100%{opacity:.28;transform:scaleX(1)}50%{opacity:.2;transform:scaleX(.94)}}
.pet-svg .ear-l{animation:petEarL 4.2s ease-in-out infinite;transform-box:fill-box;transform-origin:bottom center}
.pet-svg .ear-r{animation:petEarR 4.7s ease-in-out infinite;transform-box:fill-box;transform-origin:bottom center}
@keyframes petEarL{0%,88%,100%{transform:rotate(0)}93%{transform:rotate(-7deg)}}
@keyframes petEarR{0%,80%,100%{transform:rotate(0)}86%{transform:rotate(7deg)}}

/* 表情切换 */
.pet-svg .eye-happy,.pet-svg .eye-sad,.pet-svg .eye-sleep,.pet-svg .tear,.pet-svg .brow{display:none}
.pet-svg[data-mood="happy"] .eye-normal{display:none}
.pet-svg[data-mood="happy"] .eye-happy{display:block}
.pet-svg[data-mood="sad"] .eye-normal{display:none}
.pet-svg[data-mood="sad"] .eye-sad{display:block}
.pet-svg[data-mood="sad"] .tear{display:block}
.pet-svg[data-mood="sad"] .brow{display:block}
/* 夜里会困：眼睛闭成两道弯，别的表情全部让位 */
.pet-svg[data-mood="sleep"] .eye-normal{display:none}
.pet-svg[data-mood="sleep"] .eye-sleep{display:block}
.pet-svg[data-mood="happy"] .mouth-normal{display:none}
.pet-svg .mouth-happy{display:none}
.pet-svg[data-mood="happy"] .mouth-happy{display:block}

/* 互动动作 */
#petBox.jump .pet-svg{animation:petJump .6s cubic-bezier(.3,1.4,.5,1)}
@keyframes petJump{0%{transform:translateY(0) scale(1)}30%{transform:translateY(-26px) scale(1.04,.96)}
  60%{transform:translateY(0) scale(.97,1.03)}80%{transform:translateY(-7px)}100%{transform:none}}
#petBox.eat .pet-svg{animation:petEat 1s ease-in-out}
@keyframes petEat{0%,100%{transform:none}20%{transform:translateY(4px) scale(1.03,.97)}
  45%{transform:translateY(-2px) scale(.99,1.02)}70%{transform:translateY(3px) scale(1.02,.98)}}
#petBox.shake .pet-svg{animation:petShake .5s ease-in-out}
@keyframes petShake{0%,100%{transform:rotate(0)}25%{transform:rotate(-4deg)}75%{transform:rotate(4deg)}}
#petBox.dance .pet-svg{animation:petDance 1.2s ease-in-out}
@keyframes petDance{0%,100%{transform:rotate(0) translateY(0)}25%{transform:rotate(-5deg) translateY(-6px)}
  75%{transform:rotate(5deg) translateY(-6px)}}
`;
  let styleInjected = false;
  function injectStyle() {
    if (styleInjected || document.getElementById('petSpriteStyle')) { styleInjected = true; return; }
    const s = document.createElement('style');
    s.id = 'petSpriteStyle';
    s.textContent = CSS;
    document.head.appendChild(s);
    styleInjected = true;
  }

  /* ---------------- 猫 ---------------- */
  function cat(fur, fur2, belly) {
    return `
<g class="breath">
  <path class="tail" d="M146 160 c34 -4 40 -44 16 -64" fill="none" stroke="${fur}" stroke-width="13" stroke-linecap="round"/>
  <ellipse class="shadow-in" cx="100" cy="192" rx="46" ry="8" fill="#000" opacity=".28"/>
  <ellipse cx="100" cy="154" rx="49" ry="40" fill="${fur}"/>
  <ellipse cx="100" cy="163" rx="31" ry="27" fill="${belly}" opacity=".95"/>
  <ellipse cx="79" cy="187" rx="15" ry="9" fill="${belly}"/>
  <ellipse cx="121" cy="187" rx="15" ry="9" fill="${belly}"/>

  <g class="head-g">
    <path class="ear-l" d="M63 68 L54 24 L96 48 Z" fill="${fur}"/>
    <path class="ear-r" d="M137 68 L146 24 L104 48 Z" fill="${fur}"/>
    <path class="ear-l" d="M67 62 L62 38 L86 50 Z" fill="${fur2}"/>
    <path class="ear-r" d="M133 62 L138 38 L114 50 Z" fill="${fur2}"/>
    <circle cx="100" cy="84" r="45" fill="${fur}"/>
    <path d="M100 40 q6 10 0 18" stroke="${fur2}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>
    <ellipse cx="66" cy="96" rx="9" ry="5.5" fill="#ff8fb1" opacity=".38"/>
    <ellipse cx="134" cy="96" rx="9" ry="5.5" fill="#ff8fb1" opacity=".38"/>
  </g>
</g>`;
  }

  /* ---------------- 狗 ---------------- */
  function dog(fur, fur2, belly) {
    return `
<g class="breath">
  <path class="tail" d="M146 166 c26 2 30 -26 14 -40" fill="none" stroke="${fur}" stroke-width="15" stroke-linecap="round"/>
  <ellipse class="shadow-in" cx="100" cy="192" rx="46" ry="8" fill="#000" opacity=".28"/>
  <ellipse cx="100" cy="154" rx="49" ry="40" fill="${fur}"/>
  <ellipse cx="100" cy="164" rx="31" ry="27" fill="${belly}" opacity=".95"/>
  <ellipse cx="79" cy="187" rx="15" ry="9" fill="${belly}"/>
  <ellipse cx="121" cy="187" rx="15" ry="9" fill="${belly}"/>

  <g class="head-g">
    <ellipse class="ear-l" cx="54" cy="92" rx="16" ry="27" fill="${fur2}" transform="rotate(12 54 92)"/>
    <ellipse class="ear-r" cx="146" cy="92" rx="16" ry="27" fill="${fur2}" transform="rotate(-12 146 92)"/>
    <circle cx="100" cy="84" r="46" fill="${fur}"/>
    <ellipse cx="100" cy="57" rx="14" ry="11" fill="${fur2}" opacity=".45"/>
    <ellipse cx="100" cy="103" rx="23" ry="17" fill="${belly}"/>
    <ellipse cx="100" cy="94" rx="7.5" ry="5.5" fill="#2b3138"/>
    <ellipse cx="66" cy="98" rx="9" ry="5.5" fill="#ff8fb1" opacity=".32"/>
    <ellipse cx="134" cy="98" rx="9" ry="5.5" fill="#ff8fb1" opacity=".32"/>
  </g>
</g>`;
  }

  /* ---------------- 脸（眼/鼻/嘴） ---------------- */
  function face(type) {
    const nose = type === 'dog'
      ? `<path class="mouth-normal" d="M100 101 v5 M100 106 q-7 7 -13 1 M100 106 q7 7 13 1" stroke="#3a414b" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      : `<path class="mouth-normal" d="M100 96 v4 M100 100 q-6 6 -12 1 M100 100 q6 6 12 1" stroke="#3a414b" stroke-width="2.6" fill="none" stroke-linecap="round"/>
         <line x1="52" y1="92" x2="30" y2="87" stroke="#5a6472" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
         <line x1="52" y1="99" x2="29" y2="101" stroke="#5a6472" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
         <line x1="148" y1="92" x2="170" y2="87" stroke="#5a6472" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
         <line x1="148" y1="99" x2="171" y2="101" stroke="#5a6472" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`;
    const eyeY = 82;
    return `
  <g class="eyes">
    <g class="eye-normal">
      <ellipse cx="83" cy="${eyeY}" rx="6.6" ry="8.6" fill="#231f2b"/>
      <ellipse cx="117" cy="${eyeY}" rx="6.6" ry="8.6" fill="#231f2b"/>
      <circle cx="85" cy="${eyeY - 3}" r="2.4" fill="#fff" opacity=".92"/>
      <circle cx="119" cy="${eyeY - 3}" r="2.4" fill="#fff" opacity=".92"/>
    </g>
    <g class="eye-happy">
      <path d="M76 ${eyeY + 2} q7 -9 14 0" stroke="#231f2b" stroke-width="3.4" fill="none" stroke-linecap="round"/>
      <path d="M110 ${eyeY + 2} q7 -9 14 0" stroke="#231f2b" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    </g>
    <g class="eye-sad">
      <ellipse cx="83" cy="${eyeY + 1}" rx="6" ry="7.5" fill="#231f2b"/>
      <ellipse cx="117" cy="${eyeY + 1}" rx="6" ry="7.5" fill="#231f2b"/>
      <circle cx="85" cy="${eyeY - 1}" r="1.8" fill="#fff" opacity=".8"/>
      <circle cx="119" cy="${eyeY - 1}" r="1.8" fill="#fff" opacity=".8"/>
    </g>
    <path class="eye-sleep" d="M76 ${eyeY + 2} q7 7 14 0" stroke="#231f2b" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path class="eye-sleep" d="M110 ${eyeY + 2} q7 7 14 0" stroke="#231f2b" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path class="brow" d="M74 66 q10 3 18 -1 M108 65 q10 4 18 1" stroke="#4a5260" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path class="tear" d="M119 ${eyeY + 8} q3 5 0 7 q-3 -2 0 -7" fill="#6cc8ff" opacity=".9"/>
  </g>
  <path d="M100 90 l-6 -5 h12 z" fill="${type === 'dog' ? '#2b3138' : '#ff8fa3'}" ${type === 'dog' ? 'opacity=".9"' : ''}/>
  <path class="mouth-happy" d="M88 103 q12 11 24 0" stroke="#3a414b" stroke-width="2.6" fill="none" stroke-linecap="round"/>
  ${type === 'dog' ? '<path d="M96 112 q4 8 8 0" fill="#ff7a8f"/>' : ''}
  ${nose}`;
  }

  /* ---------------- 配饰 ---------------- */
  const ACC = {
    collar: `<g><path d="M68 128 q32 13 64 0" stroke="#ff4d6d" stroke-width="10" fill="none" stroke-linecap="round"/>
      <circle cx="100" cy="136" r="6.5" fill="#ffd166" stroke="#e8a92b" stroke-width="1.6"/>
      <circle cx="100" cy="136" r="2" fill="#e8a92b"/></g>`,
    scarf: `<g><path d="M62 124 q38 16 76 0 l-3 12 q-35 14 -70 0 z" fill="#5ab6ff"/>
      <path d="M124 132 l10 22 -10 4 -6 -24 z" fill="#4aa3ea"/>
      <path d="M60 126 q40 17 80 0" stroke="#7ec9ff" stroke-width="2.5" fill="none" opacity=".8"/></g>`,
    bell: `<g><path d="M70 127 q30 12 60 0" stroke="#2f3742" stroke-width="7" fill="none"/>
      <circle cx="100" cy="134" r="5.6" fill="#ffd166"/></g>`,
    bow: `<g transform="translate(74,44) rotate(-16)">
      <path d="M0 0 q-16 -11 -18 2 q-2 12 18 6 z" fill="#ff6b8b"/>
      <path d="M0 0 q16 -11 18 2 q2 12 -18 6 z" fill="#ff6b8b"/>
      <circle cx="0" cy="4" r="5" fill="#ff9db2"/></g>`,
    partyhat: `<g><path d="M100 6 L78 52 L122 52 Z" fill="#a78bfa"/>
      <path d="M100 6 L92 30 L108 30 Z" fill="#c4b5fd" opacity=".8"/>
      <circle cx="100" cy="5" r="4.5" fill="#ffd166"/>
      <path d="M80 50 q20 6 40 0" stroke="#ffd166" stroke-width="3" fill="none"/></g>`,
    crown: `<g><path d="M74 46 l4 -22 12 12 10 -18 10 18 12 -12 4 22 z" fill="#ffd166" stroke="#e0a52c" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="78" cy="28" r="2.6" fill="#fff2b8"/><circle cx="100" cy="22" r="2.6" fill="#fff2b8"/><circle cx="122" cy="28" r="2.6" fill="#fff2b8"/></g>`,
    cap: `<g><path d="M56 64 q44 -34 88 0 z" fill="#3ddc97"/>
      <path d="M56 64 q-10 2 -16 8 q22 6 34 0 z" fill="#2ec487"/>
      <circle cx="100" cy="34" r="4" fill="#2ec487"/></g>`,
    glasses: `<g><rect x="62" y="70" width="34" height="24" rx="10" fill="#1d222b" opacity=".92"/>
      <rect x="104" y="70" width="34" height="24" rx="10" fill="#1d222b" opacity=".92"/>
      <path d="M96 80 h8" stroke="#1d222b" stroke-width="4"/>
      <path d="M66 74 l8 0" stroke="#5ab6ff" stroke-width="2" opacity=".8"/>
      <path d="M108 74 l8 0" stroke="#5ab6ff" stroke-width="2" opacity=".8"/></g>`,
    necklace: `<g><path d="M70 126 q30 16 60 0" stroke="#a78bfa" stroke-width="6" fill="none"/>
      <path d="M100 138 l5 9 -5 8 -5 -8 z" fill="#c4b5fd"/></g>`
  };

  /**
   * 渲染完整宠物 SVG
   * @param {object} o {type:'cat'|'dog', variant:0|1|2, mood:'happy'|'ok'|'sad',
   *                    equipped:{neck,head,eyes}, id:元素 id（默认 petSvg）}
   */
  function render(o) {
    injectStyle();
    const palette = [
      { fur: '#f6d3a8', fur2: '#e8b98a', belly: '#fff3e0' },   // 奶油
      { fur: '#c8ccd6', fur2: '#a9b0be', belly: '#f4f6fa' },   // 银灰
      { fur: '#4b4a57', fur2: '#3a3945', belly: '#8b8a99' },   // 墨黑
      { fur: '#f0a868', fur2: '#dd8f4e', belly: '#fff0dd' }    // 橘猫
    ];
    const p = palette[(o.variant || 0) % palette.length];
    const equipped = o.equipped || {};
    const mood = o.mood || 'ok';
    const head = o.type === 'dog' ? dog(p.fur, p.fur2, p.belly) : cat(p.fur, p.fur2, p.belly);

    const neckAcc = equipped.neck && ACC[equipped.neck] ? ACC[equipped.neck] : '';
    const headAcc = equipped.head && ACC[equipped.head] ? ACC[equipped.head] : '';
    const eyeAcc = equipped.eyes && ACC[equipped.eyes] ? ACC[equipped.eyes] : '';

    // 图层顺序：尾巴/身体/爪 → 头/耳 → 脸 → 项圈 → 头部配饰 → 眼镜
    return `<svg id="${o.id || 'petSvg'}" class="pet-svg" viewBox="0 0 200 215" data-mood="${mood}" xmlns="http://www.w3.org/2000/svg">
  ${head}
  <g>${face(o.type)}</g>
  <g>${neckAcc}</g>
  <g>${headAcc}</g>
  <g>${eyeAcc}</g>
</svg>`;
  }

  return { render, injectStyle, ACC };
})();

/* ============================================================
 * HutScene — 小屋场景（可以横向长大的小世界）
 *   分区：主屋(0–330) → 窗边一角(+132) → 后院(+150)，由建造解锁，世界变宽后
 *        舞台可以左右滑动，宠物仍然在同一套世界坐标里活动。
 *   层级（从后到前）：墙/天空 → 窗 → 挂画/书架/串灯 → 地面 → 地毯/软垫 → 盆栽/地灯/家具
 *   每件可建造物件都是一个 <g data-item="...">，点击交给 app.js 处理。
 * ============================================================ */
const HutScene = (function () {
  /* 场景的结构/动画/配色全部交给 styles.css 的 #hutScene 规则与 --hut-* 变量，
     这里只产出 SVG 结构，深浅两套主题各有一套配色值。 */

  /* ---------------- 世界分区 ----------------
     每区都是 250 单位高的一段；unlock = 建成哪件物件后解锁这一段。
     x/w 是世界坐标，宠物落点也用这套坐标，app.js 会换算成百分比。 */
  const ZONES = [
    { id: 'main', x: 0, w: 330 },
    { id: 'bay', x: 330, w: 150, unlock: 'bay' },
    { id: 'yard', x: 480, w: 170, unlock: 'yard' }
  ];
  const ZONE_MAP = {};
  ZONES.forEach(z => { ZONE_MAP[z.id] = z; });
  const FLOOR_Y = 186;          // 地面线

  /* 宠物在屋里的几个落点（世界坐标 x） */
  const SPOTS = { home: 165, rug: 165, lamp: 236, plant: 46, cushion: 378, bench: 554, yard: 612 };

  /** 已解锁的分区 id（按世界顺序） */
  function zonesFor(built) {
    const ids = Array.isArray(built) ? built : [];
    return ZONES.filter(z => !z.unlock || ids.indexOf(z.unlock) >= 0).map(z => z.id);
  }

  /** 世界总宽度（SVG viewBox 宽度） */
  function worldWidth(zones) {
    const list = Array.isArray(zones) ? zones : ['main'];
    return list.reduce((sum, id) => sum + (ZONE_MAP[id] ? ZONE_MAP[id].w : 0), 0);
  }

  /* ---------------- 天气：雨 / 雪（只在窗外，不进屋里） ----------------
     固定 5 条雨线 / 5 粒雪，靠 CSS 的 translate 循环下落，clip 到窗户或天空里，
     不在整屏铺粒子：既够氛围，也不拖慢老 WebView。 */
  function weatherIn(clipId, x, y, w, h) {
    const n = 5;
    const rain = [], snow = [];
    for (let i = 0; i < n; i++) {
      const px = Math.round(x + w * (i + 1) / (n + 1));
      rain.push(`<path class="wx-line" d="M${px} ${y}v${Math.round(h / 3)}" style="animation-delay:${(i * 0.31).toFixed(2)}s"/>`);
      snow.push(`<circle class="wx-dot" cx="${px}" cy="${Math.round(y + 6 + (i % 3) * 9)}" r="1.8" style="animation-delay:${(i * 0.62).toFixed(2)}s"/>`);
    }
    return `
    <g class="wx wx-rain" clip-path="url(#${clipId})">${rain.join('')}</g>
    <g class="wx wx-snow" clip-path="url(#${clipId})">${snow.join('')}</g>`;
  }

  /* ---------------- 季节：窗外的局部小景（只换几笔，不换结构） ---------------- */
  function seasonal() {
    return `
    <g class="sea sea-spring" clip-path="url(#hutClipWin)">
      <path class="sea-branch" d="M226 104q16-12 34-16"/>
      <path class="sea-branch" d="M250 96q4-10 12-14"/>
      <circle class="sea-bloom" cx="262" cy="78" r="2.8"/>
      <circle class="sea-bloom" cx="252" cy="86" r="2.2"/>
      <circle class="sea-bloom" cx="272" cy="90" r="1.9"/>
    </g>
    <g class="sea sea-summer" clip-path="url(#hutClipWin)">
      <path class="sea-bird" d="M236 42q5-5 10 0M246 42q5-5 10 0"/>
      <path class="sea-bird" d="M276 58q4-4 8 0M284 58q4-4 8 0"/>
      <path class="sea-grass" d="M228 100q10 5 20 0q-10 8-20 0"/>
    </g>
    <g class="sea sea-autumn" clip-path="url(#hutClipWin)">
      <path class="sea-leaf" d="M240 40q7-3 9 3q-7 4-9-3"/>
      <path class="sea-leaf" d="M268 62q7-3 9 3q-7 4-9-3"/>
      <path class="sea-leaf" d="M288 44q6-2 8 3q-6 3-8-3"/>
      <path class="sea-branch" d="M308 102q-12-8-22-6"/>
    </g>
    <g class="sea sea-winter" clip-path="url(#hutClipWin)">
      <path class="sea-frost" d="M228 34l9 6M237 34l-9 6"/>
      <path class="sea-frost" d="M299 92l9 6M308 92l-9 6"/>
      <path class="sea-snowdrift" d="M224 98q20-9 40-3q22 7 50 2v9h-90z"/>
    </g>`;
  }

  /* ---------------- 窗饰：窗帘 / 百叶（画在窗框之上） ---------------- */
  function windowDressing() {
    return `
    <g class="hut-curtain" pointer-events="none">
      <path class="hut-rod" d="M214 24h110"/>
      <path class="hut-drape" d="M216 26h16q-3 42-2 78h-14z"/>
      <path class="hut-drape" d="M322 26h-16q3 42 2 78h14z"/>
      <path class="hut-drape-hi" d="M221 30q4 40 3 70M317 30q-4 40-3 70"/>
    </g>
    <g class="hut-blind" pointer-events="none">
      <rect class="hut-slat-bar" x="221" y="24" width="96" height="5" rx="2"/>
      <path class="hut-slat" d="M224 36h90M224 48h90M224 60h90M224 72h90M224 84h90M224 96h90"/>
    </g>`;
  }

  /* ---------------- 墙 + 窗 + 吊灯 ---------------- */
  function room() {
    return `
  <defs>
    <linearGradient id="hutWallG" x1="0" y1="0" x2="0" y2="1">
      <stop class="s-wall-1" offset="0%"/><stop class="s-wall-2" offset="100%"/>
    </linearGradient>
    <linearGradient id="hutFloorG" x1="0" y1="0" x2="0" y2="1">
      <stop class="s-floor-1" offset="0%"/><stop class="s-floor-2" offset="100%"/>
    </linearGradient>
    <linearGradient id="hutSkyG" x1="0" y1="0" x2="0" y2="1">
      <stop class="s-sky-1" offset="0%"/><stop class="s-sky-2" offset="100%"/>
    </linearGradient>
    <linearGradient id="hutConeG" x1="0" y1="0" x2="0" y2="1">
      <stop class="s-cone" offset="0%"/><stop class="s-cone-end" offset="100%"/>
    </linearGradient>
    <radialGradient id="hutWinGlow">
      <stop class="s-win-glow" offset="0%"/><stop class="s-win-glow-end" offset="100%"/>
    </radialGradient>
    <radialGradient id="hutLampGlow">
      <stop class="s-lamp-glow" offset="0%"/><stop class="s-lamp-glow-end" offset="100%"/>
    </radialGradient>
    <radialGradient id="hutFloorGlow">
      <stop class="s-floor-glow" offset="0%"/><stop class="s-floor-glow-end" offset="100%"/>
    </radialGradient>
    <radialGradient id="hutVigG">
      <stop class="s-vig" offset="58%"/><stop class="s-vig-end" offset="100%"/>
    </radialGradient>
    <clipPath id="hutClipWin"><rect x="224" y="28" width="90" height="78" rx="5"/></clipPath>
    <!-- 装饰用的两套贴图：青石板 / 榻榻米（细条纹墙另有一套） -->
    <pattern id="hutStoneP" width="26" height="18" patternUnits="userSpaceOnUse">
      <rect width="26" height="18" fill="url(#hutFloorG)"/>
      <path d="M0 .5H26M0 9.5H26M13 .5v9M26 .5v9" stroke="var(--hut-plank)" stroke-width="1.1" fill="none"/>
    </pattern>
    <pattern id="hutTatamiP" width="34" height="20" patternUnits="userSpaceOnUse">
      <rect width="34" height="20" fill="url(#hutFloorG)"/>
      <path d="M0 .5H34M0 10.5H34" stroke="var(--hut-line)" stroke-width="1.4" fill="none" opacity=".8"/>
      <path d="M17 .5v19" stroke="var(--hut-line)" stroke-width="1" fill="none" opacity=".5"/>
    </pattern>
    <pattern id="hutStripeP" width="16" height="12" patternUnits="userSpaceOnUse">
      <rect width="16" height="12" fill="url(#hutWallG)"/>
      <path d="M4 .5v11M12 .5v11" stroke="var(--hut-plank)" stroke-width="1.8" fill="none" opacity=".55"/>
    </pattern>
  </defs>

  <rect class="hut-wall" x="0" y="0" width="330" height="188"/>
  <path class="hut-plank" fill="none"
        d="M14 0V188M44 0V188M74 0V188M104 0V188M134 0V188M164 0V188M194 0V188M224 0V188M254 0V188M284 0V188M314 0V188"/>

  <!-- 窗：夜空（浅色主题自动变成白天）/ 月亮 / 星星 / 季节小景 / 天气 / 窗框 / 窗台 -->
  <g class="hut-window">
    <ellipse class="hut-win-glow" cx="268" cy="72" rx="88" ry="66"/>
    <rect class="hut-sky" x="224" y="28" width="90" height="78" rx="5"/>
    <g fill="none">
      <circle class="hut-star" cx="238" cy="42" r="1.4"/>
      <circle class="hut-star" cx="256" cy="56" r="1.1" style="animation-delay:.8s"/>
      <circle class="hut-star" cx="302" cy="38" r="1.5" style="animation-delay:1.7s"/>
      <circle class="hut-star" cx="286" cy="74" r="1.1" style="animation-delay:2.3s"/>
      <circle class="hut-star" cx="246" cy="84" r="1.3" style="animation-delay:1.1s"/>
      <circle class="hut-star" cx="270" cy="92" r="1" style="animation-delay:2.9s"/>
    </g>
    <circle class="hut-orb" cx="296" cy="52" r="10"/>
    <circle class="hut-orb-shade" cx="292" cy="49" r="2.4"/>
    ${seasonal()}
    ${weatherIn('hutClipWin', 224, 30, 90, 72)}
    <path class="hut-frame" stroke-width="3.6" d="M269 28V106M224 66H314"/>
    <rect class="hut-frame" x="224" y="28" width="90" height="78" rx="5" stroke-width="5"/>
    <rect class="hut-sill" x="216" y="104" width="106" height="9" rx="4"/>
    ${windowDressing()}
  </g>

  <!-- 吊灯：小屋自带的光源 -->
  <g class="hut-glow" pointer-events="none">
    <path class="hut-cone" d="M150 30h30l54 158H96z"/>
    <path class="hut-cord" d="M165 0v13"/>
    <path class="hut-canopy" d="M147 30q18-17 36 0z"/>
    <circle class="hut-bulb" cx="165" cy="34" r="5.5"/>
    <ellipse class="hut-lamp-glow" cx="165" cy="34" rx="26" ry="20" opacity=".65"/>
  </g>

  <!-- 地面 -->
  <rect class="hut-floor" x="0" y="186" width="330" height="64"/>
  <path class="hut-floor-edge" d="M0 186H330"/>
  <g class="hut-floor-line" fill="none">
    <path d="M0 202H330M0 220H330M0 240H330"/>
    <path d="M64 186L52 250M152 186L148 250M242 186L254 250"/>
  </g>
`;
  }

  /* ---------------- 窗边一角（indoor 扩建） ---------------- */
  function bayZone() {
    const z = ZONE_MAP.bay;
    const L = z.x;          // 330
    const R = z.x + z.w;    // 480
    const WX = L + 14;      // 窗左
    const WW = 122;         // 窗宽
    return `
  <g data-zone="bay">
    <rect class="hut-wall" x="${L}" y="0" width="${z.w}" height="${FLOOR_Y}"/>
    <path class="hut-plank" fill="none" d="M${L + 26} 0V${FLOOR_Y}M${L + 56} 0V${FLOOR_Y}M${L + 86} 0V${FLOOR_Y}M${L + 116} 0V${FLOOR_Y}M${L + 146} 0V${FLOOR_Y}"/>
    <!-- 落地窗：比主屋的窗更宽，看得见同一片夜空 -->
    <g class="hut-window">
      <ellipse class="hut-win-glow" cx="${WX + WW / 2}" cy="64" rx="86" ry="60"/>
      <rect class="hut-sky" x="${WX}" y="22" width="${WW}" height="88" rx="6"/>
      <defs><clipPath id="hutClipBay"><rect x="${WX}" y="22" width="${WW}" height="88" rx="6"/></clipPath></defs>
      ${weatherIn('hutClipBay', WX, 24, WW, 84)}
      <circle class="hut-star" cx="${WX + 18}" cy="36" r="1.4"/>
      <circle class="hut-star" cx="${WX + 42}" cy="62" r="1.1" style="animation-delay:1.3s"/>
      <circle class="hut-star" cx="${WX + 104}" cy="34" r="1.3" style="animation-delay:2.1s"/>
      <circle class="hut-star" cx="${WX + 86}" cy="92" r="1" style="animation-delay:.7s"/>
      <circle class="hut-orb" cx="${WX + 100}" cy="46" r="9"/>
      <circle class="hut-orb-shade" cx="${WX + 97}" cy="43" r="2.2"/>
      <path class="hut-frame" stroke-width="3.2" d="M${WX + WW / 2} 22V110M${WX} 74H${WX + WW}"/>
      <rect class="hut-frame" x="${WX}" y="22" width="${WW}" height="88" rx="6" stroke-width="4.6"/>
      <rect class="hut-sill" x="${WX - 8}" y="108" width="${WW + 16}" height="9" rx="4"/>
    </g>
    <rect class="hut-floor" x="${L}" y="${FLOOR_Y}" width="${z.w}" height="64"/>
    <path class="hut-floor-edge" d="M${L} ${FLOOR_Y}H${R}"/>
    <g class="hut-floor-line" fill="none">
      <path d="M${L} 202H${R}M${L} 220H${R}M${L} 240H${R}"/>
      <path d="M${L + 36} 186L${L + 24} 250M${L + 100} 186L${L + 106} 250"/>
    </g>
    <rect class="hut-post" x="${L - 3}" y="0" width="7" height="${FLOOR_Y}"/>
  </g>`;
  }

  /* ---------------- 后院（outdoor 扩建） ---------------- */
  function yardZone() {
    const z = ZONE_MAP.yard;
    const L = z.x;          // 480
    const R = z.x + z.w;    // 650
    return `
  <g data-zone="yard">
    <rect class="hut-out-sky" x="${L}" y="0" width="${z.w}" height="${FLOOR_Y}"/>
    <defs><clipPath id="hutClipYard"><rect x="${L}" y="0" width="${z.w}" height="${FLOOR_Y}"/></clipPath></defs>
    ${weatherIn('hutClipYard', L, 8, z.w, FLOOR_Y - 8)}
    <circle class="hut-star" cx="${L + 22}" cy="30" r="1.4"/>
    <circle class="hut-star" cx="${L + 58}" cy="52" r="1.1" style="animation-delay:1.6s"/>
    <circle class="hut-star" cx="${L + 104}" cy="28" r="1.3" style="animation-delay:.9s"/>
    <circle class="hut-star" cx="${L + 142}" cy="64" r="1.1" style="animation-delay:2.4s"/>
    <!-- 篱笆 -->
    <g class="hut-fence" fill="none">
      <path d="M${L + 14} 150V${FLOOR_Y}M${L + 44} 148V${FLOOR_Y}M${L + 74} 150V${FLOOR_Y}M${L + 104} 148V${FLOOR_Y}M${L + 134} 150V${FLOOR_Y}M${L + 160} 148V${FLOOR_Y}"/>
      <path d="M${L} 158H${R}M${L} 176H${R}"/>
    </g>
    <!-- 树：剪影就够了，别抢戏 -->
    <g>
      <path class="hut-tree-trunk" d="M${L + 32} ${FLOOR_Y}v-42"/>
      <ellipse class="hut-tree-1" cx="${L + 32}" cy="122" rx="30" ry="25"/>
      <ellipse class="hut-tree-2" cx="${L + 20}" cy="114" rx="19" ry="16"/>
    </g>
    <rect class="hut-grass" x="${L}" y="${FLOOR_Y}" width="${z.w}" height="64"/>
    <path class="hut-grass-edge" d="M${L} ${FLOOR_Y}H${R}"/>
    <g class="hut-grass-tuft" fill="none">
      <path d="M${L + 18} 250q2-12 8-16M${L + 26} 250q0-10 6-14"/>
      <path d="M${L + 96} 248q2-10 8-14M${L + 104} 248q0-9 5-13"/>
      <path d="M${L + 148} 250q2-12 8-16M${L + 156} 250q0-10 6-14"/>
    </g>
    <rect class="hut-post" x="${L - 4}" y="0" width="8" height="250"/>
  </g>`;
  }

  /* ---------------- 可建造物件（各自固定槽位） ---------------- */
  const ITEM_SVG = {
    /* 墙面挂画：墙左侧、书架上方 */
    art: (c, id) => `
  <g class="${c}" data-item="${id}">
    <rect class="hut-art-frame" x="26" y="28" width="62" height="54" rx="4"/>
    <rect class="hut-art-mat" x="32" y="34" width="50" height="42"/>
    <circle class="hut-art-orb" cx="70" cy="47" r="5"/>
    <path class="hut-art-hill" d="M32 68l12-15 10 10 8-12 20 19z"/>
    <path class="hut-art-line" d="M32 76h50"/>
  </g>`,
    /* 书架：墙左侧、落地 */
    shelf: (c, id) => `
  <g class="${c}" data-item="${id}">
    <rect class="hut-wood-1" x="14" y="92" width="84" height="94" rx="5"/>
    <rect class="hut-wood-2" x="20" y="98" width="72" height="82"/>
    <path class="hut-wood-3" d="M20 140H92M20 170H92"/>
    <g>
      <rect x="24" y="112" width="8" height="28" fill="#c1534f"/>
      <rect x="33" y="106" width="7" height="34" fill="#4f8fc1"/>
      <rect x="41" y="118" width="9" height="22" fill="#c9a24e"/>
      <rect x="51" y="110" width="7" height="30" fill="#6d7fc0"/>
      <rect x="59" y="120" width="8" height="20" fill="#57a887"/>
      <rect x="70" y="114" width="7" height="26" fill="#b9705a"/>
      <rect x="79" y="122" width="8" height="18" fill="#8a7fbf"/>
      <rect x="24" y="148" width="7" height="22" fill="#57a887"/>
      <rect x="32" y="152" width="9" height="18" fill="#c9a24e"/>
      <rect x="43" y="146" width="7" height="24" fill="#c1534f"/>
      <rect x="62" y="150" width="26" height="6" rx="3" fill="#5c7fa3"/>
      <rect x="64" y="156" width="22" height="5" rx="2.5" fill="#4a6b8c"/>
    </g>
  </g>`,
    /* 地毯：铺在宠物脚下 */
    rug: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-rug-1" cx="165" cy="210" rx="118" ry="26"/>
    <ellipse class="hut-rug-2" cx="165" cy="210" rx="96" ry="20"/>
    <ellipse class="hut-rug-3" cx="165" cy="210" rx="66" ry="13"/>
    <ellipse class="hut-rug-4" cx="165" cy="210" rx="34" ry="7"/>
  </g>`,
    /* 盆栽：地面左侧、书架下沿前方 */
    plant: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-item-shadow" cx="26" cy="190" rx="22" ry="5.5"/>
    <path class="hut-plant-1" d="M26 158q-14-8-17-23 16 4 17 23"/>
    <path class="hut-plant-2" d="M26 158q14-8 17-23-16 4-17 23"/>
    <path class="hut-plant-3" d="M26 156q-5-20 4-29 8 14-4 29"/>
    <path class="hut-pot-1" d="M12 166h28l-4 26H16z"/>
    <rect class="hut-pot-2" x="8" y="160" width="36" height="9" rx="4"/>
  </g>`,
    /* 地灯：窗下偏右，自带暖光 */
    lamp: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-floor-glow" cx="262" cy="196" rx="46" ry="14"/>
    <path class="hut-metal" d="M262 146v42"/>
    <ellipse class="hut-metal-fill" cx="262" cy="190" rx="16" ry="4.5"/>
    <path class="hut-shade-fill" d="M240 146h44l-11-22h-22z"/>
    <path class="hut-shade-hi" d="M240 146h44l-11-22h-22z"/>
    <circle class="hut-bulb" cx="262" cy="150" r="6"/>
    <ellipse class="hut-lamp-glow" cx="262" cy="150" rx="22" ry="18"/>
  </g>`,
    /* 窗边软垫：窗边一角里，宠物打盹的位置 */
    cushion: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-item-shadow" cx="378" cy="216" rx="44" ry="7"/>
    <ellipse class="hut-cushion-1" cx="378" cy="206" rx="42" ry="15"/>
    <ellipse class="hut-cushion-2" cx="378" cy="203" rx="31" ry="10"/>
    <ellipse class="hut-cushion-3" cx="378" cy="201" rx="16" ry="5.5"/>
  </g>`,
    /* 小书桌：窗边一角的右侧，桌上摊着书 */
    desk: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-item-shadow" cx="452" cy="216" rx="30" ry="6"/>
    <rect class="hut-wood-2" x="432" y="158" width="6" height="54" rx="2"/>
    <rect class="hut-wood-2" x="468" y="158" width="6" height="54" rx="2"/>
    <rect class="hut-wood-1" x="426" y="150" width="54" height="9" rx="3"/>
    <path class="hut-paper" d="M436 150h26v-3h-26z"/>
    <rect class="hut-paper" x="438" y="141" width="22" height="10" rx="1.5" transform="rotate(-4 449 146)"/>
    <path class="hut-wood-3" d="M446 141v10M454 140v10"/>
    <rect class="hut-metal-fill" x="462" y="140" width="7" height="10" rx="2"/>
  </g>`,
    /* 后院长椅：草地上靠着篱笆 */
    bench: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-item-shadow" cx="554" cy="216" rx="36" ry="6"/>
    <rect class="hut-wood-2" x="527" y="190" width="6" height="22" rx="2"/>
    <rect class="hut-wood-2" x="575" y="190" width="6" height="22" rx="2"/>
    <rect class="hut-wood-1" x="522" y="182" width="64" height="8" rx="3"/>
    <path class="hut-wood-3" d="M525 182v-18M583 182v-18"/>
    <rect class="hut-wood-1" x="521" y="158" width="66" height="7" rx="3"/>
  </g>`,
    /* 后院水塘：草地右前方的一小汪水 */
    pond: (c, id) => `
  <g class="${c}" data-item="${id}">
    <ellipse class="hut-water-1" cx="618" cy="228" rx="28" ry="10"/>
    <ellipse class="hut-water-2" cx="618" cy="226" rx="18" ry="5.5"/>
    <path class="hut-water-3" d="M606 223q6-2 12 0M614 230q7-2 12 0"/>
  </g>`,
    /* 后院串灯：挂在后院上空的暖光 */
    lantern: (c, id) => `
  <g class="${c}" data-item="${id}">
    <path class="hut-string" d="M488 34q78 32 148 6"/>
    <circle class="hut-bulb" cx="500" cy="41" r="3.4"/>
    <circle class="hut-bulb" cx="528" cy="53" r="3.4" style="animation-delay:.9s"/>
    <circle class="hut-bulb" cx="558" cy="59" r="3.4" style="animation-delay:1.8s"/>
    <circle class="hut-bulb" cx="588" cy="57" r="3.4" style="animation-delay:2.7s"/>
    <circle class="hut-bulb" cx="618" cy="48" r="3.4" style="animation-delay:3.4s"/>
    <ellipse class="hut-lamp-glow" cx="558" cy="59" rx="64" ry="26" opacity=".5"/>
  </g>`
  };

  /* 绘制顺序：贴墙/吊挂的在后，地面物件在前 */
  const BEHIND_FLOOR = ['art', 'shelf', 'lantern'];
  const FRONT_FLOOR = ['rug', 'cushion', 'plant', 'lamp', 'desk', 'bench', 'pond'];

  let lastBuilt = [];

  /** 生成整个世界；fresh = 这次新建成、要播放入场动画的物件 id */
  function scene(built, fresh) {
    const has = (id) => built.indexOf(id) >= 0;
    const grp = (id) => `hut-item hut-${id}${fresh === id ? ' new' : ''}`;
    // 扩建件（bay / yard）没有独立图形，它们的影响是「多出一段房间」，所以这里跳过没有 SVG 的 id
    const pick = (ids) => ids.filter(id => has(id) && ITEM_SVG[id]).map(id => ITEM_SVG[id](grp(id), id)).join('');
    const zones = zonesFor(built);
    const W = worldWidth(zones);
    return `<svg viewBox="0 0 ${W} 250" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
  ${room()}
  ${zones.indexOf('bay') >= 0 ? bayZone() : ''}
  ${zones.indexOf('yard') >= 0 ? yardZone() : ''}
  ${pick(BEHIND_FLOOR)}
  ${pick(FRONT_FLOOR)}
  <!-- 季节的室内光色：一层很淡的色调，随季节换色，不改变任何结构 -->
  <rect class="hut-amb" x="0" y="0" width="${W}" height="250" pointer-events="none"/>
  <rect class="hut-vig" x="0" y="0" width="${W}" height="250" pointer-events="none"/>
</svg>`;
  }

  /**
   * 渲染到容器，并返回这次的世界信息（宽度 / 分区 / 宠物落点），
   * app.js 用它在舞台上设置滚动范围与宠物的落点百分比。
   * 相比上次渲染新增的物件自动播放入场动画。
   * @param {HTMLElement} el
   * @param {string[]} built 已建成物件 id（按建造顺序）
   */
  function render(el, built) {
    const ids = Array.isArray(built) ? built.filter(x => typeof x === 'string') : [];
    const zones = zonesFor(ids);
    const world = worldWidth(zones);
    if (el) {
      const added = ids.filter(id => ITEM_SVG[id] && lastBuilt.indexOf(id) < 0);
      el.innerHTML = scene(ids, added.length ? added[0] : null);
    }
    lastBuilt = ids.slice();
    return {
      world, zones,
      boxes: ZONES.filter(z => zones.indexOf(z.id) >= 0).map(z => ({ id: z.id, x: z.x, w: z.w })),
      spots: SPOTS
    };
  }

  return { render, zonesFor, worldWidth, ZONES, SPOTS };
})();
