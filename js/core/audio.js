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

  var voiceCache = {};
  var clipEl = null; // играющая готовая запись реплики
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
    sent: function () {
      if (!soundOn()) return;
      tone(1500, 0, 0.06, 0.04);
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
     * Лучший русский голос браузера. Нейросетевые голоса (Edge: Svetlana,
     * Dariya, Dmitry «Online (Natural)») звучат почти как живые, дальше идут
     * Google, голоса Apple (Milena, Yuri) и старые голоса Windows (Irina, Pavel).
     */
    pickVoice: function (opts) {
      opts = opts || {};
      var voices = window.speechSynthesis.getVoices().filter(function (v) { return /^ru/i.test(v.lang); });
      if (!voices.length) return null;
      var FEMALE = /svetlana|dariya|daria|irina|milena|katya|alena|anna|elena|ekaterina|tatyana|google|светлана|дарья|ирина|милена|катя|алёна|алена|анна|елена|female|женск/i;
      var MALE = /dmitry|dmitri|pavel|yuri|maxim|nikolai|ruslan|denis|дмитрий|павел|юрий|максим|николай|руслан|денис|\bmale|мужск/i;
      function rank(v) {
        var n = v.name, r = 0;
        if (/natural|neural|online/i.test(n)) r += 100;
        else if (/google/i.test(n)) r += 60;
        else if (/milena|yuri|katya|милена|юрий|катя/i.test(n)) r += 50;
        if (/enhanced|premium|улучш/i.test(n)) r += 20;
        if (/irina|pavel|ирина|павел/i.test(n)) r += 20;
        return r;
      }
      function gender(v) { return MALE.test(v.name) && !/female/i.test(v.name) ? 'm' : FEMALE.test(v.name) ? 'f' : '?'; }
      var want = opts.female ? 'f' : opts.male ? 'm' : null;
      var sorted = voices.slice().sort(function (a, b) { return rank(b) - rank(a); });
      var best = want ? sorted.find(function (v) { return gender(v) === want; }) : null;
      return { voice: best || sorted[0], natural: /natural|neural|online/i.test((best || sorted[0]).name), mismatch: !!want && !best };
    },
    /**
     * Озвучивает текст. Возвращает Promise, который завершается по окончании речи
     * (или сразу, если озвучка выключена/недоступна).
     * opts: { female | male, who — кто говорит (чтобы голос не менялся), rate, pitch }
     */
    speak: function (text, opts) {
      opts = opts || {};
      if (NV.store.setting('voice')) {
        var clip = A.clipFor(text, opts.female ? 'f' : 'm');
        if (clip) return A.playClip(clip).then(function (ok) { return ok || A.speakSynth(text, opts); });
      }
      return A.speakSynth(text, opts);
    },
    /**
     * Реплики звонков и голосовые сообщения записаны заранее нейросетью F5-TTS:
     * js/data/voice-clips.js хранит ключи готовых файлов. Ключ — FNV-1a по строке
     * «пол|текст» (одну фразу могут говорить и мама, и сын). Нет записи — говорит
     * голос браузера.
     */
    clipFor: function (text, gender) {
      var list = NV.data && NV.data.voiceClips;
      if (!list || !list.length) return null;
      var s = (gender || 'm') + '|' + text;
      var h = 0x811C9DC5;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      var k = ('0000000' + h.toString(16)).slice(-8);
      return list.indexOf(k) >= 0 ? 'audio/voice/' + k + '.mp3' : null;
    },
    playClip: function (src) {
      return new Promise(function (resolve) {
        try {
          A.stopSpeak();
          var a = new Audio(src);
          clipEl = a;
          var done = false;
          var finish = function (ok) { if (!done) { done = true; if (clipEl === a) clipEl = null; resolve(ok); } };
          a.onended = function () { finish(true); };
          a.onerror = function () { finish(false); };
          a.onpause = function () { if (!a.ended) finish(true); };
          var p = a.play();
          if (p && p.catch) p.catch(function () { finish(false); });
        } catch (e) { resolve(false); }
      });
    },
    speakSynth: function (text, opts) {
      opts = opts || {};
      return new Promise(function (resolve) {
        if (!NV.store.setting('voice') || !A.canSpeak()) return resolve(false);
        try {
          var synth = window.speechSynthesis;
          synth.cancel();
          var u = new SpeechSynthesisUtterance(text);
          u.lang = 'ru-RU';
          var key = opts.who ? opts.who + (opts.male ? ':m' : ':f') : null;
          var p = (key && voiceCache[key]) || A.pickVoice(opts);
          if (p) {
            if (key) voiceCache[key] = p;
            u.voice = p.voice;
          } else if (!opts.anyVoice) {
            return resolve(false); // без русского голоса не озвучиваем — показываем текст
          }
          // нейросетевые голоса и так говорят естественно; старым чуть замедляем темп
          u.rate = opts.rate || (p && p.natural ? 1 : 0.96);
          // мужского голоса нет — немного понижаем женский, чтобы персонажи различались
          u.pitch = opts.pitch || (p && p.mismatch && opts.male ? 0.85 : 1);
          var done = false;
          var finish = function () { if (!done) { done = true; resolve(true); } };
          u.onend = finish; u.onerror = finish;
          // страховка: некоторые браузеры не присылают onend
          setTimeout(finish, Math.max(3000, text.length * 110));
          synth.speak(u);
        } catch (e) { resolve(false); }
      });
    },
    stopSpeak: function () {
      if (clipEl) { var a = clipEl; clipEl = null; try { a.pause(); } catch (e) { /* ничего */ } }
      try { if (A.canSpeak()) window.speechSynthesis.cancel(); } catch (e) { /* ничего */ }
    },

    stopAll: function () { A.stopRing(); A.stopSpeak(); }
  };

  if (A.canSpeak()) {
    // в Chrome список голосов загружается асинхронно
    try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = function () {}; } catch (e) { /* ничего */ }
  }

  NV.audio = A;
})(window.NV = window.NV || {});
