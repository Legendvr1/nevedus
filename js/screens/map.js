/*
 * Карта тренировки: список ситуаций и блица с результатами.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function nextScenario() {
    var st = NV.store.get();
    return NV.data.scenarios.find(function (s) { return !st.results[s.id]; }) || null;
  }
  NV.screens.nextScenario = nextScenario;

  NV.screens.map = function () {
    NV.engine.stop();
    var st = NV.store.get();
    var scs = NV.data.scenarios;
    var doneCount = scs.filter(function (s) { return st.results[s.id]; }).length + (st.blitz ? 1 : 0);
    var total = scs.length + 1;

    var view = NV.ui.page({
      title: 'Тренировка', tab: 'train',
      actions: [NV.ui.iconButton('settings', 'Настройки и о проекте', function () { NV.screens.more(); })]
    });
    var b = view.body;

    /* прогресс */
    var pct = Math.round(100 * doneCount / total);
    b.appendChild(U.h('div', { class: 'map-progress' },
      U.h('div', { class: 'map-progress-t' },
        U.h('b', { text: doneCount === total ? 'Тренировка пройдена' : 'Пройдено ' + doneCount + ' из ' + total }),
        U.h('span', { text: doneCount === 0 ? 'Проходите по порядку или выбирайте любую ситуацию' : doneCount === total ? 'Индекс защищённости готов' : 'После всех ситуаций и блица вы получите индекс защищённости' })),
      U.h('div', { class: 'bar' }, U.h('span', { style: { width: pct + '%' } }))));

    /* список */
    var list = U.h('ol', { class: 'map-list' });
    scs.forEach(function (s) {
      var r = st.results[s.id];
      var ch = NV.data.channels[s.channel];
      var right = r
        ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(r.score), 'aria-label': 'Результат ' + r.score + ' из 100', text: String(r.score) })
        : U.h('span', { class: 'map-time', text: '≈' + (s.minutes || 3) + ' мин' });
      var btn = U.h('button', { class: 'map-item' + (r ? ' done' : ''), type: 'button' },
        U.h('span', { class: 'map-ic', html: NV.icon(s.icon || ch.icon) }),
        U.h('span', { class: 'map-txt' },
          U.h('span', { class: 'map-n', text: s.order + '. ' + ch.name }),
          U.h('b', { text: s.title }),
          U.h('span', { class: 'map-scheme', text: s.scheme })),
        right);
      btn.addEventListener('click', function () { NV.audio.unlock(); NV.engine.start(s.id); });
      list.appendChild(U.h('li', null, btn));
    });

    /* блиц */
    var blitzBtn = U.h('button', { class: 'map-item map-blitz' + (st.blitz ? ' done' : ''), type: 'button' },
      U.h('span', { class: 'map-ic', html: NV.icon('zap') }),
      U.h('span', { class: 'map-txt' },
        U.h('span', { class: 'map-n', text: (scs.length + 1) + '. Блиц' }),
        U.h('b', { text: 'Безопасно или мошенники?' }),
        U.h('span', { class: 'map-scheme', text: '12 сообщений, ссылок и звонков: решайте быстро' })),
      st.blitz
        ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(100 * st.blitz.correct / st.blitz.total), text: st.blitz.correct + '/' + st.blitz.total })
        : U.h('span', { class: 'map-time', text: '≈3 мин' }));
    blitzBtn.addEventListener('click', function () { NV.screens.blitz(); });
    list.appendChild(U.h('li', null, blitzBtn));
    b.appendChild(list);

    /* главное действие */
    var nx = nextScenario();
    var cta;
    if (nx) cta = NV.ui.button((doneCount ? 'Продолжить: ' : 'Начать: ') + nx.title, 'btn-primary btn-wide', function () { NV.audio.unlock(); NV.engine.start(nx.id); });
    else if (!st.blitz) cta = NV.ui.button('Пройти блиц', 'btn-primary btn-wide', function () { NV.screens.blitz(); });
    else cta = NV.ui.button('Смотреть итоги', 'btn-primary btn-wide', function () { NV.screens.results(); });
    view.insertBefore(U.h('div', { class: 'tv-cta' }, cta), view.querySelector('.tabbar'));

    NV.ui.mount(view, 'back');
  };
})(window.NV = window.NV || {});
