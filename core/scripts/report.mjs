import fs from 'node:fs';
import { MANAGER, SETTINGS, CASE } from '../src/case-manager.ts';
import {
  scoreCapability, angoffTarget, gapOf, blockingScores, topoOrder, criticalChain, requiredSet,
  planScenarios, effectiveHoursPerCycle, computePlan, measurementError, round1,
} from '../src/core.ts';

const S = SETTINGS;
const E = effectiveHoursPerCycle(S);
const D = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const n = (x, dec = 0) => {
  if (x === null || x === undefined || !isFinite(x)) return '—';
  return (dec ? Number(x).toFixed(dec) : String(Math.round(x))).replace(/\d/g, (d) => D[Number(d)]);
};

/* ---------- الحساب ---------- */
const rows = MANAGER.map((c) => {
  const sc = scoreCapability(c.indicators.map((i) => i.point));
  const t = angoffTarget(c.p, 2, S.floor);
  return { id: c.id, order: c.order, name: c.name, score: sc.score, sum: sc.sum, measured: sc.measured, ok: sc.ok, target: t.target, targetRaw: t.raw, inScope: c.inScope };
});
const gapRows = rows.map((r) => ({ ...r, gap: gapOf(r.score, r.target) }));
const plan = computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: S.transferSessions });
const blockers = blockingScores(gapRows);
const topo = topoOrder(gapRows);
const crit = criticalChain(plan.rows);
const req = requiredSet(gapRows);
const scen = planScenarios(rows, { ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: 1 });
const ME = measurementError({ scores: rows.filter((r) => r.score !== null).map((r) => r.score), r: S.reliabilityR });
const SD = ME.ok ? ME.sd : null;
const sdiff = ME.ok ? ME.sdiff : null;
const rciLimit = ME.ok ? ME.rciThreshold : null;
const atTarget = plan.rows.find((r) => r.sessions === 0 && r.score !== null) || null;
const hoursNeeded = plan.rows.filter((r) => r.sessions !== null && r.sessions > 0).reduce((a, r) => a + (r.hours || 0), 0);
const units = plan.rows.filter((r) => r.sessions);
const totalTrained = units.reduce((a, r) => a + r.sessions, 0);

/* ---------- HTML ---------- */
const cap = (id) => MANAGER.find((c) => c.id === id);
const rowOf = (id) => plan.rows.find((r) => r.id === id);
const unit1Hours = rowOf('c1').sessions * S.sessionMinutes / 60;
const PRICE = { hourly: 400, retake: 0.20, margin: 0.25 };
PRICE.session = Math.round(PRICE.hourly * 1.5 * (1 + PRICE.retake) * (1 + PRICE.margin));
const hoursPerSession = 1.5;

const unitText = {
  c1: ['مخرج الفريق ومعياره', 'تكتبي مخرج الفريق في جملة واحدة، ومعيار «خلص» لثلاثة أنواع تسليم، وتعرضيهم على اللي بياخد الشغل ويعدّلوا فيهم.', 'المخرج مكتوب، وواحد من اللي بياخدوا الشغل قال «ده اللي أنا عايزه» من غير تعديل.'],
  c2: ['قراءة الخمسة', 'لكل واحد في الفريق: مستواه، اللي عايزه بكلامه، قيده، ومين بيوقّع على شغله. وتكتبي الأربعة قبل ما تكلّفي.', 'ورقة لكل واحد، والقيد مكتوب بكلامه هو مش بكلامك.'],
  c3: ['التكليف والمتابعة', 'تكلّفي بمعيار وميعاد في قناة واحدة، وتتابعي بمطلب قرار مش بسؤال عن الأخبار.', '٣ تكليفات ورا بعض من غير ما ترجعي تعمليهم بنفسك.'],
  c6: ['الأرقام والتعديل', 'وقت الدورة، مخرج كل واحد، ونسبة اللي بيرجع. وتغيير خطوة واحدة بناءً على الرقم.', 'سجل شهري موجود، وتغيير واحد متسجل بتاريخه.'],
};

const capRowsHtml = MANAGER.map((c, i) => {
  const r = gapRows[i];
  return `<tr><td class="c">${n(r.order)}</td><td>${r.name}</td><td class="num">${n(r.measured)} من ٥</td><td class="num">${n(r.sum)}</td><td class="num">${r.score === null ? 'مش متقاس' : n(r.score, Number.isInteger(r.score) ? 0 : 1)}</td><td class="num">${n(r.target)}</td><td class="num">${r.gap === null ? '—' : n(r.gap, Number.isInteger(r.gap) ? 0 : 1)}</td></tr>`;
}).join('');

const calcRowsHtml = units.map((r) => {
  const top = S.ceiling - r.score;
  const bottom = S.ceiling - r.target;
  return `<tr><td>${r.name}</td><td class="num">${n(top, Number.isInteger(top) ? 0 : 1)}</td><td class="num">${n(bottom)}</td><td class="num">${n(Math.log(top / bottom), 2)}</td><td class="num">${n(r.hours, 2)}</td><td class="num">${n(r.hours / E, 2)}</td><td class="num strong">${n(r.sessions)}</td></tr>`;
}).join('');

const unitRowsHtml = units.map((r, i) => {
  const u = unitText[r.id] || ['', '', ''];
  return `<tr><td class="c">${n(i + 1)}</td><td><b>${u[0]}</b><div class="sub">${r.name}</div></td><td>${u[1]}</td><td>${u[2]}</td><td class="num strong">${n(r.sessions)}</td></tr>`;
}).join('');

const capBlock = (c) => {
  const r = rowOf(c.id);
  const items = c.indicators.map((ind) => `<li><span class="sc ${ind.point === null ? 'na' : ind.point === 0 ? 'z' : ind.point === 1 ? 'o' : 't'}">${ind.point === null ? '—' : n(ind.point)}</span><span class="it">${ind.text}</span><span class="ev">${ind.evidence}</span></li>`).join('');
  const verdict = r.sessions === null ? 'مفيش درجة: أقل من ٣ مؤشرات عندها دليل.' : r.sessions === 0 ? 'واصلة للهدف: مفيش عليها جلسات.' : `فجوة ${n(r.gap, Number.isInteger(r.gap) ? 0 : 1)} نقطة.`;
  return `<div class="capblock"><div class="caphead"><span class="capnum">${n(c.order)}</span><b>${c.name}</b><span class="capscore">${r.score === null ? 'مش متقاس' : n(r.score, Number.isInteger(r.score) ? 0 : 1)}٪ → ${n(r.target)}٪</span></div><ul class="inds">${items}</ul><div class="verdict">${verdict}</div></div>`;
};
const evidenceBlocks1 = MANAGER.slice(0, 4).map(capBlock).join('');
const evidenceBlocks2 = MANAGER.slice(4).map(capBlock).join('');

const tauPlan = (t) => computePlan({ rows, ceiling: S.ceiling, tau: t, cycleHours: E, transferSessions: 1 });
const tauRows2 = [4, 6, 8].map((t) => tauPlan(t).total);
const sensTotals = [1, 2, 3, 5].map((w) => computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: effectiveHoursPerCycle({ ...S, weeklyHours: w }), transferSessions: 1 }).total);
const sensRows = [1, 2, 3, 5].map((w) => {
  const e = effectiveHoursPerCycle({ ...S, weeklyHours: w });
  const p = computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: e, transferSessions: 1 });
  return `<tr><td class="num">${n(w)} ساعة</td><td class="num">${n(e, 1)}</td><td class="num strong">${n(p.total)}</td></tr>`;
}).join('');

const tauRows = [4, 6, 8].map((t) => {
  const p = computePlan({ rows, ceiling: S.ceiling, tau: t, cycleHours: E, transferSessions: 1 });
  return `<tr><td class="num">${n(t)} ساعة</td><td class="num strong">${n(p.total)}</td></tr>`;
}).join('');

const blocker = blockers[0];
let pageNo = 0;
const pg = (label = 'راكزا · تقرير تدريب') => `<div class="foot"><span>${label}</span><span>${n(++pageNo)}</span></div>`;
const html = `<!doctype html>
<html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">
<title>تقرير تدريب — هالة</title>
<style>
@page { size: A4; margin: 16mm 15mm 14mm; }
* { box-sizing: border-box; }
body { margin:0; font-family:'Noto Naskh Arabic', serif; font-size:10.6pt; line-height:1.75; color:#1b1b1b; background:#fff; }
.page { page-break-after: always; position:relative; min-height:262mm; }
.page:last-child { page-break-after: auto; }
h1,h2,h3,.kufi { font-family:'Noto Kufi Arabic', sans-serif; }
h2 { font-size:14pt; margin:0 0 3mm; font-weight:600; }
h2 .sec { color:#0d5c4a; font-size:11pt; margin-inline-end:3mm; }
h3 { font-size:11pt; margin:6mm 0 2mm; font-weight:600; }
p { margin:0 0 2.6mm; }
.lead { font-size:12pt; line-height:1.85; }
.rule { height:1px; background:#d8d2c8; margin:4mm 0; }
.cover { padding-top:52mm; }
.brand { font-family:'Noto Kufi Arabic'; font-size:11pt; letter-spacing:.06em; color:#0d5c4a; }
.cover h1 { font-size:26pt; line-height:1.35; margin:4mm 0 2mm; font-weight:600; }
.cover .who { font-size:13pt; color:#333; }
.cover .date { font-size:10pt; color:#777; margin-top:2mm; }
.note { border:1px solid #c9c1b4; background:#faf7f1; padding:4mm 5mm; margin:10mm 0 0; font-size:9.8pt; line-height:1.7; }
.note b { color:#0d5c4a; }
.quote { font-size:12.5pt; line-height:1.9; border-inline-start:3px solid #0d5c4a; padding-inline-start:5mm; margin:4mm 0 4mm; }
ul { margin:0 0 3mm; padding-inline-start:6mm; }
li { margin-bottom:1.4mm; }
table { width:100%; border-collapse:collapse; font-family:'Noto Sans Arabic', sans-serif; font-size:9pt; margin:2mm 0 3mm; }
th,td { border-bottom:1px solid #e2ddd4; padding:1.8mm 2mm; text-align:right; vertical-align:top; line-height:1.6; }
th { background:#f6f3ee; font-weight:600; font-size:8.8pt; color:#3a3a3a; }
td.num { font-variant-numeric:tabular-nums; white-space:nowrap; }
td.c { color:#0d5c4a; font-weight:600; }
.strong { font-weight:700; }
.sub { font-size:8pt; color:#777; }
.total { font-size:11pt; margin:3mm 0 0; }
.foot { position:absolute; bottom:0; inset-inline:0; border-top:1px solid #e2ddd4; padding-top:2mm; font-size:8pt; color:#999; display:flex; justify-content:space-between; font-family:'Noto Sans Arabic'; }
.capblock { margin-bottom:4mm; page-break-inside:avoid; }
.caphead { display:flex; align-items:baseline; gap:2mm; border-bottom:1px solid #e2ddd4; padding-bottom:1mm; }
.capnum { color:#0d5c4a; font-family:'Noto Sans Arabic'; font-size:9pt; }
.caphead b { font-family:'Noto Kufi Arabic'; font-size:10pt; font-weight:600; }
.capscore { margin-inline-start:auto; font-family:'Noto Sans Arabic'; font-size:8.6pt; color:#555; }
ul.inds { list-style:none; padding:0; margin:1.5mm 0 0; }
ul.inds li { display:grid; grid-template-columns:6mm 1fr 1.6fr; gap:2mm; font-size:9pt; line-height:1.6; margin-bottom:1.2mm; }
.sc { font-family:'Noto Sans Arabic'; font-size:8pt; width:5mm; height:5mm; display:inline-flex; align-items:center; justify-content:center; border-radius:50%; color:#fff; }
.sc.z { background:#8d3b2f; } .sc.o { background:#b07d2a; } .sc.t { background:#0d5c4a; } .sc.na { background:#b9b3a8; }
.it { }
.ev { color:#555; }
.verdict { font-size:8.8pt; color:#0d5c4a; margin-top:1mm; }
.summary { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6mm; margin:12mm 0 0; border-top:1px solid #d8d2c8; border-bottom:1px solid #d8d2c8; padding:5mm 0; }
.summary div { display:flex; flex-direction:column; gap:1mm; }
.sl { font-size:8.6pt; color:#777; font-family:'Noto Sans Arabic'; }
.sv { font-size:11.5pt; font-weight:600; font-family:'Noto Kufi Arabic'; color:#0d5c4a; }
.big { font-size:15pt; font-family:'Noto Kufi Arabic'; font-weight:600; color:#0d5c4a; }
.two { display:grid; grid-template-columns:1fr 1fr; gap:6mm; }
.small { font-size:9pt; color:#555; }
</style></head><body>

<!-- صفحة ١ -->
<div class="page cover">
  <div class="brand">راكزا</div>
  <h1>تقرير تدريب<br>من القياس للسعر</h1>
  <div class="who">هالة — مسؤولة تسويق اترقّت مديرة لفريق ٥</div>
  <div class="date">١٣ ديسمبر ٢٠٢٦</div>
  <div class="rule"></div>
  <p class="small">الملف ده مش نصيحة. ده قياس لشغلك، وحساب مكتوب، وتوقّع بيتحقق بعده بنفس الورقة.</p>
  <div class="summary">
    <div><span class="sl">الحاجة الواقفة في طريقك</span><span class="sv">مفيش معيار مكتوب للشغل</span></div>
    <div><span class="sl">الطريق</span><span class="sv">${n(plan.total)} جلسة على ${n(units.length)} وحدات</span></div>
    <div><span class="sl">الوحدة الأولى لوحدها</span><span class="sv">${n(rowOf('c1').sessions)} جلسات</span></div>
  </div>
  ${pg()}
</div>

<!-- صفحة ٢ -->
<div class="page">
  <h2><span class="sec">١</span>هدفك بكلامك</h2>
  <p class="lead">«${CASE.narrative}»</p>
  <p>الجملة دي مكتوبة بلفظك، وهي نقطة البداية. اللي بعدها مش موافقة عليها ولا رفض ليها. ده اختبار: هل التوزيع هو الحاجة اللي واقفة في طريقك فعلاً، ولا في حاجة قبله؟</p>
  <div class="rule"></div>
  <h2><span class="sec">٢</span>الحاجة الواحدة اللي واقفة في طريقك</h2>
  <p class="lead">مفيش معيار مكتوب لـ«الشغل خلص». مخرج فريقك مش معرّف، فمفيش حاجة تتسلّم.</p>
  <p>الدليل من شغلك، في آخر ٣ أسابيع:</p>
  <ul>
    <li>سُئلتي ٣ مرات في جلسة واحدة: «مخرج الفريق إيه؟» وطلع ٣ إجابات مختلفة: حملات، محتوى، واللي السيلز عايزه.</li>
    <li>${n(11)} تكليف، ${n(9)} منهم اتقالوا شفهي، من غير شكل مخرج ولا ميعاد.</li>
    <li>${n(7)} من الـ${n(11)} رجعوا يتعملوا تاني.</li>
    <li>${n(4)} منهم عملتيهم انتي بالليل.</li>
    <li>${n(4)} حملات من ${n(7)} اتسلّمت متأخرة.</li>
  </ul>
  <p><b>النتيجة:</b> التوزيع مشكلتك، والدليل بيقول كده. بس التوزيع مش أول حاجة. مش ممكن تسلّمي معيار مش موجود. لو بدأنا بالتوزيع دلوقتي، هتوزّعي شغل من غير معيار، وهيرجع لك تاني بنفس النسبة، وتعمليه انتي تاني بالليل.</p>
  <p class="small">ولو الدليل كان طلع العكس، إن الفريق بيسلّم في الميعاد من غيرك، كان الشغل وقف هنا ومكانش فيه تدريب ولا فلوس.</p>
  <div class="rule"></div>
  <h2><span class="sec">٣</span>اللي هتبقى قادرة عليه</h2>
  <p>ده مش وعد، ده اللي بيتقاس بعد التدريب، على حملة ما اتدربتيش عليها:</p>
  <ul>
    <li>تقولي مخرج الفريق في جملة واحدة، ومعاها معيار مكتوب لـ«خلص»: شكل التسليم، ومين بيعتمد.</li>
    <li>تقيسي كل واحد في الخمسة قبل ما تكلّفي: مستواه، اللي عايزه بكلامه، والقيد اللي عنده، ومين بيوقّع.</li>
    <li>تكلّفي بمعيار وميعاد في قناة واحدة، والمتابعة تطلب قرار مش «إيه الأخبار».</li>
    <li>تعرفي أرقامك: وقت الدورة، مخرج كل واحد، ونسبة اللي بيرجع، وتغيّري خطوة واحدة بناءً عليها.</li>
  </ul>

  ${pg()}
</div>

<!-- صفحة ٣ -->
<div class="page">
  <h2><span class="sec">٤</span>الطريق بالوحدات</h2>
  <table>
    <tr><th style="width:8mm">#</th><th style="width:38mm">الوحدة</th><th>اللي بتعمله على شغلك</th><th style="width:52mm">معيار الخروج</th><th style="width:14mm">جلسات</th></tr>
    ${unitRowsHtml}
    <tr><td class="c">${n(units.length + 1)}</td><td><b>جلسة الانتقال</b><div class="sub">حملة كاملة</div></td><td>حملة جديدة من أولها لآخرها، انتي مش بتنفّذي فيها حاجة.</td><td>تعدّي بنفس الورقة على حملة ما اتدربتيش عليها.</td><td class="num strong">${n(S.transferSessions)}</td></tr>
  </table>
  <p class="total">المجموع <span class="big">${n(plan.total)} جلسة</span>، منها ${n(totalTrained)} للوحدات الأربعة وجلسة انتقال واحدة.</p>
  ${atTarget ? `<p class="small">الوحدة ${n(atTarget.order)} (${atTarget.name}) مش في الطريق: درجتك عليها ${n(atTarget.score, Number.isInteger(atTarget.score) ? 0 : 1)} من ${n(atTarget.target)} المطلوبة، يعني واصلة. ومش هتتدرب عشان ده بالظبط اللي بقى مشكلة: كل ما تعملي شغلهم، الوحدة اللي بعدها بتتأجل.</p>` : ''}
  <p class="small">الوحدة ٤ (قيمة الشغل بالرقم) مفيش عليها درجة، لأن مفيش رقم على مخرج الفريق ولا نقاش ميزانية اتسجل. بتتقاس في أول جلسة، ولو طلعت محتاجة شغل بتضيف ${n(scen.max - scen.min)} جلسات، والمجموع يبقى ${n(scen.max)}.</p>
  <div class="rule"></div>
  <h3>الترتيب مش اختياري</h3>
  <p>${blocker
    ? `القدرات مترتبة: كل قدرة عقدة في خريطة، والسهم معناه إن التانية ما تتعلمش قبل الأولى. الترتيب بيتحسب بخوارزمية كاهن، واللي بيقفل أكتر بيتقدم. على حالتك: <b>${blocker.name}</b> بيقفل ${n(blocker.blockedCount)} قدرات عليهم فجوة مجموعها ${n(blocker.blockedGap, 1)} نقطة، واللي لازم يتحل من الستة ${n(req.ids.length)}. وأطول سلسلة بالجلسات ${crit.chainNames.join('، ')}، مجموعها ${n(crit.sessions)} جلسة.`
    : 'مفيش قدرة واحدة بتقفل اللي بعدها: مفيش فجوة مفتوحة على أي قدرة، فمفيش ترتيب لازم يمشي عليه الشغل. الشغل وقف هنا، ومكانش فيه تدريب ولا فلوس.'}</p>

  ${pg()}
</div>

<!-- صفحة ٤: الوقت + أول الدليل -->
<div class="page">
  <h2><span class="sec">٥</span>وقتك</h2>
  <p>الجلسة ${n(S.sessionMinutes)} دقيقة: من ${n(25)} لـ ${n(30)}٪ نظري، والباقي تنفيذ على شغلك. وبين الجلسات ${n(S.weeklyHours)} ساعات تطبيق في الأسبوع، والجلسة اللي بعدها بتفتح بمراجعة اللي عملتيه.</p>
  <p>الساعات الفعّالة المطلوبة: <b>${n(hoursNeeded, 1)} ساعة</b> على ${n(plan.total)} جلسة، والدورة الواحدة ${n(E, 1)} ساعة فعّالة.</p>
  <div class="two">
    <div>
      <h3>اللي بيقصّر الوقت</h3>
      <table>
        <tr><th style="width:34%">التطبيق في الأسبوع</th><th style="width:38%">ساعات فعّالة للدورة</th><th style="width:28%">الجلسات</th></tr>
        ${sensRows}
      </table>
      <p class="small">اللي بيقصّر الجلسات هو اللي بتعمليه بين الجلسات، مش اللي بتقعديه معايا.</p>
    </div>
    <div>
      <h3>لو ثابت التعلّم مختلف</h3>
      <table>
        <tr><th style="width:55%">ثابت التعلّم</th><th style="width:45%">الجلسات</th></tr>
        ${tauRows}
      </table>
      <p class="small">ثابت التعلّم مش مقاس في أول يوم. بيبدأ ${n(S.tau)} ساعات، وبيتصحح بعد أول قياسين.</p>
    </div>
  </div>
  <p><b>المدى اللي بيتقال:</b> ${n(scen.min)} لـ ${n(scen.max)} جلسة. الأقل هو اللي بيتقال، والأعلى هو اللي بيتحفظ في الضمان.</p>
  <div class="rule"></div>
  <h2><span class="sec">٦</span>الدليل</h2>
  <p>المقياس: ${n(6)} قدرات، كل واحدة ${n(5)} مؤشرات بتتقاس على شغلك. كل مؤشر بياخد ${n(2)} موجودة كاملة، ${n(1)} موجودة ناقصة، ${n(0)} مش موجودة، وشرطة يعني محدش شافها. الدرجة = ${n(100)} × النقاط ÷ (${n(2)} × عدد المؤشرات اللي عندها دليل). والقدرة بتتحسب بس لو ${n(3)} مؤشرات من ${n(5)} عندها دليل.</p>
  <table>
    <tr><th style="width:8mm">#</th><th>القدرة</th><th style="width:20mm">مؤشرات مقاسة</th><th style="width:14mm">النقاط</th><th style="width:18mm">درجتك</th><th style="width:16mm">الهدف</th><th style="width:16mm">الفجوة</th></tr>
    ${capRowsHtml}
  </table>
  <p class="small">الهدف مش رقم مختار: لكل مؤشر بيتحدد احتمال إن واحد واصل للمستوى المطلوب ياخده، والهدف مجموعهم (طريقة أنجوف). والفجوة الفرق بين الاتنين.</p>
  ${pg()}
</div>

<!-- صفحة ٥: الدليل، المؤشرات -->
<div class="page">
  <h2><span class="sec">٦</span>الدليل: كل مؤشر، واللي اتحسب عليه</h2>
  <p class="small">الدائرة على شمال كل مؤشر هي درجته: أخضر ${n(2)}، برتقالي ${n(1)}، أحمر ${n(0)} (النقطة)، رمادي يعني مش متقاس. واللي جنبها الدليل اللي اتحسب عليه، مش رأي.</p>
  ${evidenceBlocks1}
  ${pg()}
</div>

<!-- صفحة ٦: باقي المؤشرات + الترتيب + الحساب + التوقّع -->
<div class="page">
  ${evidenceBlocks2}
  ${plan.unreachable.length ? `<p><b>قدرة مستحيل توصل لهدفها بالسقف الحالي:</b> ${plan.unreachableNames.join('، ')}. هدفها عند ${n(S.ceiling)} أو فوقه، والسقف اللي المقياس بيقيسه ${n(S.ceiling)}. دي مش جلسات ناقصة، دي حاجة لازم تتغير في الهدف أو في السقف قبل ما تتحسب، ومحسوبة في التقدير على إنها لسه مفتوحة.</p>` : ''}
  <h3>من الفجوة لعدد الجلسات</h3>
  <p class="small">الساعات اللازمة = ثابت التعلّم × لوغاريتم (السقف ناقص درجتك) على (السقف ناقص الهدف). ثابت التعلّم ${n(S.tau)} ساعات، والسقف ${n(S.ceiling)}، والدورة الواحدة ${n(E, 1)} ساعة فعّالة: ${n(70)}٪ من الجلسة تنفيذ، زائد ${n(S.weeklyHours)} ساعات تطبيق × ${n(0.5)} جودة التطبيق.</p>
  <table>
    <tr><th>الوحدة</th><th>السقف ناقص درجتك</th><th>السقف ناقص الهدف</th><th>اللوغاريتم</th><th>الساعات</th><th>÷ ${n(E, 1)}</th><th>الجلسات</th></tr>
    ${calcRowsHtml}
  </table>
  <h3>التوقّع قبل أول جلسة</h3>
  <table>
    <tr><th>الوحدة</th><th>على نفس المقياس</th><th>على حملة ما اتدربتيش عليها</th></tr>
    ${units.map((r) => `<tr><td>${r.name}</td><td class="num">${n(r.predicted, 1)}</td><td class="num">${sdiff === null ? '—' : `${n(r.target - sdiff, 1)} أو أكتر`}</td></tr>`).join('')}
  </table>
  <p>${rciLimit === null
    ? 'التحقق: محتاج قياسين على نفس الشغل عشان يتحسب حد التغيّر، ومفيش قياسين متاحين للحالة دي.'
    : `<b>التحقق:</b> أقل فرق يستاهل إننا نعتبره نتيجة = ${n(rciLimit)} نقطة، محسوب من توزيع درجاتك (${n(SD, 1)}) وثبات المقياس (${n(S.reliabilityR, 2)}). كل فجوة مطلوبة فوق الـ${n(rciLimit)}، يعني لو حصلت مش هتبقى صدفة. وبعد آخر جلسة: نفس الورقة على حملة جديدة، والقياس التاني بيصحح ثابت التعلّم نفسه.`}</p>
  ${pg()}
</div>

<!-- صفحة ٨: السعر + القرار -->
<div class="page">
  <h2><span class="sec">٧</span>السعر</h2>
  ${units.length ? `<p>الوحدة الأولى لوحدها: <b>${n(rowOf('c1').sessions)} جلسات</b>، بتقفل فجوة ${n(rowOf('c1').gap)} نقطة، وبتخرج بمعيار مكتوب لمخرج الفريق. تقدر تقف بعدها، وتشوف المعيار شغال ولا لأ، قبل ما تدفع الباقي.</p>` : '<p>مفيش وحدات في الطريق: كل القدرات واصلة لهدفها، فمفيش شغل ولا سعر.</p>'}
  <h3>سعر الجلسة من إيه</h3>
  <p>ساعات المدرب في الجلسة ${n(hoursPerSession, 1)} ساعة: ${n(S.sessionMinutes)} دقيقة جلسة، و${n((hoursPerSession * 60) - S.sessionMinutes)} دقيقة تحضير ومتابعة. بسعر ساعة ${n(PRICE.hourly)} جنيه، تبقى ${n(PRICE.hourly * hoursPerSession)} جنيه. عليها ${n(PRICE.retake * 100)}٪ احتمالية إعادة الجلسة (${n(PRICE.hourly * hoursPerSession * PRICE.retake)} جنيه)، و${n(PRICE.margin * 100)}٪ هامش (${n(PRICE.hourly * hoursPerSession * (1 + PRICE.retake) * PRICE.margin)} جنيه). سعر الجلسة <b>${n(PRICE.session)} جنيه</b>.</p>
  <table>
    <tr><th>الوحدة</th><th style="width:18mm">جلسات</th><th style="width:28mm">السعر</th></tr>
    ${units.map((r) => `<tr><td>${(unitText[r.id] || [r.name])[0]}</td><td class="num">${n(r.sessions)}</td><td class="num strong">${n(r.sessions * PRICE.session)} جنيه</td></tr>`).join('')}
    <tr><td>جلسة الانتقال</td><td class="num">${n(S.transferSessions)}</td><td class="num strong">${n(S.transferSessions * PRICE.session)} جنيه</td></tr>
    <tr><td><b>المجموع</b></td><td class="num"><b>${n(plan.total)}</b></td><td class="num strong">${n(plan.total * PRICE.session)} جنيه</td></tr>
  </table>
  ${units.length ? `<p>الوحدة الأولى <b>${n(rowOf('c1').sessions * PRICE.session)} جنيه</b>. لو كمّلتي بعدها، الباقي ${n((plan.total - rowOf('c1').sessions) * PRICE.session)} جنيه على ${n(plan.total - rowOf('c1').sessions)} جلسة.</p>` : ''}
  <div class="rule"></div>
  <h2><span class="sec">٨</span>قرارك بكرة</h2>
  <p>تلات حاجات تعمليهم بكرة، من غير ما تدفع حاجة:</p>
  <ul>
    <li>اكتبي مخرج الفريق في جملة واحدة، وابعتيها للي بياخد الشغل يسألك: «ده اللي أنا عايزه؟»</li>
    <li>خدي آخر ${n(3)} تكليفات واكتبي لكل واحد: شكل المخرج، الميعاد، والقناة.</li>
    <li>ابدأي سجل بسيط: تاريخ التسليم، تاريخ الاستلام، وهل رجع تاني.</li>
  </ul>
  <p>لو التلاتة دول حصلوا، يبقى عندك أول قياس حقيقي، والرقم اللي فوق يبقى أدق.</p>
  ${pg()}
</div>

</body></html>`;

fs.mkdirSync('/downloads/rakza-report', { recursive: true });
fs.writeFileSync('/downloads/rakza-report/hala.html', html, 'utf8');
console.log('written', html.length, 'bytes');
console.log('total', plan.total, '| range', scen.min, scen.max, '| rci', rciLimit === null ? '—' : round1(rciLimit), '| sd', SD === null ? '—' : round1(SD));
