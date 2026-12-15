import { ALNOUR, SETTINGS } from '../src/case-alnour.ts';
import {
  scoreCapability, angoffTarget, gapOf, blockingCapability,
  hoursToTarget, effectiveHoursPerCycle, sessionsFor, predictScore,
  measurementError, rci, recalibrateTau, computePlan, round1,
} from '../src/core.ts';

const S = SETTINGS;
const E = effectiveHoursPerCycle(S);
console.log('=== إعدادات');
console.log('E (ساعات فعّالة في الدورة) =', E);

console.log('\n=== القدرات');
const rows = [];
for (const c of ALNOUR) {
  const sc = scoreCapability(c.indicators.map((i) => i.point));
  const t = angoffTarget(c.p);
  rows.push({
    id: c.id, order: c.order, name: c.name,
    score: sc.score, raw: sc.raw, measured: sc.measured, sum: sc.sum, ok: sc.ok,
    target: t.target, targetRaw: t.raw, floorApplied: t.floorApplied,
    inScope: c.inScope,
  });
  console.log(
    c.order, c.name,
    '| نقاط', sc.sum, 'من', sc.measured * 2, '| مقاس', sc.measured,
    '| S', sc.score, '(خام', sc.raw + ')',
    '| T', t.target, '(أنجوف', t.raw + (t.floorApplied ? ' ← الأرضية حكمت' : '') + ')',
    '| فجوة', gapOf(sc.score, t.target),
  );
}

console.log('\n=== البوابة');
console.log(blockingCapability(rows));

console.log('\n=== الحساب عند τ =', S.tau);
const plan = computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: S.transferSessions });
for (const r of plan.rows) {
  console.log(
    r.order, r.name,
    '| S', r.score, '→ T', r.target,
    '| فجوة', r.gap,
    '| ساعات', r.hours,
    '| جلسات', r.sessions,
    '| متوقع بعدها', r.predicted,
  );
}
console.log('المجموع (مع جلسة انتقال) =', plan.total, '| قدرات بتتدرب =', plan.trainedCount);

console.log('\n=== حساسية τ');
for (const tau of [4, 5, 6, 7, 8, 10, 12]) {
  const p = computePlan({ rows, ceiling: S.ceiling, tau, cycleHours: E, transferSessions: S.transferSessions });
  console.log('τ =', tau, '→ جلسات', p.total, '| تفصيل', p.rows.map((r) => r.sessions).join(' / '));
}

console.log('\n=== حساسية التطبيق الأسبوعي (τ=6)');
for (const wk of [1, 2, 3, 5, 7]) {
  const e = effectiveHoursPerCycle({ ...S, weeklyHours: wk });
  const p = computePlan({ rows, ceiling: S.ceiling, tau: S.tau, cycleHours: e, transferSessions: S.transferSessions });
  console.log('تطبيق', wk, 'ساعة/أسبوع → E', e, '→ جلسات', p.total);
}

console.log('\n=== لو القدرتين اللي ماتقاسوش طلعوا فاضيين (S=0)');
const worst = rows.map((r) => (r.score === null ? { ...r, score: 0 } : r));
const pw = computePlan({ rows: worst, ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: S.transferSessions });
console.log('جلسات', pw.total, '| تفصيل', pw.rows.map((r) => r.name + ':' + r.sessions).join(' / '));

console.log('\n=== الثبات والفرق اللي يستاهل');
const scored = rows.filter((r) => r.score !== null);
const ME = measurementError({ scores: scored.map((r) => r.score), r: S.reliabilityR });
const sdiff = ME.ok ? ME.sdiff : null;
const dash = (x) => (x === null || x === undefined ? '—' : round1(x));
console.log('SD للدرجات المقاسة =', dash(ME.ok ? ME.sd : null), '| r =', S.reliabilityR, '| SEM =', dash(ME.ok ? ME.sem : null), '| S_diff =', dash(sdiff), '| حد التغيّر =', dash(ME.ok ? ME.rciThreshold : null));
for (const r of scored) {
  const rc = sdiff === null ? null : rci({ pre: r.score, post: r.target, sdiff });
  console.log('  ', r.name, 'التغيّر المطلوب', round1(r.target - r.score), '| RCI', rc ? round1(rc.rc) : '—', rc && rc.changed ? '✓ يستاهل' : '✗ جوه الضجيج');
}

console.log('\n=== التوقّع على حالة انتقال');
for (const r of plan.rows) {
  if (r.sessions === null || r.sessions === 0) continue;
  console.log('  ', r.name, '| نفس المقياس:', r.predicted, '(الهدف', r.target + ')', '| حالة جديدة: ≥', round1(r.target - sdiff));
}

console.log('\n=== إعادة المعايرة (مثال: قدرة ١، ٤ جلسات = ٨٫٨ ساعة، الدرجة طلعت ٦٠)');
console.log('τ الجديد =', recalibrateTau({ score0: 10, score1: 60, ceiling: S.ceiling, hoursUsed: round1(4 * E) }));

console.log('\n=== جدول الورق: جلسات عند τ=6 و E=2.2');
const Ts = [70, 80, 85];
console.log('S\\T', Ts.join('\t'));
for (let s = 0; s <= 80; s += 10) {
  const cells = Ts.map((t) => sessionsFor({ hours: hoursToTarget({ score: s, target: t, ceiling: S.ceiling, tau: S.tau }), cycleHours: E }));
  console.log(s, '\t', cells.join('\t'));
}

console.log('\n=== فجوة أكبر = جلسات أكتر (T=80, τ=6)');
for (const s of [0, 20, 40, 60, 75]) {
  const h = hoursToTarget({ score: s, target: 80, ceiling: S.ceiling, tau: S.tau });
  console.log('S', s, 'فجوة', 80 - s, 'ساعات', h, 'جلسات', sessionsFor({ hours: h, cycleHours: E }));
}

/* ---------- الخريطة ---------- */
import { PREREQUISITES, topoOrder, blockingScores, criticalChain, requiredSet, planScenarios, reachableFrom, graphOf } from '../src/core.ts';

console.log('\n=== الخريطة: الحروف');
for (const e of PREREQUISITES) console.log(' ', e.from, '→', e.to, '|', e.basis);

const gapRows = rows.map((r) => ({ ...r, gap: gapOf(r.score, r.target) }));
const { adj } = graphOf(rows.map((r) => r.id));
console.log('\n=== اللي بيقفل أكتر (وصول في الرسم)');
for (const b of blockingScores(gapRows)) {
  console.log(' ', b.name, '| فجوة', b.gap, '| بيقفل', b.blockedCount, 'قدرات | مجموع فجواتهم', b.blockedGap, '|', b.blockedNames.join(', ') || '—');
}
console.log('c1 بيوصل لكل:', [...reachableFrom('c1', adj)].join(', '));

const topo = topoOrder(gapRows);
console.log('\n=== الترتيب (كاهن) دورات:', topo.cycle, '|', topo.order.join(' → '));
console.log('أسماء:', topo.order.map((id) => rows.find((r) => r.id === id).name).join(' → '));

console.log('\n=== أطول سلسلة بالجلسات (τ=6)');
const cc = criticalChain(plan.rows);
console.log(' ', cc.chainNames.join(' → '), '| جلسات', cc.sessions);

const req = requiredSet(gapRows);
console.log('\n=== اللي لازم يتحل:', req.names.join(' → '));

console.log('\n=== كل احتمالات اللي مش متقاس');
const sc = planScenarios(rows, { ceiling: S.ceiling, tau: S.tau, cycleHours: E, transferSessions: S.transferSessions });
for (const x of sc.scenarios) console.log('  فاضي:', x.emptyNames.join(' + ') || 'لا شيء', '→', x.total, 'جلسة');
console.log('المدى:', sc.min, 'لـ', sc.max, '| الأقصى لما:', sc.maxCase.emptyNames.join(' + '));
