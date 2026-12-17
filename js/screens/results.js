/*
 * Итоги: индекс защищённости, сравнение с самооценкой,
 * устойчивость к приёмам и каналам, ошибки, рекомендации, значки.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /** Список-«метр»: название, полоса, число. Слабые места подписаны. */
  function meterList(rows) {
    var ul = U.h('ul', { class: 'meters' });
    rows.forEach(function (r) {
      var none = r.pct === null;
      var weak = !none && r.pct < 50;
      var li = U.h('li', { class: 'meter' + (weak ? ' weak' : '') + (none ? ' none' : ''), title: r.hint || '' },
        U.h('span', { class: 'meter-name' },
          r.icon ? U.h('span', { html: NV.icon(r.icon) }) : null,
          U.h('span', { text: r.name }),
          weak ? U.h('em', { class: 'meter-flag', text: 'слабое место' }) : null),
        U.h('span', { class: 'meter-track', 'aria-hidden': 'true' }, U.h('span', { class: 'meter-bar', style: { width: (none ? 0 : r.pct) + '%' } })),
        U.h('span', { class: 'meter-val', text: none ? 'н/д' : String(r.pct) }));
      ul.appendChild(li);
    });
    return ul;
  }

  NV.screens.results = function () {
    NV.engine.stop();
    var sum = NV.scoring.summary();
    var view = NV.ui.page({ title: 'Итоги', tab: 'res', cls: 'results' });
    var b = view.body;

    if (sum.index === null) {
      b.appendChild(U.h('div', { class: 'empty' },
        U.h('p', { class: 'hand-note', text: 'Здесь появится ваш индекс защищённости' }),
        U.h('p', { text: 'Пройдите хотя бы одну ситуацию, а лучше все семь и блиц: индекс получится точнее.' }),
        NV.ui.button('К тренировке', 'btn-primary btn-wide', function () { NV.screens.map(); })));
      NV.ui.mount(view, 'forward');
      return;
    }

    if (sum.complete) NV.store.finishAttempt(sum.index);

    /* --- индекс --- */
    var hero = U.h('div', { class: 'idx' },
      U.h('div', { class: 'idx-num-wrap' },
        U.h('span', { class: 'idx-num ' + NV.ui.scoreCls(sum.index), text: String(sum.index) }),
        U.h('span', { class: 'idx-of', text: 'из 100' })),
      U.h('div', { class: 'idx-txt' },
        U.h('span', { class: 'idx-label', text: 'Индекс защищённости' }),
        U.h('b', { class: 'idx-level', text: sum.level.name }),
        U.h('p', { text: sum.level.text })));
    b.appendChild(hero);
    setTimeout(function () { NV.marks.mark(U.$('.idx-num-wrap', hero), '', { delay: 200 }); }, 300);

    if (!sum.complete) {
      var left = (sum.scenariosTotal - sum.scenariosDone) + (sum.blitz ? 0 : 1);
      b.appendChild(U.h('div', { class: 'note-box' },
        U.h('p', { text: 'Индекс предварительный: осталось пройти ' + left + ' ' + U.plural(left, 'задание', 'задания', 'заданий') + '.' }),
        NV.ui.button('Продолжить тренировку', 'btn-quiet', function () { NV.screens.map(); })));
    }

    /* --- самооценка против результата --- */
    if (sum.self !== null) {
      var selfPct = sum.self * 10;
      var gap = selfPct - sum.index;
      var verdict = gap >= 20 ? 'Вы оценили себя заметно выше результата. Это частая ловушка: уверенность «меня не обманут» снижает бдительность.'
        : gap <= -20 ? 'Результат выше вашей самооценки: вы защищены лучше, чем думали.'
          : gap >= 10 ? 'Самооценка немного выше результата: уверенности чуть больше, чем навыка.'
            : gap <= -10 ? 'Результат немного выше самооценки: вы справляетесь лучше, чем думаете.'
              : 'Ваша самооценка почти совпала с результатом.';
      var lo = Math.min(selfPct, sum.index), hi = Math.max(selfPct, sum.index);
      b.appendChild(U.h('section', { class: 'block' },
        U.h('h2', { text: 'Уверенность и результат' }),
        U.h('div', { class: 'dumb', role: 'img', 'aria-label': 'Самооценка ' + selfPct + ' из 100, результат ' + sum.index + ' из 100' },
          U.h('span', { class: 'dumb-track' }),
          U.h('span', { class: 'dumb-link', style: { left: lo + '%', width: (hi - lo) + '%' } }),
          U.h('span', { class: 'dumb-pt self', style: { left: selfPct + '%' } }, U.h('i', { text: 'Самооценка ' + selfPct })),
          U.h('span', { class: 'dumb-pt res', style: { left: sum.index + '%' } }, U.h('i', { text: 'Результат ' + sum.index }))),
        U.h('div', { class: 'dumb-axis', 'aria-hidden': 'true' }, U.h('span', { text: '0' }), U.h('span', { text: '50' }), U.h('span', { text: '100' })),
        U.h('p', { class: 'block-text', text: verdict })));
    }

    /* --- приёмы --- */
    var techRows = NV.data.techniques.map(function (t) {
      var v = sum.byTech[t.id];
      return { name: t.name, icon: t.icon, pct: v.pct, hint: v.n ? t.name + ': ' + v.pct + '% безопасных решений, решений: ' + v.n : 'Ещё не встречался' };
    }).sort(function (a, c) { return (a.pct === null ? 101 : a.pct) - (c.pct === null ? 101 : c.pct); });
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'Устойчивость к приёмам' }),
      U.h('p', { class: 'block-sub', text: 'Доля безопасных решений там, где мошенник применял приём. Сверху — самые слабые места.' }),
      meterList(techRows)));

    /* --- каналы --- */
    var chRows = Object.keys(NV.data.channels).map(function (k) {
      var c = NV.data.channels[k], v = sum.byChannel[k];
      return { name: c.name, icon: c.icon, pct: v.pct, hint: v.n ? c.name + ': ' + v.pct + '%, решений: ' + v.n : 'Нет данных' };
    }).sort(function (a, c) { return (a.pct === null ? 101 : a.pct) - (c.pct === null ? 101 : c.pct); });
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'По каналам атак' }),
      meterList(chRows)));

    /* --- ситуации --- */
    var sl = U.h('ul', { class: 'res-scn' });
    NV.data.scenarios.forEach(function (s) {
      var r = NV.store.get().results[s.id];
      var li = U.h('li', null,
        U.h('span', { text: s.order + '. ' + s.title }),
        r ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(r.score), text: String(r.score) }) : U.h('span', { class: 'map-time', text: 'не пройдена' }));
      sl.appendChild(li);
    });
    sl.appendChild(U.h('li', null, U.h('span', { text: 'Блиц' }),
      sum.blitz ? U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(sum.blitz.score), text: sum.blitz.correct + '/' + sum.blitz.total }) : U.h('span', { class: 'map-time', text: 'не пройден' })));
    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'По ситуациям' }), sl));

    /* --- рекомендации --- */
    var recs = NV.scoring.recommendations(sum);
    var rl = U.h('ol', { class: 'recs' });
    recs.forEach(function (r) {
      rl.appendChild(U.h('li', null,
        U.h('span', { class: 'rec-why', text: r.reason }),
        U.h('b', { text: r.title }),
        U.h('p', { text: r.text })));
    });
    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Персональные рекомендации' }), rl));

    /* --- ошибки --- */
    if (sum.mistakes.length) {
      var ml = U.h('ul', { class: 'mistakes' });
      sum.mistakes.slice(0, 6).forEach(function (d) {
        var V = NV.feedback.VERDICT[d.v];
        ml.appendChild(U.h('li', { class: 'v-' + V.cls },
          U.h('span', { class: 'end-dot', html: NV.icon(V.icon) }),
          U.h('span', null,
            U.h('small', { text: d.scnTitle }),
            U.h('span', { class: 'sr-only', text: V.label + '. ' }),
            U.h('span', { text: d.text }))));
      });
      b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Решения, которые стоит пересмотреть' }), ml));
    }

    /* --- значки --- */
    var bl = U.h('ul', { class: 'badges' });
    NV.scoring.badges(sum).forEach(function (bd) {
      bl.appendChild(U.h('li', { class: bd.ok ? 'on' : 'off', title: bd.text },
        U.h('span', { class: 'badge-ic', html: NV.icon(bd.icon) }),
        U.h('b', { text: bd.name }),
        U.h('span', { text: bd.ok ? bd.text : 'Пока не получен' })));
    });
    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Значки' }), bl));

    /* --- время --- */
    var sec = function (ms) { return (ms / 1000).toFixed(1).replace('.', ','); };
    if (sum.avgCalmMs && sum.avgTimedMs) {
      b.appendChild(U.h('section', { class: 'block' },
        U.h('h2', { text: 'Как давление влияет на решения' }),
        U.h('p', { class: 'block-text', text: 'Без таймера вы думали в среднем ' + sec(sum.avgCalmMs) + ' с, а когда «собеседник ждал ответа» — ' + sec(sum.avgTimedMs) + ' с. ' + (sum.avgTimedMs < sum.avgCalmMs ? 'Под давлением решения принимаются быстрее, и на это рассчитывают мошенники.' : 'Вы не позволили таймеру себя торопить.') })));
    }

    /* --- история попыток --- */
    var hist = NV.store.get().history;
    if (hist.length > 1) {
      var hl = U.h('ol', { class: 'hist' });
      hist.slice(-5).forEach(function (h, k, arr) {
        var prev = k > 0 ? arr[k - 1].index : null;
        hl.appendChild(U.h('li', null,
          U.h('span', { text: U.fmtDate(h.date) }),
          U.h('b', { text: String(h.index) }),
          prev !== null ? U.h('span', { class: 'hist-d ' + (h.index >= prev ? 'up' : 'down'), text: (h.index >= prev ? '+' : '') + (h.index - prev) }) : U.h('span')));
      });
      b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Ваши попытки' }), hl));
    }

    /* --- действия --- */
    var acts = U.h('div', { class: 'res-actions' });
    acts.appendChild(NV.ui.button('Скопировать результаты', 'btn-primary btn-wide', function () {
      U.copy(NV.scoring.exportText(NV.scoring.summary())).then(function (ok) {
        NV.ui.toast(ok ? 'Результаты скопированы. Отправьте их исследователю' : 'Не удалось скопировать: выделите текст вручную', ok ? 'check' : 'alert');
      });
    }, 'copy'));
    acts.appendChild(NV.ui.button('Памятка для печати', 'btn-quiet btn-wide', function () { NV.screens.printMemo(sum); }, 'print'));
    acts.appendChild(NV.ui.button('Пройти заново', 'btn-quiet btn-wide', function () {
      NV.ui.confirm('Начать новую попытку?', 'Текущие результаты сохранятся в истории попыток.', 'Начать', 'Отмена').then(function (ok) {
        if (!ok) return;
        if (sum.complete) NV.store.finishAttempt(sum.index);
        NV.store.restart();
        NV.screens.start();
      });
    }, 'refresh'));
    b.appendChild(acts);

    NV.ui.mount(view, 'forward');
  };
})(window.NV = window.NV || {});
