/*
 * Движок сценариев. Сценарий — это граф шагов (данные в js/data/scenarios).
 * Движок по очереди проигрывает шаги: показывает реплики мошенника
 * в нужном «приложении», ждёт выбор, сохраняет решение и показывает разбор.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var ABORT = { abort: true };
  var current = null;

  function speed() {
    if (window.NV_SPEED) return window.NV_SPEED; // ускорение для автотеста (tools/smoke-test.js)
    if (NV.store.setting('fast')) return 0.35;
    if (NV.store.setting('big')) return 1.35; // спокойный темп
    return U.reducedMotion() ? 0.5 : 1;
  }

  function newRun(sc) {
    var run = {
      sc: sc, dead: false,
      apps: {}, appKey: null,
      decisions: [], t0: Date.now(),
      speed: speed,
      sleep: function (ms) {
        return U.sleep(ms).then(function () { if (run.dead) throw ABORT; });
      },
      check: function () { if (run.dead) throw ABORT; }
    };
    return run;
  }

  /** Остановить текущий сценарий (выход, переход на другой экран) */
  function stop() {
    if (!current) return;
    current.dead = true;
    Object.keys(current.apps).forEach(function (k) { try { current.apps[k].destroy(); } catch (e) { /* уже удалено */ } });
    NV.dock.cancel();
    NV.feedback.cancel();
    NV.hunt.cancel();
    NV.audio.stopAll();
    NV.phone.trainerBar(null);
    NV.phone.setClock(null);
    current = null;
  }

  /** Каналы для статистики */
  function channelOf(sc, step) {
    if (step.channel) return step.channel;
    var cfg = sc.apps[step.app];
    if (cfg.type === 'call') return 'call';
    if (cfg.type === 'browser') return 'web';
    if (cfg.theme === 'sms') return 'sms';
    if (cfg.theme === 'market') return 'market';
    return 'messenger';
  }

  /** Экран сценария: телефон целиком отдан «приложениям»,
      номер ситуации и выход — в строке тренажёра над телефоном */
  function buildView(run) {
    var sc = run.sc;
    var apps = U.h('div', { class: 'scn-apps' });
    var view = U.h('section', { class: 'view scn', 'aria-label': 'Ситуация: ' + sc.title }, apps);
    run.view = view;
    run.appsEl = apps;
    return view;
  }

  function showBar(run) {
    var sc = run.sc;
    var list = NV.data.list();
    var pos = list.indexOf(NV.data.byId[sc.id]) + 1;
    NV.phone.trainerBar({
      label: pos ? 'Ситуация ' + pos + ' из ' + list.length : 'Ситуация',
      title: sc.title,
      onExit: function () {
        NV.ui.confirm('Выйти из ситуации?', 'Решения в этой ситуации не сохранятся.', 'Выйти', 'Остаться').then(function (ok) {
          if (ok) { stop(); NV.screens.map(); }
        });
      }
    });
  }

  /** Открыть «приложение» внутри телефона (без анимации) */
  function openApp(run, key) {
    var cfg = run.sc.apps[key];
    if (!cfg) throw new Error('Нет приложения ' + key);
    Object.keys(run.apps).forEach(function (k) { run.apps[k].el.classList.add('app-hidden'); });
    var app = run.apps[key];
    if (!app) {
      app = NV.apps[cfg.type].mount(run.appsEl, cfg, run);
      run.apps[key] = app;
    }
    app.el.classList.remove('app-hidden');
    if (app.show) app.show();
    run.appKey = key;
    NV.phone.setStatusBar(app.sb);
    return app;
  }

  /** Переключиться на «приложение», если открыто другое */
  async function ensureApp(run, key) {
    if (run.appKey === key) return run.apps[key];
    var app = openApp(run, key);
    app.el.classList.remove('app-enter'); void app.el.offsetWidth; app.el.classList.add('app-enter');
    await run.sleep(200);
    return app;
  }

  function record(run, step, stepId, o, extra) {
    var d = Object.assign({
      step: stepId,
      text: o.text,
      v: o.v,
      s: o.s,
      w: o.w || 1,
      tech: o.tech || [],
      tag: o.tag || null,
      ch: channelOf(run.sc, step),
      timer: !!NV.data.timerFor(step.timer)
    }, extra || {});
    run.decisions.push(d);
    return d;
  }

  function fbOf(o) {
    return { v: o.v, title: o.title, text: o.fb, tip: o.tip, flags: o.flags || [], tech: o.tech || [] };
  }

  /** Звонит, пока не ответят: отклонили — собеседник перезванивает */
  async function ringUntilAnswer(run, app, again) {
    while (await app.ring(again) !== 'accept') {
      run.check();
      app.missed();
      await run.sleep(1100);
      again = true;
    }
    run.check();
    app.answer();
  }

  /** Проиграть один шаг. Возвращает id следующего шага или 'end:…' */
  async function playStep(run, stepId) {
    var sc = run.sc;
    var step = sc.steps[stepId];
    if (!step) throw new Error('Нет шага ' + stepId);
    var app = await ensureApp(run, step.app);
    var banners = [];

    /* входящий звонок */
    var dec = step.ring && step.ring.decline;
    if (dec) {
      var t0 = Date.now();
      var res = await app.ring(false);
      run.check();
      if (res === 'accept') {
        app.answer();
      } else {
        record(run, step, stepId + ':ring', dec, { ms: Date.now() - t0, timer: false });
        app.missed();
        await NV.feedback.show({ view: run.view, root: run.appsEl, scn: sc, fb: fbOf(dec) });
        run.check();
        if (dec.next) return dec.next;
        await run.sleep(900);
        await ringUntilAnswer(run, app, true);
      }
    } else if (step.ring || (run.ringFirst && app.ring)) {
      await ringUntilAnswer(run, app, false);
    }
    run.ringFirst = false;

    /* страница в браузере */
    if (step.page) { await app.load(step.page); run.check(); }

    /* реплики, сообщения, уведомления */
    var items = step.items || [];
    var fromNote = run.fromNote; // сообщение из уведомления в переписке уже есть, «набирать» его незачем
    run.fromNote = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (fromNote && i === 0 && it.t !== 'banner') it = Object.assign({}, it, { delay: 0, typing: 0 });
      if (it.t === 'banner') {
        await run.sleep((it.delay || 600) * run.speed());
        banners.push(NV.phone.banner(run.appsEl, Object.assign({ persist: true }, it)));
      } else {
        await app.add(it);
      }
      run.check();
    }

    /* поиск признаков подделки */
    if (step.hunt) {
      var th = Date.now();
      var hr = await NV.hunt.run({ root: app.el, host: run.appsEl, def: step.hunt });
      run.check();
      var ratio = hr.found / hr.total;
      var v = NV.scoring.verdictFor(ratio);
      record(run, step, stepId + ':hunt', {
        text: (step.hunt.label || 'Поиск признаков подделки') + ': ' + hr.found + ' из ' + hr.total,
        v: v, s: Math.round(ratio * 100) / 100, w: step.hunt.w || 1, tech: step.hunt.tech
      }, { ms: Date.now() - th, hunt: true, huntDomain: hr.list.some(function (x) { return x.ok && /адрес|домен/i.test(x.label); }), timer: false });
      var H = step.hunt.result || {};
      await NV.feedback.show({
        view: run.view, root: run.appsEl, scn: sc,
        list: hr.list, markedEls: hr.markedEls, good: step.hunt.good,
        fb: {
          v: v,
          title: ratio === 1 ? (H.all || 'Вы нашли все признаки') : 'Вы нашли ' + hr.found + ' ' + U.plural(hr.found, 'признак', 'признака', 'признаков') + ' из ' + hr.total,
          text: H.text, tip: H.tip, tech: step.hunt.tech
        }
      });
      run.check();
    }

    /* выбор действия */
    if (step.options) {
      var inSlot = !!app.dockSlot;
      var asked = await NV.dock.ask({
        host: app.dockSlot || run.appsEl,
        inSlot: inSlot,
        prompt: step.prompt,
        options: step.options,
        timer: NV.data.timerFor(step.timer),
        timerLabel: step.timerLabel,
        hangButton: app.hangButton,
        onTimeout: function (k) {
          var line = step.pressure && step.pressure[Math.min(k, step.pressure.length - 1)];
          if (!line || run.dead) return null;
          return app.add({ text: line, delay: 0 }).catch(function () { /* прервано */ });
        }
      });
      run.check();
      var o = asked.option;
      record(run, step, stepId, o, { ms: asked.ms, timeouts: asked.timeouts });

      if (o.say) { await app.say(o.say); run.check(); }
      /* ответ собеседника сразу после выбора (до разбора) */
      if (o.after) {
        NV.feed.free(run.appsEl); // разговор продолжается — лента снова на всю высоту
        for (var j = 0; j < o.after.length; j++) { await app.add(o.after[j]); run.check(); }
      }
      if (o.hangup && app.end) { await app.end(); run.check(); }

      await NV.feedback.show({ view: run.view, root: run.appsEl, scn: sc, fb: fbOf(o) });
      run.check();
      banners.forEach(function (b) { b.classList.remove('in'); setTimeout(function () { b.remove(); }, 560); });
      return o.next;
    }
    banners.forEach(function (b) { b.remove(); });
    return step.next;
  }

  var E = {
    current: function () { return current; },
    newRun: newRun,
    ABORT: ABORT,
    stop: stop,
    /** Чужой прогон (режим «Обычный день») тоже останавливается при уходе с экрана */
    adopt: function (run) { stop(); current = run; },
    release: function (run) { if (current === run) current = null; },

    /** opts: { audience } — пройти версию для другой аудитории (ссылка «Проверь родных») */
    start: async function (id, opts) {
      stop();
      opts = opts || {};
      var base = NV.data.byId[id];
      if (!base) return NV.screens.map();
      var sc = NV.data.instance(base, opts.audience, true);
      var run = newRun(sc);
      current = run;
      try {
        await NV.screens.briefing(sc, run);
        run.check();
        run.t0 = Date.now();
        NV.ui.mount(buildView(run), 'forward');
        showBar(run);
        NV.phone.setStatusBar('light');
        // входящий звонок на заблокированном телефоне открывается сразу на весь экран,
        // а не уведомлением — как в настоящем Android
        if (sc.lock && sc.lock.app === 'phone' && /Входящий/i.test(sc.lock.text || '')) {
          if (sc.lock.clock) NV.phone.setClock(sc.lock.clock);
          run.ringFirst = true;
        } else {
          var firstKey = sc.steps[sc.start].app, first = sc.apps[firstKey];
          await NV.phone.lockscreen(run.appsEl, Object.assign({ contact: first.contact }, sc.lock), function () { return openApp(run, firstKey); });
          run.fromNote = first.type === 'chat';
        }
        run.check();
        var next = sc.start;
        var guard = 0;
        while (next.indexOf('end:') !== 0) {
          next = await playStep(run, next);
          run.check();
          if (++guard > 40) throw new Error('Слишком длинный сценарий: проверьте граф');
        }
        var endingId = next.slice(4);
        var ending = sc.endings[endingId];
        var result = {
          score: NV.scoring.scenarioScore(run.decisions),
          ending: endingId,
          kind: ending.kind,
          decisions: run.decisions,
          ms: Date.now() - run.t0,
          at: Date.now()
        };
        NV.store.recordScenario(sc.id, result);
        Object.keys(run.apps).forEach(function (k) { run.apps[k].destroy(); });
        current = null;
        NV.phone.trainerBar(null);
        NV.phone.setClock(null);
        NV.screens.ending(sc, result);
      } catch (e) {
        if (e === ABORT) return;
        console.error(e);
        stop();
        NV.ui.toast('В сценарии произошла ошибка. Попробуйте начать его заново.', 'alert', 4000);
        NV.screens.map();
      }
    }
  };

  NV.engine = E;
})(window.NV = window.NV || {});
