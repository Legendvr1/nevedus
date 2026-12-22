/*
 * Работа над ошибками:
 *  — «Как было бы правильно»: безопасный путь по ситуации после ошибки;
 *  — «Работа над ошибками»: ситуации с опасными решениями и напоминание повторить.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function short(t, n) {
    t = U.plain(t || '').replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
  }

  /* ---------- Как было бы правильно ---------- */

  /** Безопасный путь по графу: на каждом шаге — вариант с наибольшей оценкой */
  function rightPath(sc) {
    var path = [];
    var id = sc.start;
    var seen = {};
    var answered = false; // безопасный путь начался с «не брать трубку» — дальше показываем, что делать, если ответили
    for (var guard = 0; guard < 12 && id && id.indexOf('end:') !== 0 && !seen[id]; guard++) {
      seen[id] = true;
      var st = sc.steps[id];
      if (!st) break;
      var items = (st.items || []).filter(function (it) { return it.text && it.from !== 'me' && it.t !== 'date' && it.t !== 'system'; });
      var said = items.length ? items[items.length - 1].text : '';
      if (st.ring && st.ring.decline && st.ring.decline.s >= 0.8 && !answered) {
        path.push({ said: 'Звонок с незнакомого номера', choice: st.ring.decline.text || 'Не отвечать', why: st.ring.decline.tip || st.ring.decline.fb });
        answered = true;
        seen[id] = false;
        guard--;
        if (!(st.options || []).length) { id = st.ring.decline.next || null; if (!id) break; continue; }
        path.push({ divider: 'Если всё же ответили' });
      }
      if (!(st.options || []).length) {
        if (st.hunt) {
          var H = st.hunt.result || {};
          path.push({ said: '', choice: st.hunt.label || 'Найти все признаки подделки, прежде чем что-то вводить', why: H.tip || H.text || '' });
        }
        id = st.next || null;
        continue;
      }
      var opts = (st.options || []).slice().sort(function (a, b) { return (b.s || 0) - (a.s || 0); });
      var best = opts[0];
      if (!best) break;
      path.push({ said: short(said, 140), choice: best.text, why: best.tip || best.fb });
      id = best.next || null;
    }
    var end = id && id.indexOf('end:') === 0 ? sc.endings[id.slice(4)] : null;
    return { steps: path, end: end };
  }
  NV.screens.rightPath = rightPath;

  NV.screens.rightPathBlock = function (sc) {
    var rp = rightPath(sc);
    if (!rp.steps.length) return null;
    var ol = U.h('ol', { class: 'rp-list' });
    rp.steps.forEach(function (s) {
      if (s.divider) { ol.appendChild(U.h('li', { class: 'rp-div', text: s.divider })); return; }
      ol.appendChild(U.h('li', null,
        s.said ? U.h('p', { class: 'rp-said', text: '«' + s.said.replace(/^«|»$/g, '') + '»' }) : null,
        U.h('p', { class: 'rp-choice', html: NV.icon('check') + '<span>' + U.esc(U.plain(s.choice)) + '</span>' }),
        s.why ? U.h('p', { class: 'rp-why', html: U.rich(s.why) }) : null));
    });
    var box = U.h('section', { class: 'block rp' }, U.h('h2', { text: 'Как было бы правильно' }), ol);
    if (rp.end) box.appendChild(U.h('p', { class: 'rp-end', html: NV.icon('shield') + '<span>Итог: ' + U.esc(rp.end.title) + '</span>' }));
    return box;
  };

  /* ---------- Работа над ошибками ---------- */

  var DAY = 24 * 3600 * 1000;
  NV.screens.mistakeList = function () {
    var st = NV.store.get();
    return NV.data.list().map(function (s) {
      var r = st.results[s.id];
      if (!r) return null;
      var danger = (r.decisions || []).filter(function (d) { return d.v === 'danger'; }).length;
      if (!danger && r.score >= 60) return null;
      return { id: s.id, title: NV.data.view(s).title, score: r.score, danger: danger, at: r.at || 0 };
    }).filter(Boolean);
  };

  NV.screens.mistakesBlock = function () {
    var list = NV.screens.mistakeList();
    if (!list.length) return null;
    var oldest = Math.min.apply(null, list.map(function (m) { return m.at; }));
    var days = Math.floor((Date.now() - oldest) / DAY);
    var sub = days >= 3
      ? 'Прошло ' + days + ' ' + U.plural(days, 'день', 'дня', 'дней') + ' — самое время повторить: так правило запоминается надолго.'
      : 'Здесь ситуации, где были опасные решения. Повторите их через пару дней — так правило запомнится надолго.';
    var ul = U.h('ul', { class: 'mist-list' });
    list.forEach(function (m) {
      var btn = U.h('button', { class: 'mist-item', type: 'button' },
        U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(m.score), text: String(m.score) }),
        U.h('span', { class: 'mist-t', text: m.title }),
        U.h('span', { class: 'mist-go', html: NV.icon('refresh') }));
      btn.setAttribute('aria-label', 'Повторить: ' + m.title + ', было ' + m.score + ' из 100');
      btn.addEventListener('click', function () { NV.audio.unlock(); NV.engine.start(m.id); });
      ul.appendChild(U.h('li', null, btn));
    });
    return U.h('details', { class: 'mist', open: days >= 3 },
      U.h('summary', null, U.h('span', { text: 'Работа над ошибками' }), U.h('em', { text: String(list.length) }), U.h('span', { html: NV.icon('chevdown') })),
      U.h('p', { text: sub }),
      ul);
  };
})(window.NV = window.NV || {});
