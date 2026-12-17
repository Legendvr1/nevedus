/*
 * Справочник: приёмы социальной инженерии (открываются по мере тренировки),
 * универсальные красные флаги и что делать, если обман уже случился.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var tabState = 'tech';

  NV.screens.library = function (tab) {
    NV.engine.stop();
    if (tab) tabState = tab;
    var view = NV.ui.page({ title: 'Справочник', tab: 'lib', cls: 'library',
      actions: [NV.ui.iconButton('print', 'Памятка для печати', function () { NV.screens.printMemo(); })] });
    var b = view.body;

    var tabs = [
      { id: 'tech', name: 'Приёмы' },
      { id: 'flags', name: 'Красные флаги' },
      { id: 'help', name: 'Если обманули' }
    ];
    var seg = U.h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Разделы справочника' });
    var panel = U.h('div', { class: 'lib-panel', role: 'tabpanel' });
    tabs.forEach(function (t) {
      var btn = U.h('button', { class: 'seg-b' + (t.id === tabState ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': t.id === tabState ? 'true' : 'false', text: t.name });
      btn.addEventListener('click', function () {
        tabState = t.id;
        U.$$('.seg-b', seg).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); });
        btn.classList.add('on'); btn.setAttribute('aria-selected', 'true');
        render();
        view.scroll.scrollTop = 0;
      });
      seg.appendChild(btn);
    });
    b.appendChild(seg);
    b.appendChild(panel);

    function render() {
      panel.innerHTML = '';
      if (tabState === 'tech') {
        var seen = NV.store.get().seenTech;
        panel.appendChild(U.h('p', { class: 'block-sub', text: 'Встречено в тренировке: ' + seen.length + ' из ' + NV.data.techniques.length + '. Остальные откроются в ситуациях, но прочитать их можно уже сейчас.' }));
        NV.data.techniques.forEach(function (t) {
          var met = seen.indexOf(t.id) !== -1;
          var det = U.h('details', { class: 'tech' + (met ? ' met' : '') },
            U.h('summary', null,
              U.h('span', { class: 'tech-ic', html: NV.icon(t.icon) }),
              U.h('span', { class: 'tech-name' }, U.h('b', { text: t.name }), U.h('small', { text: met ? 'встречался в тренировке' : 'ещё не встречался' })),
              U.h('span', { class: 'tech-chev', html: NV.icon('chev') })),
            U.h('div', { class: 'tech-body' },
              U.h('p', { text: t.what }),
              U.h('h3', { text: 'Почему работает' }),
              U.h('p', { text: t.why }),
              U.h('h3', { text: 'Как звучит' }),
              U.h('ul', { class: 'tech-phr' }, t.phrases.map(function (p) { return U.h('li', { text: p }); })),
              U.h('div', { class: 'fb-tip' }, U.h('b', { text: 'Противоядие' }), U.h('p', { text: t.antidote }))));
          panel.appendChild(det);
        });
      } else if (tabState === 'flags') {
        var ul = U.h('ul', { class: 'flags-list' });
        NV.data.redFlags.forEach(function (f) {
          ul.appendChild(U.h('li', null,
            U.h('span', { class: 'flag-ic', html: NV.icon('flag') }),
            U.h('span', null, U.h('b', { text: f.t }), U.h('p', { text: f.d }))));
        });
        panel.appendChild(ul);
      } else {
        panel.appendChild(U.h('p', { class: 'block-sub', text: 'Действуйте по порядку и как можно быстрее: от этого зависит, удастся ли остановить перевод.' }));
        var ol = U.h('ol', { class: 'steps big' });
        NV.data.ifScammed.forEach(function (s) { ol.appendChild(U.h('li', null, U.h('b', { text: s.t }), U.h('p', { text: s.d }))); });
        panel.appendChild(ol);
      }
    }
    render();
    NV.ui.mount(view, 'forward');
  };
})(window.NV = window.NV || {});
