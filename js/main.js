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
    if (foot) foot.textContent = 'Учебно-исследовательский проект, ' + cfg.year + '.';
    var url = U.siteUrl();
    if (url) {
      document.getElementById('deskQrCode').innerHTML = U.qrSvg(url);
      document.getElementById('deskQr').hidden = false;
    }
  }

  /*
   * Ссылки:
   *   #bank            — сразу ситуация (для показа на защите)
   *   #s/bank/adult    — ситуация в версии для взрослого («Проверь родных»)
   *   #a/teen          — тренажёр с выбранным вариантом
   *   #day             — «Обычный день»
   */
  function route() {
    var hash = (location.hash || '').replace('#', '');
    var parts = hash.split('/');
    if (parts.indexOf('big') > 0) NV.store.setting('big', true); // ссылка «Проверь родных» с крупным текстом
    if (parts[0] === 's' && NV.data.byId[parts[1]]) {
      var a = NV.data.AUDIENCES[parts[2]] ? parts[2] : null;
      if (a && !NV.store.get().audience) NV.store.set({ audience: a });
      NV.engine.start(parts[1], { audience: a });
      return;
    }
    if (parts[0] === 'a' && NV.data.AUDIENCES[parts[1]]) {
      if (!NV.store.get().audience) NV.store.set({ audience: parts[1] });
      if (NV.store.get().self === null) NV.screens.start(); else NV.screens.map();
      return;
    }
    if (hash && NV.data.byId[hash]) { NV.engine.start(hash); return; }
    if (hash === 'day') { NV.screens.day(); return; }
    if (hash === 'blitz') { NV.screens.blitz(); return; }
    if (hash === 'results') { NV.screens.results(); return; }
    if (hash === 'library') { NV.screens.library(); return; }
    if (hash === 'codes') { NV.screens.codes(); return; }
    if (NV.store.get().self !== null && NV.store.get().audience) NV.screens.map();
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
    document.documentElement.classList.toggle('big', !!NV.store.setting('big'));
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
