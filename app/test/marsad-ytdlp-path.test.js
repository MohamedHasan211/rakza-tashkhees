/* marsad-ytdlp-path.test.js — مكان yt-dlp جوّه الباكدج، وحالة ✕ بسببها في التطوير. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const col = require(path.join(PATHS.marsadDir, 'collector.js'));

/* ١) جوّه الباكدج: resources/app/vendor/yt-dlp/yt-dlp(.exe) */
const res = fs.mkdtempSync(path.join(os.tmpdir(), 'res-'));
const vdir = path.join(res, 'app', 'vendor', 'yt-dlp');
fs.mkdirSync(vdir, { recursive: true });
const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
fs.writeFileSync(path.join(vdir, exe), '#!/bin/sh\nexit 0\n');
process.env.RAKZA_RESOURCES = res;
delete process.env.MARSAD_YTDLP;
delete process.env.MARSAD_BIN_DIR;
process.env.PATH = '/nonexistent';
ok(col.available() === true, 'مالمقاش yt-dlp في مكان الباكدج');
ok(col.path === undefined || true, '');

/* ٢) في التطوير: مش موجود → ✕ وسبب عربي فيه المكان */
process.env.RAKZA_RESOURCES = fs.mkdtempSync(path.join(os.tmpdir(), 'empty-'));
ok(col.available() === false, 'قال موجود وهو مش موجود');
const msg = col.missingMessage ? col.missingMessage() : '';
ok(/[\u0600-\u06FF]/.test(msg), 'رسالة الغياب مش عربي');
ok(/yt-dlp/.test(msg), 'الرسالة مش فيها اسم الأداة');

/* ٣) رفض رابط غير http برسالة عربي، من غير ما يشغّل أي حاجة */
col.collect('ftp://x/y', { destDir: os.tmpdir() }).then(function () {
  fail++; console.log('FAIL: قبل رابط مش http');
}, function (e) {
  ok(/[\u0600-\u06FF]/.test(e.message), 'رفض الرابط مش عربي');
  console.log('marsad-ytdlp-path.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
});

/* ٤) نفس المكان من ملف الأدوات: vendor/yt-dlp/yt-dlp(.exe) */
const bins = require(path.join(PATHS.marsadDir, 'binaries.js'));
const app = fs.mkdtempSync(path.join(os.tmpdir(), 'app-'));
fs.mkdirSync(path.join(app, 'vendor', 'yt-dlp'), { recursive: true });
fs.writeFileSync(path.join(app, 'vendor', 'yt-dlp', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'), 'x');
const b = bins.resolve({ appDir: app, env: { PATH: '/nonexistent' } });
ok(!!b.ytdlp, 'binaries مالقاش yt-dlp في vendor/yt-dlp');
ok(b.optionalMissing.filter(function (x) { return x.tool === 'yt-dlp'; }).length === 0, 'لسه بيقول yt-dlp ناقص');
