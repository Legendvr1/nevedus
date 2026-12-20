/*
 * Карта тренировки: ситуации своей аудитории, блиц,
 * «Обычный день» и кнопка «Проверь родных».
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function nextScenario() {
    var st = NV.store.get();
    return NV.data.list().find(function (s) { return !st.results[s.id]; }) || null;
  }
  NV.screens.nextScenario = nextScenario;

  NV.screens.map = function () {
    NV.engine.stop();
    var st = NV.store.get();
    if (!st.audience) { NV.screens.start(); return; }
    var scs = NV.data.list();
    var doneCount = scs.filter(function (s) { return st.results[s.id]; }).length + (st.blitz ? 1 : 0);
    var total = scs.length + 1;
    var A = NV.data.AUDIENCES[st.audience];

    var view = NV.ui.page({
      title: 'Тренировка', tab: 'train',
      actions: [
        NV.ui.iconButton('share', 'Проверь родных: отправить ситуацию близким', function () { NV.screens.share(); }),
        NV.ui.iconButton('settings', 'Настройки и о проекте', function () { NV.screens.more(); })
      ]
    });
    var b = view.body;

    /* прогресс */
    var pct = Math.round(100 * doneCount / total);
    b.appendChild(U.h('div', { class: 'map-progress' },
      U.h('div', { class: 'map-progress-t' },
        U.h('b', { text: doneCount === total ? 'Тренировка пройдена' : 'Пройдено ' + doneCount + ' из ' + total }),
        U.h('span', { text: 'Ситуации для варианта «' + A.short + '», сложность: ' + NV.data.level().name.toLowerCase() })),
      U.h('div', { class: 'bar' }, U.h('span', { style: { width: pct + '%' } }))));

    /* работа над ошибками */
    var mist = NV.screens.mistakesBlock && NV.screens.mistakesBlock();
    if (mist) b.appendChild(mist);

    /* список */
    var list = U.h('ol', { class: 'map-list' });
    scs.forEach(function (base, i) {
      var s = NV.data.view(base);
      var r = st.results[s.id];
      var ch = NV.data.channels[s.channel];
      var right = r
        ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(r.score), 'aria-label': 'Результат ' + r.score + ' из 100', text: String(r.score) })
        : U.h('span', { class: 'map-time', text: '≈' + (s.minutes || 3) + ' мин' });
      var btn = U.h('button', { class: 'map-item' + (r ? ' done' : ''), type: 'button' },
        U.h('span', { class: 'map-ic', html: NV.icon(s.icon || ch.icon) }),
        U.h('span', { class: 'map-txt' },
          U.h('span', { class: 'map-n', text: (i + 1) + '. ' + ch.name }),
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
        U.h('span', { class: 'map-scheme', text: NV.data.blitzList().length + ' сообщений, ссылок и звонков: решайте быстро' })),
      st.blitz
        ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(100 * st.blitz.correct / st.blitz.total), text: st.blitz.correct + '/' + st.blitz.total })
        : U.h('span', { class: 'map-time', text: '≈3 мин' }));
    blitzBtn.addEventListener('click', function () { NV.screens.blitz(); });
    list.appendChild(U.h('li', null, blitzBtn));
    b.appendChild(list);

    /* обычный день */
    var day = st.day;
    var dayBtn = U.h('button', { class: 'map-item map-day', type: 'button' },
      U.h('span', { class: 'map-ic', html: NV.icon('cloudsun') }),
      U.h('span', { class: 'map-txt' },
        U.h('span', { class: 'map-n', text: 'Свободная практика' }),
        U.h('b', { text: 'Обычный день' }),
        U.h('span', { class: 'map-scheme', text: 'С утра до вечера приходят сообщения и звонки. Почти все обычные, но несколько — ловушки. Каждый раз новый день.' })),
      day && day.best
        ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(day.best.score), 'aria-label': 'Лучший результат ' + day.best.score, text: String(day.best.score) })
        : U.h('span', { class: 'map-time', text: '≈4 мин' }));
    dayBtn.addEventListener('click', function () { NV.audio.unlock(); NV.screens.day(); });
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'Когда тренировка пройдена' }),
      U.h('ol', { class: 'map-list' }, U.h('li', null, dayBtn))));

    /* главное действие */
    var nx = nextScenario();
    var cta;
    if (nx) cta = NV.ui.button((doneCount ? 'Продолжить: ' : 'Начать: ') + NV.data.view(nx).title, 'btn-primary btn-wide', function () { NV.audio.unlock(); NV.engine.start(nx.id); });
    else if (!st.blitz) cta = NV.ui.button('Пройти блиц', 'btn-primary btn-wide', function () { NV.screens.blitz(); });
    else cta = NV.ui.button('Смотреть итоги', 'btn-primary btn-wide', function () { NV.screens.results(); });
    view.insertBefore(U.h('div', { class: 'tv-cta' }, cta), view.querySelector('.tabbar'));

    NV.ui.mount(view, 'back');
  };
})(window.NV = window.NV || {});
