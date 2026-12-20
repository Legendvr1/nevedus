/*
 * Пометки красных флагов на экране.
 * Поверх «приложения» лежит прозрачный слой: остальной экран слегка
 * затемняется, флаг обводится рамкой по своей форме, фраза в тексте
 * подчёркивается прямой линией, рядом — номер в кружке (тот же номер
 * стоит в списке флагов в разборе). Слой сам следит за прокруткой
 * и изменением размеров, поэтому рамки не «отстают» от элементов.
 */
(function (NV) {
  'use strict';
  var U = NV.util;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var uid = 0;
  var hosts = [];
  var raf = 0;

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]); });
    return el;
  }

  function hostOf(el) {
    return el.closest('[data-mk-host]') || el.closest('.scn-apps') || el.closest('.view') || document.body;
  }

  function isInline(el) {
    return el.classList.contains('fl') || el.classList.contains('lnk') || window.getComputedStyle(el).display === 'inline';
  }

  function scrollParent(el, stop) {
    var p = el.parentElement;
    while (p && p !== stop) {
      var oy = window.getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll') return p;
      p = p.parentElement;
    }
    return null;
  }

  function layerFor(host) {
    if (host._mk) return host._mk;
    var layer = U.h('div', { class: 'mk-layer', 'aria-hidden': 'true' });
    var svg = svgEl('svg', { class: 'mk-svg' });
    var defs = svgEl('defs');
    var dim = svgEl('path', { class: 'mk-dim', 'fill-rule': 'evenodd' });
    svg.appendChild(defs);
    svg.appendChild(dim);
    layer.appendChild(svg);
    host.appendChild(layer);
    if (window.getComputedStyle(host).position === 'static') host.classList.add('mk-pos');
    host._mk = { host: host, layer: layer, svg: svg, defs: defs, dim: dim, items: [], dimOn: false };
    hosts.push(host._mk);
    return host._mk;
  }

  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w) + ' ' + (y + r) +
      'V' + (y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w - r) + ' ' + (y + h) +
      'H' + (x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + h - r) +
      'V' + (y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + r) + ' ' + y + 'Z';
  }

  function radiusOf(el) {
    var r = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
    return U.clamp(r + 5, 8, 28);
  }

  /** Перерисовать все пометки одного слоя */
  function draw(L) {
    var H = L.host.getBoundingClientRect();
    if (!H.width) return;
    L.svg.setAttribute('width', H.width);
    L.svg.setAttribute('height', H.height);
    var holes = '';
    L.items.forEach(function (it) {
      var el = it.el;
      var hidden = !el.isConnected || el.closest('.app-hidden');
      var clipEl = scrollParent(el, L.host);
      var C = clipEl ? clipEl.getBoundingClientRect() : H;
      var cx = C.left - H.left, cy = C.top - H.top;
      it.clipRect.setAttribute('x', cx); it.clipRect.setAttribute('y', cy);
      it.clipRect.setAttribute('width', Math.max(0, C.width)); it.clipRect.setAttribute('height', Math.max(0, C.height));

      var rects = hidden ? [] : (it.inline ? Array.prototype.slice.call(el.getClientRects()) : [el.getBoundingClientRect()]);
      rects = rects.filter(function (r) { return r.width > 0 && r.height > 0; });
      var visible = rects.some(function (r) { return r.bottom > C.top && r.top < C.bottom && r.right > C.left && r.left < C.right; });
      it.g.style.display = visible ? '' : 'none';
      it.num.style.display = visible && it.n !== '' && !it.inl ? '' : 'none';
      if (!visible) return;

      var bx, by;
      if (it.inline) {
        while (it.g.childNodes.length < rects.length * 2) {
          it.g.appendChild(svgEl('rect', { class: 'mk-tint', rx: 3 }));
          it.g.appendChild(svgEl('line', { class: 'mk-line', pathLength: 1 }));
        }
        while (it.g.childNodes.length > rects.length * 2) it.g.removeChild(it.g.lastChild);
        rects.forEach(function (r, i) {
          var x = r.left - H.left - 1, y = r.top - H.top, w = r.width + 2, h = r.height;
          var tint = it.g.childNodes[i * 2], line = it.g.childNodes[i * 2 + 1];
          tint.setAttribute('x', x); tint.setAttribute('y', y); tint.setAttribute('width', w); tint.setAttribute('height', h);
          line.setAttribute('x1', x); line.setAttribute('x2', x + w);
          line.setAttribute('y1', y + h + 1); line.setAttribute('y2', y + h + 1);
          if (it.dim) holes += roundRect(x - 2, y - 1, w + 4, h + 4, 4);
        });
        if (it.inl && it.dim) {
          var ir = it.inl.getBoundingClientRect();
          if (ir.width) holes += roundRect(ir.left - H.left - 1, ir.top - H.top - 1, ir.width + 2, ir.height + 2, 9);
        }
        var last = rects[rects.length - 1];
        bx = last.right - H.left + 4; by = last.top - H.top - 6;
      } else {
        var r = rects[0], pad = it.pad;
        var x = r.left - H.left - pad, y = r.top - H.top - pad, w = r.width + pad * 2, h = r.height + pad * 2;
        it.box.setAttribute('d', roundRect(x, y, w, h, it.radius));
        if (it.dim) holes += roundRect(x, y, w, h, it.radius);
        bx = x + w - 2; by = y + 2;
      }
      bx = U.clamp(bx, 12, H.width - 12);
      by = U.clamp(by, Math.max(12, cy + 10), H.height - 12);
      it.num.style.transform = 'translate(' + Math.round(bx - 11) + 'px,' + Math.round(by - 11) + 'px)';
    });
    if (L.dimOn) L.dim.setAttribute('d', 'M0 0H' + H.width + 'V' + H.height + 'H0Z' + holes);
  }

  function loop() {
    raf = 0;
    hosts = hosts.filter(function (L) { return L.items.length && L.host.isConnected; });
    hosts.forEach(draw);
    if (hosts.length) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  var M = {};

  /**
   * Пометить элемент.
   * opts: { dim: true } — затемнить остальной экран (разбор),
   *       dashed: true — пунктир для пропущенных флагов, delay — мс.
   */
  M.mark = function (el, num, opts) {
    opts = opts || {};
    if (!el || el._mkItem) return;
    var L = layerFor(hostOf(el));
    var id = 'mkc' + (++uid);
    var clip = svgEl('clipPath', { id: id });
    var clipRect = svgEl('rect');
    clip.appendChild(clipRect);
    L.defs.appendChild(clip);
    var inline = isInline(el);
    var g = svgEl('g', { 'clip-path': 'url(#' + id + ')', class: 'mk-g' + (opts.dashed ? ' mk-dashed' : '') + (el.closest('.call') ? ' mk-dark' : '') });
    g.style.setProperty('--mk-delay', (opts.delay || 0) + 'ms');
    var box = null;
    if (!inline) {
      box = svgEl('path', { class: 'mk-box', pathLength: opts.dashed ? null : 1 });
      if (opts.dashed) box.removeAttribute('pathLength');
      g.appendChild(box);
    }
    L.svg.appendChild(g);
    var n = num === undefined || num === null ? '' : String(num);
    var badge = U.h('span', { class: 'mk-num' + (opts.dashed ? ' mk-num-miss' : ''), text: n });
    badge.style.setProperty('--mk-delay', (opts.delay || 0) + 'ms');
    L.layer.appendChild(badge);
    var inl = null;
    if (inline && n !== '') {
      inl = U.h('span', { class: 'mk-inl' + (opts.dashed ? ' mk-inl-miss' : ''), text: n, 'aria-hidden': 'true' });
      inl.style.setProperty('--mk-delay', (opts.delay || 0) + 'ms');
      el.insertAdjacentElement('afterend', inl);
    }
    var it = {
      el: el, inline: inline, g: g, box: box, num: badge, inl: inl, n: n, clip: clip, clipRect: clipRect,
      dim: !!opts.dim, pad: inline ? 0 : (opts.pad !== undefined ? opts.pad : 5), radius: inline ? 4 : radiusOf(el)
    };
    el._mkItem = it;
    el.classList.add('pen-marked');
    L.items.push(it);
    if (opts.dim && !L.dimOn) { L.dimOn = true; L.layer.classList.add('dimmed'); }
    draw(L);
    kick();
  };

  /** Снять пометки внутри root (или все пометки слоя, если root — сам слой-хозяин) */
  M.clear = function (root) {
    if (!root) return;
    hosts.slice().forEach(function (L) {
      var keep = [];
      L.items.forEach(function (it) {
        var inside = root === L.host || root.contains(it.el) || L.host.contains(root) || root.contains(L.host);
        if (!inside) { keep.push(it); return; }
        it.g.remove(); it.num.remove(); it.clip.remove();
        if (it.inl) it.inl.remove();
        if (it.el) { it.el.classList.remove('pen-marked'); delete it.el._mkItem; }
      });
      L.items = keep;
      if (!keep.length) {
        L.layer.remove();
        L.host.classList.remove('mk-pos');
        delete L.host._mk;
        hosts.splice(hosts.indexOf(L), 1);
      } else if (!keep.some(function (it) { return it.dim; })) {
        L.dimOn = false; L.layer.classList.remove('dimmed'); L.dim.setAttribute('d', '');
      }
    });
    U.$$('.pen-reserve', root).forEach(function (sc) {
      sc.classList.remove('pen-reserve');
      sc.style.removeProperty('--reserve');
    });
  };

  /** Мигнуть пометкой с номером n внутри root и прокрутить к ней */
  M.blink = function (root, n) {
    var els = [];
    hosts.forEach(function (L) {
      L.items.forEach(function (it) {
        if (it.n !== String(n) || !root.contains(it.el)) return;
        els.push(it.el);
        var parts = [it.num, it.g, it.inl].filter(Boolean);
        parts.forEach(function (x) { x.classList.remove('mk-blink'); });
        void it.num.offsetWidth;
        parts.forEach(function (x) { x.classList.add('mk-blink'); });
        setTimeout(function () { parts.forEach(function (x) { x.classList.remove('mk-blink'); }); }, 1700);
      });
    });
    var sheet = document.querySelector('.fb-sheet');
    if (els.length) M.reveal(els, sheet ? sheet.getBoundingClientRect().top : window.innerHeight);
  };

  /**
   * Прокрутить ленту так, чтобы помеченные элементы были видны
   * над шторкой разбора. limitY — верхняя граница шторки (в координатах окна).
   */
  M.reveal = function (els, limitY) {
    els = (els || []).filter(Boolean);
    if (!els.length) return;
    var groups = new Map();
    els.forEach(function (el) {
      var sc = scrollParent(el, null);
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
      var visTop = r.top + 12, visBottom = Math.min(r.bottom, limitY) - 16;
      var top = Infinity, bottom = -Infinity;
      list.forEach(function (el) {
        var b = el.getBoundingClientRect();
        top = Math.min(top, b.top - 14); bottom = Math.max(bottom, b.bottom + 10);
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

  window.addEventListener('resize', kick);
  NV.marks = M;
})(window.NV = window.NV || {});
