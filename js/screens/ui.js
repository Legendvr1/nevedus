/*
 * Общие элементы интерфейса тренажёра: смена экранов, шапка,
 * нижняя навигация, всплывающие подсказки, окно подтверждения.
 */
(function (NV) {
  'use strict';
  var U = NV.util;

  var UI = {};
  var stage = null;

  UI.init = function () { stage = document.getElementById('stage'); };

  /** Показать новый экран. dir: 'forward' | 'back' | 'none' | 'flood' (цвет оценки заливает экран) */
  UI.mount = function (view, dir) {
    var old = U.$$('.view', stage);
    old.forEach(function (o) {
      if (U.reducedMotion() || dir === 'none') { o.remove(); return; }
      if (dir === 'flood') { o.classList.add('under'); setTimeout(function () { o.remove(); }, 430); return; }
      o.classList.add('leave');
      setTimeout(function () { o.remove(); }, 230);
    });
    if (dir === 'flood') view.classList.add('flood');
    else if (dir !== 'none') {
      view.classList.add(dir === 'back' ? 'enter-back' : 'enter');
      // после анимации снять класс: трансформация не должна влиять на вложенные слои
      view.addEventListener('animationend', function (e) {
        if (e.target === view) view.classList.remove('enter', 'enter-back');
      });
    }
    stage.appendChild(view);
    if (dir === 'flood') NV.motion.flood(view);
    document.getElementById('overlay').innerHTML = '';
    // фокус на заголовок нового экрана — для экранных дикторов и клавиатуры
    setTimeout(function () {
      var h = view.querySelector('h1, h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }, 60);
    return view;
  };

  /**
   * Каркас экрана тренажёра.
   * o = { title, back: fn|null, backLabel, actions: [el], tab: 'train'|'lib'|'res'|null, cls }
   */
  UI.page = function (o) {
    NV.phone.setStatusBar('page');
    var view = U.h('section', { class: 'view paper' + (o.cls ? ' ' + o.cls : '') });
    var head = U.h('header', { class: 'tv-head' });
    if (o.back) {
      var b = U.h('button', { class: 'tv-back', type: 'button', html: NV.icon('back') + '<span>' + (o.backLabel || 'Назад') + '</span>' });
      b.addEventListener('click', o.back);
      head.appendChild(b);
    }
    if (o.title) head.appendChild(U.h('h1', { class: 'tv-title', text: o.title }));
    if (o.actions) head.appendChild(U.h('div', { class: 'tv-actions' }, o.actions));
    if (o.title || o.back || o.actions) view.appendChild(head);
    var scroll = U.h('div', { class: 'tv-scroll' });
    var body = U.h('div', { class: 'tv-body' });
    scroll.appendChild(body);
    view.appendChild(scroll);
    if (o.tab) view.appendChild(UI.tabbar(o.tab));
    view.body = body;
    view.scroll = scroll;
    return view;
  };

  UI.tabbar = function (active) {
    var tabs = [
      { id: 'train', name: 'Тренировка', icon: 'train', go: function () { NV.screens.map(); } },
      { id: 'lib', name: 'Справочник', icon: 'book', go: function () { NV.screens.library(); } },
      { id: 'res', name: 'Итоги', icon: 'chart', go: function () { NV.screens.results(); } }
    ];
    var nav = U.h('nav', { class: 'tabbar', 'aria-label': 'Разделы' });
    tabs.forEach(function (t) {
      var b = U.h('button', { class: 'tab' + (t.id === active ? ' on' : ''), type: 'button', html: NV.icon(t.icon) + '<span>' + t.name + '</span>' });
      if (t.id === active) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', function () { if (t.id !== active) t.go(); });
      nav.appendChild(b);
    });
    return nav;
  };

  UI.iconButton = function (icon, label, fn) {
    var b = U.h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, title: label, html: NV.icon(icon) });
    b.addEventListener('click', fn);
    return b;
  };

  UI.button = function (text, cls, fn, icon) {
    var b = U.h('button', { class: 'btn ' + (cls || 'btn-primary'), type: 'button', html: (icon ? NV.icon(icon) : '') + '<span>' + U.esc(text) + '</span>' });
    if (fn) b.addEventListener('click', fn);
    return b;
  };

  UI.toast = function (text, icon, ms) {
    var host = document.getElementById('toasts');
    var t = U.h('div', { class: 'toast', html: (icon ? NV.icon(icon) : '') + '<span>' + U.esc(text) + '</span>' });
    host.appendChild(t);
    while (host.children.length > 2) host.firstChild.remove();
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 220); }, ms || 2400);
  };

  /** Окно подтверждения внутри телефона. Возвращает Promise<boolean> */
  UI.confirm = function (title, text, ok, cancel) {
    return new Promise(function (resolve) {
      var overlay = document.getElementById('overlay');
      var yes = U.h('button', { class: 'btn btn-danger', type: 'button', text: ok || 'Да' });
      var no = U.h('button', { class: 'btn btn-quiet', type: 'button', text: cancel || 'Отмена' });
      var box = U.h('div', { class: 'modal', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'mdT' },
        U.h('div', { class: 'modal-card' },
          U.h('h2', { id: 'mdT', text: title }),
          text ? U.h('p', { text: text }) : null,
          U.h('div', { class: 'modal-actions' }, no, yes)));
      overlay.appendChild(box);
      requestAnimationFrame(function () { box.classList.add('in'); });
      setTimeout(function () { no.focus(); }, 50);
      var close = function (v) {
        document.removeEventListener('keydown', onKey);
        box.classList.remove('in');
        setTimeout(function () { box.remove(); }, 200);
        resolve(v);
      };
      var onKey = function (e) { if (e.key === 'Escape') close(false); };
      document.addEventListener('keydown', onKey);
      yes.addEventListener('click', function () { close(true); });
      no.addEventListener('click', function () { close(false); });
      box.addEventListener('click', function (e) { if (e.target === box) close(false); });
    });
  };

  /** Цвет оценки */
  UI.scoreCls = function (score) { return score >= 80 ? 'good' : score >= 50 ? 'mid' : 'bad'; };

  NV.ui = UI;
  NV.screens = NV.screens || {};
})(window.NV = window.NV || {});
