/*
 * Панель выбора внизу экрана: вопрос, варианты действий,
 * необязательный таймер давления. Варианты перемешиваются,
 * чтобы правильный ответ не угадывался по положению.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  NV.dock = {
    cancel: function () {},
    /**
     * opts = {
     *   host, prompt, options, timer (сек), onTimeout(k) -> Promise,
     *   hangButton — кнопка «положить трубку» в звонке (выбирает вариант с hangup: true)
     * }
     * Возвращает Promise<{option, ms, timeouts}>
     */
    ask: function (opts) {
      return new Promise(function (resolve) {
        var options = U.shuffle(opts.options);
        var t0 = Date.now();
        var timeouts = 0, tId = null, done = false;
        var inSlot = !!opts.inSlot;

        var dock = U.h('div', { class: 'dock' + (inSlot ? ' dock-slot' : ''), role: 'group', 'aria-label': opts.prompt || 'Выберите действие' });
        var head = U.h('div', { class: 'dock-head' },
          U.h('span', { class: 'dock-prompt', text: opts.prompt || 'Ваши действия?' })
        );
        dock.appendChild(head);

        var timerEl = null, bar = null, label = null;
        if (opts.timer) {
          bar = U.h('span', { class: 'dock-timer-bar' });
          label = U.h('span', { class: 'dock-timer-label' });
          timerEl = U.h('div', { class: 'dock-timer', role: 'timer' }, U.h('span', { class: 'dock-timer-track' }, bar), label);
          dock.appendChild(timerEl);
        }

        var list = U.h('div', { class: 'dock-opts' });
        var buttons = options.map(function (o, i) {
          var b = U.h('button', { class: 'opt', type: 'button' },
            U.h('span', { class: 'opt-n', text: String(i + 1), 'aria-hidden': 'true' }),
            U.h('span', { class: 'opt-t', text: U.nbsp(o.text) })
          );
          b.addEventListener('click', function () { choose(o, b); });
          list.appendChild(b);
          return b;
        });
        dock.appendChild(list);

        opts.host.appendChild(dock);
        requestAnimationFrame(function () {
          dock.classList.add('in');
          if (!inSlot) opts.host.style.setProperty('--dock-h', dock.offsetHeight + 'px');
          // панель заняла место внизу: прокрутить переписку или расшифровку звонка к последней реплике
          var scope = inSlot ? opts.host.parentNode : opts.host;
          var toBottom = function () {
            Array.prototype.forEach.call(scope.querySelectorAll('.chat-scroll, .call-scroll'), function (sc) {
              sc.scrollTo({ top: sc.scrollHeight, behavior: U.reducedMotion() ? 'auto' : 'smooth' });
            });
          };
          setTimeout(toBottom, 320);
        });
        function releaseSpace() { if (!inSlot) opts.host.style.setProperty('--dock-h', '0px'); }
        setTimeout(function () { if (buttons[0] && !done) buttons[0].focus({ preventScroll: true }); }, 350);

        /* --- таймер давления --- */
        function runTimer(sec) {
          var left = sec;
          var total = sec;
          var draw = function () {
            label.textContent = left > 0 ? (opts.timerLabel || 'Собеседник ждёт ответа: {n} с').replace('{n}', left) : 'Время вышло, но решать всё равно вам';
            bar.style.setProperty('--left', Math.max(0, left / total).toFixed(3));
            timerEl.classList.toggle('low', left <= 5 && left > 0);
          };
          draw();
          tId = setInterval(function () {
            left--;
            if (left <= 5 && left > 0) NV.audio.tick();
            draw();
            if (left <= 0) {
              clearInterval(tId); tId = null;
              timeouts++;
              timerEl.classList.add('expired');
              var again = timeouts < 2 ? Math.max(6, Math.round(sec * 0.6)) : 0;
              Promise.resolve(opts.onTimeout ? opts.onTimeout(timeouts - 1) : null).then(function () {
                if (!done && again) { timerEl.classList.remove('expired'); runTimer(again); }
              }).catch(function () { /* сценарий прерван */ });
            }
          }, 1000);
        }
        if (opts.timer) runTimer(opts.timer);

        /* --- клавиатура: 1–9 --- */
        function onKey(e) {
          if (done || e.altKey || e.ctrlKey || e.metaKey) return;
          if (document.querySelector('.modal, .fb-sheet')) return;
          var n = parseInt(e.key, 10);
          if (n >= 1 && n <= options.length) { e.preventDefault(); choose(options[n - 1], buttons[n - 1]); }
        }
        document.addEventListener('keydown', onKey);

        /* --- красная кнопка в звонке --- */
        var hangOpt = options.find(function (o) { return o.hangup; });
        function onHang() { if (hangOpt) choose(hangOpt, buttons[options.indexOf(hangOpt)]); }
        if (opts.hangButton) {
          opts.hangButton.disabled = !hangOpt;
          opts.hangButton.addEventListener('click', onHang);
        }

        NV.dock.cancel = function () {
          if (done) return;
          done = true;
          if (tId) clearInterval(tId);
          document.removeEventListener('keydown', onKey);
          if (opts.hangButton) opts.hangButton.removeEventListener('click', onHang);
          dock.remove();
          releaseSpace();
        };

        function choose(o, btn) {
          if (done) return;
          done = true;
          if (tId) clearInterval(tId);
          document.removeEventListener('keydown', onKey);
          if (opts.hangButton) opts.hangButton.removeEventListener('click', onHang);
          if (btn) NV.motion.from(btn);
          dock.classList.add('decided');
          buttons.forEach(function (b) { b.disabled = true; if (b !== btn) b.classList.add('dim'); });
          if (btn) btn.classList.add('chosen');
          var ms = Date.now() - t0;
          setTimeout(function () {
            dock.classList.remove('in');
            dock.classList.add('out');
            setTimeout(function () { dock.remove(); }, 260);
            releaseSpace();
            resolve({ option: o, ms: ms, timeouts: timeouts });
          }, U.reducedMotion() ? 60 : 160);
        }
      });
    }
  };
})(window.NV = window.NV || {});
