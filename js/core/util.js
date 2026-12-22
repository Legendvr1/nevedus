/* Утилиты: создание DOM, разметка текста, задержки, форматирование. */
(function (NV) {
  'use strict';

  var U = {};

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /** Создание элемента: U.h('div', {class: 'x', onclick: fn}, 'текст', childEl) */
  U.h = function (tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = U.nbsp(v);
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) U.append(el, arguments[i]);
    return el;
  };

  U.append = function (el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { U.append(el, c); }); return; }
    if (typeof child === 'string' || typeof child === 'number') el.appendChild(document.createTextNode(U.nbsp(child)));
    else el.appendChild(child);
  };

  U.esc = function (s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  /**
   * Мини-разметка в текстах сценариев:
   *   [фрагмент]{flag-id}  — фрагмент, который потом обведёт красная ручка
   *   **жирный**
   *   переносы строк — \n
   */
  /**
   * Неразрывные места: «5 000 ₽», «15 лет», «10-миллионный», «№ 4471-2210»,
   * «С. Милгрэм» и номер телефона не рвутся на две строки, тире и смайлик
   * не начинают строку, а предлог из одной буквы не остаётся в её конце.
   */
  var LONE = /(^|[\s(«„\[])([авикосуя]) (?=\S)/gi;
  var PHONE = /\+7 \((\d{3})\) (\d{3})-(\d\d)-(\d\d)/g;
  var NUMBER = /(^|[\s№(«])(\d+(?:-\d+)+)(?![\w\/-]|\.[a-z])/g;
  U.nbsp = function (text) {
    return String(text === undefined || text === null ? '' : text)
      .replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00A0')
      .replace(/(\d) (?=[а-яё])/gi, '$1\u00A0')
      .replace(PHONE, '+7\u00A0($1)\u00A0$2-\u2060$3-\u2060$4')
      .replace(/(\d)-(?=[а-яё])/gi, '$1-\u2060')
      .replace(NUMBER, function (_, pre, n) { return pre + n.replace(/-/g, '-\u2060'); })
      .replace(/№ /g, '№\u00A0')
      .replace(/(^|[\s(«])([А-ЯЁ]\.) (?=[А-ЯЁ])/g, '$1$2\u00A0')
      .replace(/ (₽|%|—|[\uD83C-\uD83E\u2600-\u27BF])/g, '\u00A0$1')
      .replace(LONE, '$1$2\u00A0').replace(LONE, '$1$2\u00A0');
  };

  U.rich = function (text) {
    var s = U.nbsp(U.esc(text || ''));
    // [фрагмент]{?id} — цель поиска, [фрагмент]{!id} — «ложная цель» с пояснением
    s = s.replace(/\[([^\]]+)\]\{\?([a-z0-9-]+)\}/gi, '<span class="fl" data-hunt="$2">$1</span>');
    s = s.replace(/\[([^\]]+)\]\{!([a-z0-9-]+)\}/gi, '<span class="fl" data-decoy="$2">$1</span>');
    s = s.replace(/\[([^\]]+)\]\{([a-z0-9\- ]+)\}/gi, function (_, inner, flag) {
      return '<span class="fl" data-flag="' + flag + '">' + inner + '</span>';
    });
    // адреса сайтов выглядят как ссылки (в атрибутах точек нет, поэтому замена безопасна)
    s = s.replace(/(^|[\s>(«])((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<»)]*)?)/gi, function (_, pre, url) {
      return pre + '<span class="lnk">' + url + '</span>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/\n/g, '<br>');
    return s;
  };

  /** Адрес, который читают глазами: без https://, перенос только после косой черты */
  U.readUrl = function (url) {
    return U.esc(String(url || '').replace(/^https?:\/\//, '')).replace(/\//g, '/<wbr>');
  };

  /** Текст без разметки (для озвучки и экспорта) */
  U.plain = function (text) {
    return String(text || '').replace(/\[([^\]]+)\]\{[^}]+\}/g, '$1').replace(/\*\*/g, '');
  };

  U.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  U.shuffle = function (arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  U.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  U.pad = function (n) { return (n < 10 ? '0' : '') + n; };

  U.reducedMotion = function () {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var DAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

  U.fmtClock = function (d) { d = d || new Date(); return d.getHours() + ':' + U.pad(d.getMinutes()); };
  U.fmtDateLong = function (d) { d = d || new Date(); return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  var DSHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  U.fmtDateShort = function (d) { d = d || new Date(); return DSHORT[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; };
  U.fmtDate = function (d) { d = new Date(d); return U.pad(d.getDate()) + '.' + U.pad(d.getMonth() + 1) + '.' + d.getFullYear(); };
  U.fmtDateTime = function (d) { d = new Date(d); return U.fmtDate(d) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); };
  U.fmtDuration = function (ms) {
    var s = Math.round(ms / 1000), m = Math.floor(s / 60);
    return m > 0 ? m + ' мин ' + (s % 60) + ' с' : s + ' с';
  };
  U.fmtCallTime = function (s) { return U.pad(Math.floor(s / 60)) + ':' + U.pad(s % 60); };

  /** Склонение: U.plural(5, 'флаг', 'флага', 'флагов') */
  U.plural = function (n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  };

  /** Цвет аватара по имени — стабильный */
  var AV = ['#5B7BD5', '#4FA387', '#C7774B', '#9A6BC9', '#3F97B8', '#C2577A', '#6E8B3D', '#B98A2E'];
  U.avatarColor = function (name) {
    var h = 0; name = name || '';
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return AV[h % AV.length];
  };
  U.initials = function (name) {
    var p = String(name || '?').replace(/[^А-Яа-яЁёA-Za-z\s]/g, ' ').trim().split(/\s+/);
    return ((p[0] || '?')[0] + ((p[1] || '')[0] || '')).toUpperCase();
  };

  /** Ждёт событие на элементе один раз */
  U.once = function (el, ev) {
    return new Promise(function (r) { el.addEventListener(ev, r, { once: true }); });
  };

  /** Копирование в буфер с запасным вариантом */
  U.copy = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return U._copyFallback(text); });
    }
    return Promise.resolve(U._copyFallback(text));
  };
  U._copyFallback = function (text) {
    var ta = U.h('textarea', { style: { position: 'fixed', top: '-1000px', opacity: '0' } });
    ta.value = text; document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  };

  /** Адрес сайта: из настроек или текущий (если это не локальный файл) */
  U.siteUrl = function () {
    var cfg = NV.config || {};
    if (cfg.siteUrl) return cfg.siteUrl;
    if (/^https?:/.test(location.protocol)) return location.href.split('#')[0].split('?')[0];
    return '';
  };

  /** SVG QR-кода (библиотека qrcode-generator, MIT) */
  U.qrSvg = function (text) {
    if (!window.qrcode || !text) return '';
    var qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    var n = qr.getModuleCount(), path = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) path += 'M' + c + ' ' + r + 'h1v1h-1z';
    return '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges" role="img" aria-label="QR-код со ссылкой на тренажёр"><rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + path + '" fill="#1A2340"/></svg>';
  };

  NV.util = U;
})(window.NV = window.NV || {});
