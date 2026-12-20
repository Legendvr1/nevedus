/*
 * Практика и исследование:
 *  — «Как было бы правильно»: безопасный путь по ситуации после ошибки;
 *  — «Работа над ошибками»: ситуации с опасными решениями и напоминание повторить;
 *  — код результата для анкеты и страница расшифровки кодов для организатора;
 *  — печать карточек блица для урока без компьютеров.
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
    return U.h('section', { class: 'block mist' + (days >= 3 ? ' due' : '') },
      U.h('h2', { text: 'Работа над ошибками' }),
      U.h('p', { class: 'block-sub', text: sub }),
      ul);
  };

  /* ---------- Код результата ----------
     Биты: версия (2), вариант (1), индекс (7), блиц (4), самооценка (4),
     16 ситуаций по 3 бита (0 — не пройдена, 1–7 — балл ступенями по 1/6),
     контрольная сумма (7). Алфавит Крокфорда: без I, L, O, U. */

  var ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  var SLOTS = 16;

  function bits(n, w) { var s = n.toString(2); while (s.length < w) s = '0' + s; return s.slice(-w); }
  function check(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 5 + (str.charCodeAt(i) - 47) + i) % 127;
    return h;
  }
  function order(aud) {
    return NV.data.list(aud).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  }

  NV.screens.resultCode = function () {
    var st = NV.store.get();
    var sum = NV.scoring.summary();
    var aud = st.audience === 'teen' ? 'teen' : 'adult';
    var s = bits(1, 2) + (aud === 'adult' ? '1' : '0');
    s += bits(sum.index === null ? 127 : sum.index, 7);
    s += bits(st.blitz ? Math.min(14, st.blitz.correct) : 15, 4);
    s += bits(st.self ? st.self : 0, 4);
    var list = order(aud);
    for (var i = 0; i < SLOTS; i++) {
      var r = list[i] && st.results[list[i].id];
      s += bits(r ? 1 + Math.round(r.score / 100 * 6) : 0, 3);
    }
    s += bits(check(s), 7);
    while (s.length % 5) s += '0';
    var out = '';
    for (var k = 0; k < s.length; k += 5) out += ALPH[parseInt(s.slice(k, k + 5), 2)];
    return out.replace(/(.{5})(?=.)/g, '$1-');
  };

  function decode(code) {
    var c = String(code || '').toUpperCase().replace(/[\s\-–—.]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (!c) return null;
    var s = '';
    for (var i = 0; i < c.length; i++) {
      var v = ALPH.indexOf(c[i]);
      if (v < 0) return { error: 'лишний символ «' + c[i] + '»' };
      s += bits(v, 5);
    }
    var need = 2 + 1 + 7 + 4 + 4 + SLOTS * 3;
    if (s.length < need + 7) return { error: 'код слишком короткий' };
    var body = s.slice(0, need);
    if (parseInt(s.slice(need, need + 7), 2) !== check(body)) return { error: 'код переписан с ошибкой' };
    var p = 3;
    function take(w) { var v = parseInt(body.slice(p, p + w), 2); p += w; return v; }
    var aud = body[2] === '1' ? 'adult' : 'teen';
    var index = take(7), blitz = take(4), self = take(4);
    var list = order(aud);
    var scores = [];
    for (var j = 0; j < SLOTS; j++) {
      var q = take(3);
      if (list[j]) scores.push({ id: list[j].id, title: NV.data.view(list[j], aud).title, score: q ? Math.round((q - 1) * 100 / 6) : null });
    }
    return { aud: aud, index: index === 127 ? null : index, blitz: blitz === 15 ? null : blitz, self: self || null, scores: scores };
  }
  NV.screens.decodeResult = decode;

  NV.screens.resultCodeBlock = function (complete) {
    var code = NV.screens.resultCode();
    return U.h('section', { class: 'block code-block' },
      U.h('h2', { text: 'Код результата' }),
      U.h('p', { class: 'code-val', text: code }),
      U.h('p', { class: 'block-sub', text: (complete ? '' : 'Тренировка ещё не закончена, код изменится. ') +
        'Для исследования: перепишите код в анкету. По нему организатор узнает индекс, результат блица и баллы по ситуациям. Код ничего никуда не отправляет.' }));
  };

  /** Страница организатора: расшифровка кодов из анкет */
  NV.screens.codes = function () {
    NV.engine.stop();
    var view = NV.ui.page({ title: 'Коды участников', back: function () { NV.screens.more(); }, backLabel: 'Назад', cls: 'codes' });
    var b = view.body;
    b.appendChild(U.h('p', { class: 'block-text', text: 'Вставьте коды из анкет — по одному в строке. Перед кодом можно написать номер участника через пробел или двоеточие, например: «Т-07: 4K7MQ-2XD9F-3TAB1». Расшифровка идёт на этом устройстве, данные никуда не отправляются.' }));
    var area = U.h('textarea', { class: 'field-input codes-in', rows: 6, 'aria-label': 'Коды участников', placeholder: 'Т-01: XXXXX-XXXXX-XXXXX' });
    var out = U.h('div', { class: 'codes-out' });
    var csvBtn = NV.ui.button('Скачать таблицу (CSV)', 'btn-quiet btn-wide', function () { download(); }, 'download');
    csvBtn.hidden = true;
    var rows = [];

    function parse() {
      rows = [];
      area.value.split(/\n/).forEach(function (line) {
        line = line.trim();
        if (!line) return;
        var m = /^(.*?)[\s:;,]+([0-9A-Za-z]{5}[\s\-]?[0-9A-Za-z]{5}[\s\-]?[0-9A-Za-z]{3,5})$/.exec(line);
        var label = m ? m[1].trim() : '';
        var code = m ? m[2] : line;
        rows.push({ label: label, code: code, r: decode(code) });
      });
      draw();
    }
    function draw() {
      out.innerHTML = '';
      csvBtn.hidden = !rows.some(function (x) { return x.r && !x.r.error; });
      if (!rows.length) return;
      var tbl = U.h('table', { class: 'codes-t' });
      var head = U.h('tr', null, ['Участник', 'Вариант', 'Самооценка', 'Индекс', 'Блиц', 'По ситуациям'].map(function (t) { return U.h('th', { text: t }); }));
      tbl.appendChild(U.h('thead', null, head));
      var tb = U.h('tbody');
      rows.forEach(function (x) {
        if (!x.r || x.r.error) {
          tb.appendChild(U.h('tr', { class: 'bad' }, U.h('td', { text: x.label || x.code }), U.h('td', { colspan: 5, text: 'Не удалось прочитать: ' + (x.r ? x.r.error : 'пустой код') })));
          return;
        }
        var r = x.r;
        tb.appendChild(U.h('tr', null,
          U.h('td', { text: x.label || '—' }),
          U.h('td', { text: r.aud === 'teen' ? 'школьник' : 'взрослый' }),
          U.h('td', { text: r.self === null ? '—' : String(r.self) }),
          U.h('td', { text: r.index === null ? '—' : String(r.index) }),
          U.h('td', { text: r.blitz === null ? '—' : r.blitz + ' из 12' }),
          U.h('td', { class: 'codes-sc', text: r.scores.map(function (s, i) { return (i + 1) + ': ' + (s.score === null ? '—' : s.score); }).join('  ') })));
      });
      tbl.appendChild(tb);
      out.appendChild(U.h('div', { class: 'codes-wrap' }, tbl));
      out.appendChild(U.h('p', { class: 'fine', text: 'Баллы по ситуациям в коде округлены до ступеней 0, 17, 33, 50, 67, 83, 100. Индекс и блиц — точные.' }));
    }
    function download() {
      var max = 0;
      rows.forEach(function (x) { if (x.r && x.r.scores) max = Math.max(max, x.r.scores.length); });
      var head = ['участник', 'вариант', 'самооценка', 'индекс', 'блиц'];
      for (var i = 1; i <= max; i++) head.push('ситуация ' + i);
      var lines = [head.join(';')];
      rows.forEach(function (x) {
        if (!x.r || x.r.error) return;
        var r = x.r;
        var cells = [x.label, r.aud === 'teen' ? 'школьник' : 'взрослый', r.self === null ? '' : r.self, r.index === null ? '' : r.index, r.blitz === null ? '' : r.blitz];
        for (var j = 0; j < max; j++) cells.push(r.scores[j] && r.scores[j].score !== null ? r.scores[j].score : '');
        lines.push(cells.join(';'));
      });
      var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nevedus-kody.csv';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    area.addEventListener('input', parse);
    b.appendChild(U.h('section', { class: 'block' }, area));
    b.appendChild(out);
    b.appendChild(csvBtn);
    NV.ui.mount(view, 'forward');
  };

  /* ---------- Печать карточек блица ---------- */

  NV.screens.printBlitz = function () {
    var old = document.getElementById('printable');
    if (old) old.remove();
    var CH = { sms: 'СМС', call: 'Звонок', messenger: 'Мессенджер', market: 'Объявления', web: 'Сайт' };
    var cards = NV.data.blitz.map(function (c, i) {
      return U.h('div', { class: 'p-card' },
        U.h('div', { class: 'p-card-h', text: (i + 1) + '. ' + (CH[c.ch] || 'Сообщение') + (c.from ? ' — ' + U.plain(c.from) : '') }),
        c.ctx ? U.h('p', { class: 'p-card-ctx', text: U.plain(c.ctx) }) : null,
        U.h('p', { class: 'p-card-text', text: U.plain(c.text) }),
        U.h('p', { class: 'p-card-q', text: 'Безопасно или мошенники?' }),
        U.h('div', { class: 'p-card-a' },
          U.h('b', { text: 'Ответ: ' + (c.scam ? 'мошенники.' : 'безопасно.') + ' ' }),
          U.h('span', { text: U.plain(c.why) })));
    });
    var el = U.h('div', { id: 'printable', class: 'p-blitz' },
      U.h('h1', { text: 'Блиц «Безопасно или мошенники?»' }),
      U.h('p', { class: 'p-sub', text: 'Карточки для урока: разрежьте по рамкам, ответ можно отогнуть по пунктиру.' }),
      U.h('div', { class: 'p-cards' }, cards));
    document.body.appendChild(el);
    setTimeout(function () { window.print(); }, 50);
  };
})(window.NV = window.NV || {});
