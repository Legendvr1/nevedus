/*
 * Приложение «Переписка»: мессенджер, СМС и чат площадки объявлений.
 * Одно приложение — три темы оформления.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function avatar(c, size) {
    var name = c.name || '?';
    var st = 'width:' + size + 'px;height:' + size + 'px;background:' + (c.color || U.avatarColor(name));
    if (c.icon) return '<span class="av av-ic" style="' + st + '">' + NV.icon(c.icon) + '</span>';
    return '<span class="av" style="' + st + '">' + U.esc(c.initials || U.initials(name)) + '</span>';
  }

  var WAVE = [4, 7, 11, 6, 13, 9, 15, 8, 5, 12, 16, 10, 7, 13, 9, 5, 11, 14, 8, 6, 10, 13, 7, 4, 9, 12, 6, 4];

  NV.apps = NV.apps || {};

  /** Клавиатура Android (только изображение: ответы выбираются внизу) */
  NV.apps.keyboard = function () {
    var rows = ['йцукенгшщзх', 'фывапролджэ', 'ячсмитьбю'];
    var kb = U.h('div', { class: 'kb', 'aria-hidden': 'true' });
    kb.appendChild(U.h('div', { class: 'kb-sugg' }, U.h('span', { text: 'да' }), U.h('span', { text: 'хорошо' }), U.h('span', { text: 'сейчас' })));
    rows.forEach(function (r, i) {
      var row = U.h('div', { class: 'kb-row' });
      if (i === 2) row.appendChild(U.h('span', { class: 'kb-k kb-f', html: NV.icon('arrowup') }));
      r.split('').forEach(function (ch) { row.appendChild(U.h('span', { class: 'kb-k', text: ch })); });
      if (i === 2) row.appendChild(U.h('span', { class: 'kb-k kb-f', html: NV.icon('back') }));
      kb.appendChild(row);
    });
    kb.appendChild(U.h('div', { class: 'kb-row' },
      U.h('span', { class: 'kb-k kb-f kb-w', text: '?123' }),
      U.h('span', { class: 'kb-k kb-f', text: ',' }),
      U.h('span', { class: 'kb-k kb-space', text: 'Русский' }),
      U.h('span', { class: 'kb-k kb-f', text: '.' }),
      U.h('span', { class: 'kb-k kb-go kb-w', html: NV.icon('check') })));
    return kb;
  };

  NV.apps.chat = {
    mount: function (host, cfg, ctx) {
      var theme = cfg.theme || 'messenger';
      var c = cfg.contact || {};
      var clock = cfg.clock || U.fmtClock();
      var root = U.h('div', { class: 'app chat chat-' + theme });

      /* ---------- Шапка (как в приложениях Android) ---------- */
      var sub = U.h('span', { class: 'chat-sub', text: c.sub || '' });
      if (c.subFlag) sub.setAttribute('data-flag', c.subFlag);
      var nameEl = U.h('span', { class: 'chat-name' }, c.name || '');
      if (c.verified) nameEl.insertAdjacentHTML('beforeend', ' <span class="chat-verified" title="Официальный аккаунт">' + NV.icon('badge') + '</span>');
      var who = U.h('div', { class: 'chat-who' },
        U.h('span', { class: 'chat-av', html: avatar(c, 38) }),
        U.h('span', { class: 'chat-names' }, nameEl, theme === 'sms' ? null : sub)
      );
      if (c.flag) who.setAttribute('data-flag', c.flag);
      if (c.hunt) who.setAttribute('data-hunt', c.hunt);

      var header = U.h('header', { class: 'chat-head' },
        U.h('span', { class: 'chat-back', html: NV.icon('arrowleft') }),
        who,
        U.h('span', { class: 'chat-tools', html: (theme === 'market' ? '' : NV.icon('phone')) + NV.icon('more') })
      );
      root.appendChild(header);

      /* ---------- Карточка товара (площадка объявлений) ---------- */
      if (cfg.listing) {
        var L = cfg.listing;
        var lst = U.h('div', { class: 'chat-listing' },
          U.h('span', { class: 'chat-listing-img', html: L.img || NV.icon('tag') }),
          U.h('span', { class: 'chat-listing-txt' },
            U.h('b', { text: L.title }),
            U.h('span', { text: L.price })
          )
        );
        if (L.flag) lst.setAttribute('data-flag', L.flag);
        root.appendChild(lst);
      }

      /* ---------- Плашка «нет в контактах» ---------- */
      if (cfg.banner) {
        var b = U.h('div', { class: 'chat-banner' },
          U.h('span', { class: 'chat-banner-txt', html: U.rich(cfg.banner.text) }),
          cfg.banner.actions ? U.h('span', { class: 'chat-banner-act' },
            cfg.banner.actions.map(function (a, i) { return U.h('span', { class: i === 0 ? 'neg' : '', text: a }); })) : null
        );
        if (cfg.banner.flag) b.setAttribute('data-flag', cfg.banner.flag);
        root.appendChild(b);
      }

      /* ---------- Лента ---------- */
      var scroller = U.h('div', { class: 'chat-scroll', role: 'log', 'aria-live': 'polite', 'aria-label': 'Переписка с ' + (c.name || 'собеседником') });
      var feed = U.h('div', { class: 'chat-feed' });
      scroller.appendChild(feed);
      root.appendChild(scroller);

      if (cfg.notice) {
        feed.appendChild(U.h('div', { class: 'chat-notice', html: NV.icon('shield') + '<span>' + U.rich(cfg.notice) + '</span>' }));
      }

      /* ---------- Поле ввода (ответы выбираются внизу, набор показывается для вида) ---------- */
      var ph = theme === 'sms' ? 'Текстовое сообщение' : theme === 'market' ? 'Написать продавцу…' : 'Сообщение';
      if (cfg.role === 'seller') ph = 'Написать покупателю…';
      var input = U.h('span', { class: 'chat-input' }, U.h('span', { class: 'chat-ph', text: ph }));
      var sendIc = U.h('span', { class: 'chat-compose-send', html: NV.icon(theme === 'sms' ? 'mic' : 'mic') });
      var compose = U.h('footer', { class: 'chat-compose', 'aria-hidden': 'true' },
        U.h('span', { class: 'chat-compose-ic', html: NV.icon(theme === 'sms' ? 'plus' : 'smile') }),
        input,
        theme === 'sms' ? null : U.h('span', { class: 'chat-compose-ic', html: NV.icon('paperclip') }),
        sendIc
      );
      root.appendChild(compose);

      host.appendChild(root);

      var typingEl = null;

      function scrollDown(smooth) {
        var top = scroller.scrollHeight;
        if (smooth && !U.reducedMotion()) scroller.scrollTo({ top: top, behavior: 'smooth' });
        else scroller.scrollTop = top;
      }

      function stamp(item) { return item.time || clock; }

      function bubbleWrap(item, inner, extraCls) {
        var me = item.from === 'me';
        var row = U.h('div', { class: 'msg-row ' + (me ? 'me' : 'them') + (extraCls ? ' ' + extraCls : '') });
        var bub = U.h('div', { class: 'bubble' });
        bub.appendChild(inner);
        var meta = U.h('span', { class: 'bubble-meta' }, stamp(item));
        if (me && theme !== 'sms') meta.insertAdjacentHTML('beforeend', '<svg class="ticks" viewBox="0 0 18 12"><path d="M1 6.5 4.5 10 11 2.5M7 9l1 1 6.5-7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
        bub.appendChild(meta);
        if (item.flag) bub.setAttribute('data-flag', item.flag);
        row.appendChild(bub);
        if (item.forwarded) bub.insertBefore(U.h('span', { class: 'bubble-fwd', text: 'Переслано от ' + item.forwarded }), bub.firstChild);
        return row;
      }

      function render(item) {
        var t = item.t || 'msg';
        if (t === 'date') return U.h('div', { class: 'chat-date' }, U.h('span', { text: item.text }));
        if (t === 'system') {
          var s = U.h('div', { class: 'chat-system' }, U.h('span', { html: U.rich(item.text) }));
          if (item.flag) s.firstChild.setAttribute('data-flag', item.flag);
          return s;
        }
        if (t === 'msg') {
          return bubbleWrap(item, U.h('span', { class: 'bubble-text', html: U.rich(item.text) }));
        }
        if (t === 'link') {
          var p = item.preview || {};
          var card = U.h('span', { class: 'link-card' },
            U.h('span', { class: 'link-card-site', text: p.site || '' }),
            U.h('b', { class: 'link-card-title', text: p.title || '' }),
            p.desc ? U.h('span', { class: 'link-card-desc', text: p.desc }) : null
          );
          if (p.flag) card.setAttribute('data-flag', p.flag);
          var box = U.h('span', { class: 'bubble-link' },
            U.h('span', { class: 'bubble-text', html: U.rich(item.text) }), card);
          return bubbleWrap(item, box);
        }
        if (t === 'doc') {
          var doc = U.h('span', { class: 'doc' },
            U.h('span', { class: 'doc-thumb', 'aria-hidden': 'true' },
              U.h('span', { class: 'doc-crest' }), U.h('span', { class: 'doc-lines' }), U.h('span', { class: 'doc-seal' })),
            U.h('span', { class: 'doc-meta' },
              U.h('b', { text: item.name }),
              U.h('span', { text: item.size || 'PDF' }))
          );
          var wrap = U.h('span', { class: 'bubble-doc' }, doc, item.text ? U.h('span', { class: 'bubble-text', html: U.rich(item.text) }) : null);
          return bubbleWrap(item, wrap);
        }
        if (t === 'voice') {
          var bars = WAVE.map(function (hgt) { return '<i style="height:' + hgt + 'px"></i>'; }).join('');
          var play = U.h('button', { class: 'voice-play', type: 'button', 'aria-label': 'Прослушать голосовое сообщение', html: NV.icon('play') });
          var wave = U.h('span', { class: 'voice-wave', html: bars });
          var dur = U.h('span', { class: 'voice-dur', text: item.dur || '0:07' });
          var trans = U.h('span', { class: 'voice-trans', hidden: true }, U.h('i', { text: 'Расшифровка: ' }), '«' + U.plain(item.text) + '»');
          var vbox = U.h('span', { class: 'voice' }, play, U.h('span', { class: 'voice-col' }, wave, dur), trans);
          var playing = false;
          play.addEventListener('click', function () {
            if (playing) return;
            playing = true;
            play.innerHTML = NV.icon('pause');
            trans.hidden = false;
            var secs = parseInt((item.dur || '0:07').split(':')[1], 10) || 7;
            wave.style.setProperty('--dur', secs + 's');
            wave.classList.add('playing');
            NV.audio.speak(U.plain(item.text), item.voice || {}).then(function (spoken) {
              var rest = spoken ? 0 : secs * 1000;
              setTimeout(function () {
                playing = false;
                play.innerHTML = NV.icon('play');
                wave.classList.remove('playing');
                vbox.classList.add('heard');
              }, rest);
            });
            scrollDown(true);
          });
          return bubbleWrap(item, vbox, 'has-voice');
        }
        return U.h('div');
      }

      function showTyping() {
        if (typingEl) return;
        typingEl = U.h('div', { class: 'msg-row them typing-row' }, U.h('div', { class: 'bubble typing', 'aria-label': 'Собеседник печатает' }, U.h('i'), U.h('i'), U.h('i')));
        feed.appendChild(typingEl);
        sub.dataset.prev = sub.textContent;
        sub.textContent = theme === 'sms' ? sub.textContent : 'печатает…';
        sub.classList.add('is-typing');
        scrollDown(true);
      }
      function hideTyping() {
        if (!typingEl) return;
        typingEl.remove(); typingEl = null;
        if (sub.dataset.prev !== undefined) sub.textContent = sub.dataset.prev;
        sub.classList.remove('is-typing');
      }

      (cfg.history || []).forEach(function (it) { feed.appendChild(render(it)); });
      scrollDown(false);

      var api = {
        el: root,
        scroller: scroller,
        sb: theme === 'messenger' ? 'light' : 'dark',
        /** Добавить элемент ленты с «печатает…» и паузой */
        add: async function (item) {
          var t = item.t || 'msg';
          var speed = ctx.speed();
          if (item.from !== 'me' && (t === 'msg' || t === 'link' || t === 'voice' || t === 'doc')) {
            var len = U.plain(item.text || '').length;
            var typing = item.typing !== undefined ? item.typing : U.clamp(500 + len * 22, 700, 2600);
            await ctx.sleep((item.delay !== undefined ? item.delay : 350) * speed);
            if (theme !== 'sms') showTyping();
            await ctx.sleep(typing * speed);
            hideTyping();
          } else {
            await ctx.sleep((item.delay !== undefined ? item.delay : 300) * speed);
          }
          var el = render(item);
          el.classList.add('pop');
          feed.appendChild(el);
          if (item.from !== 'me' && t !== 'date' && t !== 'system') NV.audio.ping();
          scrollDown(true);
          return el;
        },
        /** Ответ пользователя: клавиатура, набор текста, отправка */
        say: async function (text) {
          var sp = ctx.speed();
          var kb = NV.apps.keyboard();
          root.appendChild(kb);
          root.classList.add('typing-me');
          await ctx.sleep(30);
          kb.classList.add('in');
          sendIc.innerHTML = NV.icon('send');
          sendIc.classList.add('on');
          var plain = U.plain(text);
          var ms = U.clamp(plain.length * 28, 500, 1600) * sp;
          var steps = Math.max(1, Math.min(plain.length, Math.round(ms / 40)));
          input.innerHTML = '';
          var typed = U.h('span', { class: 'chat-typed' });
          input.appendChild(typed);
          scrollDown(false);
          for (var i = 1; i <= steps; i++) {
            typed.textContent = plain.slice(0, Math.round(plain.length * i / steps));
            await ctx.sleep(ms / steps);
          }
          await ctx.sleep(180 * sp);
          var el = render({ t: 'msg', from: 'me', text: text });
          el.classList.add('pop');
          feed.appendChild(el);
          input.innerHTML = '';
          input.appendChild(U.h('span', { class: 'chat-ph', text: ph }));
          sendIc.innerHTML = NV.icon('mic');
          sendIc.classList.remove('on');
          NV.audio.sent();
          kb.classList.remove('in');
          root.classList.remove('typing-me');
          setTimeout(function () { kb.remove(); }, 260);
          scrollDown(true);
          await ctx.sleep(200 * sp);
          return el;
        },
        show: function () { scrollDown(false); },
        destroy: function () { root.remove(); }
      };
      return api;
    }
  };
})(window.NV = window.NV || {});
