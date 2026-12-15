#!/usr/bin/env node
/* make-core.js — بيولّد app/ui/core.js من core/src/core.ts + core/src/price.ts.
   القاعدة اللي الملف ده موجود عشانها: النواة نسخة واحدة. التطبيق بيحمّل ملف واحد مولّد،
   ومفيش نسخة تانية بتتعدّل بالإيد. لو core/src اتغير، الملف المولّد بيتولّد تاني،
   ولو حد عدّل الملف المولّد بالإيد، الفحص (--check) بيفشل.

   الاستخدام:
     node build/make-core.js            يكتب app/ui/core.js
     node build/make-core.js --check    يقارن بس، ومايكتبش
     node build/make-core.js --fixture  يكتب حالة القياس المرجعية (هالة) من core/src/case-manager.ts */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const coreDir = path.join(root, 'core');
const outFile = path.join(root, 'app', 'ui', 'core.js');
const fixtureFile = path.join(root, 'app', 'test', 'fixtures', 'rakza-core-audited-case.json');
const SOURCES = ['src/core.ts', 'src/price.ts'];
const CHECK = process.argv.indexOf('--check') >= 0;
const FIXTURE = process.argv.indexOf('--fixture') >= 0;

function read(p) { return fs.readFileSync(p, 'utf8'); }
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }

/* التحويل: ملفات النواة JS مكتوبة بصيغة TS، والفرق الوحيد إن فيها export.
   بنشيل export من أول السطر بس. لو ظهر أي نوع TypeScript حقيقي، المولّد بيفشل
   بدل ما يطلّع JS غلط بيشتغل ويحسب غلط. */
function strip(src, name) {
  const exported = [];
  const out = src.split('\n').map((line, i) => {
    const at = name + ':' + (i + 1);
    const m = /^export\s+(const|function|let|var)\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (m) { exported.push(m[2]); return line.replace(/^export\s+/, ''); }
    if (/^export\s+/.test(line)) throw new Error(at + ': صيغة تصدير مش معروفة — ' + line.slice(0, 60));
    if (/^\s*(export\s+)?(interface|enum|namespace)\s+[A-Za-z_]/.test(line)) throw new Error(at + ': نوع TypeScript حقيقي — المولّد مش بيفسّره');
    if (/:\s*(string|number|boolean|void|any|unknown)\s*[,)=;{|]/.test(line)) throw new Error(at + ': نوع TypeScript حقيقي — المولّد مش بيفسّره');
    return line;
  });
  return { code: out.join('\n'), exported };
}

const parts = SOURCES.map((f) => {
  const src = read(path.join(coreDir, f));
  const s = strip(src, f);
  return { file: f, srcSha: sha(src), code: s.code, exported: s.exported };
});
const names = parts.reduce((a, p) => a.concat(p.exported), []);
if (names.length < 20) throw new Error('النواة المولّدة فيها ' + names.length + ' دالة مصدّرة — قليل، فيه حاجة غلط في المصدر');

const header = '/* app/ui/core.js — ملف مولّد من core/src. مفيش تعديل بالإيد هنا.\n' +
  '   المصدر: ' + parts.map((p) => p.file + ' (sha256 ' + p.srcSha.slice(0, 12) + ')').join(' · ') + '\n' +
  '   المولّد: build/make-core.js — الفحص: node build/make-core.js --check\n' +
  '   النواة دي هي اللي اتحسب عليها تقرير العميل واتعرض عليه. أي رقم على الشاشة مصدره هنا. */\n';

const body = parts.map((p) => '  /* ---------- ' + p.file + ' ---------- */\n' +
  p.code.split('\n').map((l) => (l ? '  ' + l : l)).join('\n')).join('\n\n');

const generated = header +
  '(function (root) {\n' +
  '  \'use strict\';\n' +
  body + '\n\n' +
  '  var API = {\n' +
  names.map((n) => '    ' + n + ': ' + n).join(',\n') + ',\n' +
  '    SOURCES: ' + JSON.stringify(parts.map((p) => ({ file: p.file, sha256: p.srcSha })), null, 2).replace(/\n/g, '\n    ') + ',\n' +
  '    exported: ' + JSON.stringify(names) + '\n' +
  '  };\n' +
  '  root.RakzaCore = API;\n' +
  '  if (typeof module !== \'undefined\' && module.exports) module.exports = API;\n' +
  '})(typeof window !== \'undefined\' ? window : globalThis);\n';

if (CHECK) {
  const now = fs.existsSync(outFile) ? read(outFile) : null;
  if (now !== generated) {
    console.error('app/ui/core.js مش مطابق للنواة في core/src — شغّل node build/make-core.js');
    process.exit(1);
  }
  console.log('app/ui/core.js مطابق للنواة (' + generated.length + ' حرف، ' + names.length + ' دالة مصدّرة)');
  process.exit(0);
}

fs.writeFileSync(outFile, generated);
console.log('اتكتب app/ui/core.js — ' + generated.length + ' حرف، ' + names.length + ' دالة مصدّرة من ' + parts.length + ' ملف');

/* بصمة المصادر مع الكوميت اللي جابت النواة */
const source = {
  upstream: 'rakza-core',
  branch: 'rakza-core',
  commit: (function () {
    try {
      const { execFileSync } = require('child_process');
      return execFileSync('git', ['log', '-1', '--format=%H', 'origin/rakza-core'], { cwd: root, encoding: 'utf8' }).trim();
    } catch (e) { return null; }
  })(),
  note: 'core/src/core.ts مطابق بالبصمة للنواة اللي اتراجعت (الخمس إصلاحات). core/src/price.ts منقول من core/scripts/report.mjs سطر ٤٢–٤٤ بنفس الأرقام.',
  files: parts.map((p) => ({ file: p.file, sha256: p.srcSha })),
  at: new Date().toISOString()
};
fs.writeFileSync(path.join(coreDir, 'SOURCE.json'), JSON.stringify(source, null, 2) + '\n');

/* الحالة المرجعية: نفس الحالة اللي اتولد منها تقرير العميل (هالة، core/src/case-manager.ts).
   الملف ده مدخلات القياس بس. الأرقام المتوقعة مكتوبة في الاختبار بإيد من التقرير اللي اتراجع. */
if (FIXTURE) {
  const caseSrc = read(path.join(coreDir, 'src', 'case-manager.ts'));
  const stripped = strip(caseSrc, 'src/case-manager.ts');
  const sandbox = { console: console };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  /* const داخل السياق مش بتتحوّل لخاصية على الكائن، فبنصدّرها بسطر زيادة */
  vm.runInContext(stripped.code + '\n;globalThis.__case = { MANAGER: MANAGER, SETTINGS: SETTINGS, CASE: CASE };', sandbox, { filename: 'case-manager.ts' });
  const { MANAGER, SETTINGS, CASE } = sandbox.__case || {};
  if (!Array.isArray(MANAGER) || !SETTINGS) throw new Error('case-manager.ts مافيهوش MANAGER/SETTINGS');
  const priceDefaults = (function () {
    const p = strip(read(path.join(coreDir, 'src', 'price.ts')), 'src/price.ts');
    const box = {}; box.globalThis = box; vm.createContext(box);
    vm.runInContext(p.code + '\n;globalThis.__price = PRICE_DEFAULTS;', box, { filename: 'price.ts' });
    return box.__price;
  })();
  const fixture = {
    case: CASE.name,
    source: { core: source.files, caseSha256: sha(caseSrc) },
    settings: SETTINGS,
    price: priceDefaults,
    capabilities: MANAGER.map((c) => ({
      id: c.id, order: c.order, name: c.name,
      points: c.indicators.map((i) => (typeof i.point === 'number' ? i.point : null)),
      p: c.p.slice(),
      inScope: c.inScope !== false
    }))
  };
  fs.writeFileSync(fixtureFile, JSON.stringify(fixture, null, 2) + '\n');
  console.log('اتكتب ' + path.relative(root, fixtureFile) + ' — ' + fixture.capabilities.length + ' قدرة، ' + fixture.capabilities.reduce((a, c) => a + c.points.length, 0) + ' مؤشر');
}
