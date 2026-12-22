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
    messenger: { name: 'Мессенджер', bg: '#2A8597', icon: 'message', conv: true },
    sms: { name: 'Сообщения', bg: '#1A73E8', icon: 'sms', conv: true },
    phone: { name: 'Телефон', bg: '#188038', icon: 'phone' },
    market: { name: 'Барахолка', bg: '#6E44D4', icon: 'tag', conv: true },
    bank: { name: 'Галактика Банк', bg: '#3B2C8F', icon: 'bank' },
    jobs: { name: 'Мессенджер', bg: '#2A8597', icon: 'message', conv: true },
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

  /* Аватар отправителя: такой же, как в самой переписке (contact), иначе инициалы
     или силуэт для номера телефона */
  function avatar(from, size, contact) {
    var name = U.plain(from || '');
    var c = contact && contact.name && contact.name.split(' ')[0] === name.split(' ')[0] ? contact : null;
    if (c) {
      return '<span class="nt-face" style="background:' + (c.color || U.avatarColor(c.name)) + ';width:' + size + 'px;height:' + size + 'px">' +
        (c.icon ? NV.icon(c.icon) : '<b>' + U.esc(c.initials || U.initials(c.name)) + '</b>') + '</span>';
    }
    var isNum = /^[+\d(]/.test(name);
    var letters = isNum ? '' : name.replace(/[«»"]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
    var bg = isNum ? '#8E918F' : U.avatarColor(name);
    return '<span class="nt-face" style="background:' + bg + ';width:' + size + 'px;height:' + size + 'px">' +
      (isNum || !letters ? NV.icon('user') : '<b>' + U.esc(letters) + '</b>') + '</span>';
  }

  /**
   * Карточка уведомления в стиле Android 14. Переписка (мессенджер, СМС,
   * чат объявлений) — с аватаром отправителя и значком приложения на нём,
   * остальное — со значком и названием приложения в заголовке.
   */
  function noteCard(tag, n, cls) {
    var A = APPS[n.app] || APPS.messenger;
    var appName = n.appName || A.name;
    var time = n.time || 'сейчас';
    var text = U.h('span', { class: 'nt-text', html: U.rich(n.rich ? n.text : U.plain(n.text)) });
    var exp = U.h('span', { class: 'nt-exp', 'aria-hidden': 'true', html: NV.icon('chevdown') });
    var el;
    if (A.conv) {
      el = U.h(tag, { class: 'nt nt-conv ' + (cls || '') },
        U.h('span', { class: 'nt-av', 'aria-hidden': 'true', html: avatar(n.from, 40, n.contact) + '<span class="nt-badge">' + P.appIcon(n.app, 18) + '</span>' }),
        U.h('span', { class: 'nt-main' },
          U.h('span', { class: 'nt-top' },
            U.h('span', { class: 'nt-from', text: n.from }),
            U.h('span', { class: 'nt-time', text: time })),
          text),
        exp);
    } else {
      el = U.h(tag, { class: 'nt nt-app-style ' + (cls || '') },
        U.h('span', { class: 'nt-head' },
          U.h('span', { class: 'nt-ic', html: P.appIcon(n.app, 20) }),
          U.h('span', { class: 'nt-app', text: appName, style: 'color:' + A.bg }),
          U.h('span', { class: 'nt-time', text: '• ' + time })),
        U.h('span', { class: 'nt-body' },
          U.h('span', { class: 'nt-from', text: n.from }),
          text),
        exp);
    }
    if (tag === 'button') el.type = 'button';
    return el;
  }
  P.noteCard = noteCard;

  /* Старые уведомления, которые уже лежали на экране: среди них и приходит
     новое — как в жизни, подозрительное теряется среди обычного. */
  var OLDER = {
    teen: [
      { app: 'school', from: 'Новая оценка', text: 'История: 5. Учитель: Морозова И. В.', time: '2 ч' },
      { app: 'calendar', from: 'Секция по плаванию', text: 'Завтра, 17:30–19:00', time: '3 ч' },
      { app: 'game', from: 'Игровой клуб', text: 'Друг Тёма сейчас в сети', time: '25 мин.' },
      { app: 'system', from: 'Обновления', text: 'Обновлено приложений: 3', time: '5 ч' }
    ],
    adult: [
      { app: 'calendar', from: 'Созвон с отделом', text: 'Завтра, 10:00–10:30', time: '2 ч' },
      { app: 'mail', from: 'Ольга Петрова', text: 'Отчёт за неделю — во вложении', time: '1 ч' },
      { app: 'system', from: 'Обновления', text: 'Обновлено приложений: 3', time: '5 ч' },
      { app: 'school', from: 'Электронный дневник', text: 'Родительское собрание в четверг, 18:30', time: '4 ч' }
    ]
  };
  var WALL = '<svg class="ls-wall" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
    '<rect width="390" height="844" fill="var(--w0)"/>' +
    '<path fill="var(--w1)" d="M0 520C60 470 120 455 190 492S320 540 390 498V844H0Z"/>' +
    '<path fill="var(--w2)" d="M0 600C70 560 150 548 220 585S340 640 390 606V844H0Z"/>' +
    '<path fill="var(--w3)" d="M0 690C80 650 140 640 210 672S330 730 390 700V844H0Z"/>' +
    '<path fill="var(--w4)" d="M0 772C90 742 170 736 250 760S350 792 390 780V844H0Z"/>' +
    '</svg>';

  P.WALL = WALL;

  /**
   * Экран блокировки. o = { clock, date, older: false — без старых
   * уведомлений, hint }
   */
  P.lockView = function (o) {
    o = o || {};
    var h = parseInt(String(o.clock || nowText()).split(':')[0], 10);
    var night = isNaN(h) || h < 7 || h >= 18;
    var timeEl = U.h('div', { class: 'ls-time', text: o.clock || nowText() });
    var dateEl = U.h('div', { class: 'ls-date' },
      U.h('span', { text: U.fmtDateShort(o.date ? new Date(o.date) : new Date()) }),
      U.h('span', { class: 'ls-weather', html: NV.icon(night ? 'cloud' : 'cloudsun') + '<span>−3 °C</span>' }));
    var notes = U.h('div', { class: 'ls-notes' });
    var aud = NV.data && NV.data.audience ? NV.data.audience() : 'adult';
    var older = o.older === false ? [] : (OLDER[aud] || OLDER.adult);
    var shelf = null;
    if (older.length) {
      older.slice(0, 2).forEach(function (n) { notes.appendChild(noteCard('div', n, 'ls-old')); });
      shelf = U.h('div', { class: 'ls-shelf', 'aria-hidden': 'true' });
      older.slice(2).forEach(function (n) { shelf.insertAdjacentHTML('beforeend', '<span>' + NV.icon((APPS[n.app] || APPS.system).icon) + '</span>'); });
    }
    var hint = U.h('p', { class: 'ls-hint', text: o.hint || 'Проведите вверх, чтобы открыть' });
    var finger = U.h('span', { class: 'ls-finger', html: NV.icon('fingerprint') });
    var view = U.h('div', { class: 'lockscreen ' + (night ? 'ls-night' : 'ls-day') },
      U.h('div', { class: 'ls-bg', html: WALL }),
      U.h('span', { class: 'ls-padlock', 'aria-hidden': 'true', html: NV.icon('lock') }),
      U.h('div', { class: 'ls-head' }, timeEl, dateEl),
      notes,
      shelf,
      U.h('div', { class: 'ls-foot', 'aria-hidden': 'true' },
        U.h('span', { class: 'ls-btn', html: NV.icon('flashlight') }),
        U.h('span', { class: 'ls-lock' }, finger, hint),
        U.h('span', { class: 'ls-btn', html: NV.icon('camera') })));

    /* свайп вверх по экрану открывает самое новое уведомление */
    var sy = null;
    view.addEventListener('pointerdown', function (e) { if (!e.target.closest('.nt')) sy = e.clientY; });
    view.addEventListener('pointerup', function (e) {
      if (sy !== null && sy - e.clientY > 60) {
        var card = notes.querySelector('.ls-note.in');
        if (card) card.click();
      }
      sy = null;
    });
    /* в течение дня старые уведомления стареют: «2 ч» → «9 ч» */
    function age(hours) {
      U.$$('.ls-old .nt-time', notes).forEach(function (t, i) { t.textContent = '• ' + (parseInt(older[i].time, 10) + hours) + '\u00A0ч'; });
    }
    return { el: view, notes: notes, time: timeEl, hint: hint, age: age, shelf: shelf, old: U.$$('.ls-old', notes) };
  };

  /** Не поместилось: сначала убираются значки под списком, потом самые старые уведомления */
  function fit(ls) {
    var over = function () { return ls.notes.scrollHeight > ls.notes.clientHeight + 1; };
    ls.old.forEach(function (el) { ls.notes.appendChild(el); });
    if (ls.shelf) ls.shelf.hidden = false;
    if (ls.shelf && over()) ls.shelf.hidden = true;
    for (var i = ls.old.length; i-- && over();) ls.old[i].remove();
  }

  /**
   * Новое уведомление плавно опускается сверху, а старые
   * уступают ему место: без рывка и без отдачи.
   */
  P.arrive = function (ls, card) {
    var M = NV.motion;
    var old = U.$$('.nt', ls.notes).concat(U.$$('.ls-shelf', ls.el));
    var before = old.map(function (el) { return el.getBoundingClientRect().top; });
    ls.notes.insertBefore(card, ls.notes.firstChild);
    fit(ls);
    card.classList.add('in');
    if (M.off()) return;
    ls.notes.classList.add('moving'); // на время движения список не обрезает карточки
    old.forEach(function (el, i) {
      if (!el.isConnected || el.hidden) return;
      var dy = before[i] - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) M.run(el, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], Object.assign({ delay: i * 30 }, M.CALM));
    });
    M.run(card, [
      { opacity: 0, transform: 'translateY(-46px) scale(.97)' },
      { opacity: 1, transform: 'none' }
    ], Object.assign({ delay: 40 }, M.CALM)).then(function () { ls.notes.classList.remove('moving'); });
  };

  /**
   * Нажали на уведомление: карточка сама раскрывается в приложение.
   * open() создаёт приложение и возвращает его, after() убирает экран блокировки.
   * Promise выполняется почти сразу: переписка наполняется, пока карточка растёт.
   */
  P.openCard = function (ls, card, open, after) {
    var M = NV.motion;
    var r = card.getBoundingClientRect();
    card.classList.add('opening');
    ls.el.classList.add('auth');
    ls.hint.textContent = 'Разблокировано';
    var app = open();
    if (M.off()) { after(); return Promise.resolve(); }
    var el = app.el, H = el.getBoundingClientRect();
    var from = [r.top - H.top, H.right - r.right, H.bottom - r.bottom, r.left - H.left].map(function (v) { return Math.max(0, Math.round(v)) + 'px'; }).join(' ');
    var t = { easing: M.CALM.easing, duration: 460 };
    el.classList.add('app-opening');
    M.run(ls.el, [{ transform: 'none' }, { transform: 'scale(.96)' }], t);
    M.run(el, [
      { opacity: 0, clipPath: 'inset(' + from + ' round 24px)' },
      { opacity: 1, offset: 0.2 },
      { opacity: 1, clipPath: 'inset(0px 0px 0px 0px round 0px)' }
    ], t).then(function () { el.classList.remove('app-opening'); after(); });
    return U.sleep(120);
  };

  /**
   * Экран блокировки с уведомлением. Возвращает Promise,
   * который выполняется, когда пользователь откроет уведомление.
   * n = { app, from, text, time, clock, contact }, open() — создать приложение, в которое оно ведёт
   */
  P.lockscreen = function (host, n, open) {
    return new Promise(function (resolve) {
      P.setStatusBar('lock');
      if (n.clock) P.setClock(n.clock);
      var ls = P.lockView({ clock: n.clock, date: n.date });
      var card = noteCard('button', n, 'ls-note');
      card.setAttribute('aria-label', 'Открыть уведомление: ' + U.plain(n.from));
      host.appendChild(ls.el);
      setTimeout(function () {
        P.arrive(ls, card);
        card.focus({ preventScroll: true });
        if (n.app === 'sms') NV.audio.sms(); else NV.audio.ping();
        NV.audio.vibrate([150]);
      }, 380 * (U.reducedMotion() ? 0 : 1));
      card.addEventListener('click', function () {
        NV.audio.unlock();
        P.openCard(ls, card, open, function () { ls.el.remove(); }).then(resolve);
      }, { once: true });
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
    if (!n.persist) setTimeout(function () { el.classList.remove('in'); setTimeout(function () { el.remove(); }, 560); }, 4200);
    return el;
  };

  NV.phone = P;
})(window.NV = window.NV || {});
