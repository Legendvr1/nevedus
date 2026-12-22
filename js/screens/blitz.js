/*
 * Блиц «Безопасно или мошенники?»: карточки можно смахивать
 * (влево — безопасно, вправо — мошенники), нажимать кнопки или стрелки.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /** Карточка: сверху обстановка, под ней само сообщение, ссылка или звонок */
  function cardContent(c) {
    return [U.h('p', { class: 'bz-ctx', text: c.ctx }), message(c)];
  }

  function message(c) {
    var kindName = { sms: 'СМС', push: 'Уведомление', call: 'Звонок', url: 'Ссылка', msg: 'Сообщение' }[c.kind] || 'Сообщение';
    var icon = { sms: 'sms', push: 'bank', call: 'phone', url: 'globe', msg: 'message' }[c.kind] || 'message';
    var body;
    if (c.kind === 'url') {
      var u = NV.apps.browser.parseUrl(c.text);
      body = U.h('p', { class: 'bz-url' },
        U.h('span', { class: 'bz-url-lock', html: NV.icon('lock') }),
        U.h('span', null, U.h('span', { class: 'br-sub', text: u.scheme + '://' + u.sub }), U.h('b', { text: u.reg }), U.h('span', { class: 'br-path', text: u.path })));
    } else {
      body = U.h('p', { class: 'bz-text', html: U.rich(c.text) });
    }
    return U.h('div', { class: 'bz-content bz-k-' + c.kind },
      U.h('div', { class: 'bz-from', html: NV.icon(icon) + '<span><small>' + kindName + '</small>' + U.nbsp(U.esc(c.from)) + '</span>' }),
      body);
  }

  NV.screens.blitz = function () {
    NV.engine.stop();
    var cards = U.shuffle(NV.data.blitzList());
    var i = 0, answers = [], t0 = Date.now(), tCard = 0;

    var counter = U.h('span', { class: 'bz-count' });
    var view = NV.ui.page({ back: function () { NV.screens.map(); }, backLabel: 'К списку', title: 'Блиц', actions: [counter], cls: 'blitz' });
    var b = view.body;
    var bar = U.h('div', { class: 'tv-cta' }); // кнопки всегда на одном месте
    view.appendChild(bar);

    function clear() {
      b.innerHTML = ''; bar.innerHTML = '';
      view.scroll.scrollTop = 0;
    }

    /* вступление */
    function intro() {
      clear();
      counter.textContent = '';
      b.appendChild(U.h('div', { class: 'sheet' },
        U.h('p', { class: 'bz-lead', text: 'Двенадцать сообщений, ссылок и звонков. Для каждого решите: безопасно это или мошенники. Сверху на карточке написано, что происходит, — это важно.' }),
        U.h('ul', { class: 'bz-how' },
          U.h('li', { html: NV.icon('back') + '<span>Подвоха нет — смахните карточку влево или нажмите «Безопасно»</span>' }),
          U.h('li', { html: NV.icon('chev') + '<span>Это обман — вправо или «Мошенники»</span>' }))));
      bar.appendChild(NV.ui.button('Начать блиц', 'btn-primary btn-wide', function () { t0 = Date.now(); show(); }));
    }

    function show() {
      clear();
      var c = cards[i];
      counter.textContent = (i + 1) + ' / ' + cards.length;
      tCard = Date.now();

      var card = U.h('div', { class: 'bz-card', tabindex: '0', 'aria-label': 'Карточка ' + (i + 1) + ' из ' + cards.length }, cardContent(c));
      var stampSafe = U.h('span', { class: 'bz-stamp safe', text: 'Безопасно', 'aria-hidden': 'true' });
      var stampScam = U.h('span', { class: 'bz-stamp scam', text: 'Мошенники', 'aria-hidden': 'true' });
      card.appendChild(stampSafe); card.appendChild(stampScam);

      var safeBtn = U.h('button', { class: 'btn bz-btn bz-safe', type: 'button', html: NV.icon('shield') + '<span>Безопасно</span>' });
      var scamBtn = U.h('button', { class: 'btn bz-btn bz-scam', type: 'button', html: NV.icon('flag') + '<span>Мошенники</span>' });
      var btns = U.h('div', { class: 'bz-btns' }, safeBtn, scamBtn);
      var deck = U.h('div', { class: 'bz-deck' }, card);

      b.appendChild(deck);
      bar.appendChild(btns);
      setTimeout(function () { card.focus({ preventScroll: true }); }, 50);

      var decided = false;
      function decide(scam) {
        if (decided) return;
        decided = true;
        document.removeEventListener('keydown', onKey);
        var ok = scam === c.scam;
        answers.push({ id: c.id, ok: ok, ch: c.ch, ms: Date.now() - tCard, said: scam ? 'scam' : 'safe' });
        card.classList.add(scam ? 'flung-right' : 'flung-left');
        if (ok) NV.audio.good(); else NV.audio.bad();
        setTimeout(function () { reveal(c, ok); }, U.reducedMotion() ? 0 : 260);
      }
      safeBtn.addEventListener('click', function () { decide(false); });
      scamBtn.addEventListener('click', function () { decide(true); });
      function onKey(e) {
        // пользователь ушёл с экрана блица: слушатель больше не нужен
        if (!card.isConnected) { document.removeEventListener('keydown', onKey); return; }
        if (e.key === 'ArrowLeft') { e.preventDefault(); decide(false); }
        if (e.key === 'ArrowRight') { e.preventDefault(); decide(true); }
      }
      document.addEventListener('keydown', onKey);

      /* смахивание */
      var sx = 0, dx = 0, dragging = false;
      card.addEventListener('pointerdown', function (e) { dragging = true; sx = e.clientX; dx = 0; card.setPointerCapture(e.pointerId); card.classList.add('dragging'); });
      card.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        dx = e.clientX - sx;
        card.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx / 18) + 'deg)';
        stampSafe.style.opacity = Math.max(0, -dx / 90);
        stampScam.style.opacity = Math.max(0, dx / 90);
      });
      var end = function () {
        if (!dragging) return;
        dragging = false;
        card.classList.remove('dragging');
        if (Math.abs(dx) > 80) { card.style.transform = ''; decide(dx > 0); }
        else { card.style.transform = ''; stampSafe.style.opacity = 0; stampScam.style.opacity = 0; }
      };
      card.addEventListener('pointerup', end);
      card.addEventListener('pointercancel', end);
    }

    function reveal(c, ok) {
      if (!view.isConnected) return;
      clear();
      var res = U.h('div', { class: 'bz-result ' + (ok ? 'ok' : 'no') },
        U.h('div', { class: 'bz-result-head', html: NV.icon(ok ? 'check' : 'x') + '<span>' + (ok ? 'Верно' : 'Неверно') + '</span>' }),
        U.h('p', { class: 'bz-answer', text: c.scam ? 'Это мошенники.' : 'Это безопасно.' }),
        U.h('p', { class: 'bz-why', html: U.rich(c.why) }));
      b.appendChild(U.h('div', { class: 'bz-card static' }, cardContent(c)));
      b.appendChild(res);
      var last = i === cards.length - 1;
      var nxt = NV.ui.button(last ? 'Результат блица' : 'Следующая карточка', 'btn-primary btn-wide', function () {
        i++;
        if (i < cards.length) show(); else finish();
      });
      bar.appendChild(nxt);
      setTimeout(function () { nxt.focus({ preventScroll: true }); }, 50);
    }

    function finish() {
      var correct = answers.filter(function (a) { return a.ok; }).length;
      NV.store.recordBlitz({ correct: correct, total: cards.length, answers: answers, ms: Date.now() - t0, at: Date.now() });
      clear();
      counter.textContent = '';
      b.appendChild(U.h('div', { class: 'sheet bz-final' },
        U.h('span', { class: 'bz-final-n', text: correct + ' из ' + cards.length }),
        U.h('span', { class: 'bz-final-t', text: correct >= 10 ? 'Зоркий глаз: детали вас не обманут' : correct >= 7 ? 'Хорошо, но пара уловок проскочила' : 'Детали ускользают, а мошенники на это рассчитывают' })));
      var wrong = answers.filter(function (a) { return !a.ok; });
      if (wrong.length) {
        var ul = U.h('ul', { class: 'bz-wrong' });
        wrong.forEach(function (a) {
          var c = NV.data.blitzList().find(function (x) { return x.id === a.id; });
          ul.appendChild(U.h('li', { class: c.scam ? 'is-scam' : 'is-safe' },
            U.h('b', { text: c.from }),
            U.h('small', { text: c.scam ? 'Это были мошенники, а вы ответили «безопасно»' : 'Это было безопасно, а вы ответили «мошенники»' }),
            U.h('span', { html: U.rich(c.why) })));
        });
        b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Где была ошибка' }), ul));
      }
      var nx = NV.screens.nextScenario();
      bar.appendChild(nx
        ? NV.ui.button('Продолжить: ' + NV.data.view(nx).title, 'btn-primary btn-wide', function () { NV.engine.start(nx.id); })
        : NV.ui.button('Смотреть итоги', 'btn-primary btn-wide', function () { NV.screens.results(); }));
    }

    intro();
    NV.ui.mount(view, 'forward');
  };
})(window.NV = window.NV || {});
