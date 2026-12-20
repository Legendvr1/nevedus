/*
 * Хранилище прогресса в localStorage.
 * Данные не покидают устройство: сервера у тренажёра нет.
 */
(function (NV) {
  'use strict';

  var KEY = 'nevedus.v1';
  var memory = null; // запасной вариант, если localStorage недоступен

  function blank() {
    return {
      v: 1,
      audience: null,      // 'teen' — школьник, 'adult' — взрослый
      self: null,          // самооценка до тренировки, 1–10
      startedAt: null,
      finishedAt: null,
      results: {},         // id сценария -> результат
      blitz: null,         // результат блица
      day: null,           // «Обычный день»: { best, last, plays }
      seenTech: [],        // встреченные приёмы (для справочника)
      history: [],         // прошлые попытки: {date, index, self}
      settings: { sound: true, voice: true, fast: false, big: false, level: 'normal' }
    };
  }

  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      return data && data.v === 1 ? data : null;
    } catch (e) {
      return memory;
    }
  }

  function write(data) {
    memory = data;
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* приватный режим — работаем в памяти */ }
  }

  var state = read() || blank();
  // поля, добавленные в новых версиях
  var b = blank();
  Object.keys(b).forEach(function (k) { if (state[k] === undefined) state[k] = b[k]; });
  Object.keys(b.settings).forEach(function (k) { if (state.settings[k] === undefined) state.settings[k] = b.settings[k]; });

  var S = {
    get: function () { return state; },
    save: function () { write(state); },
    set: function (patch) { Object.assign(state, patch); write(state); },
    setting: function (k, v) {
      if (v === undefined) return state.settings[k];
      state.settings[k] = v; write(state);
      document.documentElement.classList.toggle('fast', !!state.settings.fast);
      document.documentElement.classList.toggle('big', !!state.settings.big);
    },

    hasProgress: function () {
      return Object.keys(state.results).length > 0 || !!state.blitz || state.self !== null;
    },

    recordScenario: function (id, result) {
      if (!state.startedAt) state.startedAt = Date.now();
      state.results[id] = result;
      write(state);
    },
    recordBlitz: function (result) {
      if (!state.startedAt) state.startedAt = Date.now();
      state.blitz = result;
      write(state);
    },
    seeTechniques: function (ids) {
      var fresh = [];
      (ids || []).forEach(function (id) {
        if (state.seenTech.indexOf(id) === -1) { state.seenTech.push(id); fresh.push(id); }
      });
      if (fresh.length) write(state);
      return fresh;
    },
    /** Завершение попытки: сохраняем в историю */
    finishAttempt: function (index) {
      var last = state.history[state.history.length - 1];
      var stamp = state.startedAt || Date.now();
      if (last && last.started === stamp) { last.index = index; last.date = Date.now(); }
      else state.history.push({ started: stamp, date: Date.now(), index: index, self: state.self });
      state.finishedAt = state.finishedAt || Date.now();
      write(state);
    },
    /** Новая попытка: прогресс очищается, история и настройки остаются */
    recordDay: function (r) {
      var d = state.day || { best: null, plays: 0 };
      d.plays++;
      d.last = r;
      if (!d.best || r.score > d.best.score) d.best = r;
      state.day = d;
      write(state);
    },
    restart: function () {
      var keep = { history: state.history, settings: state.settings, seenTech: state.seenTech, audience: state.audience, day: state.day };
      state = blank();
      Object.assign(state, keep);
      write(state);
    },
    /** Полный сброс */
    wipe: function () {
      state = blank();
      try { window.localStorage.removeItem(KEY); } catch (e) { memory = null; }
    }
  };

  NV.store = S;
})(window.NV = window.NV || {});
