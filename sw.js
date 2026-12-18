/*
 * Офлайн-режим: после первого открытия по http(s) тренажёр работает без интернета.
 * Список файлов обновляет tools/update-sw.js. При открытии index.html
 * как файла (file://) сервис-воркер не используется.
 */
'use strict';

var VERSION = 'nevedus-2.0.0';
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
  'css/print.css',
  'js/config.js',
  'js/core/icons.js',
  'js/core/util.js',
  'js/core/store.js',
  'js/core/audio.js',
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
  'js/data/blitz.js',
  'js/data/day.js',
  'js/data/voice-clips.js',
  'js/data/recommendations.js',
  'js/phone/phone.js',
  'js/apps/chat.js',
  'js/apps/call.js',
  'js/apps/browser.js',
  'js/engine/content.js',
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
  'audio/voice/024ebbe9.mp3',
  'audio/voice/09f5c2f0.mp3',
  'audio/voice/1111e67b.mp3',
  'audio/voice/23828693.mp3',
  'audio/voice/2589b14e.mp3',
  'audio/voice/2bbe59e1.mp3',
  'audio/voice/34718133.mp3',
  'audio/voice/40460cd1.mp3',
  'audio/voice/4291a0c5.mp3',
  'audio/voice/540d58e2.mp3',
  'audio/voice/5678c731.mp3',
  'audio/voice/59c6db20.mp3',
  'audio/voice/65a18490.mp3',
  'audio/voice/691fae8b.mp3',
  'audio/voice/6dccf27d.mp3',
  'audio/voice/6fd47a2c.mp3',
  'audio/voice/75c54a19.mp3',
  'audio/voice/81034eb5.mp3',
  'audio/voice/8762284a.mp3',
  'audio/voice/88f53d43.mp3',
  'audio/voice/90bb0872.mp3',
  'audio/voice/a1b85226.mp3',
  'audio/voice/a4ee9d05.mp3',
  'audio/voice/a890619f.mp3',
  'audio/voice/ac9cd588.mp3',
  'audio/voice/b5688e11.mp3',
  'audio/voice/b9b6b45d.mp3',
  'audio/voice/b9dba532.mp3',
  'audio/voice/d05be73a.mp3',
  'audio/voice/d2000bac.mp3',
  'audio/voice/d2772662.mp3',
  'audio/voice/d921f046.mp3',
  'audio/voice/e0e32024.mp3',
  'audio/voice/e80ecb52.mp3',
  'audio/voice/ea9ef2cf.mp3',
  'audio/voice/ec87ece2.mp3',
  'audio/voice/f1efbc24.mp3',
  'audio/voice/f4a60baf.mp3',
  'audio/voice/f6242df8.mp3',
  'audio/voice/f99df98d.mp3',
  'audio/voice/fa250710.mp3'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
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
    e.respondWith(fetch(req).then(function (res) {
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
