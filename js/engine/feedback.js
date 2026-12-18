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
              NV.marks.mark(el, i + 1, { delay: 200 + i * 240, dim: true });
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
          U.h('span', { class: 'fb-stamp', html: NV.icon(V.icon) + '<span>' + V.label + '</span>' }),
          fb.score !== undefined ? U.h('span', { class: 'fb-score', text: fb.score }) : null
        ));
        body.appendChild(U.h('h3', { class: 'fb-title', id: titleId, text: fb.title }));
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

        var peek = U.h('button', { class: 'btn btn-quiet fb-peek', type: 'button', html: NV.icon('eye') + '<span>На экране</span>' });
        var next = U.h('button', { class: 'btn btn-primary fb-next', type: 'button', text: p.nextLabel || 'Дальше' });
        var actions = U.h('div', { class: 'fb-actions' }, markedEls.length ? peek : null, next);

        sheet.appendChild(grip);
        sheet.appendChild(body);
        sheet.appendChild(actions);
        p.view.appendChild(sheet);

        function collapse(state) {
          sheet.classList.toggle('collapsed', state);
          grip.setAttribute('aria-label', state ? 'Развернуть разбор' : 'Свернуть разбор');
          peek.innerHTML = state ? NV.icon('list') + '<span>К разбору</span>' : NV.icon('eye') + '<span>На экране</span>';
          setTimeout(function () { NV.marks.reveal(markedEls, sheet.getBoundingClientRect().top); }, 320);
        }
        grip.addEventListener('click', function () { collapse(!sheet.classList.contains('collapsed')); });
        peek.addEventListener('click', function () { collapse(!sheet.classList.contains('collapsed')); });

        requestAnimationFrame(function () {
          sheet.classList.add('in');
          setTimeout(function () {
            NV.marks.reveal(markedEls, sheet.getBoundingClientRect().top);
            sheet.focus({ preventScroll: true });
          }, U.reducedMotion() ? 0 : 340);
        });

        function finish() {
          document.removeEventListener('keydown', onKey);
          sheet.classList.remove('in');
          sheet.classList.add('out');
          NV.marks.clear(p.root);
          setTimeout(function () { sheet.remove(); resolve(); }, U.reducedMotion() ? 0 : 260);
        }
        function onKey(e) {
          if (e.key === 'Enter' && document.activeElement === sheet) { e.preventDefault(); finish(); }
          if (e.key === 'Escape') { e.preventDefault(); collapse(!sheet.classList.contains('collapsed')); }
        }
        document.addEventListener('keydown', onKey);
        next.addEventListener('click', finish, { once: true });
        NV.feedback.cancel = function () { document.removeEventListener('keydown', onKey); };
      });
    },
    cancel: function () {}
  };
})(window.NV = window.NV || {});
