#!/usr/bin/env node
/*
 * Сквозной автотест тренажёра в браузере (Playwright + Chromium).
 *   node tools/smoke-test.js [--shots папка] [--policy best|worst|random] [--only mobile|desktop] [--part 1|2]
 *
 * Открывает index.html как файл (file://), выбирает вариант тренажёра
 * (телефон — школьник, компьютер — взрослый), проходит все ситуации, блиц,
 * «Обычный день», экран итогов и страницу «Проверь родных».
 * Нажимает на всё, что нажал бы человек, и проверяет:
 *  - нет ошибок JavaScript и сообщений об ошибках в консоли;
 *  - каждая ситуация доходит до концовки, а разбор появляется после каждого выбора;
 *  - элементы не вылезают за ширину экрана телефона;
 *  - последнее сообщение видно над панелью выбора и над разбором, а если пометки
 *    стоят выше и места не хватило — к нему ведёт стрелка;
 *  - имя и номер в звонке не сдвигаются и не меняют размер;
 *  - номера пометок не закрывают текст;
 *  - каждый номер из разбора виден на экране или ждёт у его края со стрелкой;
 *  - итоговый индекс считается и показывается.
 * --part делит проверку пополам, чтобы половины можно было запустить одновременно:
 * 1 — первая половина ситуаций, 2 — вторая половина и все остальные разделы.
 * Скриншоты сохраняются в папку --shots (по умолчанию не сохраняются).
 */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i !== -1 ? args[i + 1] : def; };
const SHOTS = opt('shots', '');
const POLICY = opt('policy', 'mixed');
const ONLY = opt('only', '');
const PART = Number(opt('part', 0));
const URL = 'file://' + path.join(__dirname, '..', 'index.html');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const problems = [];
const log = (...a) => console.log(...a);

/** Номера, которых нет ни на видимой части экрана, ни на кнопке у её края. Прокрутке даётся время остановиться */
async function lostNumbers(page) {
  const find = () => {
    const bottom = document.querySelector('.fb-sheet').getBoundingClientRect().top;
    const near = new Set([...document.querySelectorAll('.mk-go:not([hidden]) i')].map((i) => i.textContent));
    const seen = new Set(), all = new Set();
    document.querySelectorAll('.mk-num, .mk-inl').forEach((n) => {
      if (n.closest('.app-hidden')) return;
      all.add(n.textContent);
      const r = n.getBoundingClientRect(), y = (r.top + r.bottom) / 2;
      const feed = n.closest('.chat-scroll, .call-scroll, .br-scroll');
      const top = feed ? feed.getBoundingClientRect().top : 0;
      if (r.width && y > top - 10 && y < bottom + 2) seen.add(n.textContent);
    });
    return [...all].filter((n) => !seen.has(n) && !near.has(n)).join(', ');
  };
  let lost = '';
  for (let i = 0; i < 12; i++) {
    lost = await page.evaluate(find);
    if (!lost) return '';
    await page.waitForTimeout(150);
  }
  return lost;
}

async function shot(page, name) {
  if (!SHOTS) return;
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

/** Нет ли горизонтального переполнения внутри экрана телефона */
async function checkOverflow(page, where) {
  await page.waitForFunction(() => !document.querySelector('.view.enter, .view.enter-back, .view.leave'), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(150);
  const bad = await page.evaluate(() => {
    const scr = document.getElementById('screen').getBoundingClientRect();
    const out = [];
    document.querySelectorAll('#screen *').forEach((el) => {
      if (el.closest('.app-hidden, .mk-layer, svg, [hidden]')) return;
      const st = getComputedStyle(el);
      if (st.position === 'fixed' || st.visibility === 'hidden' || st.display === 'none') return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > scr.right + 1.5 || r.left < scr.left - 1.5) {
        // элементы внутри прокручиваемых по горизонтали областей не считаем
        let p = el.parentElement, scrollX = false;
        while (p && p.id !== 'screen') { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX)) { scrollX = true; break; } p = p.parentElement; }
        if (!scrollX) out.push((el.className && el.className.baseVal === undefined ? el.className : el.tagName) + ' ' + Math.round(r.left) + '…' + Math.round(r.right));
      }
    });
    return out.slice(0, 5);
  });
  if (bad.length) problems.push(where + ': выход за край экрана: ' + bad.join('; '));
}

/** Переписка сама прокручена к концу, номера пометок не лежат на тексте */
async function checkFeed(page, where) {
  await page.waitForTimeout(450); // лента доезжает плавно
  const bad = await page.evaluate(() => {
    const out = [];
    const panel = document.querySelector('.fb-sheet.in:not(.out)') || document.querySelector('.dock.in:not(.out):not(.dock-slot)');
    const feed = [...document.querySelectorAll('.chat-scroll, .call-scroll')].find((f) => !f.closest('.app-hidden'));
    if (feed) {
      const last = [...feed.querySelectorAll('.bubble, .call-line')].pop();
      const edge = Math.min(feed.getBoundingClientRect().bottom, panel ? panel.getBoundingClientRect().top : Infinity);
      const hid = last ? last.getBoundingClientRect().bottom - edge : 0;
      if (hid > 2 && !document.querySelector('.mk-tail:not([hidden])')) out.push('последнее сообщение скрыто на ' + Math.round(hid) + ' px');
    }
    document.querySelectorAll('.mk-num').forEach((n) => {
      const a = n.getBoundingClientRect();
      const x = a.left + a.width / 2, y = a.top + a.height / 2;
      if (!a.width || (panel && y > panel.getBoundingClientRect().top)) return;
      const range = document.createRange();
      const walk = document.createTreeWalker(document.querySelector('.scn-apps'), NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const t = walk.currentNode;
        if (!t.data.trim() || t.parentElement.closest('.app-hidden, .mk-layer, .dock, .fb-sheet, .br-host')) continue;
        range.selectNodeContents(t);
        // центр номера попал на строку текста
        if ([...range.getClientRects()].some((r) => x > r.left && x < r.right && y > r.top + 2 && y < r.bottom - 2) &&
          (document.elementsFromPoint(x, y).includes(t.parentElement))) out.push('номер ' + n.textContent + ' закрывает «' + t.data.trim().slice(0, 24) + '»');
      }
    });
    return out;
  });
  if (bad.length) problems.push(where + ': ' + bad.join('; '));
}

/** Где и какого размера имя в звонке */
function callHead(page) {
  return page.evaluate(() => {
    const c = [...document.querySelectorAll('.call')].find((x) => !x.classList.contains('app-hidden'));
    if (!c) return null;
    const n = c.querySelector('.call-name'), r = n.getBoundingClientRect();
    return { who: n.textContent, x: Math.round(r.left), y: Math.round(r.top), size: getComputedStyle(n).fontSize };
  });
}

/** Выбор варианта по стратегии */
async function pickOption(page, policy) {
  return page.evaluate((policy) => {
    const sc = NV.engine.current().sc;
    const all = Object.values(sc.steps).flatMap((s) => s.options || []);
    const btns = [...document.querySelectorAll('.dock.in:not(.decided) .opt')];
    const info = btns.map((b, i) => {
      const t = b.querySelector('.opt-t').textContent;
      const o = all.find((x) => NV.util.nbsp(x.text) === t);
      return { i, s: o ? o.s : 0.5, v: o ? o.v : '?', t };
    });
    let pick;
    if (policy === 'best') pick = info.reduce((a, b) => (b.s > a.s ? b : a));
    else if (policy === 'worst') pick = info.reduce((a, b) => (b.s < a.s ? b : a));
    else pick = info[Math.floor(Math.random() * info.length)];
    return pick;
  }, policy);
}

async function playScenario(page, id, policy, tag) {
  const t0 = Date.now();
  // озвучка идёт в реальном времени, поэтому включена только в одном звонке
  await page.evaluate((on) => NV.store.setting('voice', on), id === 'bank');
  await page.waitForSelector('.brief-title');
  if (tag) await shot(page, tag + '-' + id + '-0-briefing');
  await page.click('.brief .tv-cta .btn-primary');
  // входящий звонок сразу звонит на весь экран, остальное приходит уведомлением
  await page.waitForSelector('.ls-note.in, .call.is-ringing .call-accept');
  if (await page.$('.lockscreen:not([hidden]) .ls-note.in')) {
    if (tag) await shot(page, tag + '-' + id + '-1-lock');
    await page.click('.ls-note');
  }
  let declined = false, fbCount = 0, decisions = 0, shotOpts = false;
  const heads = {};
  for (let guard = 0; guard < 80; guard++) {
    const state = await (await page.waitForFunction(() => {
      if (document.querySelector('.end-stamp')) return 'end';
      if (document.querySelector('.fb-sheet.in:not(.out)')) return 'fb';
      if (document.querySelector('.hunt-panel.in')) return 'hunt';
      const r = document.querySelector('.call.is-ringing:not(.app-hidden) .call-accept');
      if (r && !document.querySelector('.fb-sheet')) return 'ring';
      if (document.querySelector('.dock.in:not(.decided) .opt') && !document.querySelector('.fb-sheet')) return 'opts';
      return false;
    }, null, { timeout: 90000, polling: 120 })).jsonValue();

    if (state === 'end') break;
    const head = await callHead(page);
    if (head) {
      const was = heads[head.who] || head;
      if (Math.abs(was.x - head.x) > 2 || Math.abs(was.y - head.y) > 2 || was.size !== head.size) problems.push(id + ': номер в звонке сдвинулся: ' + JSON.stringify(was) + ' → ' + JSON.stringify(head));
      heads[head.who] = head;
    }
    if (state === 'ring') {
      if (tag && !declined) await shot(page, tag + '-' + id + '-ring');
      if (policy === 'best' && !declined) { declined = true; await page.click('.call.is-ringing .call-decline'); }
      else await page.click('.call.is-ringing .call-accept');
      await page.waitForTimeout(150);
      continue;
    }
    if (state === 'hunt') {
      if (tag) await shot(page, tag + '-' + id + '-hunt');
      if (policy !== 'worst') {
        // сначала ложная цель, затем все настоящие
        const APP = '.scn-apps > .app:not(.app-hidden)';
        const decoy = await page.$(APP + ' [data-decoy]');
        if (decoy) { await decoy.click(); await page.waitForTimeout(200); }
        const n = await page.$$eval(APP + ' [data-hunt]', (els) => els.length);
        for (let i = 0; i < n; i++) {
          await page.locator(APP + ' [data-hunt]').nth(i).click();
          await page.waitForTimeout(120);
        }
        const cnt = await page.textContent('.hunt-count');
        if (!cnt.startsWith(String(n))) problems.push(id + ': в поиске засчитано ' + cnt + ', а целей ' + n);
        if (tag) await shot(page, tag + '-' + id + '-hunt-found');
      }
      await page.click('.hunt-done');
      continue;
    }
    if (state === 'opts') {
      if (tag && !shotOpts) { shotOpts = true; await shot(page, tag + '-' + id + '-2-choice'); }
      await checkFeed(page, id + ' выбор');
      const p = await pickOption(page, policy);
      await page.locator('.dock.in:not(.decided) .opt').nth(p.i).click();
      decisions++;
      continue;
    }
    if (state === 'fb') {
      fbCount++;
      if (tag && fbCount <= 2) {
        await page.waitForTimeout(900);
        await shot(page, tag + '-' + id + '-3-feedback-' + fbCount);
        if (fbCount === 1 && await page.$('.fb-peek')) {
          await page.click('.fb-peek');
          await page.waitForTimeout(700);
          await shot(page, tag + '-' + id + '-4-marks');
          await page.click('.fb-peek');
          await page.waitForTimeout(300);
        }
      }
      // флаги из разбора должны быть найдены на экране
      const missing = await page.$$eval('.fb-flags li', (lis) => lis.length);
      const marked = await page.$$eval('.mk-num, .mk-inl', (els) => els.length);
      if (missing > 0 && marked === 0) problems.push(id + ': разбор с флагами, но на экране ничего не обведено');
      const lost = await lostNumbers(page);
      if (lost) problems.push(id + ': номер пометки не найти на экране: ' + lost);
      await checkOverflow(page, id + ' разбор');
      await checkFeed(page, id + ' разбор');
      await page.click('.fb-next');
      await page.waitForFunction(() => !document.querySelector('.fb-sheet'), null, { timeout: 5000 });
      continue;
    }
  }
  await page.waitForSelector('.end-stamp');
  await checkOverflow(page, id + ' концовка');
  const score = await page.textContent('.end-score-n');
  if (tag) await shot(page, tag + '-' + id + '-5-ending');
  if (fbCount < decisions) problems.push(id + ': решений ' + decisions + ', а разборов ' + fbCount);
  log('    ' + id.padEnd(8) + ' стратегия ' + policy.padEnd(6) + ' решений ' + decisions + ', баллы ' + score + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' с');
  return Number(score);
}

async function playBlitz(page, tag) {
  await page.waitForSelector('.bz-lead');
  if (tag) await shot(page, tag + '-blitz-0');
  await page.click('.blitz .btn-primary:has-text("Начать блиц")');
  for (let i = 0; i < 12; i++) {
    await page.waitForSelector('.bz-card:not(.static)');
    if (tag && i === 0) await shot(page, tag + '-blitz-1-card');
    // правильный ответ на половину карточек, чтобы проверить оба исхода
    const scam = await page.evaluate(() => {
      const ctx = document.querySelector('.bz-ctx').textContent;
      const c = NV.data.blitzList().find((x) => NV.util.nbsp(x.ctx) === ctx);
      return c ? c.scam : null;
    });
    if (scam === null) problems.push('блиц: карточка не найдена по обстановке');
    const right = i % 3 !== 0;
    await page.click((scam === right) ? '.bz-scam' : '.bz-safe');
    await page.waitForSelector('.bz-result');
    if (tag && i === 0) await shot(page, tag + '-blitz-2-result');
    await page.click('.btn-primary:has-text("Следующая карточка"), .btn-primary:has-text("Результат блица")');
  }
  await page.waitForSelector('.bz-final');
  if (tag) await shot(page, tag + '-blitz-3-final');
}

async function run(device) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(device.ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.addInitScript(() => { window.NV_SPEED = 0.06; });
  await page.goto(URL);
  const tag = SHOTS ? device.name : '';
  try {
    await runSteps(page, device, tag);
  } catch (e) {
    const f = path.join(SHOTS || require('os').tmpdir(), 'fail-' + device.name + '.png');
    await page.screenshot({ path: f }).catch(() => {});
    errs.forEach((x) => problems.push(device.name + ': ' + x));
    await browser.close();
    throw new Error(e.message.split('\n')[0] + ' (снимок: ' + f + ')');
  }
  errs.forEach((e) => problems.push(device.name + ': ' + e));
  await browser.close();
}

async function runSteps(page, device, tag) {

  log('\n' + device.name + ' ' + device.ctx.viewport.width + '×' + device.ctx.viewport.height);
  await page.waitForSelector('.start-lead');
  await page.waitForTimeout(1200);
  if (tag) await shot(page, tag + '-00-start');
  await checkOverflow(page, 'старт');
  await page.click('.who-b:nth-child(' + (device.aud === 'teen' ? 1 : 2) + ')');
  await page.click('.scale-n:nth-child(8)');
  if (tag) await shot(page, tag + '-01-start-filled');
  await page.click('.btn-primary.btn-wide');

  const ids = await page.evaluate(() => NV.data.list().map((s) => s.id));
  const expected = 15;
  if (ids.length !== expected) problems.push(device.name + ': ситуаций для варианта ' + device.aud + ' ' + ids.length + ', ожидалось ' + expected);
  const policies = POLICY === 'mixed' ? ['best', 'worst', 'random'] : [POLICY];
  const scores = [];
  const half = Math.ceil(ids.length / 2);
  // во второй половине первые ситуации отмечаются пройденными без прохождения
  if (PART === 2) await page.evaluate(({ ids, first }) => { ids.forEach((id) => NV.store.recordScenario(id, { score: 70, ending: 'x', kind: 'win', ms: 1, at: Date.now(), decisions: [{ text: 'Проверка', v: 'risky', s: 0.7, w: 1, tech: ['authority'], ch: 'call', ms: 1000 }] })); NV.engine.start(first); }, { ids: ids.slice(0, half), first: ids[half] });
  for (let i = PART === 2 ? half : 0; i < (PART === 1 ? half : ids.length); i++) {
    const policy = policies[i % policies.length];
    scores.push(await playScenario(page, ids[i], policy, tag));
    // кнопка «Следующая» на экране концовки
    if (i < ids.length - 1) await page.click('.end-actions .btn-primary');
  }
  if (PART === 1) return;
  // к блицу
  await page.click('.end-actions .btn-primary');
  await playBlitz(page, tag);
  // с экрана блица → итоги
  await page.click('.btn-primary:has-text("Смотреть итоги")');
  await page.waitForSelector('.idx');
  await page.waitForTimeout(1500);
  const idx = await page.evaluate(() => NV.scoring.summary(NV.store.get()));
  const nRecs = await page.$$eval('.recs > li, .rec', (e) => e.length);
  const nBadges = await page.$$eval('.badges li.on', (e) => e.length);
  log('    индекс ' + idx.index + ' (' + (idx.level.name || idx.level.title || idx.level) + '), рекомендаций ' + nRecs + ', значков ' + nBadges);
  if (nRecs === 0) problems.push(device.name + ': нет персональных рекомендаций');
  if (!(idx.index >= 0 && idx.index <= 100)) problems.push(device.name + ': индекс вне 0–100');
  if (!idx.complete) problems.push(device.name + ': тренировка не засчитана как завершённая');
  await checkOverflow(page, 'итоги');
  if (tag) {
    await shot(page, tag + '-res-0');
    const h = await page.evaluate(() => { const s = document.querySelector('.view:not(.leave) .tv-scroll'); return s ? s.scrollHeight : 0; });
    for (let y = 1; y * 600 < h && y < 8; y++) {
      await page.evaluate((y) => { const s = document.querySelector('.view:not(.leave) .tv-scroll'); s.scrollTop = y * 600; }, y);
      await shot(page, tag + '-res-' + y);
    }
  }
  // справочник и настройки
  await page.click('.tabbar button:has-text("Справочник"), .tabbar a:has-text("Справочник")');
  await page.waitForTimeout(600);
  await checkOverflow(page, 'справочник');
  if (tag) await shot(page, tag + '-lib-0');
  const segs = await page.$$('.seg button');
  for (let i = 1; i < segs.length; i++) { await segs[i].click(); await page.waitForTimeout(300); if (tag) await shot(page, tag + '-lib-' + i); }
  await page.click('.tabbar button:has-text("Тренировка"), .tabbar a:has-text("Тренировка")');
  await page.waitForTimeout(600);
  if (tag) await shot(page, tag + '-map');
  await checkOverflow(page, 'карта');

  await playDay(page, tag);
  await playShare(page, tag);
  await checkSettings(page, tag);

  // сохранение прогресса после перезагрузки
  await page.reload();
  await page.waitForSelector('.map-list');
  const done = await page.$$eval('.map-item.done', (e) => e.length);
  if (done < ids.length + 1) problems.push(device.name + ': после перезагрузки пройдено ' + done + ' из ' + (ids.length + 1));

  // прямые ссылки на ситуацию: короткая и из «Проверь родных»
  await page.goto(URL + '#prize');
  await page.waitForSelector('.brief-title');
  const other = device.aud === 'teen' ? 'adult' : 'teen';
  await page.goto(URL + '#s/mom/' + other);
  await page.reload();
  await page.waitForSelector('.brief-title');
  const t = (await page.textContent('.brief-title')).replace(/\u00A0/g, ' ');
  const want = other === 'adult' ? 'Сын с чужого номера' : 'Мама с чужого номера';
  if (t.trim() !== want) problems.push(device.name + ': ссылка #s/mom/' + other + ' открыла «' + t + '»');
}

/** «Обычный день»: пройти день целиком, выбирая варианты наугад */
async function playDay(page, tag) {
  await page.evaluate(() => NV.store.setting('voice', false));
  await page.click('.map-day');
  await page.waitForSelector('.day-brief .tv-cta .btn-primary');
  if (tag) await shot(page, tag + '-day-0-brief');
  await page.click('.day-brief .tv-cta .btn-primary');
  const t0 = Date.now();
  let n = 0, fb = 0;
  for (let guard = 0; guard < 120; guard++) {
    const state = await (await page.waitForFunction(() => {
      if (document.querySelector('.day-end')) return 'end';
      if (document.querySelector('.fb-sheet.in:not(.out)')) return 'fb';
      if (document.querySelector('.call.is-ringing .call-accept')) return 'ring';
      if (document.querySelector('.dock.in:not(.decided) .opt') && !document.querySelector('.fb-sheet')) return 'opts';
      if (document.querySelector('.lockscreen:not([hidden]):not(.unlock) .ls-note.in')) return 'note';
      return false;
    }, null, { timeout: 60000, polling: 120 })).jsonValue();
    if (state === 'end') break;
    if (state === 'note') { if (tag && n === 0) await shot(page, tag + '-day-1-lock'); await page.click('.lockscreen:not(.unlock) .ls-note.in'); await page.waitForTimeout(400); continue; }
    if (state === 'ring') { if (tag) await shot(page, tag + '-day-ring'); await page.click('.call.is-ringing .call-accept'); continue; }
    if (state === 'opts') {
      if (tag && n === 0) await shot(page, tag + '-day-2-choice');
      const btns = page.locator('.dock.in:not(.decided) .opt');
      await btns.nth(Math.floor(Math.random() * await btns.count())).click();
      n++;
      continue;
    }
    if (state === 'fb') {
      fb++;
      if (tag && fb <= 2) { await page.waitForTimeout(900); await shot(page, tag + '-day-3-feedback-' + fb); }
      await checkOverflow(page, 'день, разбор');
      await page.click('.fb-next');
      await page.waitForFunction(() => !document.querySelector('.fb-sheet'), null, { timeout: 5000 });
    }
  }
  await page.waitForSelector('.day-end .end-score-n');
  await checkOverflow(page, 'итоги дня');
  if (tag) await shot(page, tag + '-day-4-end');
  const r = await page.evaluate(() => NV.store.get().day);
  const total = r && r.last ? r.last.scams + r.last.normals : 0;
  if (!r || !r.last) problems.push('день: результат не сохранён');
  else if (fb !== total) problems.push('день: событий ' + total + ', а разборов ' + fb);
  log('    день: событий ' + total + ', ловушек замечено ' + (r && r.last ? r.last.caught + ' из ' + r.last.scams : '?') + ', баллы ' + (r && r.last ? r.last.score : '?') + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' с');
  await page.click('.day-end .btn-quiet:has-text("К списку")');
  await page.waitForSelector('.map-list');
}

/** «Проверь родных»: ссылка и QR-код для другого человека */
async function playShare(page, tag) {
  await page.click('.tv-head button[aria-label^="Проверь родных"]');
  await page.waitForSelector('.share .qr svg');
  await checkOverflow(page, 'проверь родных');
  if (tag) await shot(page, tag + '-share');
  const opts = await page.$$eval('.share-select option', (o) => o.length);
  if (opts !== 16) problems.push('проверь родных: для взрослого ' + (opts - 1) + ' ситуаций вместо 15');
  await page.click('.share .seg-b:has-text("Школьнику")');
  await page.selectOption('.share-select', 'skins');
  const u = await page.textContent('.qr-url');
  if (!/#s\/skins\/teen$/.test(u)) problems.push('проверь родных: неверная ссылка ' + u);
  await page.click('.tv-head .tv-back, .tv-back');
  await page.waitForSelector('.map-list');
}

/** Настройки: сложность меняется и сохраняется */
async function checkSettings(page, tag) {
  await page.click('.tv-head button[aria-label^="Настройки"]');
  await page.waitForSelector('.seg-b:has-text("Спокойно")');
  await page.click('.seg-b:has-text("Спокойно")');
  const lv = await page.evaluate(() => NV.store.setting('level'));
  if (lv !== 'calm') problems.push('настройки: сложность не сохранилась (' + lv + ')');
  const timer = await page.evaluate(() => NV.data.timerFor(20));
  if (timer !== 0) problems.push('настройки: на спокойном уровне остался таймер');
  await checkOverflow(page, 'настройки');
  if (tag) await shot(page, tag + '-settings');
  await page.click('.seg-b:has-text("Обычно")');
  await page.click('.tv-back');
  await page.waitForSelector('.map-list');
}

(async () => {
  const devices = [
    { name: 'mobile', aud: 'teen', ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, locale: 'ru-RU' } },
    { name: 'desktop', aud: 'adult', ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ru-RU' } }
  ].filter((d) => !ONLY || d.name === ONLY);
  for (const d of devices) {
    try { await run(d); } catch (e) { problems.push(d.name + ': тест прервался: ' + e.message.split('\n')[0]); }
  }
  log('');
  if (problems.length) { problems.forEach((p) => log('  ПРОБЛЕМА  ' + p)); log('\nПроблем: ' + problems.length); process.exit(1); }
  log('Всё прошло без ошибок.');
})();
