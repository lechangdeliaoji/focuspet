/* ============================================================
 * sw.js — 番茄宠物 FocusPet 的最小 Service Worker
 *
 * 目标只有一个：用浏览器打开时，断网也能打开这一页（真离线）。
 *
 * 策略：网络优先，失败回落缓存
 *   - 在线时永远先用网络的最新文件，同时把新文件回写缓存；
 *   - 断网 / 超时才用缓存里的旧文件；
 *   - 新版本装好立刻 skipWaiting + claim，不会让用户长期卡在旧版本；
 *   - 只拦本站的 GET 请求，不碰任何跨域与写请求。
 *
 * 注意：安卓 App 里页面是 file:///android_asset/www/index.html，
 * 这个协议下浏览器不允许注册 Service Worker，所以 App 内不会走到这里，
 * App 的资源本来就在 APK 内，离线天然成立。
 * ============================================================ */
'use strict';

/* 改版本号 = 换一个新缓存桶，激活时顺手清掉旧桶 */
const CACHE = 'focuspet-v1.1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './i18n.js',
  './pet.js',
  './stats.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

/* 安装：预缓存资源清单。清单里任一文件缺失也不让安装失败（否则永远没有离线能力） */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(ASSETS.map((url) =>
        cache.add(new Request(url, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

/* 激活：删掉旧版本缓存，立刻接管所有页面 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 取文件：网络优先 → 缓存 → 导航兜底到首页 */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit
        || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        .then((hit) => hit || new Response('离线且没有缓存', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })))
  );
});
