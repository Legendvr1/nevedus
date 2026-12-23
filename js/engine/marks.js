/*
 * Пометки красных флагов на экране.
 * Поверх «приложения» лежит прозрачный слой: остальной экран слегка
 * затемняется, флаг обводится красной ручкой, рядом — номер в кружке
 * (тот же номер стоит в списке флагов в разборе). Линия идёт между
 * строк и смешивается с фоном, поэтому буквы под ней всегда видны.
 * Слой сам следит за прокруткой и изменением размеров. Если до пометки
 * нужно прокрутить, её номер ждёт у края экрана со стрелкой.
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
    var id = 'mkm' + (++uid);
    var layer = U.h('div', { class: 'mk-layer', 'aria-hidden': 'true' });
    var svg = svgEl('svg', { class: 'mk-svg' });
    var mask = svgEl('mask', { id: id });
    var holes = svgEl('path', { fill: '#000' });
    mask.appendChild(svgEl('rect', { width: '100%', height: '100%', fill: '#fff' }));
    mask.appendChild(holes);
    svg.appendChild(mask);
    svg.appendChild(svgEl('rect', { class: 'mk-dim', width: '100%', height: '100%', mask: 'url(#' + id + ')' }));
    layer.appendChild(svg);
    var nums = U.h('div', { class: 'mk-layer', 'aria-hidden': 'true' });
    host.appendChild(layer);
    host.appendChild(nums);
    if (window.getComputedStyle(host).position === 'static') host.classList.add('mk-pos');
    host._mk = { host: host, layer: layer, svg: svg, holes: holes, nums: nums, ink: {}, items: [], go: {}, dimOn: false };
    hosts.push(host._mk);
    return host._mk;
  }

  /** Тёмный ли фон, по которому пройдёт линия */
  function onDark(el) {
    for (var p = el; p; p = p.parentElement) {
      var c = window.getComputedStyle(p).backgroundColor.match(/[\d.]+/g);
      if (!c || (c[3] !== undefined && +c[3] < 0.5)) continue;
      return (+c[0] * 0.3 + +c[1] * 0.59 + +c[2] * 0.11) < 140;
    }
    return false;
  }

  /** Слой чернил: на светлом фоне ручка темнит, на тёмном — светлит, буквы видны в обоих случаях */
  function inkFor(L, dark) {
    var k = dark ? 'dark' : 'light';
    if (L.ink[k]) return L.ink[k];
    var box = U.h('div', { class: 'mk-ink mk-ink-' + k, 'aria-hidden': 'true' });
    var svg = svgEl('svg', { class: 'mk-svg' });
    var defs = svgEl('defs');
    svg.appendChild(defs);
    box.appendChild(svg);
    L.host.insertBefore(box, L.nums);
    L.ink[k] = { box: box, svg: svg, defs: defs };
    return L.ink[k];
  }

  function roundRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w) + ' ' + (y + r) +
      'V' + (y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w - r) + ' ' + (y + h) +
      'H' + (x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + h - r) +
      'V' + (y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + r) + ' ' + y + 'Z';
  }

  /* ---------- Линия от руки ----------
     Дрожание задаёт «зерно» пометки: при прокрутке линия не меняется. */

  function rng(seed) {
    var s = (seed * 7919) % 2147483647 || 1;
    return function () { s = s * 48271 % 2147483647; return s / 2147483647; };
  }

  /** Гладкая линия через точки */
  function smooth(p) {
    var f = function (v) { return Math.round(v * 10) / 10; };
    var d = 'M' + f(p[0][0]) + ' ' + f(p[0][1]);
    for (var i = 0; i < p.length - 1; i++) {
      var a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
      d += 'C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(f).join(' ');
    }
    return d;
  }

  /** Обводка прямоугольника w×h: чуть неровная, конец заходит за начало (у пунктира — нет) */
  function penLoop(w, h, r, amp, seed, closed) {
    var rnd = rng(seed);
    r = Math.min(r, w / 2, h / 2);
    var pw = w - 2 * r, ph = h - 2 * r, q = Math.PI * r / 2, P = 2 * (pw + ph) + 4 * q;
    var side = [
      [pw, function (s) { return [r + s, 0, 0, -1]; }],
      [q, function (s) { var a = s / r; return [w - r + r * Math.sin(a), r - r * Math.cos(a), Math.sin(a), -Math.cos(a)]; }],
      [ph, function (s) { return [w, r + s, 1, 0]; }],
      [q, function (s) { var a = s / r; return [w - r + r * Math.cos(a), h - r + r * Math.sin(a), Math.cos(a), Math.sin(a)]; }],
      [pw, function (s) { return [w - r - s, h, 0, 1]; }],
      [q, function (s) { var a = s / r; return [r - r * Math.sin(a), h - r + r * Math.cos(a), -Math.sin(a), Math.cos(a)]; }],
      [ph, function (s) { return [0, h - r - s, -1, 0]; }],
      [q, function (s) { var a = s / r; return [r - r * Math.cos(a), r - r * Math.sin(a), -Math.cos(a), -Math.sin(a)]; }]
    ];
    var at = function (s) {
      s = ((s % P) + P) % P;
      for (var i = 0; i < 8; i++) { if (s <= side[i][0] || i === 7) return side[i][1](s); s -= side[i][0]; }
    };
    var from = pw * (0.08 + rnd() * 0.2);
    var total = closed ? P - 4 : P + Math.min(34, 10 + pw * 0.14);
    var n = Math.max(16, Math.round(total / 15));
    var p1 = rnd() * 6.28, p2 = rnd() * 6.28, k1 = 1.6 + rnd() * 1.2, k2 = 4 + rnd() * 2;
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n, m = at(from + total * u);
      var off = amp * (0.62 * Math.sin(k1 * 6.28 * u + p1) + 0.38 * Math.sin(k2 * 6.28 * u + p2) + (u - 0.5) * 1.5);
      pts.push([m[0] + m[2] * off, m[1] + m[3] * off]);
    }
    return smooth(pts);
  }

  /** Подчёркивание: одна черта, слегка изогнутая */
  function penLine(w, amp, seed) {
    var rnd = rng(seed), n = Math.max(3, Math.round(w / 34)), p1 = rnd() * 6.28, k = 0.7 + rnd() * 0.7, tilt = (rnd() - 0.6) * amp, pts = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      pts.push([w * u, amp * 0.8 * Math.sin(k * 6.28 * u + p1) + tilt * (u - 0.5) * 2]);
    }
    return smooth(pts);
  }

  function radiusOf(el) {
    var r = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
    return U.clamp(r + 6, 12, 28);
  }

  /* ---------- Рамка и место для номера ---------- */

  /** Есть ли у элемента своя подложка: фон, рамка или тень */
  function isCard(el) {
    var s = window.getComputedStyle(el);
    var c = s.backgroundColor.match(/[\d.]+/g) || [0, 0, 0, 0];
    return s.backgroundImage !== 'none' || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0 || c[3] === undefined || +c[3] > 0.05;
  }

  /** Строки фразы: по буквам, поэтому перенос внутри адреса тоже виден */
  function rowsOf(el) {
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(), out = [];
    while (walk.nextNode()) {
      if (walk.currentNode.parentNode.classList.contains('mk-inl')) continue; // сам номер — не часть фразы
      range.selectNodeContents(walk.currentNode);
      out.push.apply(out, range.getClientRects());
    }
    return out;
  }

  /** Флаг занимает всё сообщение, и оно длиннее строки: обводится само сообщение */
  function whole(el) {
    if (!isInline(el) || byLine(rowsOf(el)).length < 2) return el;
    var text = el.closest('.nt-text, .bubble-text');
    var card = text && text.closest('.nt, .bubble');
    if (!card || card.querySelectorAll('[data-flag], [data-hunt]').length > 1) return el;
    var size = function (x) { return x.textContent.replace(/[^А-Яа-яЁёA-Za-z0-9]/g, '').length; };
    return size(el) >= size(text) ? card : el;
  }

  /** Соседнее сообщение с тем же флагом: оба обводятся одной рамкой */
  function neighbour(L, el, n) {
    var b = el.getBoundingClientRect();
    return L.items.filter(function (it) {
      if (!it.card || !n || it.n !== n || !el.classList.contains('bubble')) return false;
      var a = boundsOf(it);
      return Math.abs(a.left - b.left) < 6 && Math.abs(b.top - a.bottom) < 14;
    })[0];
  }

  /** Края того, что обводим: карточка — целиком, надпись без подложки — по буквам */
  function boundsOf(it) {
    var b = it.el.getBoundingClientRect();
    if (it.card) {
      return it.more.reduce(function (a, el) {
        var c = el.getBoundingClientRect();
        var u = { left: Math.min(a.left, c.left), right: Math.max(a.right, c.right), top: Math.min(a.top, c.top), bottom: Math.max(a.bottom, c.bottom) };
        u.width = u.right - u.left; u.height = u.bottom - u.top;
        return u;
      }, b);
    }
    var range = document.createRange();
    range.selectNodeContents(it.el);
    var c = range.getBoundingClientRect();
    if (!c.width || !c.height) return b;
    var left = Math.max(b.left, c.left), right = Math.min(b.right, c.right);
    var top = Math.max(b.top, c.top), bottom = Math.min(b.bottom, c.bottom);
    return { left: left, right: right, top: top, bottom: bottom, width: right - left, height: bottom - top };
  }

  function common(a, b) {
    return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  }

  /** Уведомления, которые лежат поверх приложения */
  function covers(host) {
    return U.$$('.banner.in, .call-sms', host).filter(function (c) { return !c.closest('.app-hidden'); }); // уведомление закончившегося звонка ничего не закрывает
  }

  /** Видимая часть элемента: длинный адрес и лента обрезаны своими контейнерами */
  function shownIn(el, host) {
    var c = { left: -1e4, right: 1e4, top: -1e4, bottom: 1e4 };
    for (var p = el; p && p !== host; p = p.parentElement) {
      if (window.getComputedStyle(p).overflowX === 'visible') continue;
      var r = p.getBoundingClientRect();
      if (!r.width) continue;
      c = { left: Math.max(c.left, r.left), right: Math.min(c.right, r.right), top: Math.max(c.top, r.top), bottom: Math.min(c.bottom, r.bottom) };
    }
    return c;
  }

  /** Всё, что номер не должен закрыть: буквы и значки на экране, уведомления, другие номера */
  function busy(L, it) {
    var out = covers(L.host).filter(function (c) { return it.el && !c.contains(it.el); }).map(function (c) { return c.getBoundingClientRect(); });
    var walk = document.createTreeWalker(L.host, NodeFilter.SHOW_TEXT), range = document.createRange();
    while (walk.nextNode()) {
      var n = walk.currentNode;
      if (!n.data.trim() || n.parentElement.closest('.app-hidden, .mk-layer, .dock, .fb-sheet')) continue;
      range.selectNodeContents(n);
      var c = shownIn(n.parentElement, L.host);
      Array.prototype.forEach.call(range.getClientRects(), function (r) {
        if (r.width) out.push({ left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top + r.height * 0.18, c.top), bottom: Math.min(r.bottom - r.height * 0.12, c.bottom) });
      });
    }
    U.$$('svg.ic, .br-tabs', L.host).forEach(function (s) {
      if (!s.closest('.app-hidden, .dock, .fb-sheet')) out.push(s.getBoundingClientRect());
    });
    if (it.el) L.items.forEach(function (o) { if (o !== it && o.num && o.at) out.push(o.at); });
    return out;
  }

  var SEATS = [
    function (b) { return [b.x2 + 11, (b.y1 + b.y2) / 2]; }, // за надписью в одну строку
    function (b) { return [b.x2 - 4, b.y1 + 3]; },
    function (b) { return [b.x2 + 3, b.y1 - 4]; },
    function (b) { return [b.x1 + 4, b.y1 + 3]; },
    function (b) { return [b.x1 - 3, b.y1 - 4]; },
    function (b) { return [b.x2 - 4, b.y2 - 3]; },
    function (b) { return [b.x1 + 4, b.y2 - 3]; },
    function (b) { return [b.x2 - 26, b.y1 - 2]; },
    function (b) { return [b.x2 - 18, b.y2 + 4]; }, // под рамкой или над ней
    function (b) { return [b.x1 + 18, b.y2 + 4]; },
    function (b) { return [b.x2 - 18, b.y1 - 5]; },
    function (b) { return [b.x1 + 18, b.y1 - 5]; },
    function (b) { return [b.x2 + 6, (b.y1 + b.y2) / 2]; }
  ];

  /** Место для номера: угол рамки, где он не закроет текст */
  function seat(L, it, b, H, top) {
    var rects = busy(L, it), best = null;
    SEATS.forEach(function (at, i) {
      if (i === 0 && b.y2 - b.y1 > 38) return;
      var p = clampSeat(at(b), H, top);
      var r = { left: p[0] + H.left - 11, right: p[0] + H.left + 11, top: p[1] + H.top - 11, bottom: p[1] + H.top + 11 };
      var k = rects.reduce(function (sum, x) { return sum + common(r, x); }, 0);
      if (!best || k < best.k - 6) best = { k: k, at: at, r: r };
    });
    it.seat = best.at;
    it.at = best.r;
  }

  /** Поставить номер у рамки. Место выбирается один раз и держится при прокрутке */
  function seatNumber(L, it, b, H, top) {
    var key = Math.round(b.x2 - b.x1) + 'x' + Math.round(b.y2 - b.y1) + 'x' + L.items.length;
    if (it.seatKey !== key) { it.seatKey = key; seat(L, it, b, H, top); }
    var at = clampSeat(it.seat(b), H, top);
    it.num.style.transform = 'translate(' + Math.round(at[0] - 11) + 'px,' + Math.round(at[1] - 11) + 'px)';
  }

  function clampSeat(p, H, top) {
    return [U.clamp(p[0], 12, H.width - 13), U.clamp(p[1], Math.max(12, top + 10), H.height - 12)];
  }

  /* ---------- Отрисовка ---------- */

  /** Куски фразы на одной строке — один прямоугольник */
  function byLine(rects) {
    var out = [];
    rects.forEach(function (r) {
      var l = out[out.length - 1];
      if (l && Math.abs(l.top - r.top) < 6) {
        l.left = Math.min(l.left, r.left); l.right = Math.max(l.right, r.right); l.width = l.right - l.left;
      } else out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });
    });
    return out;
  }

  /** Нужное число линий в группе */
  function lines(g, n, cls) {
    while (g.childNodes.length < n) g.appendChild(svgEl('path', { class: cls, pathLength: g._dashed ? null : 1 }));
    while (g.childNodes.length > n) g.removeChild(g.lastChild);
  }

  /** Поставить линию: форма пересчитывается, только если изменился размер */
  function place(path, key, make, x, y) {
    if (path._key !== key) { path._key = key; path.setAttribute('d', make()); }
    path.setAttribute('transform', 'translate(' + (Math.round(x * 2) / 2) + ' ' + (Math.round(y * 2) / 2) + ')');
  }

  /** Перерисовать все пометки одного слоя */
  function draw(L) {
    var H = L.host.getBoundingClientRect();
    if (!H.width) return;
    [L].concat(Object.keys(L.ink).map(function (k) { return L.ink[k]; })).forEach(function (s) {
      s.svg.setAttribute('width', H.width);
      s.svg.setAttribute('height', H.height);
    });
    var holes = '';
    var over = covers(L.host);
    L.items.forEach(function (it) {
      var el = it.el;
      var hidden = !el.isConnected || el.closest('.app-hidden');
      var clipEl = scrollParent(el, L.host);
      var C = clipEl ? clipEl.getBoundingClientRect() : H;
      var cy = C.top - H.top, cb = C.bottom - H.top;
      // просвет в затемнении: не дальше видимой части ленты
      var light = function (x, y, w, h, r) {
        if (!it.dim) return;
        var a = Math.max(y, cy), b = Math.min(y + h, cb);
        if (b - a > Math.min(h, 40) * 0.5) holes += roundRect(x, a, w, b - a, r); // от строки виден один краешек — не подсвечиваем
      };
      it.clipRect.setAttribute('x', C.left - H.left); it.clipRect.setAttribute('y', cy);
      it.clipRect.setAttribute('width', Math.max(0, C.width)); it.clipRect.setAttribute('height', Math.max(0, C.height));

      var rects = hidden ? [] : (it.inline ? rowsOf(el) : [boundsOf(it)]);
      rects = rects.filter(function (r) {
        if (!(r.width > 0 && r.height > 0)) return false;
        if (!over.length) return true;
        // пометка под уведомлением: рисуется, только если её хорошо видно
        var v = { left: Math.max(r.left, C.left), right: Math.min(r.right, C.right), top: Math.max(r.top, C.top), bottom: Math.min(r.bottom, C.bottom) };
        var hid = over.reduce(function (sum, c) { return sum + (c.contains(el) ? 0 : common(v, c.getBoundingClientRect())); }, 0);
        return !hid || common(v, v) - hid > r.width * r.height * 0.4;
      });
      if (it.inline) rects = byLine(rects);
      // краешек у границы ленты не считается: иначе от пометки остаётся обрывок линии
      var seen = function (r) {
        var h = Math.min(r.bottom, C.bottom) - Math.max(r.top, C.top);
        return h > Math.min((r.bottom - r.top) * 0.5, 26) && r.right > C.left && r.left < C.right;
      };
      var visible = rects.some(seen);
      it.area = clipEl && !hidden ? { sc: clipEl, top: C.top, bottom: C.bottom, right: C.right, left: C.left } : null;
      it.shown = visible;
      it.g.style.display = visible ? '' : 'none';
      if (it.num) it.num.style.display = visible ? '' : 'none';
      if (!visible) return;

      if (it.inline) {
        var ir = it.inl ? it.inl.getBoundingClientRect() : null;
        // границы букв, а не строки: от верха заглавных до низа «р» и «у»
        var fs = it.fs;
        var lined = rects.map(function (r) {
          return { x: r.left - H.left, w: r.width, top: r.top - H.top + 0.2 * fs, bot: r.top - H.top + 1.13 * fs, seen: seen(r) };
        });
        var one = lined.length === 1;
        lines(it.g, lined.length, 'mk-pen');
        lined.forEach(function (r, i) {
          var pen = it.g.childNodes[i], seed = it.seed + i * 13;
          pen.style.display = r.seen ? '' : 'none';
          if (one) {
            var w = r.w + 9, h = r.bot - r.top + 6.2;
            place(pen, 'o' + Math.round(w) + 'x' + Math.round(h), function () { return penLoop(w, h, Math.min(h / 2, 10), 0.8, seed, it.dashed); }, r.x - 4.5, r.top - 3.4);
            light(r.x - 6, r.top - 5, w + 3, h + 3, 11);
          } else {
            place(pen, 'l' + Math.round(r.w), function () { return penLine(r.w + 2, 1.1, seed); }, r.x - 1, r.bot + 2.4);
            light(r.x - 3, r.top - 3, r.w + 6, r.bot - r.top + 8, 5);
          }
        });
        if (ir && ir.width) light(ir.left - H.left - 1, ir.top - H.top - 1, ir.width + 2, ir.height + 2, 10);
        if (it.num) {
          var ends = lined.reduce(function (a, r) { return { x1: Math.min(a.x1, r.x), x2: Math.max(a.x2, r.x + r.w), y1: Math.min(a.y1, r.top), y2: Math.max(a.y2, r.bot) }; }, { x1: 1e4, x2: 0, y1: 1e4, y2: 0 });
          seatNumber(L, it, { x1: ends.x1 - 4, x2: ends.x2 + 4, y1: ends.y1 - 3, y2: ends.y2 + 3 }, H, cy);
        }
      } else {
        // рамка не выходит за край экрана
        var r = rects[0], pad = r.width > H.width - 14 ? -4 : 5; // карточка во всю ширину обводится изнутри
        var side = it.card ? pad : 8; // буквам нужно больше воздуха по бокам
        var x1 = Math.max(4, r.left - H.left - side), x2 = Math.min(H.width - 4, r.right - H.left + side);
        var up = it.card ? pad : 5 - 0.2 * it.fs, down = it.card ? pad : 4; // над строчными буквами место уже есть
        var y1 = Math.max(3, r.top - H.top - up), y2 = Math.min(H.height - 3, r.bottom - H.top + down);
        var bw = x2 - x1, bh = y2 - y1;
        lines(it.g, 1, 'mk-pen mk-pen-box');
        place(it.g.firstChild, 'b' + Math.round(bw) + 'x' + Math.round(bh), function () { return penLoop(bw, bh, it.radius, 1.5, it.seed, it.dashed); }, x1, y1);
        light(x1, y1, bw, bh, it.radius);
        if (it.num) seatNumber(L, it, { x1: x1, y1: y1, x2: x2, y2: y2 }, H, cy);
      }
    });
    if (L.dimOn) L.holes.setAttribute('d', holes);
    pointers(L, H);
  }

  /* ---------- Пометка за краем экрана ---------- */

  /** Кнопка у края ленты: номера, до которых нужно прокрутить, и стрелка. Без номеров она ведёт к последней реплике */
  function pointer(L, dir) {
    if (L.go[dir]) return L.go[dir];
    var b = U.h('button', { class: 'mk-go', type: 'button', tabindex: '-1', hidden: true });
    b.addEventListener('click', function () {
      if (b._to) NV.feed.reveal(b._to, sheetOf(L));
      else if (b._end) NV.feed.toEnd(b._end);
    });
    L.nums.appendChild(b);
    return (L.go[dir] = b);
  }

  function sheetOf(L) { return L.host.parentElement ? L.host.parentElement.querySelector('.fb-sheet.in:not(.out)') : null; }

  function pointers(L, H) {
    var sheet = sheetOf(L);
    var away = { up: [], down: [] }, area = null, met = {};
    if (sheet) {
      var edge = NV.feed.edge(sheet);
      L.items.forEach(function (it) {
        if (!it.n) return;
        if (!it.area) { met[it.n] = true; return; } // пометка в шапке всегда на виду
        var y0 = it.area.top + NV.feed.roof(it.area.sc), y1 = Math.min(it.area.bottom, edge);
        if (y1 - y0 < 90) { met[it.n] = true; return; } // разбор развёрнут на весь экран
        var r = (it.shown && it.num ? it.num : it.inl || it.el).getBoundingClientRect();
        var y = (r.top + r.bottom) / 2;
        if (it.shown && y > y0 - 8 && y < y1 - 2) { met[it.n] = true; return; }
        area = { sc: it.area.sc, x0: it.area.left - H.left, x1: it.area.right - H.left, y0: y0 - H.top, y1: y1 - H.top };
        away[y < (y0 + y1) / 2 ? 'up' : 'down'].push(it);
      });
    }
    var tail = sheet ? tailOf(L, H, edge) : null;
    ['up', 'down'].forEach(function (dir) {
      var list = away[dir].filter(function (it, i, all) {
        return !met[it.n] && all.findIndex(function (o) { return o.n === it.n; }) === i;
      });
      var end = dir === 'down' && !list.length ? tail : null;
      if (!list.length && !end && !L.go[dir]) return;
      var b = pointer(L, dir), key = end ? 'end' : list.map(function (it) { return it.n; }).join();
      b.hidden = !key;
      if (!key) { b._key = ''; return; }
      if (b._key !== key) {
        b._key = key; b._still = 0; b._x = undefined;
        b.classList.toggle('mk-tail', !!end);
        b.setAttribute('aria-label', end ? 'К последнему сообщению' : 'Показать на экране: ' + key);
        b.innerHTML = list.map(function (it) { return '<i class="' + (it.dashed ? 'mk-miss' : '') + (it.good ? ' mk-good' : '') + '">' + it.n + '</i>'; }).join('') + NV.icon(dir === 'up' ? 'chevup' : 'chevdown');
      }
      b._to = end ? null : list[dir === 'up' ? list.length - 1 : 0].el; // сначала ближайшая
      b._end = end && end.sc;
      var at = end || area;
      var w = b.offsetWidth, h = b.offsetHeight, y = Math.round(dir === 'up' ? at.y0 + 8 : at.y1 - h - 8);
      // место у края, где кнопка закрывает меньше всего текста; пока лента едет, кнопка стоит
      var pos = Math.round(at.sc.scrollTop) + '/' + y;
      b._still = b._pos === pos ? b._still + 1 : 0;
      b._pos = pos;
      if (b._x === undefined || b._still === 5) {
        var rects = busy(L, {}), nums = L.items.map(function (it) { return (it.num || it.inl || it.g).getBoundingClientRect(); });
        var best = null, sign = dir === 'up' ? 1 : -1;
        [0, 10, 22, 36, 52].forEach(function (dy) {
          [1, 0, 0.5, 0.9, 0.8, 0.7, 0.6, 0.4, 0.3, 0.2, 0.1].forEach(function (k) {
            var x = at.x0 + 10 + (at.x1 - at.x0 - 20 - w) * k;
            var r = { left: x + H.left - 4, right: x + H.left + w + 4, top: y + dy * sign + H.top - 3, bottom: y + dy * sign + H.top + h + 3 };
            var cross = function (sum, q) { return sum + common(r, q); };
            var c = dy + rects.reduce(cross, 0) + 8 * nums.reduce(cross, 0); // чужой номер закрывать нельзя
            if (!best || c < best.c - 8) best = { c: c, x: x, dy: dy * sign };
          });
        });
        b._x = Math.round(best.x); b._dy = best.dy;
      }
      b.style.transform = 'translate(' + b._x + 'px,' + (y + b._dy) + 'px)';
    });
  }

  /**
   * Пометки выше, а последние реплики ушли под разбор: к ним, как в мессенджере, ведёт стрелка.
   * Она появляется, когда лента остановилась, и не мигает, пока её листают.
   */
  function tailOf(L, H, edge) {
    var sc = NV.feed.tail(L.host);
    var top = sc ? Math.round(sc.scrollTop) : -1;
    L.still = sc && L.tailTop === top ? L.still + 1 : 0;
    L.tailTop = top;
    var b = L.go.down;
    if (!sc || (L.still < 10 && !(b && !b.hidden && b._end))) return null;
    var R = sc.getBoundingClientRect(), y0 = R.top + NV.feed.roof(sc), y1 = Math.min(R.bottom, edge);
    if (y1 - y0 < 90) return null; // разбор развёрнут на весь экран
    return { sc: sc, x0: R.left - H.left, x1: R.right - H.left, y0: y0 - H.top, y1: y1 - H.top };
  }

  function loop() {
    raf = 0;
    hosts = hosts.filter(function (L) { return L.items.length && L.host.isConnected; });
    hosts.forEach(draw);
    if (hosts.length) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  /**
   * Номер стоит сразу за фразой и не отрывается от неё: фраза с номером
   * целиком переходит на новую строку, а если она длиннее строки —
   * номер держится за её последние буквы. Длинный адрес сайта переносить
   * нельзя: тогда номер встаёт на угол обводки (ответ false).
   */
  function attach(el, inl) {
    var keep = U.h('span', { class: 'mk-keep' });
    el.parentNode.insertBefore(keep, el);
    keep.appendChild(el);
    keep.appendChild(inl);
    var block = keep.parentElement;
    while (block && window.getComputedStyle(block).display === 'inline') block = block.parentElement;
    var edge = (block.closest('.bubble') || block).getBoundingClientRect();
    if (keep.getBoundingClientRect().right <= edge.right - 4 && keep.getClientRects().length === 1) return true;
    if (el.classList.contains('lnk') || el.querySelector('.lnk')) {
      keep.parentNode.insertBefore(el, keep);
      keep.remove();
      return false;
    }
    keep.classList.add('mk-long');
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), last = null;
    while (walk.nextNode()) last = walk.currentNode;
    if (!last || last.data.length < 2) return true;
    var tail = last.splitText(Math.max(0, last.data.length - 5));
    var glue = U.h('span', { class: 'mk-glue' });
    tail.parentNode.insertBefore(glue, tail);
    glue.appendChild(tail);
    glue.appendChild(inl);
    return true;
  }

  function detach(it) {
    var keep = it.el.parentNode;
    if (!it.inl || !keep || !keep.classList.contains('mk-keep')) return;
    it.inl.remove();
    U.$$('.mk-glue', it.el).forEach(function (g) {
      while (g.firstChild) g.parentNode.insertBefore(g.firstChild, g);
      g.remove();
    });
    it.el.normalize();
    keep.parentNode.insertBefore(it.el, keep);
    keep.remove();
  }

  var M = {};

  /**
   * Пометить элемент.
   * opts: { dim: true } — затемнить остальной экран (разбор),
   *       dashed: true — пунктир для пропущенных флагов,
   *       good: true — зелёная ручка (признаки настоящего), delay — мс.
   */
  M.mark = function (el, num, opts) {
    opts = opts || {};
    if (el) el = whole(el);
    if (!el || el._mkItem) return;
    var L = layerFor(hostOf(el));
    var n = num === undefined || num === null ? '' : String(num);
    var mate = neighbour(L, el, n);
    if (mate) {
      mate.more.push(el);
      el._mkItem = mate;
      el.classList.add('pen-marked');
      draw(L);
      return;
    }
    var inline = isInline(el);
    var kind = (opts.dashed ? ' mk-miss' : '') + (opts.good ? ' mk-good' : '');
    var ink = inkFor(L, onDark(inline ? el : el.parentElement));
    var id = 'mkc' + (++uid);
    var clip = svgEl('clipPath', { id: id });
    var clipRect = svgEl('rect');
    clip.appendChild(clipRect);
    ink.defs.appendChild(clip);
    var delay = (opts.delay || 0) + 'ms';
    var g = svgEl('g', { 'clip-path': 'url(#' + id + ')', class: 'mk-g' + (opts.dashed ? ' mk-dashed' : '') + (opts.good ? ' mk-good' : '') });
    g._dashed = !!opts.dashed;
    g.style.setProperty('--mk-delay', delay);
    ink.svg.appendChild(g);
    var badge = null, inl = null;
    if (n !== '' && inline) {
      inl = U.h('span', { class: 'mk-inl' + kind, text: n, 'aria-hidden': 'true' });
      inl.style.setProperty('--mk-delay', delay);
      if (!attach(el, inl)) inl = null;
    }
    if (n !== '' && !inl) {
      badge = U.h('span', { class: 'mk-num' + kind, text: n });
      badge.style.setProperty('--mk-delay', delay);
      L.nums.appendChild(badge);
    }
    var it = {
      el: el, more: [], inline: inline, g: g, num: badge, inl: inl, n: n, clip: clip, clipRect: clipRect,
      dim: !!opts.dim, dashed: !!opts.dashed, good: !!opts.good, card: !inline && isCard(el), fs: parseFloat(window.getComputedStyle(el).fontSize), radius: inline ? 0 : radiusOf(el), seed: n ? +n * 3 + (inline ? 1 : 2) : uid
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
        it.g.remove(); it.clip.remove();
        if (it.num) it.num.remove();
        detach(it);
        [it.el].concat(it.more).forEach(function (el) { el.classList.remove('pen-marked'); delete el._mkItem; });
      });
      L.items = keep;
      if (!keep.length) {
        L.layer.remove(); L.nums.remove();
        Object.keys(L.ink).forEach(function (k) { L.ink[k].box.remove(); });
        L.host.classList.remove('mk-pos');
        delete L.host._mk;
        hosts.splice(hosts.indexOf(L), 1);
      } else if (!keep.some(function (it) { return it.dim; })) {
        L.dimOn = false; L.layer.classList.remove('dimmed');
      }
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
        void it.el.offsetWidth;
        parts.forEach(function (x) { x.classList.add('mk-blink'); });
        setTimeout(function () { parts.forEach(function (x) { x.classList.remove('mk-blink'); }); }, 1700);
      });
    });
    if (els.length) NV.feed.reveal(els[0], document.querySelector('.fb-sheet'));
  };

  window.addEventListener('resize', kick);
  NV.marks = M;
})(window.NV = window.NV || {});
