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

    var view = NV.ui.page({
      title: 'Тренировка', tab: 'train', cls: 'map',
      actions: [
        NV.ui.iconButton('share', 'Проверь родных: отправить ситуацию близким', function () { NV.screens.share(); }),
        NV.ui.iconButton('settings', 'Настройки и о проекте', function () { NV.screens.more(); })
      ]
    });
    var b = view.body;
    b.appendChild(view.querySelector('.tv-head')); // кнопки прокручиваются вместе со списком

    /* прогресс */
    b.appendChild(U.h('p', { class: 'map-count' }, doneCount
      ? [U.h('b', { text: String(doneCount) }), U.h('span', { text: 'из ' + total + ' пройдено' })]
      : [U.h('b', { text: String(total) }), U.h('span', { text: U.plural(total, 'задание', 'задания', 'заданий') + ' впереди' })]));

    /* работа над ошибками */
    var mist = NV.screens.mistakesBlock && NV.screens.mistakesBlock();
    if (mist) b.appendChild(mist);

    /* список: пройденные залиты цветом оценки, следующая — крупная чёрная карточка */
    var nx = nextScenario();
    var list = U.h('ol', { class: 'map-list' });
    function row(o) {
      var btn = U.h('button', { class: 'map-item ' + o.cls, type: 'button' },
        U.h('span', { class: 'map-txt' }, U.h('b', { text: o.title }), o.sub ? U.h('small', { text: o.sub }) : null),
        o.score ? U.h('em', { text: o.score, 'aria-label': 'результат ' + o.score }) : null,
        o.icon ? U.h('span', { class: 'map-ic', html: NV.icon(o.icon) }) : null);
      btn.addEventListener('click', o.go);
      return btn;
    }
    scs.forEach(function (base, i) {
      var s = NV.data.view(base), r = st.results[s.id], ch = NV.data.channels[s.channel];
      var next = nx && nx.id === s.id, min = s.minutes || 3;
      list.appendChild(U.h('li', { style: '--i:' + i }, row({
        cls: r ? 'done ' + NV.ui.scoreCls(r.score) : next ? 'next' : '',
        title: s.title,
        sub: next ? ch.name + ', ' + min + ' ' + U.plural(min, 'минута', 'минуты', 'минут') : '',
        score: r ? String(r.score) : '',
        icon: next ? s.icon || ch.icon : '',
        go: function () { NV.audio.unlock(); NV.engine.start(s.id); }
      })));
    });

    /* блиц */
    var bzNext = !nx && !st.blitz;
    list.appendChild(U.h('li', { style: '--i:' + scs.length }, row({
      cls: 'map-blitz ' + (st.blitz ? 'done ' + NV.ui.scoreCls(100 * st.blitz.correct / st.blitz.total) : bzNext ? 'next' : ''),
      title: 'Блиц: безопасно или мошенники?',
      sub: bzNext ? NV.data.blitzList().length + ' сообщений, ссылок и звонков' : '',
      score: st.blitz ? st.blitz.correct + '/' + st.blitz.total : '',
      icon: st.blitz ? '' : 'zap',
      go: function () { NV.screens.blitz(); }
    })));
    b.appendChild(list);

    /* обычный день */
    var day = st.day;
    var dayBtn = row({
      cls: 'map-day' + (day && day.best ? ' ' + NV.ui.scoreCls(day.best.score) : ''),
      title: 'Обычный день',
      sub: 'С утра до вечера приходят сообщения и звонки. Почти все обычные, но несколько — ловушки. Каждый раз новый день.',
      score: day && day.best ? String(day.best.score) : '',
      icon: day && day.best ? '' : 'cloudsun',
      go: function () { NV.audio.unlock(); NV.screens.day(); }
    });
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'Когда тренировка пройдена' }),
      U.h('ol', { class: 'map-list' }, U.h('li', null, dayBtn))));

    /* главное действие */
    var cta;
    if (nx) cta = NV.ui.button(doneCount ? 'Продолжить' : 'Начать', 'btn-primary btn-wide', function () { NV.audio.unlock(); NV.engine.start(nx.id); });
    else if (!st.blitz) cta = NV.ui.button('Пройти блиц', 'btn-primary btn-wide', function () { NV.screens.blitz(); });
    else cta = NV.ui.button('Смотреть итоги', 'btn-primary btn-wide', function () { NV.screens.results(); });
    view.insertBefore(U.h('div', { class: 'tv-cta' }, cta), view.querySelector('.tabbar'));

    NV.ui.mount(view, 'back');
  };
})(window.NV = window.NV || {});
