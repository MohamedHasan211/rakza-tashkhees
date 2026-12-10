/* اختبار وحدة ملف التدريب: أرقام، وترتيب المسارات، ومنع التسريب في نص العميل. */
const P = require('./_paths');
const path = require('path');
global.window = global.window || {};
try { require(path.join(P.uiDir, 'engine.js')); } catch (e) { console.log('engine not loaded:', e.message); }
require(path.join(P.uiDir, 'rules.js'));
require(path.join(P.uiDir, 'training.js'));
require(path.join(P.uiDir, 'design.js'));
require(path.join(P.uiDir, 'planfile.js'));

var PF = window.RakzaPlanFile, R = window.RakzaRules;
var fails = 0, passes = 0;
function ok(cond, name) { if (cond) { passes++; } else { fails++; console.log('FAIL: ' + name); } }
function eq(a, b, name) { ok(a === b, name + ' (got ' + a + ', want ' + b + ')'); }

var ANSWERS = {
  client_type: 'فريلانسر',
  c_hours_week: '٤ – ٦ ساعات',
  c_session_len: '١٢٠ دقيقة',
  c_time_of_day: 'مسائي',
  c_deadline: 'شهر',
  q_offer_price_vs: 'أغلى',
  q_offer_diff: 1,
  q_offer_sentence: 'بصعوبة',
  q_offer_objection: 'بقلل السعر',
  q_team_who: 'أنا لوحدي',
  q_team_training: 'مرة',
  q_team_measure: 1,
  q_proc_followup_when: 'لما العميل يرد',
  q_proc_followup_who: 'مفيش حد',
  q_proc_win: '١ – ٢',
  q_proc_drop: 'بعد عرض السعر',
  q_proc_file: 'لأ، كله في دماغي'
};

var analysis = R.analyze(ANSWERS, {});
var pf = PF.build(analysis, ANSWERS, { at: '2026-12-10', settings: { money: { traineeHour: 800, trainerCap: 600 } } });
var pfNoMoney = PF.build(analysis, ANSWERS, { at: '2026-12-10' });
ok(pfNoMoney.tracks.every(function(t){ return t.price === null && t.margin === null; }), 'من غير سعر ساعة متحدد: مفيش سعر ولا هامش متحسب');
ok(pfNoMoney.warnings.some(function(w){ return w.code === 'money-unset'; }), 'من غير سعر: تحذير إن الحساب متوقف');
ok(pfNoMoney.deliverable === true, 'ملف من غير سعر لسه قابل للتسليم (السعر مش شرط)');
ok(PF.trackText(pfNoMoney.tracks[0], pfNoMoney).indexOf('جنيه') < 0, 'ملف من غير سعر مفيهوش أي مبلغ');

console.log('verdicts=' + (analysis.verdicts || []).length + ' gaps=' + pf.diagnosis.gaps.length + ' freeHours=' + pf.diagnosis.freeHoursWeek.hours);
console.log('tracks:');
pf.tracks.forEach(function (t) {
  console.log('  ' + t.name + ' | days=' + t.days + ' x ' + t.hoursPerDay + 'h (break ' + t.breakMinutes + 'm) | intensive=' + t.intensiveHours + 'h + follow=' + t.followUp.hours + 'h = ' + t.totalHours + 'h | price=' + t.price + ' | trainerMax=' + t.trainerMaxRate + ' | margin=' + t.margin + ' (' + t.marginPct + '%) | gaps=' + t.gaps);
});

ok(pf.diagnosis.gaps.length >= 3, 'فيه ٣ فجوات على الأقل ليها دليل');
ok(pf.diagnosis.gaps.every(function(g){ return g.evidence; }), 'كل فجوة في الملف ليها دليل');
ok(pf.diagnosis.gapsWithoutEvidence.length > 0, 'الأبعاد من غير دليل متسجلة كملاحظة داخلية');
pf.tracks.forEach(function(t){ ok(t.dims.every(function(d){ return pf.diagnosis.gaps.some(function(g){ return g.dim === d; }); }), t.id + ': مفيش فجوة من غير دليل في المسار'); });
eq(pf.diagnosis.freeHoursWeek.hours, 5, 'الساعات الفاضية من الفورم');
eq(pf.tracks.length, 3, 'تلات مسارات');
ok(pf.tracks[0].price < pf.tracks[1].price && pf.tracks[1].price < pf.tracks[2].price, 'السعر بيزيد مع المسار');
pf.tracks.forEach(function (t) {
  eq(t.price, Math.round(t.totalHours * 800), t.id + ': السعر = ساعات × ٨٠٠');
  eq(t.trainerMaxRate, 600, t.id + ': سقف المدرب ٦٠٠');
  eq(t.margin, t.price - Math.round(t.totalHours * 600), t.id + ': الهامش = السعر - تكلفة المدرب');
  eq(t.dayCalendarHours, t.hoursPerDay + t.breakMinutes / 60, t.id + ': البريك منفصل عن الساعات');
  eq(t.state.length, t.gaps, t.id + ': لكل فجوة حالة قابلة للقياس');
  ok(t.conditions.length === 4, t.id + ': شروط المتدرب أربعة');
  ok(!!t.guarantee.singleCase && t.guarantee.singleCase.indexOf('رد الفلوس') >= 0, t.id + ': ضمانة الحالة الوحيدة فيها رد الفلوس وشيل المدرب');
  ok(!!t.guarantee.switchTrainer && t.guarantee.switchTrainer.indexOf('أول حصة') >= 0, t.id + ': حق تغيير المدرب بعد أول حصة');
  ok(t.followUp.weeks >= 4 && t.followUp.hours > 0, t.id + ': فيه متابعة أسبوعية');
  ok(t.days >= 3 && t.days <= 6, t.id + ': الأيام في المدى المكثف');
});
eq(pf.money.trainerMaxRate, 600, 'الوضع الافتراضي: سقف المدرب ٦٠٠');
ok(pf.money.note.indexOf('قيمة مبدئية') >= 0, 'السعر معلّم إنه قيمة مبدئية');
ok(pfNoMoney.money.note.indexOf('مفيش سعر متحدد') >= 0, 'من غير سعر: النص بيقول مفيش سعر متحدد');
eq(pf.diagnosis.trainerSpec.gender.value, 'مش محدد', 'الجنس مش محدد لما العميل مايطلبش');
ok(pf.diagnosis.trainerSpec.specialty.length > 0, 'فيه تخصص مدرب');
ok(pf.diagnosis.requiredState.text.length > 20, 'الحالة المطلوب الوصول لها مكتوبة');

var req = PF.build(analysis, Object.assign({}, ANSWERS, { c_trainer_temper: 'حازم', c_trainer_style: 'أمثلة من شغلي', c_trainer_gender: 'ست' }), {});
eq(req.diagnosis.trainerSpec.temperament.kind, 'حازم', 'طبع المدرب من إجابة العميل');
eq(req.diagnosis.trainerSpec.gender.value, 'ست', 'جنس المدرب من إجابة العميل');
eq(req.diagnosis.trainerSpec.style, 'أمثلة من شغلي', 'أسلوب المدرب من إجابة العميل');
eq(window.RakzaDesign.govAr(['state', 'days']), 'الحالة النهائية، عدد الأيام', 'أسماء عربية لمفاتيح التحكم');

var half = PF.build(analysis, ANSWERS, { settings: { money: { traineeHour: 800, mode: 'half' } } });
eq(half.tracks[0].trainerMaxRate, 400, 'وضع ٥٠/٥٠: المدرب بياخد ٤٠٠');
eq(half.tracks[0].marginPct, 50, 'وضع ٥٠/٥٠: الهامش ٥٠٪');

var txt = PF.trackText(pf.tracks[0], pf);
ok(txt.indexOf('جنيه') < 0, 'نص العميل مفيهوش أي مبلغ بالجنيه');
ok(txt.indexOf('الهامش') < 0 && txt.indexOf('هامش') < 0, 'نص العميل مفيهوش هامش');
ok(txt.indexOf('السعر') < 0, 'نص العميل مفيهوش سطر سعر خالص (لا رقم ولا وعد بمراجعة)');
ok(txt.indexOf('الضمانة') < 0, 'الضمانة مش في نص العميل لحد ما محمّد يأكد سياستها');
var pfConf = PF.build(analysis, ANSWERS, { at: 'x', settings: { money: { traineeHour: 800, trainerCap: 600, confirmed: true }, guarantee: { what: 'الضمانة المؤكدة من محمّد', retake: 'r', singleCase: 's', switchTrainer: 't', refund: 'f', confirmed: true } } });
ok(PF.trackText(pfConf.tracks[0], pfConf).indexOf('الضمانة المؤكدة من محمّد') >= 0, 'لما محمّد يأكد الضمانة، نصها بيطلع للعميل');
ok(PF.trackText(pfConf.tracks[0], pfConf).indexOf('جنيه') < 0, 'حتى مع تأكيد الضمانة، نص العميل مفيهوش مبالغ');
ok(txt.indexOf('رد الفلوس') < 0 && txt.indexOf('يتشال من قايمة المدربين') < 0, 'علاج الحالة الوحيدة مش في نص العميل');
var htmlClient = PF.toHtml(pf, { clientName: 'عميل' });
ok(htmlClient.indexOf('جنيه') < 0, 'PDF العميل مفيهوش مبالغ');
ok(htmlClient.indexOf('هامش') < 0, 'PDF العميل مفيهوش هامش');
var htmlInt = PF.toHtml(pf, { clientName: 'عميل', mode: 'internal' });
ok(htmlInt.indexOf('هامش إجمالي') >= 0, 'النسخة الداخلية فيها الهامش');
ok(!/q_|rackham|dixon|kalyuga|jordan|baldwin/.test(txt), 'نص العميل مفيهوش أسماء قواعد ولا مصادر');
ok(PF.toText(pf).indexOf('السعر') >= 0 && PF.toText(pf).indexOf('الضمانة') >= 0, 'النص الداخلي فيه السعر والضمانة');
var html = PF.toHtml(pf, { clientName: 'عميل تجريبي' });
eq((html.match(/<h2>/g) || []).length, 3, 'الـ HTML فيه تلات مسارات');
ok(PF.toText(pf).indexOf('هامش إجمالي') >= 0, 'النص الداخلي فيه حساب الهامش الإجمالي');

var a = JSON.stringify(PF.build(analysis, ANSWERS, { at: 'x' }));
var b = JSON.stringify(PF.build(analysis, ANSWERS, { at: 'x' }));
ok(a === b, 'نفس المدخلات = نفس الملف (حتمي)');

var noHours = PF.build(analysis, { q_offer_price_vs: 'أغلى' }, {});
ok(noHours.warnings.some(function (w) { return w.code === 'free-hours-missing'; }), 'الساعات الناقصة بتطلع تحذير');

console.log('\n' + passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
