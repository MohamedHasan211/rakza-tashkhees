/* theme.test.js — الألوان مفتاح واحد، ومفيش لون ثابت برّه ملف الألوان.
   ١) ui/ui.css مفيهوش ولا لون ثابت: كله var(--token).
   ٢) ui/index.html مفيهوش لون ثابت، وفيه data-theme.
   ٣) أي لون مكتوب جوه style: في أي ملف واجهة (ui/*.js) بيفشّل الاختبار — ومعاهم
      مولّدات الـPDF/الطبع (planfile.js و reports.js): بياخدوا نفس المتغيّرات من
      RakzaTheme.rootBlock() بدل ما يكتبوا لون بإيدهم.
   ٤) كل var(--x) مستخدم في ui.css معرّف في theme.css في الأربع نسخ.
   ٥) مفيش أزرق ولا كحلي ولا أخضر ولا أسود في أي نسخة (بالـhue والـvalue مش بالاسم).
   ٦) التباين: نص أساسي ≥ ٧ · ثانوي ≥ ٦ · خفيف ≥ ٤.٥ · أبيض على اللون الأساسي ≥ ٤.٥ · أكسنت صغير ≥ ٤.٥.
   ٧) المفتاح: theme.js بيغيّر data-theme وبس، و٤ نسخ، والاختيار الغلط مابيغيّرش حاجة. */
const P = require('./_paths');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const UI = P.uiDir;
let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
const NAMED = /(^|[:\s,])(white|black|red|green|blue|navy|teal|olive|lime|aqua|fuchsia|gray|grey|silver|maroon|purple|yellow|orange)([;\s}]|$)/i;

function lines(f) { return fs.readFileSync(path.join(UI, f), 'utf8').split('\n'); }

/* ١: ui.css */
{
  const bad = [];
  lines('ui.css').forEach(function (l, i) {
    const noComment = l.replace(/\/\*.*?\*\//g, '');
    if (COLOR.test(noComment)) bad.push('ui.css:' + (i + 1) + ' ' + l.trim().slice(0, 70));
    else if (/^\s*(color|background|background-color|border|border-[a-z-]+)\s*:/.test(noComment) && NAMED.test(noComment)) {
      bad.push('ui.css:' + (i + 1) + ' لون بالاسم: ' + l.trim().slice(0, 70));
    }
  });
  ok(bad.length === 0, 'ألوان ثابتة في ui.css: ' + bad.slice(0, 4).join(' | '));
}

/* ٢: index.html */
{
  const html = fs.readFileSync(path.join(UI, 'index.html'), 'utf8');
  const bad = html.split('\n').filter(function (l) { return COLOR.test(l.replace(/<!--.*?-->/g, '')); });
  ok(bad.length === 0, 'ألوان ثابتة في index.html: ' + bad.slice(0, 3).join(' | '));
  ok(/<html[^>]*data-theme="[1-4]"/.test(html), 'index.html مفيهوش data-theme افتراضي');
  ok(html.indexOf('theme.css') >= 0 && html.indexOf('theme.css') < html.indexOf('ui.css'), 'theme.css مش محمّل قبل ui.css');
  ok(html.indexOf('theme.js') >= 0, 'theme.js مش محمّل');
}

/* ٣: ألوان مكتوبة جوه style: في كود الشاشات */
{
  const files = fs.readdirSync(UI).filter(function (f) { return f.endsWith('.js'); });
  const bad = [];
  files.forEach(function (f) {
    fs.readFileSync(path.join(UI, f), 'utf8').split('\n').forEach(function (l, i) {
      const m = l.match(/style:\s*'([^']*)'|style:\s*"([^"]*)"/);
      if (!m) return;
      const decl = m[1] || m[2] || '';
      if (COLOR.test(decl)) bad.push(f + ':' + (i + 1) + ' ' + decl.slice(0, 60));
    });
  });
  ok(bad.length === 0, 'لون ثابت جوه style: — ' + bad.slice(0, 4).join(' | '));
}

/* ٣أ: الملف المجمّع اللي بيتبعت فعلاً — ui.js — بيتفحص كمان، مش المصادر بس.
   اللي بيتشحن هو المجمّع؛ الأجزاء اللي مامرّتش على الفحص هي اللي فضلت بلونها. */
{
  const bad = [];
  P.uiDirs.forEach(function (dir) {
    const f = path.join(dir, 'ui.js');
    if (!fs.existsSync(f)) return;
    fs.readFileSync(f, 'utf8').split('\n').forEach(function (l, i) {
      const decl = l.replace(/\/\/.*$/, '');
      if (COLOR.test(decl)) bad.push(path.relative(P.root, f) + ':' + (i + 1) + ' ' + decl.trim().slice(0, 60));
    });
  });
  ok(bad.length === 0, 'لون ثابت في الملف المجمّع ui.js — ' + bad.slice(0, 4).join(' | '));
  ok(P.uiDirs.some(function (d) { return fs.existsSync(path.join(d, 'ui.js')); }), 'مفيش ui.js مجمّع يتفحص');
}

/* ٣ب: مولّدات الطبع/الـPDF بتقرا الثيم نفسه */
{
  const pf = fs.readFileSync(path.join(UI, 'planfile.js'), 'utf8');
  const rp = fs.readFileSync(path.join(UI, 'reports.js'), 'utf8');
  ok(pf.indexOf('RakzaTheme.rootBlock') >= 0, 'planfile.js مابياخدش ألوانه من الثيم');
  ok(rp.indexOf('RakzaTheme.rootBlock') >= 0, 'reports.js مابياخدش ألوانه من الثيم');
  ok(pf.indexOf('var(--ink)') >= 0 && pf.indexOf('var(--line)') >= 0, 'planfile.js مش بيستخدم متغيّرات الثيم');
  ok(rp.indexOf('var(--accent)') >= 0 && rp.indexOf('var(--on-accent)') >= 0, 'reports.js مش بيستخدم متغيّرات الثيم');
  const tj = fs.readFileSync(path.join(UI, 'theme.js'), 'utf8');
  ok(/PRINT_TOKENS/.test(tj) && /function rootBlock/.test(tj) && /function vars/.test(tj), 'theme.js مالوش vars/rootBlock');
  ok(tj.indexOf('#') < 0, 'theme.js فيه لون ثابت');
}

/* ٤: كل المتغيرات المستخدمة معرّفة في كل نسخة */
const themeCss = fs.readFileSync(path.join(UI, 'theme.css'), 'utf8');
const blocks = {};
{
  const re = /(:root(?:\[data-theme="([1-4])"\])?)\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(themeCss))) {
    const id = m[2] || '1';
    blocks[id] = (blocks[id] || '') + m[3];
  }
}
ok(Object.keys(blocks).length === 4, 'عدد نسخ الألوان في theme.css = ' + Object.keys(blocks).length + ' مش ٤');
const uiCss = fs.readFileSync(path.join(UI, 'ui.css'), 'utf8');
const used = Array.from(new Set((uiCss.match(/var\((--[a-z0-9-]+)\)/g) || []).map(function (v) { return v.slice(4, -1); })));
const localVars = Array.from(new Set((uiCss.match(/(--[a-z0-9-]+)\s*:/g) || []).map(function (v) { return v.replace(/\s*:$/, ''); })));
const missing = {};
Object.keys(blocks).forEach(function (id) {
  const defined = new Set((blocks[id].match(/(--[a-z0-9-]+)\s*:/g) || []).map(function (v) { return v.replace(/\s*:$/, ''); }));
  const miss = used.filter(function (v) { return !defined.has(v) && localVars.indexOf(v) < 0; });
  if (miss.length) missing[id] = miss;
});
ok(Object.keys(missing).length === 0, 'متغيرات مش معرّفة في نسخة: ' + JSON.stringify(missing));

/* ٥ و٦: ألوان كل نسخة */
function rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
function lum(h) { const c = rgb(h).map(function (v) { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function cr(a, b) { const la = lum(a), lb = lum(b); const hi = Math.max(la, lb), lo = Math.min(la, lb); return (hi + 0.05) / (lo + 0.05); }
function hsv(h) {
  const c = rgb(h).map(function (v) { return v / 255; });
  const mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), d = mx - mn;
  let hue = 0;
  if (d) {
    if (mx === c[0]) hue = 60 * (((c[1] - c[2]) / d) % 6);
    else if (mx === c[1]) hue = 60 * ((c[2] - c[0]) / d + 2);
    else hue = 60 * ((c[0] - c[1]) / d + 4);
  }
  if (hue < 0) hue += 360;
  return { h: hue, s: mx ? d / mx : 0, v: mx };
}
Object.keys(blocks).forEach(function (id) {
  const toks = {};
  (blocks[id].match(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/g) || []).forEach(function (d) {
    const m = d.match(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,8})/);
    toks[m[1]] = m[2];
  });
  const banned = Object.keys(toks).filter(function (k) {
    const c = hsv(toks[k]);
    return (c.s > 0.15 && c.h >= 60 && c.h <= 200) || c.v < 0.12;
  });
  ok(banned.length === 0, 'نسخة ' + id + ' فيها أخضر/أزرق/أسود: ' + banned.map(function (k) { return k + '=' + toks[k]; }).join('، '));
  const pairs = [
    ['--ink', '--card', 7], ['--ink-soft', '--card', 6], ['--muted', '--card', 4.5],
    ['--on-accent', '--accent', 4.5], ['--accent-2-ink', '--card', 4.5],
    ['--danger', '--card', 4.5], ['--warn', '--card', 4.5], ['--ok', '--card', 4.5]
  ];
  pairs.forEach(function (p) {
    const fg = toks[p[0]], bg = toks[p[1]];
    ok(!!fg && !!bg && cr(fg, bg) >= p[2], 'نسخة ' + id + ': تباين ' + p[0] + ' على ' + p[1] + ' = ' + (fg && bg ? cr(fg, bg).toFixed(2) : 'ناقص') + ' وأقل من ' + p[2]);
  });
});

/* ٧: المفتاح نفسه */
{
  const ctx = { console: { log: function () {} }, localStorage: null, document: { documentElement: { attrs: {}, setAttribute: function (k, v) { this.attrs[k] = v; } } } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(UI, 'theme.js'), 'utf8'), ctx, { filename: 'theme.js' });
  const T = ctx.RakzaTheme;
  ok(!!T && typeof T.set === 'function' && typeof T.get === 'function', 'theme.js مابيعرّفش RakzaTheme');
  ok(T.ids().length === 4, 'عدد النسخ في theme.js = ' + T.ids().length + ' مش ٤');
  ok(T.ids().every(function (i) { return !!T.name(i); }), 'فيه نسخة من غير اسم عربي');
  T.set('3');
  ok(ctx.document.documentElement.attrs['data-theme'] === '3', 'set() ماغيّرش data-theme');
  T.set('99');
  ok(ctx.document.documentElement.attrs['data-theme'] === '3', 'set() قبل رقم غلط وغيّر الثيم');
  ok(fs.readFileSync(path.join(UI, 'theme.js'), 'utf8').indexOf('#') < 0, 'theme.js فيه لون ثابت — المفروض ملف الألوان هو theme.css بس');
}

console.log('theme.test.js: ' + n + ' تحقق');
if (fail) process.exit(1);
