/*
 * Разбор после каждого выбора: вердикт, объяснение, красные флаги
 * (одновременно подсвечиваются на экране), приёмы социальной инженерии и совет.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var VERDICT = {
    safe: { label: 'Верное решение', word: 'Верно', cls: 'safe', icon: 'check' },
    risky: { label: 'Рискованно', word: 'Рискованно', cls: 'risk', icon: 'alert' },
    danger: { label: 'Опасно', word: 'Опасно', cls: 'danger', icon: 'x' }
  };

  function findFlagEls(root, id) {
    return U.$$('[data-flag]', root).filter(function (el) {
      if (el.closest('.app-hidden')) return false;
      return el.getAttribute('data-flag').split(/\s+/).indexOf(id) !== -1;
    });
  }

  NV.feedback = {
    VERDICT: VERDICT,

    /**
     * p = {
     *   view — элемент экрана сценария, root — где искать флаги,
     *   scn — сценарий, fb — { v, title, text, tip, flags[], tech[] },
     *   list — готовый список флагов [{label, note, ok}] (для поиска флагов),
     *   marked — флаги уже обведены (поиск флагов)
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
          (fb.flags || []).forEach(function (id, i) {
            var label = scn.flags && scn.flags[id];
            if (!label) return;
            var els = findFlagEls(p.root, id);
            els.forEach(function (el) {
              NV.marks.mark(el, i + 1, { delay: i * 40, dim: true });
              markedEls.push(el);
            });
            items.push({ label: label, onScreen: els.length > 0 });
          });
        }
        if (p.markedEls) markedEls = p.markedEls;

        var titleId = 'fbT' + Date.now();
        var sheet = U.h('div', { class: 'fb-sheet v-' + V.cls, role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': titleId, tabindex: '-1' });
        var grip = U.h('button', { class: 'fb-grip', type: 'button', 'aria-label': 'Свернуть разбор' }, U.h('span'));
        var body = U.h('div', { class: 'fb-body' });

        body.appendChild(U.h('div', { class: 'fb-verdict' },
          U.h('span', { class: 'fb-stamp', text: V.word }),
          fb.score !== undefined ? U.h('span', { class: 'fb-score', text: fb.score }) : null
        ));
        body.appendChild(U.h('h3', { class: 'fb-title', id: titleId, text: U.nbsp(fb.title) }));
        if (fb.text) body.appendChild(U.h('p', { class: 'fb-text', html: U.rich(fb.text) }));

        if (items.length) {
          var ol = U.h('ol', { class: 'fb-flags' });
          items.forEach(function (it, i) {
            var li = U.h('li', { class: it.ok === false ? 'missed' : (it.ok === true ? 'found' : '') },
              U.h('span', { class: 'fb-num', text: String(i + 1), 'aria-hidden': 'true' }),
              U.h('span', { class: 'fb-flag-t' },
                U.h('span', { text: it.label }),
                it.note ? U.h('small', { text: it.note }) : null,
                it.ok === false ? U.h('em', { text: 'пропущено' }) : null
              )
            );
            ol.appendChild(li);
          });
          body.appendChild(U.h('div', { class: 'fb-block' },
            U.h('h4', { text: items.length === 1 ? 'Красный флаг' : 'Красные флаги' }), ol));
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
        if (items.length) parts.push(items.length + ' ' + U.plural(items.length, 'красный флаг', 'красных флага', 'красных флагов'));
        if (techN) parts.push(techN + ' ' + U.plural(techN, 'приём мошенника', 'приёма мошенника', 'приёмов мошенника'));
        if (fb.tip) parts.push(fb.v === 'safe' ? 'совет' : 'как правильно');
        var more = U.h('button', { class: 'fb-more', type: 'button', html: '<span>' + (parts.length ? parts.join(', ') : 'Подробнее') + '</span>' + NV.icon('chevup') });
        body.querySelector('.fb-title').insertAdjacentElement('afterend', more);

        var peek = U.h('button', { class: 'btn btn-quiet fb-peek', type: 'button', html: NV.icon('eye') + '<span>На экране</span>' });
        var next = U.h('button', { class: 'btn btn-primary fb-next', type: 'button', text: p.nextLabel || 'Дальше' });
        var actions = U.h('div', { class: 'fb-actions' }, markedEls.length ? peek : null, next);

        sheet.appendChild(grip);
        sheet.appendChild(body);
        sheet.appendChild(actions);
        /* цвет оценки растекается от кнопки, которую нажали */
        sheet.classList.add('in');
        p.view.appendChild(sheet);
        p.view.classList.add('fb-open', 'fbv-' + V.cls);
        NV.motion.flood(sheet);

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
          setTimeout(function () { NV.marks.reveal(markedEls, sheet.getBoundingClientRect().top); }, U.reducedMotion() ? 0 : 340);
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
          setTimeout(function () {
            NV.marks.reveal(markedEls, sheet.getBoundingClientRect().top);
            sheet.focus({ preventScroll: true });
          }, U.reducedMotion() ? 0 : 280);
        });

        function finish() {
          document.removeEventListener('keydown', onKey);
          stopListening();
          sheet.classList.remove('in');
          sheet.classList.add('out');
          p.view.classList.remove('fb-open', 'fbv-' + V.cls);
          NV.marks.clear(p.root);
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
