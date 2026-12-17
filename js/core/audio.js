/*
 * Звук без файлов: рингтон и сигналы синтезируются через Web Audio API,
 * «голос» собеседника — встроенный синтез речи браузера (если он есть).
 */
(function (NV) {
  'use strict';

  var ctx = null;
  var ringTimer = null;

  function ac() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ctx = new C(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function soundOn() { return NV.store.setting('sound'); }

  function tone(freq, start, dur, vol, type) {
    var c = ac(); if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    var t = c.currentTime + start;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  var A = {
    /** Разблокировать звук после первого касания (политика автозапуска) */
    unlock: function () { if (soundOn()) ac(); },

    ping: function () {
      if (!soundOn()) return;
      tone(880, 0, 0.14, 0.08); tone(1320, 0.09, 0.22, 0.06);
    },
    sms: function () {
      if (!soundOn()) return;
      tone(1046, 0, 0.12, 0.07); tone(1318, 0.12, 0.12, 0.07); tone(1568, 0.24, 0.2, 0.06);
      A.vibrate([120, 80, 120]);
    },
    good: function () {
      if (!soundOn()) return;
      tone(660, 0, 0.12, 0.06, 'triangle'); tone(990, 0.1, 0.25, 0.06, 'triangle');
    },
    bad: function () {
      if (!soundOn()) return;
      tone(220, 0, 0.3, 0.07, 'sawtooth'); tone(196, 0.12, 0.35, 0.05, 'sawtooth');
    },
    tick: function () {
      if (!soundOn()) return;
      tone(1800, 0, 0.04, 0.03, 'square');
    },
    ring: function () {
      A.stopRing();
      var beat = function () {
        if (soundOn()) {
          for (var i = 0; i < 6; i++) { tone(i % 2 ? 784 : 988, i * 0.11, 0.1, 0.07, 'triangle'); }
        }
        A.vibrate([400, 200, 400]);
      };
      beat();
      ringTimer = setInterval(beat, 2200);
    },
    stopRing: function () {
      if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
      A.vibrate(0);
    },
    vibrate: function (p) {
      try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* не поддерживается */ }
    },

    /* ---------- Синтез речи ---------- */
    canSpeak: function () { return 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function'; },
    hasRussianVoice: function () {
      if (!A.canSpeak()) return false;
      return window.speechSynthesis.getVoices().some(function (v) { return /^ru/i.test(v.lang); });
    },
    /**
     * Озвучивает текст. Возвращает Promise, который завершается по окончании речи
     * (или сразу, если озвучка выключена/недоступна).
     */
    speak: function (text, opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        if (!NV.store.setting('voice') || !A.canSpeak()) return resolve(false);
        try {
          var synth = window.speechSynthesis;
          synth.cancel();
          var u = new SpeechSynthesisUtterance(text);
          u.lang = 'ru-RU';
          var voices = synth.getVoices().filter(function (v) { return /^ru/i.test(v.lang); });
          if (voices.length) {
            var pick = voices[0];
            if (opts.female) pick = voices.find(function (v) { return /female|милена|milena|irina|ирина|алёна|alena|svetlana|светлана/i.test(v.name); }) || pick;
            if (opts.male) pick = voices.find(function (v) { return /male|юрий|yuri|pavel|павел|dmitri|дмитрий/i.test(v.name) && !/female/i.test(v.name); }) || pick;
            u.voice = pick;
          } else if (!opts.anyVoice) {
            return resolve(false); // без русского голоса не озвучиваем — показываем текст
          }
          u.rate = opts.rate || 1.05;
          u.pitch = opts.pitch || 1;
          var done = false;
          var finish = function () { if (!done) { done = true; resolve(true); } };
          u.onend = finish; u.onerror = finish;
          // страховка: некоторые браузеры не присылают onend
          setTimeout(finish, Math.max(3000, text.length * 110));
          synth.speak(u);
        } catch (e) { resolve(false); }
      });
    },
    stopSpeak: function () { try { if (A.canSpeak()) window.speechSynthesis.cancel(); } catch (e) { /* ничего */ } },

    stopAll: function () { A.stopRing(); A.stopSpeak(); }
  };

  if (A.canSpeak()) {
    // в Chrome список голосов загружается асинхронно
    try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = function () {}; } catch (e) { /* ничего */ }
  }

  NV.audio = A;
})(window.NV = window.NV || {});
