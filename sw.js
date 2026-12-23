/*
 * Офлайн-режим: после первого открытия по http(s) тренажёр работает без интернета.
 * Список файлов обновляет tools/update-sw.js. При открытии index.html
 * как файла (file://) сервис-воркер не используется.
 */
'use strict';

var VERSION = 'nevedus-2.3.1';
var ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'img/icon.svg',
  'img/apple-touch-icon.png',
  'css/tokens.css',
  'css/shell.css',
  'css/trainer.css',
  'css/apps.css',
  'css/fakepages.css',
  'css/feedback.css',
  'css/compact.css',
  'css/print.css',
  'js/config.js',
  'js/core/icons.js',
  'js/core/util.js',
  'js/core/store.js',
  'js/core/audio.js',
  'js/core/motion.js',
  'js/vendor/qrcode.js',
  'js/data/techniques.js',
  'js/data/scenarios/01-boss.js',
  'js/data/scenarios/02-bank-call.js',
  'js/data/scenarios/03-prize-site.js',
  'js/data/scenarios/04-vote.js',
  'js/data/scenarios/05-classifieds.js',
  'js/data/scenarios/06-dropper.js',
  'js/data/scenarios/07-mom.js',
  'js/data/scenarios/08-operator.js',
  'js/data/scenarios/09-courier.js',
  'js/data/scenarios/10-exam.js',
  'js/data/scenarios/11-skins.js',
  'js/data/scenarios/12-gift.js',
  'js/data/scenarios/13-mistake.js',
  'js/data/scenarios/14-nfc.js',
  'js/data/scenarios/15-real.js',
  'js/data/scenarios/16-qr.js',
  'js/data/scenarios/17-official-call.js',
  'js/data/scenarios/18-invest.js',
  'js/data/scenarios/19-refund.js',
  'js/data/blitz.js',
  'js/data/day.js',
  'js/data/voice-clips.js',
  'js/data/recommendations.js',
  'js/phone/phone.js',
  'js/apps/chat.js',
  'js/apps/call.js',
  'js/apps/browser.js',
  'js/engine/content.js',
  'js/engine/feed.js',
  'js/engine/marks.js',
  'js/engine/dock.js',
  'js/engine/feedback.js',
  'js/engine/hunt.js',
  'js/engine/scoring.js',
  'js/engine/engine.js',
  'js/screens/ui.js',
  'js/screens/start.js',
  'js/screens/map.js',
  'js/screens/briefing.js',
  'js/screens/blitz.js',
  'js/screens/results.js',
  'js/screens/library.js',
  'js/screens/more.js',
  'js/screens/extras.js',
  'js/screens/practice.js',
  'js/screens/day.js',
  'js/main.js',
  'fonts/caveat-cyrillic-600-normal.woff2',
  'fonts/caveat-cyrillic-700-normal.woff2',
  'fonts/caveat-latin-600-normal.woff2',
  'fonts/caveat-latin-700-normal.woff2',
  'fonts/golos-text-cyrillic-400-normal.woff2',
  'fonts/golos-text-cyrillic-500-normal.woff2',
  'fonts/golos-text-cyrillic-600-normal.woff2',
  'fonts/golos-text-cyrillic-700-normal.woff2',
  'fonts/golos-text-latin-400-normal.woff2',
  'fonts/golos-text-latin-500-normal.woff2',
  'fonts/golos-text-latin-600-normal.woff2',
  'fonts/golos-text-latin-700-normal.woff2',
  'fonts/roboto-cyrillic-400-normal.woff2',
  'fonts/roboto-cyrillic-500-normal.woff2',
  'fonts/roboto-cyrillic-700-normal.woff2',
  'fonts/roboto-latin-400-normal.woff2',
  'fonts/roboto-latin-500-normal.woff2',
  'fonts/roboto-latin-700-normal.woff2',
  'fonts/unbounded-cyrillic-600-normal.woff2',
  'fonts/unbounded-cyrillic-800-normal.woff2',
  'fonts/unbounded-latin-600-normal.woff2',
  'fonts/unbounded-latin-800-normal.woff2',
  'img/icon-192.png',
  'img/icon-512.png',
  'img/icon-maskable-512.png',
  'img/wall.svg',
  'audio/voice/03456145.mp3',
  'audio/voice/04e5738c.mp3',
  'audio/voice/05d5d47b.mp3',
  'audio/voice/07c93a73.mp3',
  'audio/voice/0897554c.mp3',
  'audio/voice/08fffe01.mp3',
  'audio/voice/09277461.mp3',
  'audio/voice/0c410ca6.mp3',
  'audio/voice/0c78b8c4.mp3',
  'audio/voice/12f9cacf.mp3',
  'audio/voice/1355ea61.mp3',
  'audio/voice/13bf3893.mp3',
  'audio/voice/14d0bfde.mp3',
  'audio/voice/1bbf6384.mp3',
  'audio/voice/1f8857a7.mp3',
  'audio/voice/2752eeac.mp3',
  'audio/voice/2c3ab7bf.mp3',
  'audio/voice/34ab35a7.mp3',
  'audio/voice/35fd9688.mp3',
  'audio/voice/3a7369e5.mp3',
  'audio/voice/3d6e2b44.mp3',
  'audio/voice/3fd3bd2a.mp3',
  'audio/voice/41b363e3.mp3',
  'audio/voice/45990ab1.mp3',
  'audio/voice/46aee42a.mp3',
  'audio/voice/4a21a1dd.mp3',
  'audio/voice/4a809395.mp3',
  'audio/voice/4ca22509.mp3',
  'audio/voice/5030d0b8.mp3',
  'audio/voice/50eb2130.mp3',
  'audio/voice/535ec415.mp3',
  'audio/voice/54adbb8f.mp3',
  'audio/voice/54ee2d5e.mp3',
  'audio/voice/557a9aa1.mp3',
  'audio/voice/5ab0384a.mp3',
  'audio/voice/5ade105e.mp3',
  'audio/voice/5bd0f60e.mp3',
  'audio/voice/5ed4e81f.mp3',
  'audio/voice/61b60b1d.mp3',
  'audio/voice/638b9059.mp3',
  'audio/voice/63a6c4d3.mp3',
  'audio/voice/67827672.mp3',
  'audio/voice/6945ede3.mp3',
  'audio/voice/6b2d7471.mp3',
  'audio/voice/6b5feddf.mp3',
  'audio/voice/6e46b2e6.mp3',
  'audio/voice/6f276175.mp3',
  'audio/voice/7791d560.mp3',
  'audio/voice/786cba6e.mp3',
  'audio/voice/7eda0b5d.mp3',
  'audio/voice/85637950.mp3',
  'audio/voice/85d26aa9.mp3',
  'audio/voice/89952207.mp3',
  'audio/voice/8dcb8e22.mp3',
  'audio/voice/8e607035.mp3',
  'audio/voice/8fa71126.mp3',
  'audio/voice/932054e4.mp3',
  'audio/voice/95dda2ab.mp3',
  'audio/voice/9770a8b3.mp3',
  'audio/voice/9875aac8.mp3',
  'audio/voice/98b288ea.mp3',
  'audio/voice/99462931.mp3',
  'audio/voice/9a9c041e.mp3',
  'audio/voice/9e4eace3.mp3',
  'audio/voice/a12b589c.mp3',
  'audio/voice/a1ddd1fb.mp3',
  'audio/voice/a22ea548.mp3',
  'audio/voice/a5d52005.mp3',
  'audio/voice/a88a05b3.mp3',
  'audio/voice/a8eb6ebd.mp3',
  'audio/voice/aa6cfdd8.mp3',
  'audio/voice/ad0c04df.mp3',
  'audio/voice/adfc2242.mp3',
  'audio/voice/b3fb5034.mp3',
  'audio/voice/b61f7229.mp3',
  'audio/voice/b854857c.mp3',
  'audio/voice/c11312df.mp3',
  'audio/voice/c3baf297.mp3',
  'audio/voice/c3bbdbd8.mp3',
  'audio/voice/c64a4985.mp3',
  'audio/voice/c708bc28.mp3',
  'audio/voice/c7ce0dd7.mp3',
  'audio/voice/d33efd1b.mp3',
  'audio/voice/d4242bd3.mp3',
  'audio/voice/da973545.mp3',
  'audio/voice/db5c915a.mp3',
  'audio/voice/dce032f3.mp3',
  'audio/voice/dd6cc824.mp3',
  'audio/voice/e0ba8f5a.mp3',
  'audio/voice/e33c26c2.mp3',
  'audio/voice/e5afc7fa.mp3',
  'audio/voice/e6bf12d9.mp3',
  'audio/voice/e8e95064.mp3',
  'audio/voice/ece9aedc.mp3',
  'audio/voice/f0cdf5cb.mp3',
  'audio/voice/f589acf8.mp3',
  'audio/voice/f5a373b2.mp3',
  'audio/voice/f61b4428.mp3',
  'audio/voice/fd6c54e7.mp3',
  'audio/voice/fe1bca4a.mp3'
];

/* Браузер 10 минут отдаёт файлы сайта из своего кэша. Без сверки с сервером
   прежние файлы сохранились бы здесь под номером новой версии. */
function fresh(url) { return new Request(url, { cache: 'no-cache' }); }

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ASSETS.map(fresh)); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  /* Настройки (автор, школа, адрес) правят после публикации: сначала сеть, кэш — только без интернета */
  if (/\/js\/config\.js$/.test(new URL(req.url).pathname)) {
    e.respondWith(fetch(fresh(req.url)).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return caches.match(req, { ignoreSearch: true }); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      if (req.mode === 'navigate') return caches.match('index.html');
      return Response.error();
    });
  }));
});
