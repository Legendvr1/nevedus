/*
 * Приложение «Звонок»: входящий вызов с кнопками «Отклонить» и «Ответить»,
 * разговор с субтитрами, СМС-уведомления поверх звонка, красная кнопка
 * «положить трубку». Имя и номер всегда стоят на одном месте и одного
 * размера: от звонка к разговору меняется только строка состояния.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  NV.apps = NV.apps || {};

  NV.apps.call = {
    mount: function (host, cfg, ctx) {
      var root = U.h('div', { class: 'app call' });
      var seconds = 0, timer = null;

      var avatar = cfg.icon
        ? '<span class="call-av call-av-ic">' + NV.icon(cfg.icon === 'user' ? 'user' : cfg.icon) + '</span>'
        : '<span class="call-av" style="background:' + (cfg.color || U.avatarColor(cfg.name)) + '">' + U.esc(cfg.initials || U.initials(cfg.name)) + '</span>';

      var numberEl = U.h('span', { class: 'call-number', text: cfg.number || '' });
      if (cfg.numberFlag) numberEl.setAttribute('data-flag', cfg.numberFlag);
      var nameEl = U.h('span', { class: 'call-name', text: cfg.name || cfg.number });
      if (cfg.nameFlag) nameEl.setAttribute('data-flag', cfg.nameFlag);
      var status = U.h('span', { class: 'call-status', text: '' });

      var head = U.h('div', { class: 'call-head' },
        nameEl, numberEl,
        cfg.label ? U.h('span', { class: 'call-label', text: cfg.label }) : null,
        status,
        U.h('span', { class: 'call-av-wrap', html: avatar })
      );

      var notices = U.h('div', { class: 'call-notices' });
      var transcript = U.h('div', { class: 'call-lines', role: 'log', 'aria-live': 'polite', 'aria-label': 'Субтитры разговора' });
      var scroller = U.h('div', { class: 'call-scroll' }, transcript);
      var captions = U.h('div', { class: 'call-cap' },
        U.h('span', { class: 'call-cap-h', html: NV.icon('captions') + '<span>Субтитры</span>' }),
        scroller);
      var slot = U.h('div', { class: 'call-dock-slot' });

      var hang = U.h('button', { class: 'call-btn call-end call-hang', type: 'button', 'aria-label': 'Положить трубку', html: NV.icon('callend') });
      var pick = function (cls, icon, label) {
        return U.h('button', { class: 'call-pick ' + cls, type: 'button' },
          U.h('span', { class: 'call-btn', html: NV.icon(icon) }),
          U.h('span', { text: label }));
      };
      var decline = pick('call-decline', 'callend', 'Отклонить');
      var accept = pick('call-accept', 'phone', 'Ответить');
      var hint = U.h('p', { class: 'call-hint', hidden: true, text: 'Не брать трубку — нормально. Чтобы увидеть ситуацию целиком, ответьте' });
      var ringing = U.h('div', { class: 'call-ringing', hidden: true }, hint, decline, accept);

      var controls = U.h('div', { class: 'call-controls', hidden: true },
        U.h('div', { class: 'call-grid', 'aria-hidden': 'true' },
          [['grid', 'Клавиатура'], ['micoff', 'Без звука'], ['speaker', 'Динамик'], ['userplus', 'Добавить'], ['pause', 'Удержать'], ['video', 'Видео']].map(function (b) {
            return U.h('span', { html: '<b>' + NV.icon(b[0]) + '</b><i>' + b[1] + '</i>' });
          })
        ),
        hang
      );

      root.appendChild(notices);
      root.appendChild(head);
      root.appendChild(captions);
      root.appendChild(slot);
      root.appendChild(ringing);
      root.appendChild(controls);
      host.appendChild(root);

      function scrollDown() { NV.feed.toEnd(scroller); }
      NV.feed.follow(scroller);

      /* Номер перечёркнут одним росчерком: по линии на каждую строку имени */
      function strike() {
        var lines = Math.max(1, Math.round(nameEl.offsetHeight / (parseFloat(window.getComputedStyle(nameEl).lineHeight) || 30)));
        var p = '';
        for (var i = 0; i < lines; i++) {
          var y = 100 * (i + 0.5) / lines, d = 14 / lines;
          p += '<path d="M0 ' + (y + d) + 'C28 ' + (y - d) + ' 66 ' + (y + d * 0.8) + ' 100 ' + (y - d) + '"/>';
        }
        nameEl.insertAdjacentHTML('beforeend', '<svg class="call-strike" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + p + '</svg>');
      }

      function startTimer() {
        if (timer) return;
        status.textContent = '00:00';
        timer = setInterval(function () { seconds++; status.textContent = U.fmtCallTime(seconds); }, 1000);
      }

      var api = {
        el: root,
        scroller: scroller,
        sb: 'light',
        dockSlot: slot,
        hangButton: hang,

        /** Входящий вызов: 'accept' или 'decline'. again — звонят повторно */
        ring: function (again) {
          return new Promise(function (resolve) {
            if (root.classList.contains('is-ended')) { // новый разговор после прежнего
              transcript.innerHTML = ''; notices.innerHTML = '';
              seconds = 0; hang.disabled = false;
            }
            root.classList.remove('is-missed', 'is-active', 'is-ended', 'asked');
            root.classList.add('is-ringing');
            U.$$('.call-strike', root).forEach(function (x) { x.remove(); });
            ringing.hidden = false; controls.hidden = true;
            hint.hidden = !again;
            status.textContent = again ? 'Звонит снова' : 'Входящий вызов';
            NV.audio.ring();
            var done = function (res) {
              NV.audio.stopRing();
              accept.removeEventListener('click', onA);
              decline.removeEventListener('click', onD);
              ringing.hidden = true;
              resolve(res);
            };
            var onA = function () { done('accept'); };
            var onD = function () { done('decline'); };
            accept.addEventListener('click', onA);
            decline.addEventListener('click', onD);
            setTimeout(function () { accept.focus({ preventScroll: true }); }, 300);
          });
        },
        answer: function () {
          root.classList.remove('is-ringing');
          root.classList.add('is-active');
          controls.hidden = false;
          startTimer();
        },
        missed: function () {
          root.classList.remove('is-ringing');
          root.classList.add('is-missed');
          status.textContent = 'Вызов отклонён';
          strike();
        },
        add: async function (item) {
          var speed = ctx.speed();
          if (!root.classList.contains('is-active')) api.answer();
          await ctx.sleep((item.delay !== undefined ? item.delay : 400) * speed);
          if (item.t === 'sms') {
            var card = NV.phone.noteCard('div', { app: 'sms', from: item.from, text: item.text, rich: true }, 'call-sms pop');
            if (item.flag) card.setAttribute('data-flag', item.flag);
            notices.innerHTML = '';
            notices.appendChild(card);
            NV.audio.sms();
            return card;
          }
          var me = item.from === 'me';
          var line = U.h('div', { class: 'call-line ' + (me ? 'me' : 'them') + ' pop' },
            U.h('span', { class: 'call-line-who', text: me ? 'Вы' : (cfg.speaker || 'Собеседник') }),
            U.h('span', { class: 'call-line-text', html: U.rich(item.text) })
          );
          if (item.flag) line.setAttribute('data-flag', item.flag);
          transcript.appendChild(line);
          scrollDown();
          if (!me) {
            // Время «звучания» реплики: озвучка или пауза на чтение
            var words = U.plain(item.text).split(/\s+/).length;
            var spoken = NV.store.setting('voice') ? NV.audio.speak(U.plain(item.text), Object.assign({ who: cfg.speakerId || cfg.name }, typeof cfg.voice === 'string' ? (cfg.voice === 'female' ? { female: true } : { male: true }) : (cfg.voice || { male: true }))) : Promise.resolve(false);
            line.classList.add('speaking');
            var minRead = U.clamp(words * 170, 900, 5200) * speed;
            await Promise.all([spoken, ctx.sleep(minRead)]);
            line.classList.remove('speaking');
          }
          return line;
        },
        say: async function (text) {
          return api.add({ from: 'me', text: text, delay: 150 });
        },
        /** Завершение вызова */
        end: async function (label) {
          NV.audio.stopAll();
          if (timer) { clearInterval(timer); timer = null; }
          root.classList.add('is-ended');
          status.textContent = (label || 'Вызов завершён') + (seconds ? ', ' + U.fmtCallTime(seconds) : '');
          hang.disabled = true;
          strike();
          await ctx.sleep(420 * ctx.speed());
        },
        destroy: function () {
          if (timer) clearInterval(timer);
          NV.audio.stopAll();
          root.remove();
        }
      };
      return api;
    }
  };
})(window.NV = window.NV || {});
