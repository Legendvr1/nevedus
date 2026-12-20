/*
 * «Ещё»: настройки, QR-код для открытия на телефоне, о проекте,
 * сброс данных и памятка для печати.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  function toggle(label, hint, key, onChange) {
    var id = 'set-' + key;
    var input = U.h('input', { type: 'checkbox', id: id, class: 'sw-input', role: 'switch' });
    input.checked = !!NV.store.setting(key);
    input.addEventListener('change', function () {
      NV.store.setting(key, input.checked);
      if (onChange) onChange(input.checked);
    });
    return U.h('label', { class: 'set-row', for: id },
      U.h('span', { class: 'set-txt' }, U.h('b', { text: label }), hint ? U.h('small', { text: hint }) : null),
      input,
      U.h('span', { class: 'sw', 'aria-hidden': 'true' }));
  }

  NV.screens.more = function () {
    NV.engine.stop();
    var cfg = NV.config;
    var view = NV.ui.page({ title: 'Настройки', back: function () { NV.screens.map(); }, backLabel: 'Назад', cls: 'more' });
    var b = view.body;

    /* настройки */
    var voiceHint = !NV.audio.canSpeak() ? 'Браузер не умеет синтезировать речь: часть реплик будет только текстом'
      : 'Реплики звонящих и голосовые сообщения звучат вслух';
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'Звук и скорость' }),
      U.h('div', { class: 'set-list' },
        toggle('Звуки и вибрация', 'Рингтон, сигналы сообщений', 'sound'),
        toggle('Озвучка голосом', voiceHint, 'voice', function (on) { if (!on) NV.audio.stopSpeak(); }),
        toggle('Быстрые сообщения', null, 'fast'),
        toggle('Крупный текст и спокойный темп', 'Удобно для старших родственников', 'big'))));

    /* кто проходит и сложность */
    var st = NV.store.get();
    function seg(items, cur, onPick) {
      var box = U.h('div', { class: 'seg', role: 'radiogroup' });
      items.forEach(function (it) {
        var b = U.h('button', { class: 'seg-b' + (it.id === cur ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': it.id === cur ? 'true' : 'false', text: it.name });
        b.addEventListener('click', function () {
          U.$$('.seg-b', box).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
          b.classList.add('on'); b.setAttribute('aria-checked', 'true');
          onPick(it.id);
        });
        box.appendChild(b);
      });
      return box;
    }
    var lvText = U.h('p', { class: 'block-sub', text: NV.data.level().text + '.' });
    b.appendChild(U.h('section', { class: 'block', 'aria-label': 'Кто проходит и сложность' },
      U.h('h2', { text: 'Кто проходит' }),
      seg([NV.data.AUDIENCES.teen, NV.data.AUDIENCES.adult], st.audience, function (id) {
        NV.store.set({ audience: id });
        NV.ui.toast('Ситуации подобраны для варианта «' + NV.data.AUDIENCES[id].short + '»', 'check');
      }),
      U.h('h2', { text: 'Сложность' }),
      seg([NV.data.LEVELS.calm, NV.data.LEVELS.normal, NV.data.LEVELS.hard], NV.store.setting('level'), function (id) {
        NV.store.setting('level', id);
        lvText.textContent = NV.data.level().text + '.';
      }),
      lvText));

    /* поделиться */
    var url = U.siteUrl();
    var share = U.h('section', { class: 'block' }, U.h('h2', { text: 'Открыть на телефоне' }));
    if (url) {
      share.appendChild(U.h('div', { class: 'qr-box' },
        U.h('div', { class: 'qr', html: U.qrSvg(url) }),
        U.h('div', { class: 'qr-txt' },
          U.h('p', { text: 'Наведите камеру телефона на код или отправьте ссылку.' }),
          U.h('p', { class: 'qr-url', text: url }))));
      share.appendChild(NV.ui.button('Проверь родных: отправить ситуацию', 'btn-quiet btn-wide', function () { NV.screens.share(); }, 'share'));
    } else {
      share.appendChild(U.h('p', { class: 'block-text', text: 'Тренажёр открыт как файл. Опубликуйте его (например, на GitHub Pages) или укажите адрес в js/config.js, и здесь появится QR-код.' }));
    }
    b.appendChild(share);

    /* для учителя и исследования */
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'Для урока и исследования' }),
      NV.ui.button('Распечатать карточки блица', 'btn-quiet btn-wide', function () { NV.screens.printBlitz(); }, 'print'),
      NV.ui.button('Расшифровать коды участников', 'btn-quiet btn-wide', function () { NV.screens.codes(); }, 'list')));

    /* о проекте */
    b.appendChild(U.h('section', { class: 'block about' },
      U.h('h2', { text: 'О проекте' }),
      U.h('p', { class: 'block-text', text: '«НеВедусь» — интерактивный веб-симулятор защиты от мошенников. Создан как продукт учебно-исследовательского проекта: тренажёр помогает на практике научиться распознавать приёмы социальной инженерии.' }),
      U.h('dl', { class: 'about-dl' },
        U.h('dt', { text: 'Автор' }), U.h('dd', { text: cfg.author }),
        U.h('dt', { text: 'Руководитель' }), U.h('dd', { text: cfg.supervisor }),
        U.h('dt', { text: 'Организация' }), U.h('dd', { text: cfg.school })),
      U.h('p', { class: 'fine', text: 'Тренажёр не собирает и не отправляет данные: прогресс хранится только в браузере на этом устройстве.' })));

    /* данные */
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { text: 'Данные' }),
      NV.ui.button('Начать тренировку заново', 'btn-quiet btn-wide', function () {
        NV.ui.confirm('Начать заново?', 'Результаты ситуаций очистятся, история попыток сохранится.', 'Начать заново', 'Отмена').then(function (ok) {
          if (ok) { NV.store.restart(); NV.screens.start(); }
        });
      }, 'refresh'),
      NV.ui.button('Стереть все данные', 'btn-quiet btn-wide danger-text', function () {
        NV.ui.confirm('Стереть все данные?', 'Удалятся результаты, история попыток и настройки на этом устройстве.', 'Стереть', 'Отмена').then(function (ok) {
          if (ok) { NV.store.wipe(); NV.screens.start(); }
        });
      }, 'x')));

    NV.ui.mount(view, 'forward');
  };

  /** Памятка для печати: правила + персональные советы (если есть итоги) */
  NV.screens.printMemo = function (sum) {
    var old = document.getElementById('printable');
    if (old) old.remove();
    var recs = sum && sum.index !== null ? NV.scoring.recommendations(sum).slice(0, 3) : [];
    var el = U.h('div', { id: 'printable' },
      U.h('h1', { text: 'Памятка: как не попасться мошенникам' }),
      U.h('p', { class: 'p-sub', text: 'Тренажёр «НеВедусь». ' + (sum && sum.index !== null ? 'Мой индекс защищённости: ' + sum.index + ' из 100 (' + sum.level.name + ').' : '') }),
      U.h('h2', { text: 'Три главных правила' }),
      U.h('ol', null,
        U.h('li', null, U.h('b', { text: 'Пауза. ' }), 'Чем сильнее торопят, тем вероятнее обман. Возьмите десять минут на размышление.'),
        U.h('li', null, U.h('b', { text: 'Проверка. ' }), 'Положите трубку и перезвоните сами по официальному номеру. Знакомому — по старому номеру.'),
        U.h('li', null, U.h('b', { text: 'Никаких кодов и переводов. ' }), 'Коды из СМС, CVC и пароли не называют никому. Безопасных счетов не бывает.')),
      U.h('h2', { text: 'Красные флаги' }),
      U.h('ul', null, NV.data.redFlags.map(function (f) { return U.h('li', null, U.h('b', { text: f.t + '. ' }), f.d); })),
      recs.length ? U.h('h2', { text: 'Мои рекомендации' }) : null,
      recs.length ? U.h('ul', null, recs.map(function (r) { return U.h('li', null, U.h('b', { text: r.title + '. ' }), r.text); })) : null,
      U.h('h2', { text: 'Если обман уже случился' }),
      U.h('ol', null, NV.data.ifScammed.map(function (s) { return U.h('li', null, U.h('b', { text: s.t + '. ' }), s.d); })));
    document.body.appendChild(el);
    setTimeout(function () { window.print(); }, 50);
  };
})(window.NV = window.NV || {});
