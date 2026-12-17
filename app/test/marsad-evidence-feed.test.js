/* marsad-evidence-feed.test.js — مادة مرصد بتغذّي التشخيص، وكل جملة بمرجعها.
   الاختبار بيفشل لو:
   ١) بند مقبول في المراجعة مابيوصلش للتحليل (الوصلة اتقطعت).
   ٢) بند مرفوض (أو رفضه محمد) دخل التحليل.
   ٣) الجملة اللي جاية من مرصد مالهاش مرجع: رابط + دقيقة في فيديو، أو صفحة في كتاب.
   ٤) البوابة المقفولة بقت من غير معنى (لازم ترجّع للقرار اليدوي).
   ٥) الوصلة اتشالت من أي حلقة: main.js → preload.js → الشاشة → المحرك.
   البوابة مفتوحة افتراضياً بقرار محمد (١٥ ديسمبر): المادة بتدخل على طول، والمراجعة للعرض. */
'use strict';
const PATHS = require('./_paths');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
const { createEvidence } = require(path.join(PATHS.marsadDir, 'evidence.js'));

/* بيبني مجلد بيانات مرصد فيه: شغلانة فيديو وشغلانة كتاب، ولكل واحدة gate.json */
function fixture(opts) {
  opts = opts || {};
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-'));
  const s = new Store(root);
  const video = s.addJob({ source: '/tmp/v.mp4', kind: 'local-video', sourceUrl: 'https://example.org/talk' });
  const vdir = path.join(root, 'text', video.id);
  fs.mkdirSync(vdir, { recursive: true });
  const vgate = path.join(vdir, 'gate.json');
  fs.writeFileSync(vgate, JSON.stringify([
    { scene: 0, start: 84, end: 120, text: 'الرد على الاعتراض خصم بيخلي العميل يطلب تاني', state: 'accepted', reasons: [] },
    { scene: 1, start: 200, end: 240, text: 'بند اتشال لأنه نسخة منسوخة من مصدر موجود', state: 'rejected', reasons: ['نسخة'] }
  ]));
  s.updateJob(video.id, { artifacts: { gate: vgate } });

  const book = s.addJob({ source: '', kind: 'book', sourceUrl: 'https://example.org/book.pdf' });
  const bdir = path.join(root, 'text', book.id);
  fs.mkdirSync(bdir, { recursive: true });
  const bgate = path.join(bdir, 'gate.json');
  fs.writeFileSync(bgate, JSON.stringify([
    { scene: 'p42.1', page: 42, paragraph: 1, text: 'المندوب اللي بيسأل غالي بالنسبة لإيه قبل ما يدافع بيعرف يقارن', state: 'pooled', reasons: ['مصدر واحد'] }
  ]));
  s.updateJob(book.id, { artifacts: { gate: bgate } });

  if (opts.decide) {
    const rv = s.review();
    const v0 = rv.items.filter(function (x) { return x.state === 'accepted'; })[0];
    const b0 = rv.items.filter(function (x) { return x.kind === 'book'; })[0];
    if (opts.decide === 'accept-book' && b0) s.decide(b0.id, 'accept', 'يدخل');
    if (opts.decide === 'reject-book' && b0) s.decide(b0.id, 'reject', 'مش عايزه');
  }
  return { root: root, store: s };
}

/* ١) البوابة مفتوحة: المادة بتوصل، والمرفوض مابيوصلش */
{
  const f = fixture();
  const ev = createEvidence({ root: f.root });
  const items = ev.items();
  ok(ev.reviewGate === false, 'البوابة مش مفتوحة افتراضياً');
  ok(items.length === 2, 'عدد البنود المتاحة ' + items.length + ' مش ٢');
  ok(!items.some(function (x) { return /نسخة منسوخة/.test(x.text); }), 'بند مرفوض من البوابة دخل التحليل');
  const v = items.filter(function (x) { return x.source.type === 'video'; })[0];
  ok(v && v.source.url === 'https://example.org/talk', 'مصدر الفيديو مش مكتوب');
  ok(v && v.source.locator.type === 'time' && v.source.locator.seconds === 84, 'موضع الفيديو مش بالثانية');
  ok(v && /الدقيقة/.test(ev.refLine(v)), 'مرجع الفيديو مش فيه دقيقة: ' + (v ? ev.refLine(v) : ''));
  const b = items.filter(function (x) { return x.source.type === 'book'; })[0];
  ok(b && b.source.locator.type === 'page' && b.source.locator.page === 42, 'موضع الكتاب مش بالصفحة');
  ok(b && /صفحة/.test(ev.refLine(b)), 'مرجع الكتاب مش فيه صفحة: ' + (b ? ev.refLine(b) : ''));
  ok(b && /book\.pdf/.test(ev.refLine(b)), 'مرجع الكتاب مش فيه الرابط');
}

/* ١ب) اتجاه البوابة مثبّت باختبار: مفتوحة افتراضياً = المادة بتغذّي من غير قرار،
   والرفض الصريح بيشيل. الاختبار ده بيفشل لو حد قلب الاتجاه في أي وقت. */
{
  const f = fixture();
  const ev = createEvidence({ root: f.root });
  ok(ev.reviewGate === false, 'اتجاه البوابة اتقلب: لازم تكون مفتوحة افتراضياً');
  const fed = ev.items();
  ok(fed.length === 2 && fed.every(function (x) { return !x.approvedBy || x.approvedBy === 'محمد'; }),
    'المادة مابتغذّيش من غير قرار (البوابة اتقفلت من غير ما حد يطلب)');
  const rejected = fixture({ decide: 'reject-book' });
  const ev2 = createEvidence({ root: rejected.root });
  ok(ev2.items().length === 1, 'الرفض مابيشيلش البند');
}

/* ٢) الرفض الصريح بيتحترم حتى والباب مفتوح */
{
  const f = fixture({ decide: 'reject-book' });
  const ev = createEvidence({ root: f.root });
  const items = ev.items();
  ok(!items.some(function (x) { return x.source.type === 'book'; }), 'كتاب محمد رفضه دخل التحليل');
  ok(items.length === 1, 'عدد البنود بعد الرفض ' + items.length);
}

/* ٣) البوابة المقفولة (إعداد): مفيش بند بيدخل غير اللي اتقبل */
{
  const f = fixture({ decide: 'accept-book' });
  const closed = createEvidence({ root: f.root, reviewGate: true });
  const items = closed.items();
  ok(items.length === 1, 'والبوابة مقفولة عدد البنود ' + items.length + ' مش ١');
  ok(items[0].source.type === 'book', 'اللي دخل مش الكتاب اللي اتقبل');
  ok(items[0].approvedBy === 'محمد', 'البند المقبول مش مسجّل إن محمد قبله');
  const open = createEvidence({ root: f.root, reviewGate: false });
  ok(open.items().length === 2, 'البوابة المفتوحة مش شايفة البند التاني');
}

/* ٤) المحرك: الجملة اللي جاية من مرصد معاها مرجعها، واللي مالها مصدر بيفضل من غير مصدر */
const UI = PATHS.uiDir;
const ctx = { console: { log() {}, error() {}, warn() {} } };
vm.createContext(ctx);
vm.runInContext('var window = globalThis; globalThis.window = globalThis;', ctx);
['claim.js', 'library.js', 'purpose.js', 'engine.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(UI, f), 'utf8'), ctx, { filename: f });
});
const E = ctx.RakzaEngine;
const tpl = { version: 2, sections: [{ id: 's', title: 'أسئلة', questions: [
  { id: 'q_offer_objection', type: 'choice', q: 'لما العميل يقول غالي؟', options: ['بقلل السعر'], required: true },
  { id: 'q_proc_win', type: 'choice', q: 'نسبة الفوز؟', options: ['١ – ٢'], required: true },
  { id: 'q_offer_price_vs', type: 'choice', q: 'سعرك مقارنة بالمنافس؟', options: ['أغلى'], required: true }
] }] };
const rec = { answers: { q_offer_objection: 'بقلل السعر', q_proc_win: '١ – ٢', q_offer_price_vs: 'أغلى' } };
const entries = [
  { id: 'a#0', ref: 'https://example.org/talk — الدقيقة 01:24', text: 'الرد على الاعتراض خصم بيخلي العميل يطلب تاني', source: { type: 'video', url: 'https://example.org/talk', locator: { type: 'time', seconds: 84 } } },
  { id: 'b#p42.1', ref: 'https://example.org/book.pdf — صفحة 42', text: 'التدريب لازم يبني القيمة قبل ما السعر يتكلم، والمندوب بيسأل غالي بالنسبة لإيه', source: { type: 'book', url: 'https://example.org/book.pdf', locator: { type: 'page', page: 42 } } }
];
const plain = E.analyzeClient(rec, tpl);
const withEv = E.analyzeClient(rec, tpl, entries);
ok(plain.flags.length > 0, 'مفيش إشارات في التحليل الأساسي');
/* غياب المادة بقى مكتوب available: 0 مش الحقل يختفي (١٧ ديسمبر) —
   عشان يتفرّق بين «اتسأل ومالقاش» و«مااتسألش». */
ok(plain.marsad && plain.marsad.available === 0, 'التحليل من غير مادة مابيقولش available ٠: ' + JSON.stringify(plain.marsad));
ok(plain.flags.every(function (f) { return f.sources === undefined; }), 'إشارة من غير مادة طلع لها مصدر');
ok(withEv.marsad && withEv.marsad.available === 2, 'ملخص مرصد مش موجود في التحليل');
const sourced = withEv.flags.filter(function (f) { return f.sources && f.sources.length; });
ok(sourced.length >= 1, 'مفيش ولا إشارة اتعلّق بها مصدر من مرصد');
ok(sourced.every(function (f) { return /الدقيقة|صفحة/.test(f.sources[0].ref); }), 'مرجع من غير دقيقة ولا صفحة: ' + JSON.stringify(sourced.map(function (f) { return f.sources[0].ref; })));
const book = sourced.filter(function (f) { return f.sources.some(function (s) { return /صفحة/.test(s.ref); }); });
ok(book.length >= 1, 'مفيش إشارة اتعلّق بها كتاب بصفحته');
ok(withEv.marsad.unsourced.length + withEv.marsad.statements === withEv.flags.length, 'حساب الجمل اللي من مرصد مش مظبوط');

/* ٤ب) الربط مش «كلمتين مشتركين»: جملة بتتكلم عن الموضوع مش بتقول الجملة = من غير مصدر */
const weak = [
  { id: 'w1', ref: 'https://youtu.be/a — الدقيقة 00:40', text: 'العميل بيدفع في الآخر', source: { type: 'video', url: 'https://youtu.be/a', locator: { type: 'time', seconds: 40 } } },
  { id: 'w2', ref: 'https://example.org/book.pdf — صفحة 9', text: 'في الفصل ده بنتكلم عن دوران الفريق، وعلاقته بالسوق.', source: { type: 'book', url: 'https://example.org/book.pdf', locator: { type: 'page', page: 9 } } }
];
const weakOut = E.analyzeClient(rec, tpl, weak);
ok(weakOut.flags.every(function (f) { return !f.sources.length && f.sourceNote === 'من غير مصدر'; }), 'جملة اتاخدت من كلمتين مشتركة بس: ' + JSON.stringify(weakOut.flags.map(function (f) { return f.sources; })));
ok(weakOut.marsad.statements === 0 && weakOut.marsad.used === 0, 'بند ضعيف اتحسب كمصدر');

/* ٤ج) الأرقام: جملة فيها رقم مابتاخدش مصدر من جملة برقم تاني */
const nums = [
  { id: 'n1', ref: 'https://example.org/b.pdf — صفحة 3', text: 'نسبة الإغلاق في السوق المصري 12٪ والصفقة بتاخد 40 يوم', source: { type: 'book', url: 'https://example.org/b.pdf', locator: { type: 'page', page: 3 } } }
];
const claimWithNumber = E.attachMarsad({ flags: [{ code: 'x', sev: 2, text: 'نسبة الإغلاق في السوق المصري 12٪ والصفقة بتاخد 90 يوم' }] }, nums);
ok(claimWithNumber.flags[0].sources.length === 0, 'جملة برقم غلط اتعلّق بها مصدر');
const claimSameNumber = E.attachMarsad({ flags: [{ code: 'x', sev: 2, text: 'نسبة الإغلاق في السوق المصري 12٪ والصفقة بتاخد 40 يوم' }] }, nums);
ok(claimSameNumber.flags[0].sources.length === 1, 'جملة بأرقام مطابقة مالقيتش مصدرها');

/* ٥) الوصلة كاملة: قناة في main، دالة في preload، نداء في الشاشة، وتمرير في المحرك */
const main = fs.readFileSync(PATHS.mainFile, 'utf8');
const pre = fs.readFileSync(path.join(PATHS.appDir, 'preload.js'), 'utf8');
/* ui.js ناتج بيتجمّع من الأجزاء — في نسخة نضيفة من الريبو بنجمّعه الأول (زي test/run.js) */
if (!fs.existsSync(path.join(PATHS.uiDir, 'ui.js'))) {
  require('child_process').execFileSync(process.execPath, [path.join(PATHS.root, 'build', 'assemble-ui.js')], { stdio: 'ignore' });
}
const ui = fs.readFileSync(path.join(PATHS.uiDir, 'ui.js'), 'utf8');
ok(/ipcMain\.handle\('marsad:evidence'/.test(main), 'قناة مادة مرصد مش موجودة في main.js');
ok(/createEvidence\(/.test(main), 'main.js مابيبنيش مادة مرصد من التخزين');
ok(/evidence:\s*\(\)\s*=>\s*ipcRenderer\.invoke\('marsad:evidence'\)/.test(pre), 'preload مافيش دالة evidence');
ok(/api\.marsad\.evidence\(\)/.test(ui), 'الشاشة مابتجيبش مادة مرصد');
ok(/Engine\.analyzeClient\(rec, template\(\), marsadItems\)/.test(ui), 'التحليل مابياخدش مادة مرصد');
const html = fs.readFileSync(path.join(PATHS.uiDir, 'index.html'), 'utf8');
ok(/claim\.js/.test(html), 'claim.js مش متحمّل في الصفحة — الربط هيسكت');
ok(html.indexOf('claim.js') < html.indexOf('engine.js'), 'claim.js متحمّل بعد المحرك');
ok(/marsadReviewGate/.test(main), 'البوابة مش إعداد في main.js');
ok(/marsad:gate/.test(main) && /gate:\s*\(on\)/.test(pre), 'مفتاح البوابة مش موصول للشاشة');

console.log('marsad-evidence-feed.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
if (fail) process.exit(1);
