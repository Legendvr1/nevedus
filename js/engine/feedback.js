/*
 * Разбор после каждого выбора: вердикт, объяснение, красные флаги
 * (одновременно обводятся на экране), приёмы социальной инженерии и совет.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var VERDICT = {
    safe: { label: 'Верное решение', cls: 'safe', icon: 'shield' },
    risky: { label: 'Рискованно', cls: 'risk', icon: 'alert' },
    danger: { label: 'Опасно', cls: 'danger', icon: 'shieldx' }
  };

  /* поиск признаков — не решение, поэтому штамп говорит о внимательности */
  var HUNT_STAMP = { safe: 'Внимательно', risky: 'Не всё замечено', danger: 'Много пропущено' };

  function findFlagEls(root, id) {
    return U.$$('[data-flag]', root).filter(function (el) {
      if (el.closest('.app-hidden')) return false;
      return el.getAttribute('data-flag').split(/\s+/).indexOf(id) !== -1;
    });
  }

  /** Уведомление накрыло шапку с пометкой (номер звонящего, адрес сайта): оно опускается под неё */
  function uncover(root, els) {
    U.$$('.banner.in, .call-notices', root).forEach(function (nt) {
      var head = nt.offsetHeight ? els.map(function (el) { return el.closest('.br-bar, .call-head, .chat-head'); }).filter(function (h) { return h && !h.closest('.app-hidden'); })[0] : null;
      nt._drop = head ? Math.round(head.getBoundingClientRect().bottom - nt.offsetParent.getBoundingClientRect().top - nt.offsetTop + 4) : 0;
      nt.style.setProperty('--drop', nt._drop + 'px');
      nt.classList.toggle('low', nt._drop > 0);
    });
  }

  NV.feedback = {
    VERDICT: VERDICT,
    /** Подпись к решению в списках: у поиска признаков она своя */
    labelOf: function (d) { return d.hunt ? HUNT_STAMP[d.v] : VERDICT[d.v].label; },

    /**
     * p = {
     *   view — элемент экрана сценария, root — где искать флаги,
     *   scn — сценарий, fb — { v, title, text, tip, flags[], tech[] },
     *   list — готовый список флагов [{label, note, ok}] (для поиска флагов),
     *   markedEls — уже обведённые места (поиск флагов),
     *   good — в списке признаки настоящего сообщения, а не флаги
     * }
     */
    show: function (p) {
      return new Promise(function (resolve) {
        var fb = p.fb;
        var V = VERDICT[fb.v] || VERDICT.risky;
        var scn = p.scn;

        if (fb.v === 'safe') NV.audio.good(); else if (fb.v === 'danger') NV.audio.bad();

        /* --- красные флаги: список + пометки на экране --- */
        var items = [];
        var markedEls = [];
        if (p.list) {
          items = p.list;
        } else {
          items = (fb.flags || []).filter(function (id) { return scn.flags && scn.flags[id]; }).map(function (id) {
            return { label: scn.flags[id], els: findFlagEls(p.root, id) };
          });
          // номера идут сверху вниз, как флаги стоят на экране: шапка, уведомление под ней, лента
          var level = function (el) { return el.closest('.br-bar, .call-head, .chat-head') ? 0 : el.closest('.banner, .call-notices') ? 1 : 2; };
          items.sort(function (a, b) {
            if (!a.els.length || !b.els.length) return b.els.length - a.els.length;
            var d = level(a.els[0]) - level(b.els[0]);
            if (d) return d;
            return a.els[0].compareDocumentPosition(b.els[0]) & 2 ? 1 : -1;
          });
          items.forEach(function (it, i) {
            it.onScreen = it.els.length > 0;
            it.els.forEach(function (el) {
              NV.marks.mark(el, i + 1, { delay: i * 40, dim: true });
              markedEls.push(el);
            });
          });
        }
        if (p.markedEls) markedEls = p.markedEls;
        // всплывшее уведомление без пометок больше не нужно: оно только закрывает экран
        U.$$('.banner', p.root).forEach(function (bn) {
          if (!markedEls.some(function (el) { return bn.contains(el); })) bn.classList.remove('in');
        });

        uncover(p.root, markedEls);

        var titleId = 'fbT' + Date.now();
        var sheet = U.h('div', { class: 'fb-sheet v-' + V.cls, role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': titleId, tabindex: '-1' });
        var grip = U.h('button', { class: 'fb-grip', type: 'button', 'aria-label': 'Свернуть разбор' }, U.h('span'));
        var body = U.h('div', { class: 'fb-body' });

        body.appendChild(U.h('div', { class: 'fb-verdict' },
          U.h('span', { class: 'fb-stamp', html: NV.icon(p.list ? 'eye' : V.icon) + '<span>' + (p.list ? HUNT_STAMP[fb.v] : fb.stamp || V.label) + '</span>' })
        ));
        body.appendChild(U.h('h3', { class: 'fb-title', id: titleId, text: U.nbsp(fb.title) }));
        if (fb.text) body.appendChild(U.h('p', { class: 'fb-text', html: U.rich(fb.text) }));

        if (items.length) {
          var ol = U.h('ol', { class: 'fb-flags' + (p.good ? ' good' : '') });
          items.forEach(function (it, i) {
            var li = U.h('li', { class: it.ok === false ? 'missed' : (it.ok === true ? 'found' : '') },
              U.h('span', { class: 'fb-num', text: String(i + 1), 'aria-hidden': 'true' }),
              U.h('span', { class: 'fb-flag-t' },
                U.h('span', { html: U.rich(it.label) }),
                it.note ? U.h('small', { html: U.rich(it.note) }) : null,
                it.ok === false ? U.h('em', { text: 'пропущено' }) : null
              )
            );
            ol.appendChild(li);
          });
          body.appendChild(U.h('div', { class: 'fb-block' },
            U.h('h4', { text: p.good ? 'Признаки настоящего сообщения' : items.length === 1 ? 'Красный флаг' : 'Красные флаги' }), ol));
        }

        if (fb.tech && fb.tech.length) {
          var fresh = NV.store.seeTechniques(fb.tech);
          var info = U.h('div', { class: 'fb-tech-info', hidden: true });
          var chips = U.h('div', { class: 'fb-chips' });
          fb.tech.forEach(function (id) {
            var t = NV.data.techById[id];
            if (!t) return;
            var chip = U.h('button', { class: 'chip', type: 'button', 'aria-expanded': 'false', html: NV.icon(t.icon) + '<span>' + t.name + '</span>' + (fresh.indexOf(id) !== -1 ? '<i class="chip-new">новый</i>' : '') });
            chip.addEventListener('click', function () {
              var open = chip.getAttribute('aria-expanded') === 'true';
              U.$$('.chip', chips).forEach(function (c) { c.setAttribute('aria-expanded', 'false'); });
              if (open) { info.hidden = true; return; }
              chip.setAttribute('aria-expanded', 'true');
              info.innerHTML = '';
              info.appendChild(U.h('p', { text: t.what }));
              info.appendChild(U.h('p', { class: 'fb-tech-anti' }, U.h('b', { text: 'Противоядие. ' }), t.antidote));
              info.hidden = false;
            });
            chips.appendChild(chip);
          });
          body.appendChild(U.h('div', { class: 'fb-block' },
            U.h('h4', { text: fb.tech.length === 1 ? 'Приём мошенника' : 'Приёмы мошенника' }), chips, info));
        }

        if (fb.tip) {
          body.appendChild(U.h('div', { class: 'fb-tip' },
            U.h('b', { text: fb.v === 'safe' ? 'Запомните' : 'Как правильно' }),
            U.h('p', { html: U.rich(fb.tip) })));
        }

        /* сводка под заголовком: открывает подробный разбор */
        var techN = (fb.tech || []).filter(function (id) { return NV.data.techById[id]; }).length;
        var parts = [];
        if (items.length) parts.push(items.length + ' ' + (p.good ? U.plural(items.length, 'признак', 'признака', 'признаков') : U.plural(items.length, 'флаг', 'флага', 'флагов')));
        if (techN) parts.push(techN + ' ' + U.plural(techN, 'приём', 'приёма', 'приёмов'));
        if (fb.tip) parts.push(fb.v === 'safe' ? 'совет' : 'как правильно');
        var summary = parts.join(', ') || 'подробнее';
        var more = U.h('button', { class: 'fb-more', type: 'button', html: '<span>' + summary.charAt(0).toUpperCase() + summary.slice(1) + '</span>' + NV.icon('chevup') });
        body.querySelector('.fb-title').insertAdjacentElement('afterend', more);

        var peek = U.h('button', { class: 'btn btn-quiet fb-peek', type: 'button', html: NV.icon('eye') + '<span>На экране</span>' });
        var next = U.h('button', { class: 'btn btn-primary fb-next', type: 'button', text: p.nextLabel || 'Дальше' });
        var actions = U.h('div', { class: 'fb-actions' }, markedEls.length ? peek : null, next);

        sheet.appendChild(grip);
        sheet.appendChild(body);
        sheet.appendChild(actions);
        p.view.appendChild(sheet);
        p.view.classList.add('fb-open');

        /*
         * Три положения шторки: «кратко» (вердикт и заголовок — пометки на экране
         * видны над шторкой), «полностью» (весь разбор) и «скрыта» (только палочка
         * и кнопки). Переключаются свайпом за верх шторки, палочкой и кнопками.
         */
        var STATES = ['hidden', 'peek', 'full'];
        var state = 'peek';
        function setState(target) {
          if (target === state) return;
          var before = sheet.getBoundingClientRect().top;
          STATES.forEach(function (s) { sheet.classList.toggle('s-' + s, s === target); });
          sheet.classList.toggle('collapsed', target === 'hidden');
          state = target;
          if (target !== 'full') body.scrollTop = 0;
          NV.feed.under(p.root, sheet, markedEls);
          var after = sheet.getBoundingClientRect().top;
          if (!U.reducedMotion() && Math.abs(before - after) > 1) {
            sheet.style.transition = 'none';
            sheet.style.transform = 'translateY(' + (before - after) + 'px)';
            sheet.getBoundingClientRect();
            sheet.style.transition = '';
            sheet.style.transform = '';
          }
          grip.setAttribute('aria-label', target === 'full' ? 'Свернуть разбор' : 'Развернуть разбор');
          more.setAttribute('aria-expanded', String(target === 'full'));
          peek.innerHTML = target === 'hidden' ? NV.icon('list') + '<span>К разбору</span>' : NV.icon('eye') + '<span>На экране</span>';
        }
        sheet.classList.add('s-peek');
        more.setAttribute('aria-expanded', 'false');

        var justDragged = false;
        grip.addEventListener('click', function () {
          if (justDragged) return;
          setState(state === 'peek' ? 'full' : 'peek');
        });
        more.addEventListener('click', function () { if (!justDragged) setState(state === 'full' ? 'peek' : 'full'); });
        peek.addEventListener('click', function () { setState(state === 'hidden' ? 'peek' : 'hidden'); });

        /* свайп: тянем за палочку, за верх шторки или за сам разбор */
        var drag = null;
        function onDown(e) {
          if (e.button !== undefined && e.button !== 0) return;
          if (e.target.closest('.chip, .fb-flag-link, a')) return;
          var fromBody = e.currentTarget === body;
          if (fromBody && state === 'full' && body.scrollTop > 0) return;
          drag = { el: e.currentTarget, y: e.clientY, t: Date.now(), dy: 0, id: e.pointerId, fromBody: fromBody, moved: false };
          // палец быстро уходит за край палочки, поэтому слушаем всё окно
          window.addEventListener('pointermove', onMove, { passive: false });
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        }
        function onMove(e) {
          if (!drag || e.pointerId !== drag.id) return;
          var dy = e.clientY - drag.y;
          if (!drag.moved) {
            if (Math.abs(dy) < 8) return;
            // в теле развёрнутой шторки движение вверх — это прокрутка, а не жест
            if (drag.fromBody && state === 'full' && dy < 0) { drag = null; stopListening(); return; }
            drag.moved = true;
            sheet.classList.add('dragging');
          }
          if (e.cancelable) e.preventDefault();
          drag.dy = dy;
          sheet.style.transform = 'translateY(' + (dy > 0 ? dy : dy * 0.35) + 'px)';
        }
        function stopListening() {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        }
        function onUp(e) {
          if (drag && e.pointerId !== drag.id) return;
          stopListening();
          if (!drag) return;
          var d = drag; drag = null;
          sheet.classList.remove('dragging');
          if (!d.moved) return;
          justDragged = true;
          setTimeout(function () { justDragged = false; }, 80);
          var v = d.dy / Math.max(1, Date.now() - d.t);
          var i = STATES.indexOf(state);
          var target = state;
          if (d.dy < -36 || v < -0.45) target = STATES[Math.min(2, i + 1)];
          else if (d.dy > 36 || v > 0.45) target = STATES[Math.max(0, i - (i === 2 && d.dy > 280 ? 2 : 1))];
          sheet.style.transform = '';
          setState(target);
        }
        grip.addEventListener('pointerdown', onDown);
        body.addEventListener('pointerdown', onDown);

        /* нажатие на флаг в списке показывает его пометку на экране */
        if (markedEls.length) {
          U.$$('.fb-flags li', body).forEach(function (li, i) {
            if (!items[i] || items[i].onScreen === false) return;
            li.classList.add('fb-flag-link');
            li.setAttribute('role', 'button');
            li.setAttribute('tabindex', '0');
            li.setAttribute('aria-label', items[i].label + ': показать на экране');
            function show() {
              setState('hidden');
              setTimeout(function () { NV.marks.blink(p.root, i + 1); }, U.reducedMotion() ? 0 : 380);
            }
            li.addEventListener('click', show);
            li.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
          });
        }

        requestAnimationFrame(function () {
          sheet.classList.add('in');
          NV.feed.under(p.root, sheet, markedEls);
          setTimeout(function () { sheet.focus({ preventScroll: true }); }, U.reducedMotion() ? 0 : 280);
        });

        function finish() {
          document.removeEventListener('keydown', onKey);
          stopListening();
          sheet.classList.remove('in');
          sheet.classList.add('out');
          p.view.classList.remove('fb-open');
          NV.marks.clear(p.root);
          uncover(p.root, []);
          NV.feed.free(p.root);
          setTimeout(function () { sheet.remove(); resolve(); }, U.reducedMotion() ? 0 : 260);
        }
        function onKey(e) {
          if (e.key === 'Enter' && document.activeElement === sheet) { e.preventDefault(); finish(); }
          if (e.key === 'Escape') { e.preventDefault(); setState(state === 'hidden' ? 'peek' : 'hidden'); }
          if (document.activeElement === sheet && e.key === 'ArrowUp') { e.preventDefault(); setState(STATES[Math.min(2, STATES.indexOf(state) + 1)]); }
          if (document.activeElement === sheet && e.key === 'ArrowDown') { e.preventDefault(); setState(STATES[Math.max(0, STATES.indexOf(state) - 1)]); }
        }
        document.addEventListener('keydown', onKey);
        next.addEventListener('click', finish, { once: true });
        NV.feedback.cancel = function () { document.removeEventListener('keydown', onKey); };
      });
    },
    cancel: function () {}
  };
})(window.NV = window.NV || {});
