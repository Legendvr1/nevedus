/*
 * Стартовый экран: что это за тренажёр, кто проходит (школьник
 * или взрослый — от этого зависит набор ситуаций) и самооценка
 * (в итогах её сравнивают с результатом).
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
      U.h('div', { class: 'start-demo-from', html: NV.phone.appIcon('sms', 20) + '<span>Сообщения</span><span>• сейчас</span>' }),
      U.h('b', { class: 'start-demo-who', text: 'Galaktika' }),
      U.h('p', { class: 'start-demo-text', html: U.rich('Ваша карта заблокирована! [Срочно]{d1} подтвердите личность: [galaktika-bank.ru.unlock.top]{d2} и [введите код из СМС]{d3}.') })
    );
    var legend = U.h('ol', { class: 'start-legend', 'aria-label': 'Красные флаги в примере' },
      U.h('li', { text: 'давят на срочность' }),
      U.h('li', { text: 'чужой домен: unlock.top' }),
      U.h('li', { text: 'код не сообщают никому' })
    );
    b.appendChild(U.h('div', { class: 'sheet start-hero', 'data-mk-host': '' }, demo, legend,
      U.h('p', { class: 'start-lead', text: 'Вам пишут, звонят и присылают ссылки. После каждого решения вы увидите такой же разбор.' })));
    setTimeout(function () {
      ['d1', 'd2', 'd3'].forEach(function (id, i) {
        var el = demo.querySelector('[data-flag="' + id + '"]');
        NV.marks.mark(el, i + 1, { delay: i * 70 });
      });
    }, 420);

    /* Кто проходит */
    var aud = st.audience;
    var chosen = st.self;
    var startBtn;
    function refresh() {
      var ok = aud && chosen;
      startBtn.disabled = !ok;
      startBtn.querySelector('span').textContent = ok ? 'Начать тренировку' : !aud ? 'Выберите, кто проходит' : 'Оцените себя, чтобы начать';
    }
    var who = U.h('div', { class: 'who', role: 'radiogroup', 'aria-labelledby': 'whoQ' });
    [
      { id: 'teen', title: 'Школьник', icon: 'grad', text: 'Игры, соцсети, экзамены, подработка и деньги на карте' },
      { id: 'adult', title: 'Взрослый', icon: 'briefcase', text: 'Банк, работа, Госпортал, покупки и звонки «родственников»' }
    ].forEach(function (o) {
      var btn = U.h('button', { class: 'who-b' + (aud === o.id ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': aud === o.id ? 'true' : 'false' },
        U.h('span', { class: 'who-ic', html: NV.icon(o.icon) }),
        U.h('b', { text: o.title }),
        U.h('span', { text: o.text }));
      btn.addEventListener('click', function () {
        aud = o.id;
        U.$$('.who-b', who).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
        btn.classList.add('on'); btn.setAttribute('aria-checked', 'true');
        refresh();
        if (!chosen) showSelf();
      });
      who.appendChild(btn);
    });
    b.appendChild(U.h('section', { class: 'block' },
      U.h('h2', { id: 'whoQ', text: 'Кто проходит тренировку?' }),
      who));

    /* Самооценка */
    var scale = U.h('div', { class: 'scale', role: 'radiogroup', 'aria-labelledby': 'selfQ' });
    for (var i = 1; i <= 10; i++) {
      (function (n) {
        var r = U.h('button', { class: 'scale-n' + (chosen === n ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': chosen === n ? 'true' : 'false', text: String(n) });
        r.addEventListener('click', function () {
          chosen = n;
          U.$$('.scale-n', scale).forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
          r.classList.add('on'); r.setAttribute('aria-checked', 'true');
          refresh();
        });
        scale.appendChild(r);
      })(i);
    }
    var self = U.h('section', { class: 'block' },
      U.h('h2', { id: 'selfQ', text: 'Насколько вы уверены, что мошенники не смогут вас обмануть?' }),
      scale,
      U.h('div', { class: 'scale-ends' }, U.h('span', { text: 'меня легко обмануть' }), U.h('span', { text: 'меня не обмануть' })),
      U.h('p', { class: 'fine', text: 'Ответы хранятся только на этом устройстве. Сменить вариант и сложность можно в настройках.' }));
    b.appendChild(self);

    /* выбрали, кто проходит, — шкала сама поднимается на экран */
    function showSelf() {
      var hidden = self.getBoundingClientRect().bottom + 12 - view.scroll.getBoundingClientRect().bottom;
      if (hidden > 0) view.scroll.scrollBy({ top: hidden, behavior: U.reducedMotion() ? 'auto' : 'smooth' });
    }

    startBtn = NV.ui.button('', 'btn-primary btn-wide', function () {
      NV.audio.unlock();
      NV.store.set({ audience: aud, self: chosen, startedAt: NV.store.get().startedAt || Date.now() });
      var first = NV.data.list()[0];
      NV.engine.start(first.id);
    });
    view.appendChild(U.h('div', { class: 'tv-cta' }, startBtn));
    refresh();

    NV.ui.mount(view, 'none');
  };
})(window.NV = window.NV || {});
