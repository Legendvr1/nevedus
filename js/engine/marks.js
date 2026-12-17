/*
 * «Красная ручка»: обводит красные флаги прямо на экране мошенника
 * и подписывает номер, как учитель на полях тетради.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function jitter(v, amp) { return (v + (Math.random() - 0.5) * amp).toFixed(1); }

  /** Неровный овал «от руки» с захлёстом в конце; координаты в пикселях */
  function roughEllipse(W, H) {
    var pts = [
      [10, 55], [4, 20], [35, 4], [55, 5], [86, 7], [98, 30], [96, 52], [94, 82], [62, 97], [40, 95], [14, 93], [2, 72], [8, 45], [11, 30], [22, 16], [37, 10]
    ].map(function (xy) {
      return [jitter(xy[0] * W / 100, Math.min(8, W * 0.05)), jitter(xy[1] * H / 100, Math.min(6, H * 0.06))];
    });
    var c = function (i) { return pts[i].join(' '); };
    return 'M ' + c(0) +
      ' C ' + c(1) + ', ' + c(2) + ', ' + c(3) +
      ' C ' + c(4) + ', ' + c(5) + ', ' + c(6) +
      ' C ' + c(7) + ', ' + c(8) + ', ' + c(9) +
      ' C ' + c(10) + ', ' + c(11) + ', ' + c(12) +
      ' C ' + c(13) + ', ' + c(14) + ', ' + c(15);
  }

  function isInline(el) {
    return el.classList.contains('fl') || window.getComputedStyle(el).display === 'inline';
  }

  var M = {};

  /**
   * Пометить элемент. opts: { dashed: true } — пунктир для пропущенных флагов,
   * delay — задержка начала анимации, мс.
   */
  M.mark = function (el, num, opts) {
    opts = opts || {};
    if (!el || el.classList.contains('pen-marked')) return;
    el.classList.add('pen-marked');
    el.style.setProperty('--pen-delay', (opts.delay || 0) + 'ms');
    if (opts.dashed) el.classList.add('pen-dashed');

    if (isInline(el)) {
      el.classList.add('pen-under');
      el.setAttribute('data-pen-num', num);
      return;
    }
    if (window.getComputedStyle(el).position === 'static') {
      el.classList.add('pen-pos');
    }
    var r = el.getBoundingClientRect();
    var W = Math.round(Math.max(r.width, 24) + 22), H = Math.round(Math.max(r.height, 16) + 18);
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + roughEllipse(W, H) + '" pathLength="1"/></svg>';
    el.appendChild(U.h('span', { class: 'pen-mark', html: svg, 'aria-hidden': 'true' }));
    el.appendChild(U.h('span', { class: 'pen-num', text: String(num), 'aria-hidden': 'true' }));
  };

  M.clear = function (root) {
    if (!root) return;
    U.$$('.pen-mark, .pen-num', root).forEach(function (n) { n.remove(); });
    U.$$('.pen-marked', root).forEach(function (el) {
      el.classList.remove('pen-marked', 'pen-under', 'pen-pos', 'pen-dashed');
      el.removeAttribute('data-pen-num');
      el.style.removeProperty('--pen-delay');
    });
    U.$$('.pen-reserve', root).forEach(function (sc) {
      sc.classList.remove('pen-reserve');
      sc.style.removeProperty('--reserve');
    });
  };

  function scrollParent(el) {
    var p = el.parentElement;
    while (p) {
      var oy = window.getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 2) return p;
      if (oy === 'auto' || oy === 'scroll') return p;
      p = p.parentElement;
    }
    return null;
  }

  /**
   * Прокрутить ленту так, чтобы помеченные элементы были видны
   * над шторкой разбора. limitY — верхняя граница шторки (в координатах окна).
   */
  M.reveal = function (els, limitY) {
    els = (els || []).filter(Boolean);
    if (!els.length) return;
    var groups = new Map();
    els.forEach(function (el) {
      var sc = scrollParent(el);
      if (!sc) return;
      if (!groups.has(sc)) groups.set(sc, []);
      groups.get(sc).push(el);
    });
    groups.forEach(function (list, sc) {
      var r = sc.getBoundingClientRect();
      var cover = Math.max(0, r.bottom - limitY);
      if (cover > 0) {
        sc.classList.add('pen-reserve');
        sc.style.setProperty('--reserve', cover + 'px');
      }
      var visTop = r.top + 8, visBottom = Math.min(r.bottom, limitY) - 14;
      var top = Infinity, bottom = -Infinity;
      list.forEach(function (el) {
        var b = el.getBoundingClientRect();
        top = Math.min(top, b.top - 12); bottom = Math.max(bottom, b.bottom + 8);
      });
      var delta = 0;
      if (bottom - top <= visBottom - visTop) {
        if (bottom > visBottom) delta = bottom - visBottom;
        else if (top < visTop) delta = top - visTop;
      } else {
        delta = top - visTop;
      }
      if (Math.abs(delta) > 2) {
        sc.scrollTo({ top: sc.scrollTop + delta, behavior: U.reducedMotion() ? 'auto' : 'smooth' });
      }
    });
  };

  NV.marks = M;
})(window.NV = window.NV || {});
