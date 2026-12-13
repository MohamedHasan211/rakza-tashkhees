import { MANAGER, SETTINGS, CASE } from '../src/case-manager.ts';
import {
  scoreCapability, angoffTarget, gapOf, blockingScores, topoOrder, criticalChain,
  requiredSet, planScenarios, hoursToTarget, effectiveHoursPerCycle, sessionsFor, computePlan,
  predictScore, measurementError, rci, round1,
} from '../src/core.ts';

const S = SETTINGS;
const E = effectiveHoursPerCycle(S);

console.log('=== الحالة:', CASE.name, '|', CASE.role);
console.log('E =', E, '| tau =', S.tau, '| ceiling =', S.ceiling, '| floor =', S.floor);

const rows = MANAGER.map((c) => {
  const sc = scoreCapability(c.indicators.map((i) => i.point));
  const t = angoffTarget(c.p, 2, S.floor);
  return { id: c.id, order: c.order, name: c.name, score: sc.score, raw: sc.raw, sum: sc.sum, measured: sc.measured, ok: sc.ok, target: t.target, targetRaw: t.raw, inScope: c.inScope };
});

console.log('\n=== القياس');
for (const [i, r] of rows.entries()) {
  const c = MANAGER[i];
  console.log(r.order, r.name, '| نقاط', r.sum, 'من', r.measured * 2, '| مقاس', r.measured, '| S', r.score, '| T', r.target, '(أنجوف', r.targetRaw + ')', '| فجوة', gapOf(r.score, r.target));
  for (const ind of c.indicators) console.log('    -', ind.point === null ? '[مش متقاس]' : '[' + ind.point + ']', ind.text);
}

const gapRows = rows.map((r) => ({ ...r, gap: gapOf(r.score, r.target) }));
console.log('\n=== الخريطة');
console.log('الترتيب:', topoOrder(gapRows).order.join(' → '), '| دورة:', topoOrder(gapRows).cycle);
for (const b of blockingScores(gapRows)) console.log('  بيقفل:', b.name, '| فجوة', b.gap, '|', b.blockedCount, 'قدرات |', b.blockedGap, 'نقطة');
const req = requiredSet(gapRows);
console.log('اللي لازم يتحل:', req.names.join(' → '), '(' + req.ids.length + ' من ' + rows.length + ')');

const plan = computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: S.transferSessions });
console.log('\n=== الحساب عند tau =', S.tau);
for (const r of plan.rows) {
  console.log(r.order, r.name, '| S', r.score, '→ T', r.target, '| فجوة', r.gap, '| ساعات', r.hours, '| جلسات', r.sessions, '| متوقع', r.predicted);
}
console.log('المجموع:', plan.total, '| قدرات بتتدرب:', plan.trainedCount);
console.log('أطول سلسلة:', criticalChain(plan.rows).chainNames.join(' → '), '| جلسات', criticalChain(plan.rows).sessions);

console.log('\n=== حساسية tau');
for (const tau of [4, 6, 8]) {
  const p = computePlan({ rows, ceiling: S.ceiling, tau, cycleHours: E, transferSessions: 1 });
  console.log('tau', tau, '→', p.total, '|', p.rows.map((r) => r.sessions).join('/'));
}
console.log('\n=== حساسية التطبيق الأسبوعي (tau=6)');
for (const wk of [1, 2, 3, 5]) {
  const e = effectiveHoursPerCycle({ ...S, weeklyHours: wk });
  const p = computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: e, transferSessions: 1 });
  console.log('تطبيق', wk, '→ E', e, '→', p.total);
}

const sc = planScenarios(rows, { ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: 1 });
console.log('\n=== المدى (القدرة ٤ مش متقاسة)');
for (const x of sc.scenarios) console.log('  ', x.emptyNames.join(' + ') || 'واصلة', '→', x.total);
console.log('المدى:', sc.min, 'لـ', sc.max);

const ME = measurementError({ scores: rows.filter((r) => r.score !== null).map((r) => r.score), r: S.reliabilityR });
const sdiff = ME.ok ? ME.sdiff : null;
const dash = (x) => (x === null || x === undefined ? '—' : round1(x));
console.log('\n=== الثبات');
console.log('SD', dash(ME.ok ? ME.sd : null), '| SEM', dash(ME.ok ? ME.sem : null), '| S_diff', dash(sdiff), '| حد التغيّر', dash(ME.ok ? ME.rciThreshold : null));
for (const r of rows) {
  if (r.score === null) continue;
  const need = r.target - r.score;
  const rc = sdiff === null ? null : rci({ pre: r.score, post: r.target, sdiff });
  console.log('  ', r.name, '| مطلوب', round1(need), '| RCI', rc ? round1(rc.rc) : '—', rc && rc.changed ? '✓' : '✗');
}
console.log('\n=== التوقّع على حالة انتقال (هدف ناقص S_diff)');
for (const r of plan.rows) {
  if (!r.sessions) continue;
  console.log('  ', r.name, '| نفس المقياس', r.predicted, '| حالة جديدة ≥', round1(r.target - sdiff));
}

console.log('\n=== جدول الوحدات');
for (const r of plan.rows) {
  if (!r.sessions) continue;
  console.log('  وحدة', r.order, r.name, '|', r.sessions, 'جلسة |', r.hours, 'ساعة | من', r.score, 'لـ', r.target);
}
