/*
 * Дополнительные экраны:
 *  — «Что делать, если уже обманули» после проигрыша (мини-задание + чек-лист);
 *  — «Проверь родных»: ссылка и QR-код на ситуацию для близкого человека.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /* ---------- Если обманули ---------- */

  var HELP = {
    money: {
      q: 'Деньги только что ушли. Что сделать первым?',
      options: [
        { t: 'Позвонить в банк по номеру с обратной стороны карты', ok: true, why: 'Да. Банк может заблокировать карту и попытаться остановить перевод, пока деньги не ушли дальше по цепочке. Счёт идёт на минуты.' },
        { t: 'Написать мошеннику и потребовать вернуть деньги', why: 'Мошенник не вернёт деньги, а время уйдёт. Первым делом — банк.' },
        { t: 'Подождать до завтра: вдруг банк сам всё отменит', why: 'Банк не знает, что вас обманули, пока вы не сообщите. Ждать нельзя.' }
      ],
      steps: [
        { t: 'Позвонить в банк по номеру с карты', d: 'Заблокировать карту, сообщить о мошенничестве, попросить оспорить операцию.' },
        { t: 'Сохранить доказательства', d: 'Скриншоты переписки, номера телефонов, ссылки, время звонков, чеки.' },
        { t: 'Написать заявление в полицию', d: 'В отделении или по номеру 102 (с мобильного — 112). Заявление нужно и банку.' },
        { t: 'Рассказать близким', d: 'Вместе легче, а мошенники часто звонят повторно.' },
        { t: 'Не верить «возвращателям денег»', d: 'После обмана звонят «юристы» и «полиция» и обещают вернуть деньги за плату. Это вторая волна той же схемы.' }
      ]
    },
    card: {
      q: 'Вы ввели данные карты на поддельном сайте. Что сделать первым?',
      options: [
        { t: 'Заблокировать карту в приложении банка или по номеру с карты', ok: true, why: 'Да. С данными карты списывают деньги без вашего участия, поэтому карту нужно закрыть сразу и выпустить новую.' },
        { t: 'Ничего: код из СМС я же не называл', why: 'Многие списания проходят без кода. Карту нужно блокировать сразу.' },
        { t: 'Поменять пароль от почты', why: 'Пароль тоже стоит поменять, но первыми спишут деньги с карты.' }
      ],
      steps: [
        { t: 'Заблокировать карту и перевыпустить её', d: 'В приложении банка или по номеру с обратной стороны карты.' },
        { t: 'Проверить последние операции', d: 'Незнакомые списания оспорить через банк.' },
        { t: 'Сохранить адрес сайта и переписку', d: 'Это пригодится банку и полиции.' },
        { t: 'Пожаловаться на сайт', d: 'Сообщить в банк и в поддержку площадки, где была ссылка.' }
      ]
    },
    account: {
      q: 'Ваш аккаунт угнали. Что сделать первым?',
      options: [
        { t: 'Восстановить доступ через официальное приложение и завершить чужие сеансы', ok: true, why: 'Да. Пока мошенник внутри, он пишет вашим друзьям. Восстановление и выход со всех устройств — первое дело.' },
        { t: 'Создать новый аккаунт и забыть о старом', why: 'Старый аккаунт останется у мошенников, и они продолжат писать от вашего имени.' },
        { t: 'Написать мошеннику и попросить вернуть аккаунт', why: 'Мошенник не вернёт доступ, а может потребовать выкуп.' }
      ],
      steps: [
        { t: 'Восстановить доступ через официальное приложение', d: 'Только через само приложение или поддержку, не по ссылкам из сообщений.' },
        { t: 'Завершить все другие сеансы', d: '«Настройки → Устройства → Завершить другие сеансы».' },
        { t: 'Включить облачный пароль (двухэтапный вход)', d: 'Тогда одного кода из СМС для входа будет мало.' },
        { t: 'Предупредить друзей', d: 'Напишите в другом мессенджере или позвоните: «Мой аккаунт взломали, ничего не переводите».' },
        { t: 'Сменить пароли там, где был такой же', d: 'Мошенники пробуют один и тот же пароль на разных сайтах.' }
      ]
    },
    gos: {
      q: 'Мошенники вошли в ваш профиль на Госпортале. Что сделать первым?',
      options: [
        { t: 'Позвонить в поддержку портала и сменить пароль, выйти со всех устройств', ok: true, why: 'Да. Профиль на портале открывает доступ к кредитам и документам, поэтому вход нужно вернуть немедленно.' },
        { t: 'Подождать, вдруг ничего не случится', why: 'Через профиль оформляют займы и меняют данные. Ждать нельзя.' },
        { t: 'Ответить на звонок «службы поддержки», которая сама вам позвонила', why: 'Сразу после взлома звонят «поддержка» и «полиция». Это вторая волна той же схемы.' }
      ],
      steps: [
        { t: 'Сменить пароль и выйти со всех устройств', d: 'Через официальное приложение или поддержку портала по номеру с сайта.' },
        { t: 'Проверить «Действия в профиле»', d: 'Нет ли заявлений, доверенностей, новых телефонов и почты.' },
        { t: 'Установить самозапрет на кредиты', d: 'Бесплатно, на самом портале: без снятия запрета кредит не оформят.' },
        { t: 'Проверить кредитную историю', d: 'Раз в год — бесплатно через портал.' },
        { t: 'Написать заявление в полицию', d: 'Особенно если появились чужие заявки и займы.' }
      ]
    },
    dropper: {
      q: 'Через вашу карту уже прошли чужие деньги. Что сделать первым?',
      options: [
        { t: 'Прекратить любые переводы и рассказать родителям или другому взрослому', ok: true, why: 'Да. Каждый новый перевод увеличивает ответственность. Вместе со взрослым нужно обратиться в банк и в полицию.' },
        { t: 'Быстро перевести остаток «куратору», чтобы закрыть долг', why: 'Так вы проведёте через карту ещё одну украденную сумму.' },
        { t: 'Удалить переписку и выбросить карту', why: 'Карта всё равно оформлена на вас. Переписка — доказательство того, как вас втянули.' }
      ],
      steps: [
        { t: 'Ничего больше не переводить', d: 'Не отвечать «куратору» и не выполнять его просьбы.' },
        { t: 'Рассказать родителям или другому взрослому', d: 'Одному в такой ситуации не справиться, и это не повод для стыда.' },
        { t: 'Позвонить в банк вместе со взрослым', d: 'Банк заблокирует карту и подскажет, что делать.' },
        { t: 'Сохранить переписку', d: 'Она покажет, кто и как вас вовлёк.' },
        { t: 'Обратиться в полицию', d: 'Лучше самому рассказать, как всё было, чем ждать, пока придут.' }
      ]
    }
  };
  NV.data.afterLoss = HELP;

  NV.screens.afterLoss = function (type) {
    var H = HELP[type] || HELP.money;
    var box = U.h('section', { class: 'block help' }, U.h('h2', { text: 'Что делать, если уже обманули' }));
    var q = U.h('p', { class: 'help-q', text: H.q });
    var opts = U.h('div', { class: 'help-opts' });
    var why = U.h('p', { class: 'help-why', hidden: true });
    var steps = U.h('ol', { class: 'help-steps', hidden: true });
    H.steps.forEach(function (st, i) {
      var id = 'hs' + i + Date.now();
      var cb = U.h('input', { type: 'checkbox', id: id });
      steps.appendChild(U.h('li', null, cb, U.h('label', { for: id }, U.h('b', { text: st.t }), U.h('span', { text: st.d }))));
    });
    U.shuffle(H.options).forEach(function (o) {
      var b = U.h('button', { class: 'opt', type: 'button' }, U.h('span', { class: 'opt-t', text: o.t }));
      b.addEventListener('click', function () {
        U.$$('.opt', opts).forEach(function (x) { x.disabled = true; x.classList.add('dim'); });
        var right = H.options.find(function (x) { return x.ok; });
        U.$$('.opt', opts).forEach(function (x) {
          if (x.textContent === right.t) { x.classList.remove('dim'); x.classList.add('right'); }
        });
        if (!o.ok) { b.classList.remove('dim'); b.classList.add('wrong'); }
        why.textContent = (o.ok ? 'Верно. ' : 'Не совсем. ') + o.why;
        why.className = 'help-why ' + (o.ok ? 'ok' : 'no');
        why.hidden = false;
        steps.hidden = false;
        if (o.ok) NV.audio.good();
      });
      opts.appendChild(b);
    });
    box.appendChild(q);
    box.appendChild(opts);
    box.appendChild(why);
    box.appendChild(U.h('p', { class: 'block-sub help-sub', text: 'План по шагам. Отмечайте, что уже сделали бы:' }));
    box.appendChild(steps);
    box.lastChild.previousSibling.hidden = true;
    opts.addEventListener('click', function () { box.querySelector('.help-sub').hidden = false; }, { once: true });
    return box;
  };

  /* ---------- Проверь родных ---------- */

  NV.screens.share = function (scnId) {
    NV.engine.stop();
    var st = NV.store.get();
    var view = NV.ui.page({ title: 'Проверь родных', back: function () { NV.screens.map(); }, backLabel: 'Назад', cls: 'share' });
    var b = view.body;
    var base = U.siteUrl();

    b.appendChild(U.h('p', { class: 'block-text share-lead', text: 'Отправьте близкому человеку ссылку на ситуацию: пусть пройдёт её без подсказок. Потом обсудите, где был подвох.' }));

    if (!base) {
      b.appendChild(U.h('p', { class: 'block-text', text: 'Тренажёр открыт как файл. Опубликуйте его (например, на GitHub Pages) или укажите адрес в js/config.js — тогда здесь появятся ссылка и QR-код.' }));
      NV.ui.mount(view, 'forward');
      return;
    }

    var forAud = st.audience === 'teen' ? 'adult' : 'adult';
    var pick = scnId || null;

    var whoSeg = U.h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Кому отправить' });
    var select = U.h('select', { class: 'field-input share-select', 'aria-label': 'Ситуация' });
    var qr = U.h('div', { class: 'qr' });
    var urlEl = U.h('p', { class: 'qr-url' });

    var big = false;
    function link() {
      return base + (pick ? '#s/' + pick + '/' + forAud : '#a/' + forAud) + (big ? '/big' : '');
    }
    function fillSelect() {
      select.innerHTML = '';
      select.appendChild(U.h('option', { value: '', text: 'Вся тренировка целиком' }));
      NV.data.list(forAud).forEach(function (s) {
        var v = NV.data.view(s, forAud);
        var o = U.h('option', { value: s.id, text: v.title });
        if (s.id === pick) o.selected = true;
        select.appendChild(o);
      });
      if (pick && !NV.data.forAudience(NV.data.byId[pick], forAud)) pick = null;
      select.value = pick || '';
    }
    function draw() {
      var u = link();
      qr.innerHTML = U.qrSvg(u);
      urlEl.textContent = u;
    }
    [['adult', 'Взрослому'], ['teen', 'Школьнику']].forEach(function (x) {
      var btn = U.h('button', { class: 'seg-b' + (x[0] === forAud ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': x[0] === forAud ? 'true' : 'false', text: x[1] });
      btn.addEventListener('click', function () {
        forAud = x[0];
        U.$$('.seg-b', whoSeg).forEach(function (y) { y.classList.remove('on'); y.setAttribute('aria-checked', 'false'); });
        btn.classList.add('on'); btn.setAttribute('aria-checked', 'true');
        fillSelect(); draw();
      });
      whoSeg.appendChild(btn);
    });
    select.addEventListener('change', function () { pick = select.value || null; draw(); });
    fillSelect(); draw();

    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Кому' }), whoSeg));
    var bigBox = U.h('input', { type: 'checkbox', class: 'share-big-cb' });
    bigBox.addEventListener('change', function () { big = bigBox.checked; draw(); });
    b.appendChild(U.h('section', { class: 'block' }, U.h('h2', { text: 'Что пройти' }), select,
      U.h('label', { class: 'share-big' }, bigBox, U.h('span', { text: 'Крупный текст и спокойный темп — для бабушек и дедушек' }))));
    b.appendChild(U.h('section', { class: 'block' },
      U.h('div', { class: 'qr-box' }, qr,
        U.h('div', { class: 'qr-txt' },
          U.h('p', { text: 'Можно показать QR-код: человек наведёт камеру и сразу попадёт в ситуацию.' }),
          urlEl))));

    var send = NV.ui.button('Отправить ссылку', 'btn-primary btn-wide', function () {
      var u = link();
      var text = 'Проверь себя: сможешь распознать мошенников? Тренажёр «НеВедусь»';
      if (navigator.share) {
        navigator.share({ title: 'НеВедусь', text: text, url: u }).catch(function () { /* отменено */ });
      } else {
        U.copy(u).then(function (ok) { NV.ui.toast(ok ? 'Ссылка скопирована: вставьте её в сообщение' : 'Не удалось скопировать ссылку', ok ? 'check' : 'alert', 3200); });
      }
    }, 'share');
    view.appendChild(U.h('div', { class: 'tv-cta' }, send));
    NV.ui.mount(view, 'forward');
  };
})(window.NV = window.NV || {});
