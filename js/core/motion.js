/*
 * Движение: короткие анимации на Web Animations API.
 * Правило одно — никто не ждёт: содержимое читается и кнопки
 * работают сразу, анимация идёт поверх и заканчивается за полсекунды.
 * При «уменьшении движения» в системе всё появляется мгновенно.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /** Пружина как кривая CSS linear(): k — жёсткость, c — затухание */
  function spring(k, c) {
    var hasLinear = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)');
    if (!hasLinear) return { easing: 'cubic-bezier(.2, .8, .2, 1)', duration: 420 };
    var w = Math.sqrt(k), z = c / (2 * w), q = w * Math.sqrt(Math.max(1e-4, 1 - z * z)), d = 6 / (z * w), p = [];
    for (var i = 0; i <= 50; i++) {
      var t = d * i / 50;
      p.push((1 - Math.exp(-z * w * t) * (Math.cos(q * t) + z * w / q * Math.sin(q * t))).toFixed(4));
    }
    p[50] = '1';
    return { easing: 'linear(' + p.join(',') + ')', duration: d * 1000 };
  }

  var M = {
    /** мягкая пружина с едва заметной отдачей */
    SOFT: spring(260, 26),
    /** спокойное торможение без отдачи: сообщения и раскрытие карточек */
    CALM: { easing: 'cubic-bezier(.22, .7, .2, 1)', duration: 520 },

    off: function () { return U.reducedMotion() || !Element.prototype.animate; },

    /** Запустить анимацию. Возвращает Promise, который выполнится в любом случае */
    run: function (el, frames, opts) {
      if (!el || M.off()) return Promise.resolve();
      var a = el.animate(frames, Object.assign({ fill: 'backwards', easing: M.CALM.easing, duration: 320 }, opts));
      return a.finished.then(function () {}, function () { /* элемент убрали раньше */ });
    },

    /** Где последний раз нажали: отсюда растекается цвет оценки */
    point: null,
    from: function (el) {
      var r = el.getBoundingClientRect();
      M.point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },

    /** Залить элемент его цветом из точки последнего нажатия */
    flood: function (el) {
      if (M.off()) return Promise.resolve();
      var r = el.getBoundingClientRect();
      var p = M.point || { x: r.left + r.width / 2, y: r.bottom - 60 };
      var x = p.x - r.left, y = p.y - r.top;
      var far = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      return M.run(el, [
        { clipPath: 'circle(28px at ' + x + 'px ' + y + 'px)' },
        { clipPath: 'circle(' + Math.ceil(far) + 'px at ' + x + 'px ' + y + 'px)' }
      ], { duration: 420, easing: 'cubic-bezier(.3, 0, .2, 1)' });
    },

    /** Запуск: приложение раскрывается из своего значка, блоки мягко встают на места */
    launch: function () {
      var screen = document.getElementById('screen');
      var view = document.querySelector('#stage .view');
      if (!screen || !view || M.off()) return;
      var R = screen.getBoundingClientRect(), size = 76;
      var home = U.h('div', { class: 'launch', 'aria-hidden': 'true', html: NV.phone.WALL },
        U.h('img', { class: 'launch-ic', src: 'img/icon.svg', alt: '' }));
      screen.insertBefore(home, screen.firstChild);
      var y = (R.height - size) / 2, x = (R.width - size) / 2;
      M.run(view, [
        { opacity: 0, clipPath: 'inset(' + y + 'px ' + x + 'px round 20px)' },
        { opacity: 1, offset: 0.16 },
        { opacity: 1, clipPath: 'inset(0px 0px round 36px)' }
      ], Object.assign({ delay: 90 }, M.SOFT)).then(function () { home.remove(); });
      var blocks = U.$$('.tv-body > *', view).slice(0, 7).concat(U.$$('.tv-cta', view));
      blocks.forEach(function (b, i) {
        M.run(b, [{ transform: 'translateY(' + (14 + i * 5) + 'px)' }, { transform: 'none' }], Object.assign({ delay: 120 }, M.SOFT));
      });
    }
  };

  document.addEventListener('pointerdown', function (e) { M.point = { x: e.clientX, y: e.clientY }; }, true);

  NV.motion = M;
})(window.NV = window.NV || {});
