#!/usr/bin/env node
/*
 * Проверка данных тренажёра без браузера.
 *   node tools/validate.js
 *
 * Загружает файлы данных в «песочницу» и проверяет:
 *  - целостность графа каждой ситуации (переходы, концовки, недостижимые шаги, циклы);
 *  - что каждый флаг из разбора действительно виден на экране в этот момент;
 *  - что приёмы, теги, каналы и рекомендации существуют;
 *  - режим «Найди подвох»: цели и ложные цели есть на странице;
 *  - типографику текстов (кавычки, тире, двойные пробелы);
 *  - каждую ситуацию в версии для каждой своей аудитории (школьник/взрослый):
 *    все подстановки {{…}} должны находиться, а случайные детали не должны
 *    попадать в реплики, которые озвучиваются голосом.
 * Код выхода 1, если есть ошибки.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(where + ': ' + msg);
const warn = (where, msg) => warnings.push(where + ': ' + msg);

/* ---------- загрузка данных ---------- */
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const cssLinks = [...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map((m) => m[1]);
[...scripts, ...cssLinks].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) err('index.html', 'нет файла ' + f);
});

const sandbox = { window: {}, console };
sandbox.window.NV = {};
vm.createContext(sandbox);
const load = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
load('js/core/icons.js');
// минимальные утилиты, нужные файлам данных
sandbox.window.NV.util = { plain: (t) => String(t || '').replace(/\[([^\]]+)\]\{[^}]+\}/g, '$1').replace(/\*\*/g, '') };
scripts.filter((s) => s.startsWith('js/data/')).forEach(load);
sandbox.window.NV.store = { get: () => ({}), setting: () => 'normal' };
load('js/engine/content.js');
const NV = sandbox.window.NV;
const D = NV.data;

const ICONS = new Set([...fs.readFileSync(path.join(ROOT, 'js/core/icons.js'), 'utf8').matchAll(/^  "([a-z0-9]+)":/gm)].map((m) => m[1]));
const PHONE_APPS = new Set([...fs.readFileSync(path.join(ROOT, 'js/phone/phone.js'), 'utf8').matchAll(/^    ([a-z]+): \{ name:/gm)].map((m) => m[1]));
const TAGS = new Set(['verify', 'hangup', 'gave-code', 'login-code', 'card-data', 'transfer', 'trusted-boss', 'trusted-relative',
  'voice-trust', 'clicked-link', 'left-platform', 'dropper', 'kept-secret', 'spread', 'paid-scam', 'install-app', 'returned-money', 'blocked']);
const BADGE_TAGS = new Set(['verify', 'hangup', 'blocked']);
const HELP_TYPES = new Set(['money', 'card', 'account', 'gos', 'dropper']);
const TECH = new Set(Object.keys(D.techById || {}));
const CHANNELS = new Set(Object.keys(D.channels || {}));
const REC = D.recommendations || {};

/* ---------- типографика ---------- */
function typo(where, text) {
  if (typeof text !== 'string') return;
  const plain = text.replace(/<[^>]+>/g, ' ');
  if (/"[^"]*[а-яё][^"]*"/i.test(plain)) err(where, 'прямые кавычки в русском тексте: используйте «»');
  if (/\s-\s/.test(plain)) err(where, 'дефис вместо тире: « - » → « — »');
  if (/ {2,}/.test(text.replace(/^\s+/gm, ''))) warn(where, 'двойной пробел');
  if (/\s[,!?:;]|\s\.(?![a-z])/i.test(plain.replace(/\s\.\.\./g, ''))) warn(where, 'пробел перед знаком препинания');
  if (/\.\.\./.test(plain)) warn(where, 'три точки вместо многоточия «…»');
  const opens = (text.match(/«/g) || []).length, closes = (text.match(/»/g) || []).length;
  if (opens !== closes) err(where, 'непарные кавычки «»');
  const ob = (text.match(/\[/g) || []).length, cb = (text.match(/\]\{/g) || []).length;
  if (ob !== cb) err(where, 'незакрытая разметка флага [текст]{id}');
}

/** Все id флагов, которые появятся на экране из текста/HTML */
function huntIn(text) {
  return [...String(text || '').matchAll(/\]\{\?([a-z0-9-]+)\}/gi)].map((m) => m[1]);
}
function decoyIn(text) {
  return [...String(text || '').matchAll(/\]\{!([a-z0-9-]+)\}/gi)].map((m) => m[1]);
}

function flagsIn(text) {
  const out = [];
  if (!text) return out;
  for (const m of String(text).matchAll(/\]\{([a-z0-9\- ]+)\}/gi)) out.push(...m[1].split(/\s+/));
  for (const m of String(text).matchAll(/data-flag="([^"]+)"/g)) out.push(...m[1].split(/\s+/));
  return out;
}

/** Флаги, которые появляются при монтировании приложения */
function appFlags(cfg) {
  const f = [];
  const c = cfg.contact || {};
  if (c.flag) f.push(c.flag);
  if (c.subFlag) f.push(c.subFlag);
  if (cfg.nameFlag) f.push(cfg.nameFlag);
  if (cfg.numberFlag) f.push(cfg.numberFlag);
  if (cfg.banner) { if (cfg.banner.flag) f.push(cfg.banner.flag); f.push(...flagsIn(cfg.banner.text)); }
  if (cfg.listing && cfg.listing.flag) f.push(cfg.listing.flag);
  f.push(...flagsIn(cfg.notice));
  (cfg.history || []).forEach((it) => f.push(...itemFlags(it)));
  return f;
}

function itemFlags(it) {
  const f = flagsIn(it.text);
  if (it.flag) f.push(...String(it.flag).split(/\s+/));
  if (it.preview && it.preview.flag) f.push(it.preview.flag);
  return f;
}

function pageFlags(p) {
  const f = flagsIn(p.html);
  if (p.urlFlag) f.push(p.urlFlag);
  return f;
}

/* ---------- сценарии ---------- */
const scenarios = D.scenarios || [];
if (scenarios.length < 5) err('scenarios', 'меньше 5 ситуаций: ' + scenarios.length);
const ids = new Set(), orders = new Set();
const usedTags = new Set();

const byAud = { teen: 0, adult: 0 };
scenarios.forEach((base) => {
  const W0 = 'Ситуация «' + (base.id || '?') + '»';
  if (ids.has(base.id)) err(W0, 'повтор id'); ids.add(base.id);
  if (orders.has(base.order)) err(W0, 'повтор order'); orders.add(base.order);
  const auds = base.audience || ['teen', 'adult'];
  if (!auds.length || auds.some((a) => !D.AUDIENCES[a])) err(W0, 'audience: допустимы teen и adult');
  if (base.help && !HELP_TYPES.has(base.help)) err(W0, 'help: неизвестный тип ' + base.help);
  Object.values(base.endings || {}).forEach((e) => { if (e.help && !HELP_TYPES.has(e.help)) err(W0, 'help концовки: ' + e.help); });
  // случайные детали: все варианты проверяем на типографику
  const V = base.vars || {};
  Object.values(V.pick || {}).forEach((arr) => (Array.isArray(arr) ? arr : [arr]).forEach((t) => typo(W0 + ' vars.pick', t)));
  ['teen', 'adult', 'common'].forEach((a) => Object.values(V[a] || {}).forEach((t) => typo(W0 + ' vars.' + a, t)));
  // случайные детали не должны звучать в озвучиваемых репликах
  const randomKeys = new Set([...Object.keys(V.pick || {}), ...(V.sets || []).flatMap((x) => Object.keys(x))]);
  Object.values(base.steps || {}).forEach((st) => {
    const app = (base.apps || {})[st.app] || {};
    (st.items || []).forEach((it) => {
      const spoken = (app.type === 'call' && !it.t && it.from !== 'me') || it.t === 'voice';
      if (!spoken) return;
      for (const m of String(it.text || '').matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)) {
        if (randomKeys.has(m[1])) warn(W0, 'случайная деталь {{' + m[1] + '}} в озвучиваемой реплике: готовая озвучка не совпадёт');
      }
    });
  });
  auds.forEach((a) => {
    byAud[a]++;
    const sc = D.instance(base, a, false);
    const left = JSON.stringify(Object.assign({}, sc, { base: undefined })).match(/\{\{[a-zA-Z0-9_]+\}\}/g);
    if (left) err(W0 + ' [' + a + ']', 'нет значения для подстановки ' + [...new Set(left)].join(', '));
    checkScenario(sc, W0 + (auds.length > 1 ? ' [' + (a === 'teen' ? 'школьник' : 'взрослый') + ']' : ''));
  });
});

function checkScenario(sc, W) {
  ['id', 'order', 'title', 'scheme', 'channel', 'icon', 'role', 'lock', 'apps', 'flags', 'start', 'steps', 'endings', 'debrief'].forEach((k) => {
    if (sc[k] === undefined) err(W, 'нет поля ' + k);
  });
  const isReal = sc.kind === 'real';
  if (!CHANNELS.has(sc.channel)) err(W, 'неизвестный канал ' + sc.channel);
  if (!ICONS.has(sc.icon)) err(W, 'нет иконки ' + sc.icon);
  if (sc.lock && !PHONE_APPS.has(sc.lock.app)) err(W, 'lock.app неизвестно: ' + sc.lock.app);
  if (sc.lock && /\]\{/.test(sc.lock.text)) err(W, 'в lock.text не должно быть разметки флагов');
  [sc.title, sc.scheme, sc.role, sc.context].forEach((t) => typo(W, t));
  Object.keys(sc.flags || {}).forEach((k) => typo(W + ' флаг ' + k, sc.flags[k]));
  Object.keys(sc.apps || {}).forEach((k) => {
    const a = sc.apps[k];
    if (!['chat', 'call', 'browser'].includes(a.type)) err(W, 'приложение ' + k + ': неизвестный тип ' + a.type);
    if (a.type === 'chat' && !['messenger', 'sms', 'market'].includes(a.theme)) err(W, 'приложение ' + k + ': тема ' + a.theme);
    if (a.contact && a.contact.icon && !ICONS.has(a.contact.icon)) err(W, 'нет иконки ' + a.contact.icon);
    if (a.icon && !ICONS.has(a.icon)) err(W, 'нет иконки ' + a.icon);
  });

  const steps = sc.steps || {};
  const endings = sc.endings || {};
  const definedFlags = new Set(Object.keys(sc.flags || {}));
  const renderedAnywhere = new Set();
  const reachedSteps = new Set(), reachedEnds = new Set();

  const checkNext = (where, next) => {
    if (!next) { err(where, 'нет перехода next'); return; }
    if (next.startsWith('end:')) { if (!endings[next.slice(4)]) err(where, 'нет концовки ' + next); }
    else if (!steps[next]) err(where, 'нет шага ' + next);
  };

  const checkOption = (where, o, isRing) => {
    ['text', 'v', 'title', 'fb', 'tip'].forEach((k) => { if (!o[k]) err(where, 'нет поля ' + k); });
    if (!['safe', 'risky', 'danger'].includes(o.v)) err(where, 'v должно быть safe/risky/danger');
    if (typeof o.s !== 'number' || o.s < 0 || o.s > 1) err(where, 's вне [0;1]');
    if (o.v === 'safe' && o.s < 0.8) err(where, 'safe, но s < 0.8');
    if (o.v === 'danger' && o.s > 0.2) err(where, 'danger, но s > 0.2');
    if (o.v === 'risky' && (o.s < 0.2 || o.s > 0.7)) err(where, 'risky, но s вне [0.2; 0.7]');
    (o.tech || []).forEach((t) => { if (!TECH.has(t)) err(where, 'неизвестный приём ' + t); });
    if (!(o.tech || []).length && !isReal) warn(where, 'не указан приём');
    if (o.tag) { if (!TAGS.has(o.tag)) err(where, 'неизвестный тег ' + o.tag); usedTags.add(o.tag); }
    if (o.tag && !BADGE_TAGS.has(o.tag) && !REC['tag:' + o.tag]) err(where, 'нет рекомендации для тега ' + o.tag);
    (o.flags || []).forEach((f) => { if (!definedFlags.has(f)) err(where, 'флаг не описан в flags: ' + f); });
    if (!isRing) checkNext(where, o.next); else if (o.next) checkNext(where, o.next);
    [o.text, o.title, o.fb, o.tip, o.say].forEach((t) => typo(where, t));
    if (o.w && o.w !== 2) warn(where, 'нестандартный вес ' + o.w);
  };

  Object.keys(steps).forEach((id) => {
    const st = steps[id];
    const W2 = W + ' шаг ' + id;
    if (!sc.apps[st.app]) err(W2, 'нет приложения ' + st.app);
    const app = sc.apps[st.app] || {};
    if (st.page && app.type !== 'browser') err(W2, 'page только для браузера');
    if (st.ring && app.type !== 'call') err(W2, 'ring только для звонка');
    if (st.ring && st.ring.decline) checkOption(W2 + ' (отклонить)', st.ring.decline, true);
    (st.items || []).forEach((it, i) => {
      typo(W2 + ' реплика ' + (i + 1), it.text);
      if (it.t === 'voice' && app.type !== 'chat') err(W2, 'голосовое только в чате');
      if (it.t === 'sms' && app.type !== 'call') err(W2, 't:sms только во время звонка');
      if (it.t === 'banner' && !PHONE_APPS.has(it.app)) err(W2, 'banner.app неизвестно: ' + it.app);
      if (app.type === 'browser' && it.t !== 'banner') err(W2, 'в браузере можно показывать только баннеры');
      if (it.t === 'banner' && app.type === 'call') warn(W2, 'баннер во время звонка: лучше t:sms');
    });
    if (st.options) {
      if (st.options.length < 2) err(W2, 'меньше двух вариантов');
      if (!st.prompt) err(W2, 'нет prompt');
      st.options.forEach((o, i) => checkOption(W2 + ' вариант ' + (i + 1), o, false));
      if (app.type === 'call' && !st.options.some((o) => o.hangup)) warn(W2, 'в звонке нет варианта «положить трубку»');
      if (st.timer && (st.timer < 8 || st.timer > 40)) warn(W2, 'таймер ' + st.timer + ' с');
    } else if (st.hunt) {
      checkNext(W2, st.next);
    } else {
      checkNext(W2, st.next);
    }
    if (st.hunt) {
      const H = st.hunt;
      const page = st.page || {};
      const pageHtml = page.html || '';
      const itemHunts = (st.items || []).flatMap((it) => huntIn(it.text));
      const itemDecoys = (st.items || []).flatMap((it) => decoyIn(it.text));
      const contactHunt = ((sc.apps[st.app] || {}).contact || {}).hunt;
      (H.targets || []).forEach((t) => {
        const onPage = pageHtml.includes('data-hunt="' + t.id + '"') || page.urlHunt === t.id || itemHunts.includes(t.id) || contactHunt === t.id;
        if (!onPage) err(W2, 'цель поиска не на странице: ' + t.id);
        if (!t.label || !t.note) err(W2, 'у цели ' + t.id + ' нет label/note');
        typo(W2 + ' цель ' + t.id, t.note);
      });
      Object.keys(H.decoys || {}).forEach((k) => {
        if (!pageHtml.includes('data-decoy="' + k + '"') && page.lockHunt !== k && !itemDecoys.includes(k)) warn(W2, 'ложная цель не на странице: ' + k);
        typo(W2 + ' ложная цель ' + k, H.decoys[k]);
      });
      (H.tech || []).forEach((t) => { if (!TECH.has(t)) err(W2, 'неизвестный приём ' + t); });
      if ((H.targets || []).length < 3) warn(W2, 'мало целей поиска');
      if (app.type === 'browser' && !st.page) err(W2, 'поиск в браузере без страницы');
    }
  });

  /* обход всех путей: флаги в разборе должны быть видны в текущем приложении */
  let paths = 0, maxLen = 0;
  function walk(stepId, rendered, mounted, depth, trail) {
    if (depth > 40) { err(W, 'слишком длинный путь: ' + trail.join(' → ')); return; }
    if (stepId.startsWith('end:')) { reachedEnds.add(stepId.slice(4)); paths++; maxLen = Math.max(maxLen, depth); return; }
    if (trail.includes(stepId)) { err(W, 'цикл: ' + trail.concat(stepId).join(' → ')); return; }
    const st = steps[stepId]; if (!st) return;
    reachedSteps.add(stepId);
    const R = {}; Object.keys(rendered).forEach((k) => { R[k] = new Set(rendered[k]); });
    const M = new Set(mounted);
    const key = st.app;
    if (!R[key]) R[key] = new Set();
    if (!M.has(key) && sc.apps[key]) { appFlags(sc.apps[key]).forEach((f) => R[key].add(f)); M.add(key); }
    if (st.page) { R[key] = new Set([...R[key]].filter((f) => !pageFlagsAll(sc, key).has(f) || pageFlags(st.page).includes(f))); pageFlags(st.page).forEach((f) => R[key].add(f)); }
    const stepBanner = new Set();
    (st.items || []).forEach((it) => {
      if (it.t === 'banner') itemFlags(it).forEach((f) => stepBanner.add(f));
      else itemFlags(it).forEach((f) => R[key].add(f));
    });
    const visible = new Set([...R[key], ...stepBanner]);
    visible.forEach((f) => renderedAnywhere.add(f));
    const check = (where, o) => {
      (o.flags || []).forEach((f) => {
        if (!visible.has(f) && !(o.after || []).some((it) => itemFlags(it).includes(f))) {
          err(where, 'флаг «' + f + '» не виден на экране на этом шаге (путь ' + trail.concat(stepId).join(' → ') + ')');
        }
      });
    };
    if (st.ring && st.ring.decline) {
      // при отклонении на экране ещё только шапка звонка
      const head = new Set(appFlags(sc.apps[key] || {}));
      (st.ring.decline.flags || []).forEach((f) => { if (!head.has(f)) err(W + ' шаг ' + stepId + ' (отклонить)', 'флаг «' + f + '» не виден до ответа на звонок'); });
      if (st.ring.decline.next) walk(st.ring.decline.next, R, M, depth + 1, trail.concat(stepId));
    }
    if (st.options) {
      st.options.forEach((o, i) => {
        check(W + ' шаг ' + stepId + ' вариант ' + (i + 1), o);
        const R2 = {}; Object.keys(R).forEach((k) => { R2[k] = new Set(R[k]); });
        (o.after || []).forEach((it) => itemFlags(it).forEach((f) => { R2[key].add(f); renderedAnywhere.add(f); }));
        walk(o.next, R2, M, depth + 1, trail.concat(stepId));
      });
    } else {
      walk(st.next, R, M, depth + 1, trail.concat(stepId));
    }
  }
  function pageFlagsAll(scn, key) {
    const s = new Set();
    Object.values(scn.steps).forEach((st) => { if (st.app === key && st.page) pageFlags(st.page).forEach((f) => s.add(f)); });
    return s;
  }
  if (steps[sc.start]) walk(sc.start, {}, new Set(), 0, []);
  else err(W, 'нет стартового шага ' + sc.start);

  Object.keys(steps).forEach((id) => { if (!reachedSteps.has(id)) err(W, 'недостижимый шаг ' + id); });
  Object.keys(endings).forEach((id) => {
    if (!reachedEnds.has(id)) err(W, 'недостижимая концовка ' + id);
    const e = endings[id];
    if (!['win', 'partial', 'loss'].includes(e.kind)) err(W, 'концовка ' + id + ': kind');
    if (!e.title || !e.text) err(W, 'концовка ' + id + ': нет title/text');
    typo(W + ' концовка ' + id, e.text); typo(W + ' концовка ' + id, e.title);
  });
  const kinds = new Set(Object.values(endings).map((e) => e.kind));
  if ((!kinds.has('win') || !kinds.has('loss')) && !isReal) warn(W, 'нужны и выигрышная, и проигрышная концовки');
  definedFlags.forEach((f) => { if (!renderedAnywhere.has(f)) err(W, 'флаг описан, но не появляется на экране: ' + f); });
  if (!sc.debrief || !(sc.debrief.steps || []).length || !sc.debrief.rule) err(W, 'нет debrief.steps / debrief.rule');
  else { sc.debrief.steps.forEach((t) => typo(W + ' разбор схемы', t)); typo(W + ' правило', sc.debrief.rule); }

  // распределение оценок: должен быть хотя бы один безопасный путь
  const anySafe = Object.values(steps).some((st) => (st.options || []).some((o) => o.v === 'safe'));
  if (!anySafe) err(W, 'нет ни одного безопасного варианта');
  console.log('  ' + String(sc.order).padStart(2) + '. ' + (sc.title + (W.includes('[') ? W.slice(W.indexOf('[')) : '')).padEnd(48) + Object.keys(steps).length + ' шагов, ' + paths + ' путей, длиннейший ' + maxLen);
}

/* ---------- блиц ---------- */
const blitz = D.blitz || [];
const bids = new Set();
if (blitz.length < 10) err('blitz', 'меньше 10 карточек');
blitz.forEach((b) => {
  const W = 'Блиц ' + b.id;
  if (bids.has(b.id)) err(W, 'повтор id'); bids.add(b.id);
  if (!CHANNELS.has(b.ch)) err(W, 'канал ' + b.ch);
  if (!['sms', 'push', 'call', 'url', 'msg'].includes(b.kind)) err(W, 'kind ' + b.kind);
  if (typeof b.scam !== 'boolean') err(W, 'scam должен быть true/false');
  if (!b.why) err(W, 'нет объяснения');
  typo(W, b.text); typo(W, b.why); typo(W, b.ctx);
});
const scamN = blitz.filter((b) => b.scam).length;
if (scamN === 0 || scamN === blitz.length) err('blitz', 'нужны и мошеннические, и честные карточки');

/* ---------- «Обычный день» ---------- */
const dayItems = D.day || [];
const dids = new Set();
const PARTS = new Set(['morning', 'day', 'evening']);
const TECH_IDS = new Set((D.techniques || []).map((t) => t.id));
dayItems.forEach((it) => {
  const W = 'День ' + it.id;
  if (dids.has(it.id)) err(W, 'повтор id'); dids.add(it.id);
  if (typeof it.scam !== 'boolean') err(W, 'scam должен быть true/false');
  if (!PARTS.has(it.part)) err(W, 'part: morning, day или evening');
  if ((it.audience || []).some((a) => !D.AUDIENCES[a])) err(W, 'audience');
  if (!it.from) err(W, 'нет from');
  if (!it.call && !(it.chat && it.msgs && it.msgs.length)) err(W, 'нужны chat+msgs или call+lines');
  if (it.call && !(it.lines && it.lines.length)) err(W, 'у звонка нет lines');
  const texts = (it.msgs || it.lines || []).map((m) => m.text);
  const screenFlags = new Set();
  texts.forEach((t) => { typo(W, t); for (const m of String(t).matchAll(/\]\{([a-z0-9-]+)\}/g)) screenFlags.add(m[1]); });
  const c = (it.chat && it.chat.contact) || it.call || {};
  if (c.flag) screenFlags.add(c.flag);
  Object.keys(it.flags || {}).forEach((f) => { typo(W, it.flags[f]); if (!screenFlags.has(f)) err(W, 'флаг ' + f + ' не виден на экране'); });
  screenFlags.forEach((f) => { if (!(it.flags || {})[f]) err(W, 'на экране флаг ' + f + ' без описания'); });
  if (it.scam && !Object.keys(it.flags || {}).length) err(W, 'у ловушки нет флагов');
  (it.tech || []).forEach((t) => { if (!TECH_IDS.has(t)) err(W, 'нет приёма ' + t); });
  typo(W, it.ctx);
  if (!it.options || it.options.length < 2) err(W, 'меньше двух вариантов');
  (it.options || []).forEach((o, i) => {
    if (typeof o.s !== 'number' || o.s < 0 || o.s > 1) err(W, 'вариант ' + (i + 1) + ': s от 0 до 1');
    if (!o.fb) err(W, 'вариант ' + (i + 1) + ': нет разбора');
    typo(W, o.t); typo(W, o.fb); typo(W, o.say);
    if (o.alarm && it.scam) err(W, 'alarm бывает только у обычных сообщений');
  });
  if (!(it.options || []).some((o) => o.s >= 0.8)) err(W, 'нет хорошего варианта');
  if (it.decline) typo(W, it.decline.fb);
});
['teen', 'adult'].forEach((a) => {
  const pool = dayItems.filter((it) => !it.audience || it.audience.includes(a));
  const sc = pool.filter((it) => it.scam).length, nr = pool.length - sc;
  const maxScams = Math.max(...Object.values(D.LEVELS || {}).map((l) => l.dayScams || 0));
  if (sc < maxScams) err('День', a + ': ловушек ' + sc + ', а на сложном уровне нужно ' + maxScams);
  if (nr < 5) err('День', a + ': обычных сообщений меньше 5');
  console.log('  «Обычный день», ' + (a === 'teen' ? 'школьнику' : 'взрослому') + ': ловушек ' + sc + ', обычных ' + nr);
});

/* ---------- приёмы, рекомендации ---------- */
(D.techniques || []).forEach((t) => {
  if (!ICONS.has(t.icon)) err('Приём ' + t.id, 'нет иконки ' + t.icon);
  ['name', 'short', 'what', 'why', 'antidote'].forEach((k) => { if (!t[k]) err('Приём ' + t.id, 'нет поля ' + k); else typo('Приём ' + t.id, t[k]); });
  if (!REC['tech:' + t.id]) err('Рекомендации', 'нет tech:' + t.id);
});
Object.keys(D.channels || {}).forEach((c) => {
  if (!REC['channel:' + c]) err('Рекомендации', 'нет channel:' + c);
  if (!ICONS.has(D.channels[c].icon)) err('Канал ' + c, 'нет иконки');
});
Object.keys(REC).forEach((k) => {
  if (!REC[k].title || !REC[k].text) err('Рекомендации', k + ': нет title/text');
  typo('Рекомендация ' + k, REC[k].text); typo('Рекомендация ' + k, REC[k].title);
  if (k.startsWith('tag:') && !usedTags.has(k.slice(4))) warn('Рекомендации', k + ' не используется ни в одной ситуации');
});

/* ---------- итог ---------- */
console.log('');
warnings.forEach((w) => console.log('  предупреждение  ' + w));
errors.forEach((e) => console.log('  ОШИБКА  ' + e));
console.log('\nСитуаций: ' + scenarios.length + ' (школьнику ' + byAud.teen + ', взрослому ' + byAud.adult + '), карточек блица: ' + blitz.length + ', ошибок: ' + errors.length + ', предупреждений: ' + warnings.length);
process.exit(errors.length ? 1 : 0);
