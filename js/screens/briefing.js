/*
 * Брифинг перед ситуацией и итог после неё.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /** Брифинг: роль и обстановка. Promise выполняется по кнопке «Начать» */
  NV.screens.briefing = function (sc) {
    return new Promise(function (resolve) {
      var st = NV.store.get();
      var prev = st.results[sc.id];
      var ch = NV.data.channels[sc.channel];
      var view = NV.ui.page({ back: function () { NV.screens.map(); }, backLabel: 'К списку', cls: 'brief' });
      var b = view.body;

      var list = NV.data.list();
      var pos = list.indexOf(NV.data.byId[sc.id]) + 1;
      b.appendChild(U.h('p', { class: 'brief-n' },
        U.h('span', { class: 'brief-ch', html: NV.icon(ch.icon) + '<span>' + ch.name + '</span>' }),
        U.h('span', { text: pos ? 'Ситуация ' + pos + ' из ' + list.length : 'Ситуация по ссылке' })));
      b.appendChild(U.h('h1', { class: 'brief-title', text: sc.title }));

      b.appendChild(U.h('div', { class: 'brief-role' },
        U.h('h2', { text: 'Ваша роль' }),
        U.h('p', { text: sc.role })));
      if (sc.context) b.appendChild(U.h('p', { class: 'brief-ctx', text: sc.context }));
      b.appendChild(U.h('p', { class: 'hand-note', text: 'Решайте так, как поступили бы в жизни' }));
      var lv = NV.data.level();
      b.appendChild(U.h('p', { class: 'brief-level', html: NV.icon('timer') + '<span>Сложность: ' + lv.name.toLowerCase() + '. ' + lv.text + '.</span>' }));

      if (prev) b.appendChild(U.h('p', { class: 'brief-prev' }, 'Прошлый результат: ',
        U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(prev.score), text: String(prev.score) })));

      var go = NV.ui.button(prev ? 'Пройти ещё раз' : 'Начать', 'btn-primary btn-wide', function () { NV.audio.unlock(); resolve(); });
      view.insertBefore(U.h('div', { class: 'tv-cta' }, go), null);
      NV.ui.mount(view, 'forward');
    });
  };

  var KIND = {
    win: { stamp: 'Атака отражена', cls: 'win', icon: 'shield' },
    partial: { stamp: 'Обошлось, но было близко', cls: 'partial', icon: 'alert' },
    loss: { stamp: 'Вас обманули', cls: 'loss', icon: 'shieldx' }
  };

  /** Итог ситуации */
  NV.screens.ending = function (sc, result) {
    var e = sc.endings[result.ending];
    var K = KIND[e.kind] || KIND.partial;
    var view = NV.ui.page({ back: function () { NV.screens.map(); }, backLabel: 'К списку', cls: 'ending' });
    var b = view.body;

    b.appendChild(U.h('div', { class: 'end-stamp ' + K.cls, html: NV.icon(K.icon) + '<span>' + K.stamp + '</span>' }));
    b.appendChild(U.h('h1', { class: 'end-title', text: e.title }));
    b.appendChild(U.h('p', { class: 'end-text', html: U.rich(e.text) }));
    if (e.money) b.appendChild(U.h('p', { class: 'end-money ' + K.cls, text: e.money }));

    var sc100 = result.score;
    b.appendChild(U.h('div', { class: 'end-score' },
      U.h('span', { class: 'end-score-n ' + NV.ui.scoreCls(sc100), text: String(sc100) }),
      U.h('span', { class: 'end-score-t' },
        U.h('b', { text: 'баллов из 100' }),
        U.h('span', { text: 'за решения в этой ситуации' }))));

    /* решения */
    var ul = U.h('ul', { class: 'end-decisions' });
    result.decisions.forEach(function (d, i) {
      var V = NV.feedback.VERDICT[d.v];
      ul.appendChild(U.h('li', { class: 'v-' + V.cls },
        U.h('span', { class: 'end-dot', style: '--i:' + Math.min(i, 8), html: NV.icon(V.icon) }),
        U.h('span', null, U.h('span', { class: 'end-d-text', text: d.text }), U.h('small', { text: V.label }))));
    });
    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Ваши решения' }), ul));

    /* после ошибки — безопасный путь по этой же ситуации */
    if ((e.kind !== 'win' || sc100 < 80) && NV.screens.rightPathBlock) {
      var rp = NV.screens.rightPathBlock(sc);
      if (rp) b.appendChild(rp);
    }

    /* как устроена схема */
    if (sc.debrief) {
      var ol = U.h('ol', { class: 'steps' });
      sc.debrief.steps.forEach(function (s) { ol.appendChild(U.h('li', { html: U.rich(s) })); });
      b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Как устроена схема' }), ol));
      b.appendChild(U.h('div', { class: 'rule' },
        U.h('span', { class: 'rule-label', text: 'Главное правило' }),
        U.h('p', { html: U.rich(sc.debrief.rule) })));
    }

    /* если обманули: что делать прямо сейчас */
    if (e.kind === 'loss' && NV.screens.afterLoss) b.appendChild(NV.screens.afterLoss(e.help || sc.help || 'money'));

    /* действия */
    var nx = NV.screens.nextScenario();
    var actions = U.h('div', { class: 'end-actions' });
    if (nx) actions.appendChild(NV.ui.button('Следующая: ' + NV.data.view(nx).title, 'btn-primary btn-wide', function () { NV.engine.start(nx.id); }));
    else if (!NV.store.get().blitz) actions.appendChild(NV.ui.button('Перейти к блицу', 'btn-primary btn-wide', function () { NV.screens.blitz(); }));
    else actions.appendChild(NV.ui.button('Смотреть итоги', 'btn-primary btn-wide', function () { NV.screens.results(); }));
    actions.appendChild(NV.ui.button('Пройти эту ситуацию ещё раз', 'btn-quiet btn-wide', function () { NV.engine.start(sc.id); }, 'refresh'));
    actions.appendChild(NV.ui.button('Проверь родных: отправить эту ситуацию', 'btn-quiet btn-wide', function () { NV.screens.share(sc.id); }, 'share'));
    b.appendChild(actions);

    NV.ui.mount(view, 'forward');
    if (e.kind === 'win') NV.audio.good(); else if (e.kind === 'loss') NV.audio.bad();
  };
})(window.NV = window.NV || {});
