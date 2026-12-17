/*
 * Стартовый экран: что это за тренажёр, код участника и самооценка
 * (нужна для исследования: сравнение уверенности с результатом).
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  NV.screens.start = function () {
    NV.engine.stop();
    var st = NV.store.get();
    var view = NV.ui.page({ cls: 'start' });
    var b = view.body;

    b.appendChild(U.h('h1', { class: 'start-brand', text: 'НеВедусь' }));
    b.appendChild(U.h('p', { class: 'start-sub', text: 'Тренажёр защиты от мошенников' }));

    /* Живая демонстрация механики: красная ручка разбирает СМС */
    var demo = U.h('div', { class: 'start-demo', 'aria-label': 'Пример разбора мошеннического сообщения' },
      U.h('div', { class: 'start-demo-from', html: NV.phone.appIcon('sms', 22) + '<b>Galaktika</b><span>сейчас</span>' }),
      U.h('p', { class: 'start-demo-text', html: U.rich('Ваша карта заблокирована! [Срочно]{d1} подтвердите личность: [galaktika-bank.ru.unlock.top]{d2} и [введите код из СМС]{d3}.') })
    );
    var legend = U.h('ol', { class: 'start-legend', 'aria-label': 'Красные флаги в примере' },
      U.h('li', { text: 'давят на срочность' }),
      U.h('li', { text: 'чужой домен: unlock.top' }),
      U.h('li', { text: 'код не сообщают никому' })
    );
    b.appendChild(U.h('div', { class: 'start-hero' }, demo, legend));
    setTimeout(function () {
      ['d1', 'd2', 'd3'].forEach(function (id, i) {
        var el = demo.querySelector('[data-flag="' + id + '"]');
        NV.marks.mark(el, i + 1, { delay: 300 + i * 420 });
      });
      legend.classList.add('in');
    }, 500);

    b.appendChild(U.h('p', { class: 'start-lead', text: 'Семь ситуаций: вам пишут, звонят и присылают ссылки. Вы решаете, как поступить, а после каждого решения видите, где был подвох и какой психологический приём на вас пробовали.' }));

    /* Код участника */
    var code = U.h('input', { class: 'field-input', id: 'pcode', type: 'text', maxlength: '24', autocomplete: 'off', placeholder: 'Например, У-07' });
    code.value = st.participant || '';
    b.appendChild(U.h('div', { class: 'field' },
      U.h('label', { for: 'pcode', class: 'field-label', text: 'Код участника' }),
      U.h('p', { class: 'field-help', text: 'Заполните, если проходите тренировку в рамках исследования. Можно оставить пустым.' }),
      code));

    /* Самооценка */
    var chosen = st.self;
    var scale = U.h('div', { class: 'scale', role: 'radiogroup', 'aria-labelledby': 'selfQ' });
    var startBtn;
    for (var i = 1; i <= 10; i++) {
      (function (n) {
        var r = U.h('button', { class: 'scale-n' + (chosen === n ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': chosen === n ? 'true' : 'false', text: String(n) });
        r.addEventListener('click', function () {
          chosen = n;
          U.$$('.scale-n', scale).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
          r.classList.add('on'); r.setAttribute('aria-checked', 'true');
          startBtn.disabled = false;
          startBtn.querySelector('span').textContent = 'Начать тренировку';
        });
        scale.appendChild(r);
      })(i);
    }
    b.appendChild(U.h('div', { class: 'field' },
      U.h('p', { class: 'field-label', id: 'selfQ', text: 'Насколько вы уверены, что мошенники не смогут вас обмануть?' }),
      scale,
      U.h('div', { class: 'scale-ends' }, U.h('span', { text: 'меня легко обмануть' }), U.h('span', { text: 'меня не обмануть' }))));

    startBtn = NV.ui.button(chosen ? 'Начать тренировку' : 'Оцените себя, чтобы начать', 'btn-primary btn-wide', function () {
      NV.audio.unlock();
      NV.store.set({ participant: code.value.trim(), self: chosen, startedAt: NV.store.get().startedAt || Date.now() });
      var first = NV.data.scenarios[0];
      NV.engine.start(first.id);
    });
    startBtn.disabled = !chosen;
    view.appendChild(U.h('div', { class: 'tv-cta' }, startBtn));

    b.appendChild(U.h('p', { class: 'fine', text: 'Около 15 минут. Ответы хранятся только на этом устройстве. Банки, магазины и люди в ситуациях вымышлены, совпадения случайны.' }));

    NV.ui.mount(view, 'none');
  };
})(window.NV = window.NV || {});
