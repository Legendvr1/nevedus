/*
 * Приложение «Браузер»: адресная строка с выделением домена
 * и учебная (неработающая) страница внутри.
 * Формы на страницах ничего не принимают и никуда не отправляют.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  /** Разбор адреса: схема, хост, путь, «настоящий» (регистрируемый) домен */
  function parseUrl(url) {
    var m = /^(https?):\/\/([^/?#]+)(.*)$/i.exec(url || '');
    if (!m) return { scheme: '', host: url, path: '', reg: url, sub: '' };
    var host = m[2];
    var parts = host.split('.');
    var reg = parts.slice(-2).join('.');
    var sub = parts.length > 2 ? parts.slice(0, -2).join('.') + '.' : '';
    return { scheme: m[1].toLowerCase(), host: host, path: m[3] || '', reg: reg, sub: sub };
  }

  NV.apps = NV.apps || {};

  NV.apps.browser = {
    parseUrl: parseUrl,

    mount: function (host, cfg, ctx) {
      var root = U.h('div', { class: 'app browser' });
      var bar = U.h('div', { class: 'br-bar' });
      var addr = U.h('div', { class: 'br-addr' });
      var tabs = U.h('span', { class: 'br-tabs', text: String(cfg.tabs || 4) });
      bar.appendChild(U.h('span', { class: 'br-home', html: NV.icon('home') }));
      bar.appendChild(addr);
      bar.appendChild(U.h('span', { class: 'br-plus', html: NV.icon('plus') }));
      bar.appendChild(tabs);
      bar.appendChild(U.h('span', { class: 'br-more', html: NV.icon('more') }));

      var progress = U.h('div', { class: 'br-progress' });
      var page = U.h('div', { class: 'br-page' });
      var scroller = U.h('div', { class: 'br-scroll' }, page);

      root.appendChild(bar);
      root.appendChild(progress);
      root.appendChild(scroller);
      host.appendChild(root);

      var countdowns = [];

      function renderAddr(p) {
        var u = parseUrl(p.url);
        addr.innerHTML = '';
        var lock = U.h('span', { class: 'br-lock', html: NV.icon(u.scheme === 'https' ? 'lock' : 'alert') });
        if (p.lockHunt) lock.setAttribute('data-decoy', p.lockHunt);
        var hostEl = U.h('span', { class: 'br-host' },
          u.sub ? U.h('span', { class: 'br-sub', text: u.sub }) : null,
          U.h('span', { class: 'br-reg', text: u.reg }),
          U.h('span', { class: 'br-path', text: u.path })
        );
        var wrap = U.h('span', { class: 'br-url' }, lock, hostEl);
        if (p.urlFlag) wrap.setAttribute('data-flag', p.urlFlag);
        if (p.urlHunt) wrap.setAttribute('data-hunt', p.urlHunt);
        wrap.setAttribute('aria-label', 'Адрес страницы: ' + u.host + u.path);
        addr.appendChild(wrap);
        /* Длинный адрес, как в Chrome, сдвигается: главная часть — имя сайта — видна всегда */
        var reg = hostEl.querySelector('.br-reg');
        var hidden = reg.offsetLeft + reg.offsetWidth - hostEl.clientWidth;
        hostEl.classList.toggle('cut-start', hidden > 0);
        if (hidden > 0) hostEl.scrollLeft = hidden + (u.path ? 18 : 2);
        hostEl.classList.toggle('cut-end', hostEl.scrollWidth - hostEl.scrollLeft > hostEl.clientWidth + 1);
      }

      function stopCountdowns() { countdowns.forEach(clearInterval); countdowns = []; }

      function startCountdowns() {
        U.$$('[data-countdown]', page).forEach(function (el) {
          var left = parseInt(el.getAttribute('data-countdown'), 10) || 600;
          var draw = function () { el.textContent = U.pad(Math.floor(left / 60)) + ':' + U.pad(left % 60); };
          draw();
          countdowns.push(setInterval(function () { left = Math.max(0, left - 1); draw(); }, 1000));
        });
      }

      // Нажатия по учебной странице ничего не отправляют
      page.addEventListener('click', function (e) {
        if (root.classList.contains('hunting')) return;
        var a = e.target.closest('a, button, .fp-btn, input, label');
        if (a) {
          e.preventDefault();
          NV.ui.toast('Это учебная страница: решение выбирается внизу экрана', 'info');
        }
      });
      page.addEventListener('submit', function (e) { e.preventDefault(); });

      var api = {
        el: root,
        scroller: scroller,
        sb: 'dark',
        load: async function (p) {
          stopCountdowns();
          renderAddr(p);
          root.className = 'app browser' + (p.theme ? ' ' + p.theme : '');
          progress.classList.remove('go'); void progress.offsetWidth; progress.classList.add('go');
          page.innerHTML = '';
          await ctx.sleep(450 * ctx.speed());
          page.innerHTML = p.html || '';
          // суммы, телефоны и номера на странице не рвутся на две строки
          var texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
          while (texts.nextNode()) texts.currentNode.data = U.nbsp(texts.currentNode.data);
          // поля форм — только для вида
          U.$$('input, textarea, select', page).forEach(function (i) { i.setAttribute('readonly', ''); i.setAttribute('tabindex', '-1'); });
          // под коротким сайтом виден его же фон, а не белая полоса
          scroller.style.backgroundColor = page.firstElementChild ? window.getComputedStyle(page.firstElementChild).backgroundColor : '';
          scroller.scrollTop = 0;
          startCountdowns();
        },
        destroy: function () { stopCountdowns(); root.remove(); }
      };
      return api;
    }
  };
})(window.NV = window.NV || {});
