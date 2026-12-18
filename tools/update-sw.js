#!/usr/bin/env node
/*
 * Обновляет список файлов для офлайн-режима в sw.js и версию кэша.
 *   node tools/update-sw.js
 * Запускайте после добавления или переименования файлов.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const fromHtml = [...html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css|svg|png|webmanifest))"/g)].map((m) => m[1]);
const fonts = fs.readdirSync(path.join(ROOT, 'fonts')).filter((f) => f.endsWith('.woff2')).map((f) => 'fonts/' + f);
const imgs = fs.readdirSync(path.join(ROOT, 'img')).map((f) => 'img/' + f);
const voiceDir = path.join(ROOT, 'audio/voice');
const voice = fs.existsSync(voiceDir) ? fs.readdirSync(voiceDir).filter((f) => f.endsWith('.mp3')).map((f) => 'audio/voice/' + f) : [];
const assets = ['./', 'index.html', ...new Set([...fromHtml, ...fonts, ...imgs, ...voice])];

const cfg = fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8');
const version = (cfg.match(/version:\s*'([^']+)'/) || [])[1] || '1';

const swPath = path.join(ROOT, 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
sw = sw.replace(/var VERSION = '[^']*';/, "var VERSION = 'nevedus-" + version + "';");
sw = sw.replace(/var ASSETS = \[[\s\S]*?\];/, 'var ASSETS = [\n' + assets.map((a) => "  '" + a + "'").join(',\n') + '\n];');
fs.writeFileSync(swPath, sw);
console.log('sw.js: ' + assets.length + ' файлов, кэш nevedus-' + version);
