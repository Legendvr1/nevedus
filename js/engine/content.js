/*
 * Содержание под конкретного человека.
 *
 * 1. Аудитория. На старте человек выбирает «школьник» или «взрослый».
 *    У каждой ситуации есть список audience: ['teen', 'adult'].
 *    Карта, итоги и индекс строятся только по ситуациям своей аудитории.
 *
 * 2. Подстановки. В текстах ситуации можно писать {{ключ}}.
 *    Значения берутся из sc.vars:
 *      vars.teen / vars.adult — свои для школьника и взрослого
 *      vars.pick  — { ключ: [вариант, вариант…] } — случайный выбор
 *      vars.sets  — [ {ключи…}, {ключи…} ] — случайный согласованный набор
 *    (например, сумма на карте и сумма «перевода» меняются вместе).
 *    При каждом запуске получается своя версия: имена, суммы, номера,
 *    время. Для списков и заголовков берётся первый вариант.
 */
(function (NV) {
  'use strict';

  var D = NV.data;
  var AUD = {
    teen: { id: 'teen', name: 'Школьник', short: 'школьник' },
    adult: { id: 'adult', name: 'Взрослый', short: 'взрослый' }
  };
  D.AUDIENCES = AUD;

  function aud(a) { return a || NV.store.get().audience || 'teen'; }
  D.audience = function () { return aud(); };

  D.forAudience = function (sc, a) {
    var list = sc.audience || ['teen', 'adult'];
    return list.indexOf(aud(a)) !== -1;
  };

  /** Ситуации текущей (или заданной) аудитории по порядку */
  D.list = function (a) {
    return D.scenarios.filter(function (s) { return D.forAudience(s, a); });
  };

  function pickOne(arr, random) {
    if (!Array.isArray(arr)) return arr;
    return random ? arr[Math.floor(Math.random() * arr.length)] : arr[0];
  }

  /** Значения подстановок для запуска */
  D.varsFor = function (sc, a, random) {
    var v = sc.vars || {};
    var out = {};
    Object.assign(out, v.common || {});
    Object.assign(out, v[aud(a)] || {});
    if (v.sets && v.sets.length) Object.assign(out, pickOne(v.sets, random));
    Object.keys(v.pick || {}).forEach(function (k) { out[k] = pickOne(v.pick[k], random); });
    // значения сами могут содержать подстановки ({{name}} внутри роли)
    for (var pass = 0; pass < 3; pass++) {
      Object.keys(out).forEach(function (k) { if (typeof out[k] === 'string') out[k] = fill(out[k], out); });
    }
    return out;
  };

  function fill(str, vars) {
    return str.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, function (m, k) {
      return vars[k] !== undefined ? String(vars[k]) : m;
    });
  }
  D.fill = fill;

  function deepFill(x, vars, key) {
    if (typeof x === 'string') return fill(x, vars);
    if (Array.isArray(x)) return x.map(function (y) { return deepFill(y, vars); });
    if (x && typeof x === 'object') {
      var o = {};
      Object.keys(x).forEach(function (k) { o[k] = k === 'vars' ? x[k] : deepFill(x[k], vars, k); });
      return o;
    }
    return x;
  }

  /**
   * Готовая к игре копия ситуации: все {{…}} заменены.
   * random=true — случайные детали (для настоящего прохождения).
   */
  D.instance = function (sc, a, random) {
    var vars = D.varsFor(sc, a, random);
    var inst = deepFill(sc, vars);
    inst.base = sc;
    inst.varsUsed = vars;
    return inst;
  };

  /** Заголовок/описание без случайностей — для списков */
  D.view = function (sc, a) {
    var key = '_view_' + aud(a);
    if (!sc[key]) Object.defineProperty(sc, key, { value: D.instance(sc, a, false), enumerable: false });
    return sc[key];
  };

  /** Карточки блица для аудитории (у карточки может быть audience) */
  D.blitzList = function (a) {
    return (D.blitz || []).filter(function (c) { return !c.audience || c.audience.indexOf(aud(a)) !== -1; });
  };

  /** Сложность: множитель таймеров давления */
  D.LEVELS = {
    calm: { id: 'calm', name: 'Спокойно', text: 'Без таймеров: можно подумать сколько угодно', timer: 0, dayScams: 2 },
    normal: { id: 'normal', name: 'Обычно', text: 'Собеседник торопит, как в жизни', timer: 1, dayScams: 3 },
    hard: { id: 'hard', name: 'Жёстко', text: 'Таймеры короче, в «Обычном дне» больше ловушек', timer: 0.65, dayScams: 4 }
  };
  D.level = function () { return D.LEVELS[NV.store.setting('level')] || D.LEVELS.normal; };
  D.timerFor = function (sec) {
    if (!sec) return 0;
    var k = D.level().timer;
    return k ? Math.max(6, Math.round(sec * k)) : 0;
  };
})(window.NV = window.NV || {});
