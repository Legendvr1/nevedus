/*
 * Режим «Обычный день»: с утра до вечера на телефон приходят сообщения
 * и звонки. Большинство обычные, несколько — ловушки. Нужно не пропустить
 * обман и не шарахаться от нормальных сообщений.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var PARTS = {
    morning: { from: 7 * 60 + 20, to: 9 * 60 + 50 },
    day: { from: 11 * 60, to: 15 * 60 + 40 },
    evening: { from: 17 * 60 + 30, to: 21 * 60 + 40 }
  };
  var NORMALS = 5;

  function forAud(it, aud) { return !it.audience || it.audience.indexOf(aud) !== -1; }
  function clockOf(min) { return Math.floor(min / 60) + ':' + U.pad(min % 60); }
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

  /** Собрать новый день: ловушки по уровню сложности + обычные сообщения */
  function buildDay() {
    var aud = NV.data.audience() || 'adult';
    var pool = NV.data.day.filter(function (it) { return forAud(it, aud); });
    var scams = U.shuffle(pool.filter(function (it) { return it.scam; })).slice(0, NV.data.level().dayScams);
    var normals = U.shuffle(pool.filter(function (it) { return !it.scam; })).slice(0, NORMALS);
    var items = scams.concat(normals).map(function (it) {
      var p = PARTS[it.part] || PARTS.day;
      return Object.assign({}, it, { min: rnd(p.from, p.to) });
    });
    items.sort(function (a, b) { return a.min - b.min; });
    /* одинаковое время — сдвинуть на пару минут */
    for (var i = 1; i < items.length; i++) if (items[i].min <= items[i - 1].min) items[i].min = items[i - 1].min + rnd(2, 9);
    return items;
  }

  function verdictTitle(it, o) {
    var v = NV.scoring.verdictFor(o.s);
    if (it.scam) return v === 'safe' ? 'Это была ловушка, и вы её заметили' : v === 'risky' ? 'Это была ловушка. Обошлось, но было близко' : 'Это была ловушка, и она сработала';
    return o.alarm ? 'Это было обычное сообщение' : 'Всё верно, обычное сообщение';
  }

  /** Вступление */
  NV.screens.day = function () {
    NV.engine.stop();
    if (!NV.store.get().audience) return NV.screens.start();
    var st = NV.store.get();
    var lv = NV.data.level();
    var view = NV.ui.page({ back: function () { NV.screens.map(); }, backLabel: 'К списку', cls: 'brief day-brief' });
    var b = view.body;
    b.appendChild(U.h('p', { class: 'brief-n' },
      U.h('span', { class: 'brief-ch', html: NV.icon('cloudsun') + '<span>Свободный режим</span>' })));
    b.appendChild(U.h('h1', { class: 'brief-title', text: 'Обычный день' }));
    b.appendChild(U.h('div', { class: 'sheet brief-role' },
      U.h('h2', { text: 'Что будет' }),
      U.h('p', { text: 'С утра до вечера на телефон будут приходить сообщения и звонки. Большинство из них обычные: от родных, из школы, от банка. Среди них спрятаны ловушки.' }),
      U.h('h2', { text: 'За что снимаются баллы' }),
      U.h('p', { text: 'За пропущенный обман и за лишнюю панику из-за нормального сообщения.' }),
      U.h('p', { class: 'brief-level', html: NV.icon('timer') + '<span><b>Сложность: ' + lv.name.toLowerCase() + '</b>Ловушек за день: ' + lv.dayScams + '. Каждый день собирается заново</span>' }),
      st.day && st.day.best ? U.h('p', { class: 'brief-prev' }, 'Лучший результат: ',
        U.h('span', { class: 'score-chip ' + NV.ui.scoreCls(st.day.best.score), text: String(st.day.best.score) })) : null));
    b.appendChild(U.h('p', { class: 'hand-note', text: 'Отвечайте так, как ответили бы в жизни' }));
    var go = NV.ui.button(st.day && st.day.plays ? 'Начать новый день' : 'Начать день', 'btn-primary btn-wide', function () { NV.audio.unlock(); play(); });
    view.insertBefore(U.h('div', { class: 'tv-cta' }, go), null);
    NV.ui.mount(view, 'forward');
  };

  /** Прохождение дня */
  async function play() {
    var items = buildDay();
    var sc = { id: 'day', title: 'Обычный день', apps: {}, flags: {} };
    var run = NV.engine.newRun(sc);
    NV.engine.adopt(run);
    var res = [];

    var apps = U.h('div', { class: 'scn-apps' });
    var view = U.h('section', { class: 'view scn day', 'aria-label': 'Обычный день' }, apps);
    run.view = view; run.appsEl = apps;
    NV.ui.mount(view, 'forward');

    function bar(i) {
      NV.phone.trainerBar({
        label: 'Обычный день',
        title: 'Событие ' + Math.min(i + 1, items.length) + ' из ' + items.length,
        onExit: function () {
          NV.ui.confirm('Закончить день?', 'Результат этого дня не сохранится.', 'Закончить', 'Остаться').then(function (ok) {
            if (ok) { NV.engine.stop(); NV.screens.map(); }
          });
        }
      });
    }

    NV.phone.setClock(clockOf(items[0].min - rnd(15, 40)));
    NV.phone.setStatusBar('lock');
    var ls = NV.phone.lockView({ clock: clockOf(items[0].min) });
    apps.appendChild(ls.el);
    var tick = setInterval(function () { ls.time.textContent = NV.phone.now(); }, 1000);

    try {
      for (var i = 0; i < items.length; i++) {
        bar(i);
        var it = items[i];
        ls.el.hidden = false;
        ls.el.classList.remove('auth');
        ls.hint.textContent = 'Проведите вверх, чтобы открыть';
        var hour = Math.floor(it.min / 60);
        ls.el.classList.toggle('ls-night', hour < 7 || hour >= 18);
        ls.el.classList.toggle('ls-day', !(hour < 7 || hour >= 18));
        NV.phone.setStatusBar('lock');
        await run.sleep((i ? 900 : 1300) * run.speed());
        NV.phone.setClock(clockOf(it.min));
        ls.time.textContent = NV.phone.now();
        ls.age(Math.floor((it.min - items[0].min) / 60));
        var out = it.call ? await playCall(run, it, ls) : await playChat(run, it, ls);
        run.check();
        res.push(out);
      }
    } catch (e) {
      clearInterval(tick);
      if (e === NV.engine.ABORT) return;
      console.error(e);
      NV.engine.stop();
      NV.ui.toast('Что-то пошло не так. Попробуйте начать день заново.', 'alert', 4000);
      NV.screens.map();
      return;
    }
    clearInterval(tick);
    NV.engine.release(run);
    NV.phone.trainerBar(null);
    NV.phone.setClock(null);

    var scams = res.filter(function (r) { return r.scam; });
    var normals = res.filter(function (r) { return !r.scam; });
    var total = res.reduce(function (a, r) { return a + r.s; }, 0);
    var result = {
      score: Math.round(total / res.length * 100),
      scams: scams.length,
      caught: scams.filter(function (r) { return r.s >= 0.8; }).length,
      normals: normals.length,
      calm: normals.filter(function (r) { return r.s >= 0.8; }).length,
      items: res,
      at: Date.now()
    };
    NV.store.recordDay({ score: result.score, scams: result.scams, caught: result.caught, normals: result.normals, calm: result.calm, at: result.at });
    summary(result);
  }

  /** Зря испугались обычного сообщения — это не опасность, а лишняя тревога */
  var ALARM = 'Лишняя тревога';
  function verdictOf(o) { return o.alarm ? 'risky' : NV.scoring.verdictFor(o.s); }

  function fbFor(it, o) {
    return {
      v: verdictOf(o),
      stamp: o.alarm ? ALARM : '',
      title: verdictTitle(it, o),
      text: o.fb,
      flags: it.scam ? Object.keys(it.flags || {}) : [],
      tech: it.scam ? (it.tech || []) : []
    };
  }

  function outcome(it, o) {
    return { id: it.id, scam: it.scam, from: it.from, text: o.text || o.t, s: o.s, v: verdictOf(o), alarm: !!o.alarm };
  }

  /** Сообщение: уведомление на экране блокировки → переписка → выбор */
  async function playChat(run, it, ls) {
    var first = it.msgs[0];
    var card = NV.phone.noteCard('button', { app: it.app, from: it.from, text: first.text, time: 'сейчас', contact: it.chat && it.chat.contact }, 'ls-note');
    card.setAttribute('aria-label', 'Открыть уведомление: ' + it.from);
    NV.phone.arrive(ls, card);
    if (it.app === 'sms' || it.app === 'bank' || it.app === 'delivery') NV.audio.sms(); else NV.audio.ping();
    NV.audio.vibrate([120]);
    setTimeout(function () { if (!run.dead) card.focus({ preventScroll: true }); }, 300);
    await new Promise(function (resolve) { card.addEventListener('click', resolve, { once: true }); });
    run.check();
    NV.audio.unlock();
    var app;
    await NV.phone.openCard(ls, card, function () {
      app = NV.apps.chat.mount(run.appsEl, Object.assign({ type: 'chat', clock: NV.phone.now() }, it.chat), run);
      run.apps[it.id] = app;
      NV.phone.setStatusBar(app.sb);
      return app;
    }, function () { ls.el.hidden = true; card.remove(); });
    run.check();
    for (var k = 0; k < it.msgs.length; k++) {
      await app.add(Object.assign({ delay: k ? 300 : 0, typing: k ? undefined : 0, time: NV.phone.now() }, it.msgs[k]));
      run.check();
    }
    var o = await ask(run, app, it);
    if (o.say) { await app.say(o.say); run.check(); }
    await feedback(run, it, o);
    app.destroy();
    delete run.apps[it.id];
    return outcome(it, o);
  }

  /** Звонок: входящий вызов → разговор → выбор */
  async function playCall(run, it, ls) {
    var c = it.call;
    var cfg = { type: 'call', name: c.name, number: c.number, label: c.label, voice: c.voice, speaker: 'Звонящий', nameFlag: c.flag, icon: 'user' };
    ls.el.hidden = true;
    var app = NV.apps.call.mount(run.appsEl, cfg, run);
    run.apps[it.id] = app;
    app.el.classList.add('app-enter');
    NV.phone.setStatusBar(app.sb);
    var r = await app.ring(false);
    run.check();
    var o;
    if (r !== 'accept') {
      app.missed();
      o = Object.assign({ t: 'Не брать трубку' }, it.decline || { s: 0.8, fb: 'Незнакомый номер можно не брать.' });
    } else {
      app.answer();
      for (var k = 0; k < it.lines.length; k++) { await app.add(it.lines[k]); run.check(); }
      o = await ask(run, app, it);
      if (o.say) { await app.say(o.say); run.check(); }
      if (o.hangup) { await app.end(); run.check(); }
    }
    await feedback(run, it, o);
    app.destroy();
    delete run.apps[it.id];
    return outcome(it, o);
  }

  async function ask(run, app, it) {
    var options = it.options.map(function (o) { return Object.assign({ text: o.t }, o); });
    var asked = await NV.dock.ask({
      host: app.dockSlot || run.appsEl,
      inSlot: !!app.dockSlot,
      prompt: it.ctx || (it.call ? 'Что сделаете?' : 'Как поступите?'),
      options: options,
      timer: it.scam && it.timer ? NV.data.timerFor(it.timer) : 0,
      hangButton: app.hangButton
    });
    run.check();
    return asked.option;
  }

  async function feedback(run, it, o) {
    await NV.feedback.show({ view: run.view, root: run.appsEl, scn: { flags: it.flags || {} }, fb: fbFor(it, o) });
    run.check();
  }

  /** Итог дня */
  function summary(r) {
    var view = NV.ui.page({ back: function () { NV.screens.map(); }, backLabel: 'К списку', cls: 'ending day-end' });
    var b = view.body;
    var kind = r.caught === r.scams ? (r.calm === r.normals ? 'win' : 'partial') : 'loss';
    var STAMP = { win: ['День прошёл спокойно', 'shield'], partial: ['Обман не прошёл, но было лишнее беспокойство', 'alert'], loss: [r.scams - r.caught > 1 ? 'Ловушки сработали' : 'Одна из ловушек сработала', 'shieldx'] };
    b.appendChild(U.h('div', { class: 'sheet end-head' },
      U.h('div', { class: 'end-stamp ' + kind, html: NV.icon(STAMP[kind][1]) + '<span>' + STAMP[kind][0] + '</span>' }),
      U.h('h1', { class: 'end-title', text: 'Итоги дня' }),
      U.h('div', { class: 'end-score' },
        U.h('span', { class: 'end-score-n ' + NV.ui.scoreCls(r.score), text: String(r.score) }),
        U.h('span', { class: 'end-score-t' },
          U.h('b', { text: U.plural(r.score, 'балл', 'балла', 'баллов') + ' из 100' }),
          U.h('span', { text: 'за все решения этого дня' }))),
      U.h('div', { class: 'day-tally' },
        U.h('p', null, U.h('b', { text: r.caught + ' из ' + r.scams }), ' ' + U.plural(r.scams, 'ловушки', 'ловушек', 'ловушек') + ' вы заметили'),
        U.h('p', null, U.h('b', { text: r.calm + ' из ' + r.normals }), ' обычных сообщений обработали спокойно'))));

    var ul = U.h('ul', { class: 'end-decisions' });
    r.items.forEach(function (d, i) {
      var V = NV.feedback.VERDICT[d.v];
      ul.appendChild(U.h('li', { class: 'v-' + V.cls },
        U.h('span', { class: 'end-dot', style: '--i:' + Math.min(i, 8), html: NV.icon(V.icon) }),
        U.h('span', null,
          U.h('span', { class: 'end-d-text', text: d.from + ': ' + d.text }),
          U.h('small', { text: (d.scam ? 'Ловушка' : 'Обычное') + '. ' + (d.alarm ? ALARM : V.label) }))));
    });
    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Как прошёл день' }), ul));
    b.appendChild(U.h('div', { class: 'rule' },
      U.h('span', { class: 'rule-label', text: 'Главное правило' }),
      U.h('p', { text: 'Насторожиться стоит, когда в сообщении торопят, пугают или обещают выгоду и при этом просят деньги, код, данные карты или переход по ссылке. Остальное — просто жизнь.' })));

    var actions = U.h('div', { class: 'end-actions' });
    actions.appendChild(NV.ui.button('Ещё один день', 'btn-primary btn-wide', function () { play(); }, 'refresh'));
    actions.appendChild(NV.ui.button('К списку ситуаций', 'btn-quiet btn-wide', function () { NV.screens.map(); }));
    b.appendChild(actions);
    NV.ui.mount(view, 'forward');
    if (kind === 'win') NV.audio.good(); else if (kind === 'loss') NV.audio.bad();
  }

  NV.screens.dayPlay = play;
})(window.NV = window.NV || {});
