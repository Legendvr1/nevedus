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

    /* Уведомление мошенника смахивают в сторону, под ним — галочка */
    var demo = U.h('div', { class: 'start-demo' },
      U.h('b', { text: 'Galaktika' }),
      U.h('p', { text: 'Ваша карта заблокирована! Срочно подтвердите личность' }));
    b.appendChild(U.h('div', { class: 'start-hero', 'aria-hidden': 'true' },
      U.h('div', { class: 'start-ok', html: NV.icon('check') }), demo));
    NV.motion.run(demo, [
      { transform: 'translateX(-86px)' },
      { transform: 'translateX(-86px)', offset: 0.3 },
      { transform: 'rotate(1.5deg)' }
    ], { delay: 300, duration: 700, easing: 'cubic-bezier(.4, 0, .1, 1)' });

    b.appendChild(U.h('p', { class: 'start-lead', text: 'Вам пишут, звонят и присылают ссылки. Вы решаете, как поступить, и сразу видите, где был подвох.' }));

    /* Кто проходит */
    var aud = st.audience;
    var chosen = st.self;
    var startBtn;
    function refresh() {
      var ok = aud && chosen;
      startBtn.disabled = !ok;
      startBtn.querySelector('span').textContent = ok ? 'Начать' : !aud ? 'Выберите, кто тренируется' : 'Оцените себя';
    }
    var who = U.h('div', { class: 'who', role: 'radiogroup', 'aria-labelledby': 'whoQ' });
    [
      { id: 'teen', title: 'Школьник', icon: 'grad', text: 'игры, экзамены, подработка' },
      { id: 'adult', title: 'Взрослый', icon: 'briefcase', text: 'банк, работа, покупки' }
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
        // самооценка ниже: показать её, если она ещё не видна
        if (!chosen) scale.parentNode.scrollIntoView({ block: 'end', behavior: U.reducedMotion() ? 'auto' : 'smooth' });
      });
      who.appendChild(btn);
    });
    b.appendChild(U.h('div', { class: 'field' },
      U.h('p', { class: 'field-label', id: 'whoQ', text: 'Кто тренируется?' }),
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
    b.appendChild(U.h('div', { class: 'field' },
      U.h('p', { class: 'field-label', id: 'selfQ', text: 'Насколько вы уверены, что мошенники не смогут вас обмануть?' }),
      scale,
      U.h('div', { class: 'scale-ends' }, U.h('span', { text: 'меня легко обмануть' }), U.h('span', { text: 'меня не обмануть' }))));

    startBtn = NV.ui.button('', 'btn-primary btn-wide', function () {
      NV.audio.unlock();
      NV.store.set({ audience: aud, self: chosen, startedAt: NV.store.get().startedAt || Date.now() });
      var first = NV.data.list()[0];
      NV.engine.start(first.id);
    });
    view.appendChild(U.h('div', { class: 'tv-cta' }, startBtn));
    refresh();

    b.appendChild(U.h('p', { class: 'fine', text: 'Ответы хранятся только на этом устройстве. Сменить вариант и сложность можно в настройках.' }));

    NV.ui.mount(view, 'none');
  };
})(window.NV = window.NV || {});
