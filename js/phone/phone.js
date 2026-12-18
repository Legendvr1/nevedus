/*
 * «Операционная система» телефона (Android): часы в статус-баре,
 * экран блокировки с уведомлениями, всплывающие уведомления,
 * цвет статус-бара и строка тренажёра над телефоном.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /* Приложения в уведомлениях: цвет значка + иконка */
  var APPS = {
    messenger: { name: 'Мессенджер', bg: '#2A8597', icon: 'message' },
    sms: { name: 'Сообщения', bg: '#1A73E8', icon: 'sms' },
    phone: { name: 'Телефон', bg: '#188038', icon: 'phone' },
    market: { name: 'Барахолка', bg: '#6E44D4', icon: 'tag' },
    bank: { name: 'Галактика Банк', bg: '#3B2C8F', icon: 'bank' },
    jobs: { name: 'Мессенджер', bg: '#2A8597', icon: 'message' },
    shop: { name: 'ВсёТут', bg: '#D0402B', icon: 'bag' },
    gos: { name: 'Госпортал', bg: '#1F5FB4', icon: 'badge' },
    mail: { name: 'Почта', bg: '#C5221F', icon: 'mail' },
    game: { name: 'Игровой клуб', bg: '#4C5BD4', icon: 'gamepad' },
    school: { name: 'Электронный дневник', bg: '#0F7B6C', icon: 'grad' },
    calendar: { name: 'Календарь', bg: '#1A73E8', icon: 'calendar' },
    delivery: { name: 'Доставка', bg: '#E37400', icon: 'package' },
    system: { name: 'Система', bg: '#5F6368', icon: 'settings' }
  };

  var P = {};
  P.APPS = APPS;

  P.appIcon = function (app, size) {
    var a = APPS[app] || APPS.messenger;
    var s = size || 38;
    return '<span class="app-ic" style="background:' + a.bg + ';width:' + s + 'px;height:' + s + 'px">' + NV.icon(a.icon) + '</span>';
  };
  P.appName = function (app) { return (APPS[app] || APPS.messenger).name; };

  P.setStatusBar = function (mode) {
    var screen = document.getElementById('screen');
    if (screen) screen.setAttribute('data-sb', mode || 'dark');
  };

  /* ---------- Часы ----------
     Вне ситуаций — настоящее время. В ситуации — время из её сюжета,
     которое идёт дальше само. */
  var clockBase = null; // { h, m, at }
  function nowText() {
    if (!clockBase) return U.fmtClock();
    var mins = clockBase.h * 60 + clockBase.m + Math.floor((Date.now() - clockBase.at) / 60000);
    mins = ((mins % 1440) + 1440) % 1440;
    return Math.floor(mins / 60) + ':' + U.pad(mins % 60);
  }
  P.now = nowText;
  P.setClock = function (text) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(text || '');
    clockBase = m ? { h: +m[1], m: +m[2], at: Date.now() } : null;
    var el = document.getElementById('sbTime');
    if (el) el.textContent = nowText();
  };
  P.startClock = function () {
    var el = document.getElementById('sbTime');
    var tick = function () { if (el) el.textContent = nowText(); };
    tick();
    setInterval(tick, 5000);
  };

  /* ---------- Строка тренажёра над телефоном ---------- */
  P.trainerBar = function (o) {
    var bar = document.getElementById('trainerBar');
    if (!bar) return;
    if (!o) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.innerHTML = '';
    var exit = U.h('button', { class: 'tb-btn', type: 'button', html: NV.icon('x') + '<span>' + (o.exitLabel || 'Выйти') + '</span>' });
    exit.addEventListener('click', o.onExit);
    bar.appendChild(U.h('span', { class: 'tb-t' },
      U.h('span', { class: 'tb-n', text: o.label }),
      U.h('span', { class: 'tb-name', text: o.title })));
    bar.appendChild(exit);
    bar.hidden = false;
  };

  /** Карточка уведомления в стиле Android */
  function noteCard(tag, n, cls) {
    var head = U.h('span', { class: 'nt-head' },
      U.h('span', { class: 'nt-ic', html: P.appIcon(n.app, 18) }),
      U.h('span', { class: 'nt-app', text: n.appName || P.appName(n.app) }),
      U.h('span', { class: 'nt-time', text: '• ' + (n.time || 'сейчас') }));
    var body = U.h('span', { class: 'nt-body' },
      U.h('span', { class: 'nt-from', text: n.from }),
      U.h('span', { class: 'nt-text', html: n.rich ? U.rich(n.text) : U.esc(U.plain(n.text)) }));
    var el = U.h(tag, { class: 'nt ' + (cls || '') }, head, body);
    if (tag === 'button') el.type = 'button';
    return el;
  }
  P.noteCard = noteCard;

  /** Экран блокировки без уведомлений (основа для «Обычного дня») */
  P.lockView = function (o) {
    o = o || {};
    var timeEl = U.h('div', { class: 'ls-time', text: o.clock || nowText() });
    var dateEl = U.h('div', { class: 'ls-date', text: U.fmtDateShort(o.date ? new Date(o.date) : new Date()) });
    var notes = U.h('div', { class: 'ls-notes' });
    var hint = U.h('p', { class: 'ls-hint', text: o.hint || 'Нажмите на уведомление, чтобы открыть' });
    var view = U.h('div', { class: 'lockscreen' },
      U.h('div', { class: 'ls-head' }, timeEl, dateEl),
      notes,
      U.h('div', { class: 'ls-foot', 'aria-hidden': 'true' },
        U.h('span', { class: 'ls-btn', html: NV.icon('phone') }),
        U.h('span', { class: 'ls-lock' }, U.h('span', { html: NV.icon('fingerprint') }), hint),
        U.h('span', { class: 'ls-btn', html: NV.icon('camera') })));
    return { el: view, notes: notes, time: timeEl, hint: hint };
  };

  /**
   * Экран блокировки с уведомлением. Возвращает Promise,
   * который выполняется, когда пользователь откроет уведомление.
   * n = { app, from, text, time, clock }
   */
  P.lockscreen = function (host, n) {
    return new Promise(function (resolve) {
      P.setStatusBar('light');
      if (n.clock) P.setClock(n.clock);
      var ls = P.lockView({ clock: n.clock, date: n.date });
      var card = noteCard('button', n, 'ls-note');
      card.setAttribute('aria-label', 'Открыть уведомление: ' + n.from);
      ls.notes.appendChild(card);
      host.appendChild(ls.el);
      setTimeout(function () {
        card.classList.add('in');
        if (n.app === 'sms') NV.audio.sms(); else NV.audio.ping();
        NV.audio.vibrate([150]);
      }, 450 * (U.reducedMotion() ? 0 : 1));
      card.addEventListener('click', function () {
        NV.audio.unlock();
        ls.el.classList.add('unlock');
        setTimeout(function () { ls.el.remove(); resolve(); }, U.reducedMotion() ? 0 : 300);
      }, { once: true });
      setTimeout(function () { card.focus({ preventScroll: true }); }, 500);
    });
  };

  /**
   * Всплывающее уведомление поверх текущего экрана.
   * n = { app, from, text, flag, persist }
   */
  P.banner = function (host, n) {
    var el = noteCard('div', Object.assign({ rich: true }, n), 'banner');
    el.setAttribute('role', 'status');
    if (n.flag) el.setAttribute('data-flag', n.flag);
    host.appendChild(el);
    if (n.app === 'sms') NV.audio.sms(); else NV.audio.ping();
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('in'); }); });
    if (!n.persist) setTimeout(function () { el.classList.remove('in'); setTimeout(function () { el.remove(); }, 400); }, 4200);
    return el;
  };

  NV.phone = P;
})(window.NV = window.NV || {});
