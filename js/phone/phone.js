/*
 * «Операционная система» телефона: часы в статус-баре, экран блокировки
 * с уведомлением, всплывающие баннеры, цвет статус-бара.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /* Иконки «приложений» в уведомлениях: цвет плашки + значок */
  var APPS = {
    messenger: { name: 'Мессенджер', bg: '#2E8B9A', icon: 'message' },
    sms: { name: 'Сообщения', bg: '#34A853', icon: 'sms' },
    phone: { name: 'Телефон', bg: '#34A853', icon: 'phone' },
    market: { name: 'Барахолка', bg: '#7A4FD6', icon: 'tag' },
    bank: { name: 'Галактика Банк', bg: '#3B2C8F', icon: 'bank' },
    jobs: { name: 'Мессенджер', bg: '#2E8B9A', icon: 'message' }
  };

  var P = {};

  P.appIcon = function (app, size) {
    var a = APPS[app] || APPS.messenger;
    return '<span class="app-ic" style="background:' + a.bg + ';width:' + (size || 38) + 'px;height:' + (size || 38) + 'px">' + NV.icon(a.icon) + '</span>';
  };
  P.appName = function (app) { return (APPS[app] || APPS.messenger).name; };

  P.setStatusBar = function (mode) {
    var screen = document.getElementById('screen');
    if (screen) screen.setAttribute('data-sb', mode || 'dark');
  };

  P.startClock = function () {
    var el = document.getElementById('sbTime');
    var tick = function () { if (el) el.textContent = U.fmtClock(); };
    tick();
    setInterval(tick, 15000);
  };

  /**
   * Экран блокировки с уведомлением. Возвращает Promise,
   * который выполняется, когда пользователь откроет уведомление.
   * n = { app, from, text, time }
   */
  P.lockscreen = function (host, n) {
    return new Promise(function (resolve) {
      P.setStatusBar('light');
      var card = U.h('button', { class: 'ls-note', type: 'button', 'aria-label': 'Открыть уведомление: ' + n.from },
        U.h('span', { class: 'ls-note-ic', html: P.appIcon(n.app, 38) }),
        U.h('span', { class: 'ls-note-body' },
          U.h('span', { class: 'ls-note-top' },
            U.h('span', { class: 'ls-note-from', text: n.from }),
            U.h('span', { class: 'ls-note-time', text: n.time || 'сейчас' })
          ),
          U.h('span', { class: 'ls-note-text', text: U.plain(n.text) })
        )
      );
      var view = U.h('div', { class: 'lockscreen' },
        U.h('div', { class: 'ls-wall', 'aria-hidden': 'true' }),
        U.h('div', { class: 'ls-head' },
          U.h('div', { class: 'ls-lock', html: NV.icon('lock') }),
          U.h('div', { class: 'ls-date', text: U.fmtDateLong(n.date ? new Date(n.date) : new Date()) }),
          U.h('div', { class: 'ls-time', text: n.clock || U.fmtClock() })
        ),
        U.h('div', { class: 'ls-notes' }, card),
        U.h('div', { class: 'ls-foot', 'aria-hidden': 'true' },
          U.h('span', { class: 'ls-btn', html: NV.icon('flashlight') }),
          U.h('p', { class: 'ls-hint', text: 'Нажмите на уведомление' }),
          U.h('span', { class: 'ls-btn', html: NV.icon('camera') }))
      );
      host.appendChild(view);
      setTimeout(function () {
        card.classList.add('in');
        if (n.app === 'sms') NV.audio.sms(); else NV.audio.ping();
        NV.audio.vibrate([150]);
      }, 450 * (U.reducedMotion() ? 0 : 1));
      card.addEventListener('click', function () {
        NV.audio.unlock();
        view.classList.add('unlock');
        setTimeout(function () { view.remove(); resolve(); }, U.reducedMotion() ? 0 : 320);
      }, { once: true });
      setTimeout(function () { card.focus({ preventScroll: true }); }, 500);
    });
  };

  /**
   * Баннер-уведомление поверх текущего экрана.
   * n = { app, from, text, flag, persist }
   * Возвращает элемент баннера (он остаётся, пока его не уберут, если persist).
   */
  P.banner = function (host, n) {
    var el = U.h('div', { class: 'banner', role: 'status' },
      U.h('span', { class: 'banner-ic', html: P.appIcon(n.app, 30) }),
      U.h('span', { class: 'banner-body' },
        U.h('span', { class: 'banner-top' },
          U.h('b', { text: n.from }),
          U.h('span', { text: 'сейчас' })
        ),
        U.h('span', { class: 'banner-text', html: U.rich(n.text) })
      )
    );
    if (n.flag) el.setAttribute('data-flag', n.flag);
    host.appendChild(el);
    if (n.app === 'sms') NV.audio.sms(); else NV.audio.ping();
    requestAnimationFrame(function () { el.classList.add('in'); });
    if (!n.persist) setTimeout(function () { el.classList.remove('in'); setTimeout(function () { el.remove(); }, 400); }, 4200);
    return el;
  };

  NV.phone = P;
})(window.NV = window.NV || {});
