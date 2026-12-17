#!/usr/bin/env node
/*
 * Сквозной автотест тренажёра в браузере (Playwright + Chromium).
 *   node tools/smoke-test.js [--shots папка] [--policy best|worst|random] [--only mobile|desktop]
 *
 * Открывает index.html как файл (file://), проходит все ситуации, блиц
 * и экран итогов, нажимает на всё, что нажал бы человек, и проверяет:
 *  - нет ошибок JavaScript и сообщений об ошибках в консоли;
 *  - каждая ситуация доходит до концовки, а разбор появляется после каждого выбора;
 *  - элементы не вылезают за ширину экрана телефона;
 *  - итоговый индекс считается и показывается.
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
const URL = 'file://' + path.join(__dirname, '..', 'index.html');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const problems = [];
const log = (...a) => console.log(...a);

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
      if (el.closest('.app-hidden, .pen-mark, svg, [hidden]')) return;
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

/** Выбор варианта по стратегии */
async function pickOption(page, policy) {
  return page.evaluate((policy) => {
    const sc = NV.engine.current().sc;
    const all = Object.values(sc.steps).flatMap((s) => s.options || []);
    const btns = [...document.querySelectorAll('.dock.in:not(.decided) .opt')];
    const info = btns.map((b, i) => {
      const t = b.querySelector('.opt-t').textContent;
      const o = all.find((x) => x.text === t);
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
  await page.waitForSelector('.brief-title');
  if (tag) await shot(page, tag + '-' + id + '-0-briefing');
  await page.click('.tv-cta .btn-primary');
  await page.waitForSelector('.ls-note.in');
  if (tag) await shot(page, tag + '-' + id + '-1-lock');
  await page.click('.ls-note');
  let declined = false, fbCount = 0, decisions = 0, shotOpts = false;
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
    if (state === 'ring') {
      if (tag && !declined) await shot(page, tag + '-' + id + '-ring');
      const canDecline = await page.$('.call.is-ringing .call-ring-opt:not(.off) .call-end');
      if (policy === 'best' && !declined && canDecline) { declined = true; await canDecline.click(); }
      else await page.click('.call.is-ringing .call-accept');
      await page.waitForTimeout(150);
      continue;
    }
    if (state === 'hunt') {
      if (tag) await shot(page, tag + '-' + id + '-hunt');
      if (policy !== 'worst') {
        // сначала ложная цель, затем все настоящие
        const decoy = await page.$('.browser:not(.app-hidden) [data-decoy]');
        if (decoy) { await decoy.click(); await page.waitForTimeout(200); }
        const n = await page.$$eval('.browser:not(.app-hidden) [data-hunt]', (els) => els.length);
        for (let i = 0; i < n; i++) {
          await page.locator('.browser:not(.app-hidden) [data-hunt]').nth(i).click();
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
      const marked = await page.$$eval('.pen-marked', (els) => els.length);
      if (missing > 0 && marked === 0) problems.push(id + ': разбор с флагами, но на экране ничего не обведено');
      await checkOverflow(page, id + ' разбор');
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
  await page.click('.tv-cta .btn-primary, .btn-primary:has-text("Начать блиц")');
  for (let i = 0; i < 12; i++) {
    await page.waitForSelector('.bz-card:not(.static)');
    if (tag && i === 0) await shot(page, tag + '-blitz-1-card');
    // правильный ответ на половину карточек, чтобы проверить оба исхода
    const scam = await page.evaluate((i) => NV.data.blitz[i] && NV.data.blitz[i].scam, i);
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
  await page.fill('#pcode', 'Т-01');
  await page.click('.scale-n:nth-child(8)');
  await page.click('.btn-primary.btn-wide');

  const ids = await page.evaluate(() => NV.data.scenarios.map((s) => s.id));
  const policies = POLICY === 'mixed' ? ['best', 'worst', 'random'] : [POLICY];
  const scores = [];
  for (let i = 0; i < ids.length; i++) {
    const policy = policies[i % policies.length];
    scores.push(await playScenario(page, ids[i], policy, tag));
    // кнопка «Следующая» на экране концовки
    if (i < ids.length - 1) await page.click('.end-actions .btn-primary');
  }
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

  // сохранение прогресса после перезагрузки
  await page.reload();
  await page.waitForSelector('.map-list');
  const done = await page.$$eval('.map-item.done', (e) => e.length);
  if (done < ids.length + 1) problems.push(device.name + ': после перезагрузки пройдено ' + done + ' из ' + (ids.length + 1));

  // прямая ссылка на ситуацию
  await page.goto(URL + '#prize');
  await page.waitForSelector('.brief-title');
}

(async () => {
  const devices = [
    { name: 'mobile', ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, locale: 'ru-RU' } },
    { name: 'desktop', ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, locale: 'ru-RU' } }
  ].filter((d) => !ONLY || d.name === ONLY);
  for (const d of devices) {
    try { await run(d); } catch (e) { problems.push(d.name + ': тест прервался: ' + e.message.split('\n')[0]); }
  }
  log('');
  if (problems.length) { problems.forEach((p) => log('  ПРОБЛЕМА  ' + p)); log('\nПроблем: ' + problems.length); process.exit(1); }
  log('Всё прошло без ошибок.');
})();
