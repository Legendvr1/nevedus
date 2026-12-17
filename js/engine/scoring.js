/*
 * Подсчёт результатов.
 *
 * Каждое решение d имеет балл s ∈ [0; 1] (1 — безопасно, 0 — опасно)
 * и вес w (решения о кодах, данных карты и переводах весят 2).
 *   Балл сценария  = 100 · Σ(w·s) / Σw
 *   Индекс защищённости (ИЗ) = среднее баллов пройденных сценариев,
 *   где блиц учитывается как ещё один сценарий.
 *   Устойчивость к приёму t = 100 · Σ(w·s) / Σw по решениям, где применялся t.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var LEVELS = [
    { min: 90, name: 'Кибериммунитет', cls: 'l5', text: 'Вы уверенно распознаёте уловки и выбираете безопасные действия даже под давлением.' },
    { min: 75, name: 'Бдительный', cls: 'l4', text: 'Вы замечаете большинство красных флагов. Осталось закрыть пару слабых мест.' },
    { min: 55, name: 'Осторожный, но уязвимый', cls: 'l3', text: 'Чаще всего вы действуете верно, но отдельные приёмы на вас срабатывают.' },
    { min: 35, name: 'В зоне риска', cls: 'l2', text: 'Мошенникам не так сложно вас убедить. Рекомендации ниже помогут это исправить.' },
    { min: 0, name: 'Лёгкая мишень', cls: 'l1', text: 'Под давлением вы чаще выбираете опасные действия. Хорошая новость: это тренируется.' }
  ];

  function weighted(ds) {
    var sw = 0, sws = 0;
    ds.forEach(function (d) { var w = d.w || 1; sw += w; sws += w * d.s; });
    return sw ? sws / sw : null;
  }

  var S = {
    LEVELS: LEVELS,

    scenarioScore: function (decisions) {
      var v = weighted(decisions);
      return v === null ? 0 : Math.round(v * 100);
    },

    verdictFor: function (s) { return s >= 0.8 ? 'safe' : s >= 0.5 ? 'risky' : 'danger'; },

    level: function (index) {
      for (var i = 0; i < LEVELS.length; i++) if (index >= LEVELS[i].min) return LEVELS[i];
      return LEVELS[LEVELS.length - 1];
    },

    /** Полная сводка по состоянию хранилища */
    summary: function (st) {
      st = st || NV.store.get();
      var scenarios = NV.data.scenarios;
      var done = scenarios.filter(function (s) { return st.results[s.id]; });
      var all = [];
      var parts = done.map(function (s) {
        var r = st.results[s.id];
        r.decisions.forEach(function (d) { all.push(Object.assign({ scn: s.id, scnTitle: s.title }, d)); });
        return { id: s.id, title: s.title, score: r.score, kind: r.kind, ms: r.ms };
      });
      var units = parts.map(function (p) { return p.score; });
      var blitzScore = null;
      if (st.blitz) {
        blitzScore = Math.round(100 * st.blitz.correct / st.blitz.total);
        units.push(blitzScore);
      }
      var index = units.length ? Math.round(units.reduce(function (a, b) { return a + b; }, 0) / units.length) : null;

      /* по приёмам */
      var byTech = {};
      NV.data.techniques.forEach(function (t) {
        var ds = all.filter(function (d) { return (d.tech || []).indexOf(t.id) !== -1; });
        var v = weighted(ds);
        byTech[t.id] = { n: ds.length, pct: v === null ? null : Math.round(v * 100) };
      });

      /* по каналам (блиц тоже вносит вклад) */
      var byChannel = {};
      Object.keys(NV.data.channels).forEach(function (ch) {
        var ds = all.filter(function (d) { return d.ch === ch; });
        if (st.blitz) {
          st.blitz.answers.forEach(function (a) { if (a.ch === ch) ds.push({ s: a.ok ? 1 : 0, w: 1 }); });
        }
        var v = weighted(ds);
        byChannel[ch] = { n: ds.length, pct: v === null ? null : Math.round(v * 100) };
      });

      var mistakes = all.filter(function (d) { return d.v !== 'safe'; })
        .sort(function (a, b) { return (a.s - b.s) || ((b.w || 1) - (a.w || 1)); });

      var timed = all.filter(function (d) { return d.timer; });
      var calm = all.filter(function (d) { return !d.timer && !d.hunt; });
      var avg = function (ds) { return ds.length ? ds.reduce(function (a, d) { return a + d.ms; }, 0) / ds.length : null; };

      var tags = {};
      all.forEach(function (d) { if (d.tag) tags[d.tag] = (tags[d.tag] || 0) + 1; });

      return {
        index: index,
        level: index === null ? null : S.level(index),
        scenarios: parts,
        scenariosDone: done.length,
        scenariosTotal: scenarios.length,
        blitz: st.blitz ? { score: blitzScore, correct: st.blitz.correct, total: st.blitz.total } : null,
        complete: done.length === scenarios.length && !!st.blitz,
        decisions: all,
        byTech: byTech,
        byChannel: byChannel,
        mistakes: mistakes,
        dangerCount: all.filter(function (d) { return d.v === 'danger'; }).length,
        tags: tags,
        avgMs: avg(all.filter(function (d) { return !d.hunt; })),
        avgTimedMs: avg(timed),
        avgCalmMs: avg(calm),
        timeouts: all.reduce(function (a, d) { return a + (d.timeouts || 0); }, 0),
        totalMs: parts.reduce(function (a, p) { return a + (p.ms || 0); }, 0) + (st.blitz ? st.blitz.ms || 0 : 0),
        self: st.self,
        participant: st.participant
      };
    },

    /** Персональные рекомендации: до 5 штук, от конкретных ошибок к общим */
    recommendations: function (sum) {
      var R = NV.data.recommendations;
      var out = [], seen = {};
      var add = function (key, reason) {
        if (out.length >= 5 || seen[key] || !R[key]) return;
        seen[key] = true;
        out.push(Object.assign({ key: key, reason: reason }, R[key]));
      };
      // 1. конкретные ошибки (по тяжести)
      var tagOrder = ['transfer', 'gave-code', 'card-data', 'login-code', 'dropper', 'trusted-relative', 'voice-trust', 'trusted-boss', 'kept-secret', 'left-platform', 'clicked-link', 'spread'];
      var tagWhere = {};
      sum.decisions.forEach(function (d) {
        if (!d.tag || !d.scnTitle) return;
        var a = tagWhere[d.tag] = tagWhere[d.tag] || [];
        if (a.indexOf(d.scnTitle) === -1) a.push(d.scnTitle);
      });
      var where = function (t) {
        var a = (tagWhere[t] || []).map(function (x) { return '«' + x + '»'; });
        if (!a.length) return 'Ошибка в тренировке';
        return (a.length === 1 ? 'Ситуация ' : 'Ситуации ') + (a.length > 1 ? a.slice(0, -1).join(', ') + ' и ' + a[a.length - 1] : a[0]);
      };
      tagOrder.forEach(function (t) { if (sum.tags[t]) add('tag:' + t, where(t)); });
      // 2. переоценка себя
      if (sum.self !== null && sum.index !== null) {
        var gap = sum.self * 10 - sum.index;
        if (gap >= 20) add('self:overconfident', 'Самооценка выше результата');
      }
      // 3. самые слабые приёмы
      Object.keys(sum.byTech)
        .filter(function (k) { return sum.byTech[k].pct !== null && sum.byTech[k].pct < 70; })
        .sort(function (a, b) { return sum.byTech[a].pct - sum.byTech[b].pct; })
        .forEach(function (k) { add('tech:' + k, 'Слабое место: ' + NV.data.techById[k].name.toLowerCase()); });
      // 4. слабые каналы
      Object.keys(sum.byChannel)
        .filter(function (k) { return sum.byChannel[k].pct !== null && sum.byChannel[k].pct < 70; })
        .sort(function (a, b) { return sum.byChannel[a].pct - sum.byChannel[b].pct; })
        .forEach(function (k) { add('channel:' + k, 'Канал: ' + NV.data.channels[k].name.toLowerCase()); });
      // 5. общие
      if (sum.self !== null && sum.index !== null && sum.index - sum.self * 10 >= 25) add('self:underconfident', 'Самооценка ниже результата');
      add('base:selfban', 'Полезная мера');
      add('base:2fa', 'Полезная мера');
      add('base:family', 'Полезная мера');
      return out;
    },

    /** Значки за поведение */
    badges: function (sum) {
      var ds = sum.decisions;
      var has = function (tag) { return ds.some(function (d) { return d.tag === tag; }); };
      var list = [
        { id: 'hangup', icon: 'callend', name: 'Кладёт трубку', text: 'Прервали разговор с мошенником', ok: has('hangup') },
        { id: 'verify', icon: 'phone', name: 'Перезванивает сам', text: 'Проверили собеседника по другому каналу', ok: ds.filter(function (d) { return d.tag === 'verify'; }).length >= 2 },
        { id: 'domain', icon: 'globe', name: 'Читает домены', text: 'Нашли поддельный адрес сайта', ok: ds.some(function (d) { return d.hunt && d.huntDomain; }) },
        { id: 'codes', icon: 'key', name: 'Хранитель кодов', text: 'Ни разу не отдали код из СМС', ok: sum.scenariosDone >= 4 && !has('gave-code') && !has('login-code') },
        { id: 'eye', icon: 'eye', name: 'Зоркий глаз', text: 'Блиц: 10 и более верных ответов', ok: !!(sum.blitz && sum.blitz.correct >= 10) },
        { id: 'clean', icon: 'shield', name: 'Ни одной опасной ошибки', text: 'Все сценарии без опасных решений', ok: sum.scenariosDone === sum.scenariosTotal && sum.dangerCount === 0 }
      ];
      return list;
    },

    /** Текст для исследователя (копируется в буфер) */
    exportText: function (sum) {
      var st = NV.store.get();
      var L = [];
      L.push('НеВедусь: результаты тренировки');
      L.push('Участник: ' + (st.participant || 'не указан'));
      L.push('Дата: ' + U.fmtDateTime(Date.now()));
      L.push('Индекс защищённости: ' + sum.index + '/100 (' + sum.level.name + ')');
      L.push('Самооценка до тренировки: ' + (st.self !== null ? st.self + '/10' : 'нет'));
      L.push('Сценарии: ' + sum.scenarios.map(function (p) { return p.title + ' ' + p.score; }).join('; '));
      if (sum.blitz) L.push('Блиц: ' + sum.blitz.correct + ' из ' + sum.blitz.total);
      L.push('Устойчивость к приёмам: ' + NV.data.techniques.map(function (t) {
        var v = sum.byTech[t.id].pct; return t.short + ' ' + (v === null ? 'н/д' : v);
      }).join('; '));
      L.push('Опасных решений: ' + sum.dangerCount + '; рискованных: ' + (sum.mistakes.length - sum.dangerCount));
      if (sum.avgMs) L.push('Среднее время решения: ' + (sum.avgMs / 1000).toFixed(1).replace('.', ',') + ' с' + (sum.avgTimedMs ? '; под таймером: ' + (sum.avgTimedMs / 1000).toFixed(1).replace('.', ',') + ' с' : ''));
      L.push('Общее время: ' + U.fmtDuration(sum.totalMs));
      // строка для таблицы (разделитель — точка с запятой)
      var row = [st.participant || '', U.fmtDate(Date.now()), st.self !== null ? st.self : '', sum.index]
        .concat(NV.data.scenarios.map(function (s) { return st.results[s.id] ? st.results[s.id].score : ''; }))
        .concat([sum.blitz ? sum.blitz.correct : '', sum.dangerCount, sum.avgMs ? (sum.avgMs / 1000).toFixed(1).replace('.', ',') : '']);
      L.push('');
      L.push('Строка для таблицы: ' + row.join(';'));
      return L.join('\n');
    }
  };

  NV.scoring = S;
})(window.NV = window.NV || {});
