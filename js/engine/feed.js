/*
 * Лента и панель под ней. Внизу экрана открываются панель выбора
 * и разбор: переписка, субтитры звонка и страница сами уступают им
 * место и прокручиваются так, чтобы последние сообщения были видны.
 */
(function (NV) {
  'use strict';
  var U = NV.util;
  var SELECTOR = '.chat-scroll, .call-scroll, .br-scroll';

  function feeds(root) {
    return U.$$(SELECTOR, root).filter(function (sc) { return !sc.closest('.app-hidden'); });
  }

  function isPage(sc) { return sc.classList.contains('br-scroll'); }

  /** Прокрутка, при которой последняя реплика стоит прямо над панелью */
  function end(sc) {
    var st = window.getComputedStyle(sc);
    var gap = parseFloat(st.getPropertyValue('--feed-gap')) || 0;
    var h = parseFloat(st.paddingTop) + sc.firstElementChild.offsetHeight + gap + (sc._cover || 0);
    return Math.max(0, Math.round(h - sc.clientHeight));
  }

  function go(sc, top, instant) {
    if (sc._aim === top && Date.now() - sc._aimAt < 500) return; // уже едем туда
    sc._aim = top;
    sc._aimAt = Date.now();
    if (Math.abs(sc.scrollTop - top) < 2) return;
    sc.scrollTo({ top: top, behavior: instant || U.reducedMotion() ? 'auto' : 'smooth' });
  }

  /**
   * Место под панелью. Появляется сразу — иначе прокрутка упрётся
   * в прежнюю высоту ленты; убирается плавно, чтобы лента не прыгала.
   */
  function cover(sc, y) {
    var px = Math.max(0, Math.round(sc.getBoundingClientRect().bottom - y));
    if (px === (sc._cover || 0)) return;
    sc.classList.toggle('settling', px < (sc._cover || 0));
    sc._cover = px;
    sc.style.setProperty('--cover', px + 'px');
  }

  /**
   * Куда прокрутить, если на экране есть пометки. В переписке и звонке
   * важнее конец: он остаётся на виду, если там есть хоть одна пометка.
   */
  function aim(sc, els, y) {
    var R = sc.getBoundingClientRect();
    var roof = roofOf(sc, R);
    var room = Math.min(R.bottom, y) - R.top;
    var page = isPage(sc);
    var last = end(sc);
    var start = page ? sc.scrollTop : last;
    if (room < 90) return els.length ? null : last; // разбор развёрнут, ленты почти не видно
    var dy = sc.scrollTop - R.top;
    var spots = els.filter(function (el) { return sc.contains(el); }).map(function (el) {
      var b = el.getBoundingClientRect();
      return { a: b.top + dy - 14 - roof, b: b.bottom + dy + 10 };
    });
    var seen = function (top) {
      return spots.filter(function (s) { return s.a >= top - 1 && s.b <= top + room + 1; }).length; // видны целиком
    };
    var best = start;
    var n = seen(start);
    if (!spots.length || n === spots.length || (n && !page)) return start;
    spots.forEach(function (s) {
      var top = U.clamp(Math.round(s.a), 0, last);
      var k = seen(top);
      if (k > n || (k && k === n && !page && top > best)) { n = k; best = top; }
    });
    // пометка выше видимой части: показать хотя бы её начало
    return n ? best : U.clamp(Math.round(spots[spots.length - 1].a), 0, last);
  }

  /** Сколько ленты сверху закрыло всплывающее уведомление */
  function roofOf(sc, R) {
    var app = sc.closest('.scn-apps') || document;
    return U.$$('.banner.in, .call-notices', app).reduce(function (h, b) {
      if (!b.offsetHeight || b.closest('.app-hidden')) return h;
      return Math.max(h, b.offsetTop + b.offsetHeight + (b._drop || 0) + b.offsetParent.getBoundingClientRect().top - R.top);
    }, 0);
  }

  var open = null; // открытая панель: { root, panel, els }

  var F = {
    /** Сколько ленты сверху закрыто уведомлением */
    roof: function (sc) { return roofOf(sc, sc.getBoundingClientRect()); },

    /** Верхний край панели, когда она встанет на место (анимация не мешает) */
    edge: function (panel) {
      return panel.offsetParent.getBoundingClientRect().top + panel.offsetTop;
    },

    /** Панель открылась или изменила высоту. els — пометки, которые нужно показать */
    under: function (root, panel, els) {
      open = { root: root, panel: panel, els: els || [] };
      feeds(root).forEach(settle);
    },

    /**
     * Панель стала выше или ниже: меняется место под ней. Лента остаётся там, где её
     * оставили, а переписка, стоявшая у последней реплики, остаётся у неё.
     */
    grow: function (root, panel) {
      open = null;
      feeds(root).forEach(function (sc) {
        var last = !isPage(sc) && sc.scrollTop > end(sc) - 12;
        sc._own = true;
        cover(sc, F.edge(panel));
        if (last) go(sc, end(sc));
      });
    },

    /** Поиск признаков: страница — с начала, переписка — с последних сообщений. Дальше человек листает сам */
    search: function (root, panel) {
      F.grow(root, panel);
      feeds(root).forEach(function (sc) { go(sc, isPage(sc) ? 0 : end(sc)); });
    },

    /** Переписка или субтитры, у которых панель закрыла последние реплики */
    tail: function (root) {
      return feeds(root).filter(function (sc) { return !isPage(sc) && end(sc) - sc.scrollTop > 24; })[0] || null;
    },

    /** Панель закрылась */
    free: function (root) {
      open = null;
      feeds(root).forEach(function (sc) { cover(sc, Infinity); });
    },

    /** Поменять раскладку под лентой так, чтобы текст в ней не сдвинулся */
    hold: function (root, change) {
      var was = feeds(root).map(function (sc) {
        return { sc: sc, top: sc.scrollTop, y: sc.getBoundingClientRect().bottom - (sc._cover || 0) };
      });
      change();
      was.forEach(function (o) {
        cover(o.sc, o.y);
        o.sc.scrollTop = o.top;
        o.sc._aim = null;
      });
    },

    /** К последней реплике */
    toEnd: function (sc, instant) {
      sc._own = false;
      go(sc, end(sc), instant);
    },

    /** Показать один элемент над панелью */
    reveal: function (el, panel) {
      var sc = el.closest(SELECTOR);
      if (!sc) return;
      var R = sc.getBoundingClientRect();
      var b = el.getBoundingClientRect();
      var top = R.top + roofOf(sc, R);
      var bottom = Math.min(R.bottom, panel ? F.edge(panel) : R.bottom);
      if (b.top >= top + 8 && b.bottom <= bottom - 8) return;
      // высокий блок показываем с начала: там стоит его номер
      var dy = b.height > bottom - top - 40 ? b.top - top - 18 : (b.top + b.bottom) / 2 - (top + bottom) / 2;
      go(sc, U.clamp(Math.round(sc.scrollTop + dy), 0, end(sc)));
    },

    /** Лента держится у последней реплики, пока человек не прокрутит её сам */
    follow: function (sc) {
      ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) {
        sc.addEventListener(ev, function () { sc._own = true; }, { passive: true });
      });
      if (!window.ResizeObserver) return;
      var ro = new ResizeObserver(function () {
        if (open && open.panel.isConnected && open.root.contains(sc)) settle(sc);
        else if (!sc._own) go(sc, end(sc));
      });
      ro.observe(sc);
      ro.observe(sc.firstElementChild);
    }
  };

  /** Строки текста на странице */
  function lines(sc) {
    var out = [];
    var range = document.createRange();
    var texts = document.createTreeWalker(sc, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      if (!texts.currentNode.data.trim()) continue;
      range.selectNodeContents(texts.currentNode);
      Array.prototype.push.apply(out, Array.prototype.slice.call(range.getClientRects()));
    }
    return out;
  }

  /**
   * Важный блок страницы, срезанный краем панели, поднимается над ней целиком.
   * Сверху при этом ничего не срезается: строка либо видна, либо уходит вся.
   */
  function lift(sc, y) {
    var R = sc.getBoundingClientRect();
    var top = R.top + roofOf(sc, R);
    var spots = U.$$('[data-flag], [data-hunt]', sc).map(function (el) { return el.getBoundingClientRect(); });
    var dy = spots.reduce(function (d, b) {
      var need = b.bottom + 14 - y;
      return b.top < y - 24 && need > 0 && b.top - need > top + 8 ? Math.max(d, need) : d;
    }, 0);
    if (!dy) return;
    var rows = lines(sc);
    for (var i = 0; i < 4; i++) {
      dy = rows.reduce(function (d, r) { return r.top - dy < top && r.bottom - dy > top ? Math.max(d, r.bottom - top + 4) : d; }, dy);
    }
    // другой важный блок ушёл бы за край: страница остаётся на месте
    var lost = spots.some(function (b) { return b.top >= top && b.bottom <= y && b.top - dy < top; });
    if (!lost) go(sc, Math.round(sc.scrollTop + dy));
  }

  /** Освободить место под открытой панелью и показать нужное над ней */
  function settle(sc) {
    var y = F.edge(open.panel);
    cover(sc, y);
    if (isPage(sc) && !open.els.length) { lift(sc, y); return; }
    var top = aim(sc, open.els, y);
    if (top !== null) go(sc, top);
  }

  NV.feed = F;
})(window.NV = window.NV || {});
