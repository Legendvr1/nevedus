/*
 * Режим «Найди подвох»: пользователь сам нажимает на подозрительные
 * элементы страницы. Найденные обводятся красной ручкой,
 * пропущенные в конце показываются пунктиром.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  NV.hunt = {
    /**
     * p = { root, host, def: { prompt, targets: [{id, label, note}], decoys: {id: text} } }
     * Возвращает Promise<{ found, total, misses, list, markedEls }>
     */
    run: function (p) {
      return new Promise(function (resolve) {
        var def = p.def;
        var total = def.targets.length;
        var found = [];
        var misses = 0, lastMissToast = 0;
        var markedEls = [];
        var byId = {};
        def.targets.forEach(function (t) { byId[t.id] = t; });

        p.root.classList.add('hunting');

        var counter = U.h('span', { class: 'hunt-count', text: '0 из ' + total });
        var last = U.h('p', { class: 'hunt-last', text: def.hint || 'Нажимайте на подозрительные места: адрес, тексты, кнопки, поля.' });
        var doneBtn = U.h('button', { class: 'btn btn-primary hunt-done', type: 'button', text: 'Готово, к решению' });
        var panel = U.h('div', { class: 'dock hunt-panel', role: 'group', 'aria-label': 'Поиск признаков подделки' },
          U.h('div', { class: 'dock-head' },
            U.h('span', { class: 'dock-prompt', text: def.prompt || 'Найдите признаки подделки' }),
            counter),
          U.h('div', { class: 'hunt-meter' }, U.h('span', { class: 'hunt-meter-bar' })),
          last,
          doneBtn
        );
        p.host.appendChild(panel);
        requestAnimationFrame(function () {
          panel.classList.add('in');
          p.host.style.setProperty('--dock-h', panel.offsetHeight + 'px');
        });

        var meter = U.$('.hunt-meter-bar', panel);

        function update() {
          counter.textContent = found.length + ' из ' + total;
          meter.style.transform = 'scaleX(' + (found.length / total) + ')';
          if (found.length === total) {
            doneBtn.textContent = 'Все найдены! К решению';
            panel.classList.add('complete');
          }
        }

        function onClick(e) {
          var t = e.target.closest('[data-hunt]');
          var d = e.target.closest('[data-decoy]');
          if (!p.root.contains(e.target)) return;
          if (e.target.closest('.hunt-panel')) return;
          e.preventDefault();
          e.stopPropagation();
          if (d && (!t || t.contains(d))) {
            var key = d.getAttribute('data-decoy');
            NV.ui.toast((def.decoys && def.decoys[key]) || 'Это не признак подделки.', 'info', 4200);
            return;
          }
          if (t && p.root.contains(t)) {
            var id = t.getAttribute('data-hunt');
            if (found.indexOf(id) !== -1) return;
            found.push(id);
            NV.marks.mark(t, found.length, {});
            markedEls.push(t);
            var info = byId[id] || { label: id };
            last.innerHTML = '';
            last.appendChild(U.h('b', { text: info.label + '. ' }));
            last.appendChild(document.createTextNode(info.note || ''));
            last.classList.remove('flash'); void last.offsetWidth; last.classList.add('flash');
            NV.audio.good();
            update();
            return;
          }
          misses++;
          if (Date.now() - lastMissToast > 1800) {
            lastMissToast = Date.now();
            NV.ui.toast('Здесь подвоха нет. Ищите дальше', 'info', 1600);
          }
        }
        p.root.addEventListener('click', onClick, true);

        doneBtn.addEventListener('click', function () {
          p.root.removeEventListener('click', onClick, true);
          p.root.classList.remove('hunting');
          // показать пропущенное пунктиром
          var n = found.length;
          def.targets.forEach(function (t) {
            if (found.indexOf(t.id) !== -1) return;
            var el = p.root.querySelector('[data-hunt="' + t.id + '"]');
            n++;
            if (el) { NV.marks.mark(el, n, { dashed: true, delay: 150 }); markedEls.push(el); }
          });
          var list = found.map(function (id) { return byId[id]; })
            .concat(def.targets.filter(function (t) { return found.indexOf(t.id) === -1; }))
            .map(function (t) { return { label: t.label, note: t.note, ok: found.indexOf(t.id) !== -1 }; });
          panel.classList.remove('in');
          panel.classList.add('out');
          p.host.style.setProperty('--dock-h', '0px');
          setTimeout(function () { panel.remove(); }, 260);
          resolve({ found: found.length, total: total, misses: misses, list: list, markedEls: markedEls });
        }, { once: true });

        NV.hunt.cancel = function () { p.root.removeEventListener('click', onClick, true); };
      });
    },
    cancel: function () {}
  };
})(window.NV = window.NV || {});
