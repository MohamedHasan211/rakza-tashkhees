/* marsad-page-empty.test.js — الصفحة اللي اتقرت ومفيش فيها حاجة تتقرا ليها حالة لوحدها.

   شكوى محمد (٢٩ ديسمبر): «مرصد مش شغال» و«راكزا مجرد تمبلت». بعد ما النص بقى مادة
   في الطابور، فضل في مرصد مكان واحد بيكدب: صفحة بترجّع 200 وفيها كلمتين (قايمة
   تنقّل، صفحة فاضية، صفحة استنى) ومالهاش ميديا ولا فيد. الكود الحالي بيحسبها
   «الصفحة كلها سكربت» (looksScriptOnly = نص ظاهر أقل من ١٢٠ حرف)، فالسطر بيقول
   للمستخدم إن الصفحة سكربت — وده مش صحيح، والصفحة بتتقفل بعد ٣ محاولات تحت نفس
   السبب الغلط. والحالة التانية الأسوأ: لو اتسجلت «نجحت» فده علامة خضرا ومفيش وراها
   حاجة، وده بالظبط اللي خلّاه يقول إن الأداة تمبلت.

   الاختبار ده بيتطلب: الصفحة دي تاخد حالة 'empty' بجملتها («اتقرت ومفيش فيها حاجة
   تتقرا») في السجل وفي الشاشة وفي سطر المحاولة في اللوج، وما تتعدّش نجاح ولا فشل.
   وبيتأكد إن اللي فعلاً سكربت فضل مرفوض، وإن اللي فيه نص حقيقي فضل ناجح. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const PATHS = require('./_paths');
const { createSources } = require(path.join(PATHS.marsadDir, 'sources.js'));
const { Store } = require(path.join(PATHS.marsadDir, 'store.js'));
const view = require(path.join(PATHS.marsadDir, 'view.js'));

const SENTENCE = 'اتقرت ومفيش فيها حاجة تتقرا';

let n = 0, fail = 0;
function ok(c, m) { if (c) n++; else { fail++; console.log('FAIL: ' + m); } }

/* صفحة حقيقية بكلمتين: قايمة تنقّل، مفيش فيها فقرة، مفيش ميديا، مفيش فيد.
   النص الظاهر ~٣٣ حرف: أطول من «مفيش كلام خالص» وأقصر من حد القراية. */
const THIN = '<html><body><nav>الرئيسية · من نحن · تواصل معنا</nav></body></html>';
/* صفحة سكربت فعلاً: مفيش ولا كلمة ظاهرة */
const SCRIPT_ONLY = '<html><body><div id="root"></div><script>var a=1;</script></body></html>';
/* صفحة فيها نص يتقرا */
const REAL = '<html><body><article><p>المتدرّب بيقول إنه بيلخبط وهو بيشرح الفكرة للفريق، وده بيحصل بعد أول سؤال من حد في الفريق. ' +
  'لما بيتسأل سؤال في نص الشرح بيرجع للنقطة الأولى ويبدأ من جديد، واللي بيسمعه بيحس إن الكلام اتلخبط.</p></article></body></html>';

function fixture(html, url) {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-empty-'));
  const root = path.join(t, 'marsad-data', 'rakza');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(t, 'marsad'), { recursive: true });
  fs.writeFileSync(path.join(t, 'marsad', 'role.json'), JSON.stringify({
    name: 'rakza', storage: '../marsad-data/rakza', browserProfile: '../marsad-browser/rakza',
    collectors: ['web', 'books'], measures: []
  }));
  const u = url || 'https://example.org/thin';
  fs.writeFileSync(path.join(root, 'collector.json'), JSON.stringify({
    sources: [{ url: u, kind: 'page', state: 'new', reason: '', lastFetchAt: null, items: 0, collected: 0, title: '', addedAt: new Date().toISOString() }],
    requests: []
  }));
  return {
    t: t, root: root, url: u,
    get: async function () {
      return { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, contentType: 'text/html', body: Buffer.from(html, 'utf8'), finalUrl: u };
    }
  };
}

function rec(root, url) {
  const d = JSON.parse(fs.readFileSync(path.join(root, 'collector.json'), 'utf8'));
  return (d.sources || []).filter(function (s) { return s.url === url; })[0] || null;
}

async function main() {
  /* ---------- ١) 200 + كلمتين = «اتقرت ومفيش فيها حاجة تتقرا» ---------- */
  const a = fixture(THIN);
  const lines = [];
  const srcA = createSources({ root: a.root, get: a.get, log: function (l) { lines.push(l); } });
  const sum = await srcA.cycle({});

  const r = rec(a.root, a.url) || {};
  ok(r.state === 'empty', 'الصفحة الفاضية اتسجلت «' + r.state + '» مش empty');
  ok(String(r.reason || '') === SENTENCE, 'سبب الحالة مش جملة «' + SENTENCE + '»: ' + r.reason);
  const att = r.lastAttempt || {};
  ok(att.code === 'EMPTY', 'كود المحاولة مش EMPTY: ' + att.code);
  ok(att.empty === true, 'المحاولة مش معلّمة empty');
  ok(att.ok === true, 'المحاولة مش مسجلة إنها قرأت الصفحة فعلاً (ok=' + att.ok + ')');
  ok(att.status === 200, 'حالة الموقع مش متسجلة: ' + att.status);
  ok(String(att.why || '') === SENTENCE, 'المحاولة مابتقولش نفس الجملة: ' + att.why);

  /* مفيش شغلانة ولا ملف: الصفحة دي فعلاً مفيهاش حاجة */
  const jobs = new Store(a.root).queue().jobs || [];
  ok(jobs.length === 0, 'صفحة فاضية عملت شغلانة (' + jobs.length + ')');

  /* السجل بيقول نفس اللي الشاشة بتقوله */
  const fa = lines.filter(function (l) { return l && l.event === 'fetch-attempt' && l.url === a.url; });
  ok(fa.length === 1, 'مفيش سطر محاولة واحد للصفحة في اللوج (' + fa.length + ')');
  ok(fa.length && String(fa[0].why || '') === SENTENCE, 'سطر المحاولة مابيقولش الجملة: ' + (fa[0] && fa[0].why));
  ok(fa.length && fa[0].code === 'EMPTY', 'سطر المحاولة مش فيه الكود: ' + (fa[0] && fa[0].code));

  /* مش فشل: الفشل في العدّاد معناه إن الموقع اتكسر، والموقع رد 200 */
  ok(sum.failed === 0, 'الصفحة الفاضية اتحسبت فشل في الدورة: ' + sum.failed);

  /* ---------- ٢) الشاشة: الحالة والجملة والعدّاد ---------- */
  const rep = view.sourceReport(a.root, r, Date.now());
  ok(rep.state === 'empty', 'الشاشة بتقول «' + rep.state + '» مش empty');
  ok(rep.word === SENTENCE, 'كلمة الصف مش الجملة: ' + rep.word);
  ok(rep.tone === 'neutral', 'لون الصف ' + rep.tone + ' — ده مش عطل أحمر ولا علامة خضرا');
  ok(rep.why === SENTENCE, 'تفصيل الصف مش الجملة: ' + rep.why);
  ok(rep.at && rep.at === att.at, 'وقت الصف مش وقت المحاولة نفسها');

  const sv = view.sourcesView({ root: a.root, now: Date.now() });
  ok(sv.summary.empty === 1, 'العدّاد مافيهوش خانة للصفحة الفاضية: ' + JSON.stringify(sv.summary));
  ok(sv.summary.ok === 0, 'الصفحة الفاضية اتحسبت «نجحت» في العدّاد');
  ok(sv.summary.never === 0, 'الصفحة الفاضية اتحسبت «لسه ما اتحاولتش»');
  ok(sv.summary.partitioned === true, 'مجموع العدّادات مش مساوي عدد المصادر: ' + JSON.stringify(sv.summary));
  ok(new RegExp('اتقرت ومفيش فيها حاجة').test(String(sv.header || '')), 'سطر العدّادات مابيذكرش الحالة: ' + sv.header);

  /* ---------- ٣) اللي سكربت فعلاً فضل مرفوض، ومش بيتقال عليه «اتقرت» ---------- */
  const b = fixture(SCRIPT_ONLY, 'https://example.org/js');
  const srcB = createSources({ root: b.root, get: b.get, log: function () {} });
  await srcB.cycle({});
  const rb = rec(b.root, b.url) || {};
  ok(rb.state === 'refused', 'صفحة السكربت اتسجلت «' + rb.state + '» مش refused');
  ok(String((rb.lastAttempt || {}).code || '') === 'SCRIPTONLY', 'صفحة السكربت مافيهاش كود SCRIPTONLY: ' + (rb.lastAttempt || {}).code);
  ok(String(rb.reason || '').indexOf('سكربت') >= 0, 'سبب صفحة السكربت مابقاش يذكر السكربت: ' + rb.reason);

  /* ---------- ٤) اللي فيه نص حقيقي فضل ناجح وعمل شغلانة ---------- */
  const c = fixture(REAL, 'https://example.org/real');
  const srcC = createSources({ root: c.root, get: c.get, log: function () {} });
  await srcC.cycle({});
  const rc = rec(c.root, c.url) || {};
  ok(rc.state === 'ok', 'صفحة فيها نص اتسجلت «' + rc.state + '» مش ok');
  const jobsC = (new Store(c.root).queue().jobs || []).filter(function (j) { return j.kind === 'book'; });
  ok(jobsC.length === 1, 'صفحة فيها نص ماعملتش شغلانة واحدة (' + jobsC.length + ')');

  console.log('marsad-page-empty.test.js: ' + n + ' تحقق' + (fail ? ' · فشل ' + fail : ''));
  if (fail) process.exit(1);
}

main().catch(function (e) { console.log('FAIL: ' + (e && e.message)); process.exit(1); });
