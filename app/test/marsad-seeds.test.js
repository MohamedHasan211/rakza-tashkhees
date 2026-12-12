/* marsad-seeds.test.js — قايمة البداية: كل رابط اتجاب فعلاً، وكل واحد ليه دليل. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const { SEEDS, seedUrls } = require(path.join(PATHS.marsadDir, 'seeds.js'));
ok(SEEDS.length >= 8 && SEEDS.length <= 12, 'عدد المصادر ' + SEEDS.length + ' بره ٨–١٢');
ok(new Set(seedUrls()).size === SEEDS.length, 'فيه رابط مكرر');
SEEDS.forEach(function (s) {
  ok(/^https?:\/\//.test(s.url), 'رابط مش http: ' + s.url);
  ok(!!s.field, 'مصدر من غير مجال: ' + s.url);
  ok(s.verified && s.verified.status === 200, 'مصدر من غير دليل 200: ' + s.url);
  ok(s.verified.items > 0, 'مصدر ماطلعش منه عناصر: ' + s.url);
});

/* القايمة بتتزرع لو مفيش مصادر، ومابتتكررش، ومابتمسحش شغل موجود */
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seed2-'));
delete process.env.MARSAD_SEED_URLS;
const c1 = createSources({ root: root });
ok(c1.seedIfEmpty() === SEEDS.length, 'البذرة الأولى مش كاملة');
ok(c1.list().sources.length === SEEDS.length, 'عدد المصادر بعد الزرع غلط');
ok(c1.seedIfEmpty() === 0, 'زرع تاني وهو مليان');
const c2 = createSources({ root: root });
ok(c2.seedIfEmpty() === 0, 'تشغيل جديد زرع تاني');

/* متغيّر البيئة بيغلب (للتجربة بس) */
const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'seed3-'));
process.env.MARSAD_SEED_URLS = 'https://example.invalid/a.xml';
const c3 = createSources({ root: root2 });
ok(c3.seedIfEmpty() === 1, 'المتغيّر ماغلبش القايمة');
delete process.env.MARSAD_SEED_URLS;

console.log('marsad-seeds.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
