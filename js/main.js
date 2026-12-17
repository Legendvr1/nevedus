/*
 * Точка входа: подготовка данных, часы, QR на «столе», офлайн-режим,
 * первый экран. Поддерживаются ссылки вида index.html#bank — сразу
 * в нужную ситуацию (удобно для показа на защите).
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function prepareData() {
    NV.data.scenarios.sort(function (a, b) { return a.order - b.order; });
    NV.data.byId = {};
    NV.data.scenarios.forEach(function (s) { NV.data.byId[s.id] = s; });
  }

  function desk() {
    var cfg = NV.config;
    var foot = document.getElementById('deskFoot');
    if (foot) foot.textContent = 'Учебно-исследовательский проект, ' + cfg.year + '. Все организации и люди в ситуациях вымышлены.';
    var url = U.siteUrl();
    if (url) {
      document.getElementById('deskQrCode').innerHTML = U.qrSvg(url);
      document.getElementById('deskQr').hidden = false;
    }
  }

  function route() {
    var hash = (location.hash || '').replace('#', '');
    if (hash && NV.data.byId[hash]) { NV.engine.start(hash); return; }
    if (hash === 'blitz') { NV.screens.blitz(); return; }
    if (hash === 'results') { NV.screens.results(); return; }
    if (hash === 'library') { NV.screens.library(); return; }
    if (NV.store.get().self !== null) NV.screens.map();
    else NV.screens.start();
  }

  function offline() {
    if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* офлайн-режим необязателен */ });
    });
  }

  function boot() {
    prepareData();
    NV.ui.init();
    NV.phone.startClock();
    document.documentElement.classList.toggle('fast', !!NV.store.setting('fast'));
    desk();
    offline();
    route();
    window.addEventListener('hashchange', route);
    // первый жест пользователя разрешает звук
    document.addEventListener('pointerdown', function once() { NV.audio.unlock(); document.removeEventListener('pointerdown', once); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.NV = window.NV || {});
