import React, { useMemo, useState } from 'react';
import {
    Callout, Caption, Closing, Facts, FileCard, Group, Header, KeySentence, Link, NavLink,
    Paragraph, Route, Routes, Row, Rows, Table, TextField, TextLink, Heading,
} from '@instinct/files';
import { ALNOUR, CASE, SETTINGS } from './case-alnour';
import {
    CAPABILITIES, INDICATORS, PREREQUISITES, angoffTarget, blockingCapability, computePlan,
    criticalChain, effectiveHoursPerCycle, hoursToTarget, planScenarios, requiredSet, scoreCapability,
    sessionsFor, topoOrder,
} from './core';

const DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
function ar(n: number | null | undefined, dec = 0): string {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    const s = dec > 0 ? n.toFixed(dec) : String(Math.round(n));
    return s.replace(/\d/g, (d) => DIGITS[Number(d)]);
}
function arNum(n: number | null | undefined): string {
    if (n === null || n === undefined || !isFinite(n)) return '—';
    return Number.isInteger(n) ? ar(n) : ar(n, 1);
}
function digits(s: string): string {
    return String(s).replace(/\d/g, (d) => DIGITS[Number(d)]);
}
function num(s: string, fallback: number): number {
    const t = String(s).trim();
    if (t === '') return fallback;
    const v = Number(t.replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d))));
    return Number.isFinite(v) ? v : fallback;
}
function onText(fn: (v: string) => void) {
    return (v: any) => fn(typeof v === 'string' ? v : (v?.currentTarget?.value ?? v?.target?.value ?? ''));
}

const E0 = effectiveHoursPerCycle(SETTINGS);

const initialRows = ALNOUR.map((c) => {
    const sc = scoreCapability(c.indicators.map((i) => i.point));
    const t = angoffTarget(c.p, 2, SETTINGS.floor);
    return { id: c.id, score: sc.ok ? String(sc.score) : '', target: String(t.target) };
});

type CalcRow = { id: string; score: string; target: string };

function Calculator() {
    const [rows, setRows] = useState<CalcRow[]>(initialRows);
    const [tau, setTau] = useState(String(SETTINGS.tau));
    const [weekly, setWeekly] = useState(String(SETTINGS.weeklyHours));
    const [ceiling, setCeiling] = useState(String(SETTINGS.ceiling));
    const [floor, setFloor] = useState(String(SETTINGS.floor));
    const [minutes, setMinutes] = useState(String(SETTINGS.sessionMinutes));
    const [quality, setQuality] = useState(String(SETTINGS.applicationFactor));

    const cycle = effectiveHoursPerCycle({
        sessionMinutes: num(minutes, 60),
        handsOnShare: SETTINGS.handsOnShare,
        weeklyHours: num(weekly, 3),
        applicationFactor: num(quality, 0.5),
    });
    const tauN = num(tau, 6);
    const ceilN = num(ceiling, 95);

    const planRows = useMemo(() => ALNOUR.map((c, i) => ({
        id: c.id, order: c.order, name: c.name,
        score: rows[i].score.trim() === '' ? null : num(rows[i].score, 0),
        target: num(rows[i].target, 0),
        inScope: true,
    })), [rows]);

    const plan = useMemo(() => computePlan({
        rows: planRows, ceiling: ceilN, tau: tauN, cycleHours: cycle,
        transferSessions: SETTINGS.transferSessions,
    }), [planRows, tauN, ceilN, cycle]);

    /* الخريطة: الرسم نفسه، واللي بيقفل أكتر، والترتيب، وأطول سلسلة، ومدى الاحتمالات */
    const map = useMemo(() => {
        const rowsWithGap = plan.rows;
        const nameOf = (id: string) => plan.rows.find((r) => r.id === id)?.name || id;
        const order = topoOrder(rowsWithGap);
        return {
            blocker: blockingCapability(rowsWithGap),
            orderNames: order.order.map(nameOf),
            cycle: order.cycle,
            critical: criticalChain(rowsWithGap),
            required: requiredSet(rowsWithGap),
            scenarios: planScenarios(planRows, { ceiling: ceilN, tau: tauN, cycleHours: cycle, transferSessions: SETTINGS.transferSessions }),
            nameOf,
        };
    }, [plan, planRows, tauN, ceilN, cycle]);

    /* نفس الحساب بمدخل مختلف: سطر الحساسية بيستخدمه عشان الأرقام تتحرك مع التغيير */
    const sens = (opts: { tau?: number; weekly?: number; zero?: boolean }) => {
        const cyc = opts.weekly === undefined ? cycle : effectiveHoursPerCycle({
            sessionMinutes: num(minutes, 60), handsOnShare: SETTINGS.handsOnShare,
            weeklyHours: opts.weekly, applicationFactor: num(quality, 0.5),
        });
        const rs = ALNOUR.map((c, i) => ({
            id: c.id, order: c.order, name: c.name,
            score: opts.zero && rows[i].score.trim() === '' ? 0 : (rows[i].score.trim() === '' ? null : num(rows[i].score, 0)),
            target: num(rows[i].target, 0), inScope: true,
        }));
        return computePlan({ rows: rs, ceiling: ceilN, tau: opts.tau ?? tauN, cycleHours: cyc, transferSessions: SETTINGS.transferSessions }).total;
    };

    const set = (i: number, key: 'score' | 'target', v: string) =>
        setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
    const setFloorValue = (v: string) => {
        setFloor(v);
        const f = num(v, 70);
        setRows((prev) => prev.map((r, i) => ({ ...r, target: String(angoffTarget(ALNOUR[i].p, 2, f).target) })));
    };

    return <>
        <Facts items={[
            { label: 'ساعات فعّالة في الدورة', value: `${ar(cycle, 1)} ساعة` },
            { label: 'ثابت التعلّم', value: `${ar(tauN)} ساعة` },
            { label: 'أرضية الإتقان', value: `${ar(num(floor, 70))} بالمئة` },
            { label: 'السقف العملي', value: `${ar(ceilN)} بالمئة` },
        ]} />
        <Caption>الساعات الفعّالة = الجزء العملي من الجلسة (٧٠ بالمئة منها) + التطبيق الأسبوعي × جودة التطبيق.</Caption>

        <div className="rk-fields">
            <TextField label="ثابت التعلّم بالساعات" value={digits(tau)} onChange={onText(setTau)} />
            <TextField label="تطبيق أسبوعي" value={digits(weekly)} onChange={onText(setWeekly)} />
            <TextField label="دقايق الجلسة" value={digits(minutes)} onChange={onText(setMinutes)} />
            <TextField label="جودة التطبيق" value={digits(quality)} onChange={onText(setQuality)} />
            <TextField label="السقف" value={digits(ceiling)} onChange={onText(setCeiling)} />
            <TextField label="الأرضية" value={digits(floor)} onChange={onText(setFloorValue)} />
        </div>

        <Caption>سيب درجة القدرة فاضية لو مش متقاس. الدرجة بتتكتب من الورقة، والهدف من أحكامك.</Caption>

        <div className="rk-rows">
            {plan.rows.map((r, i) => {
                const sc = scoreCapability(ALNOUR[i].indicators.map((x) => x.point));
                const measuredLine = sc.ok
                    ? `${ar(sc.sum)} نقطة من ${ar(sc.measured * 2)} (${ar(sc.measured)} مؤشر مقاس من ٥) ← ${ar(sc.score as number, Number.isInteger(sc.score) ? 0 : 1)} بالمئة`
                    : `${ar(sc.sum)} نقطة من ${ar(sc.measured * 2)}، بس ${ar(sc.measured)} مؤشر مقاس من ٥: أقل من الحد، فمفيش درجة`;
                let calcLine = '';
                if (r.score === null) {
                    calcLine = 'مفيش رقم: جلسة قياس الأول.';
                } else if (r.sessions === null) {
                    calcLine = 'الهدف فوق السقف: الرقم مش قابل للتحقيق على المقياس ده.';
                } else if (r.sessions === 0) {
                    calcLine = 'درجته فوق الهدف: مفيش جلسات.';
                } else {
                    const top = ceilN - (r.score as number);
                    const bottom = ceilN - (r.target as number);
                    calcLine = `فجوة ${ar(r.gap as number)}. السقف ناقص درجته ${ar(top)}, وناقص الهدف ${ar(bottom)}, ولوغاريتم ${ar(top)} على ${ar(bottom)} = ${ar(Math.log(top / bottom), 2)}. في ${ar(tauN)} ساعات = ${ar(r.hours as number, 2)} ساعة, على ${ar(cycle, 1)} = ${ar((r.hours as number) / cycle, 2)}, يعني ${ar(r.sessions)} جلسة. متوقع بعدها ${ar(r.predicted as number, 1)} والهدف ${ar(r.target as number)}.`;
                }
                return <div className="rk-row" key={r.id}>
                    <div className="rk-row-head"><span className="rk-num">{ar(i + 1)}</span>{r.name}</div>
                    <div className="rk-fields rk-fields-2">
                        <TextField label="درجته دلوقتي" value={digits(rows[i].score)} onChange={onText((v) => set(i, 'score', v))} />
                        <TextField label="الهدف" value={digits(rows[i].target)} onChange={onText((v) => set(i, 'target', v))} />
                    </div>
                    <div className="rk-out">{measuredLine}</div>
                    <div className="rk-out">{calcLine}</div>
                </div>;
            })}
        </div>

        <KeySentence>{plan.trainedCount
            ? `${ar(plan.total)} جلسة: ${ar(plan.total - SETTINGS.transferSessions)} للقدرات اللي عليها فجوة، وجلسة انتقال واحدة على حالة ما اتدربش عليها.`
            : 'مفيش فجوة على أي قدرة مقاسة: مفيش تدريب.'}</KeySentence>
        {plan.gate
            ? <Paragraph>البوابة <bdi>{plan.gate.name}</bdi>: أول قدرة عليها فجوة، وفي الرسم بيوصل منها لـ {ar(plan.gate.downstreamCount)} قدرات عليهم فجوة، مجموع فجواتهم {arNum(plan.gate.downstreamGaps)} نقطة. التدريب يمشي بالترتيب ده، مش باللي شكله أسهل.</Paragraph>
            : null}

        <Heading sub="كل قدرة عقدة، وكل سهم شرط: التانية ما تتعلمش قبل الأولى">الخريطة</Heading>
        <Rows>
            {PREREQUISITES.map((e) => <Row key={e.from + e.to} name={`${map.nameOf(e.from)} ← ${map.nameOf(e.to)}`} detail={e.basis} />)}
        </Rows>
        <Paragraph>الترتيب من خوارزمية كاهن: كل مرة بتاخد القدرة اللي مفيش قبلها حاجة ناقصة، ولما أكتر من واحدة تبقى متاحة بتاخد اللي بتقفل أكتر، وبعدها الأقدم في الترتيب. الناتج: {map.orderNames.join('، ')}. {map.cycle ? 'في دورة في الرسم: الترتيب مش ممكن.' : 'مفيش دورة في الرسم، فالترتيب موجود دايماً.'} واللي لازم يتحل عشان الهدف: {map.required.names.join('، ')}، {ar(map.required.names.length)} من {ar(map.orderNames.length)}.</Paragraph>
        <Paragraph>اللي بيقفل أكتر محسوب بالوصول من كل عقدة لكل اللي بعدها: {map.blocker ? `${map.blocker.name} بيقفل ${ar(map.blocker.downstreamCount)} قدرات عليهم فجوة مجموعها ${arNum(map.blocker.downstreamGaps)} نقطة.` : 'مفيش قدرة عليها فجوة.'}</Paragraph>
        <Paragraph>أطول سلسلة بالجلسات: {map.critical.chainNames.join('، ')}، ومجموعها {ar(map.critical.sessions)} جلسة. دي السلسلة اللي لو اتأخرت فيها، كل اللي بعدها بيتأخر.</Paragraph>
        <Paragraph>المدى {ar(map.scenarios.min)} لـ {ar(map.scenarios.max)} جلسة، ومعمول بعدّ كل احتمالات القدرات اللي مش متقاسة: {map.scenarios.scenarios.map((x) => `${x.emptyNames.length === 0 ? 'الاتنين واصلين' : x.emptyNames.length === 1 ? `${x.emptyNames[0]} فاضية` : `${x.emptyNames.join(' و')} فاضيين`} ${ar(x.total)}`).join('، ')}. أقل احتمال هو الرقم اللي بيتقال، وأقصى احتمال هو اللي بيتحفظ في الضمان.</Paragraph>
        <Caption>الرسم: عقد وحروف. الوصول بالبحث بالعرض، الترتيب بخوارزمية كاهن، أطول سلسلة ببرمجة ديناميكية على رسم بدون دورات، والمدى بعدّ كل احتمالات القدرات اللي مش متقاسة.</Caption>
        <Callout title="حساسية الرقم" tone="note">
            ثابت التعلّم من ٤ لـ ٨ ساعات: من {ar(sens({ tau: 4 }))} لـ {ar(sens({ tau: 8 }))} جلسة. التطبيق الأسبوعي من ساعة لـ ٥ ساعات: من {ar(sens({ weekly: 1 }))} لـ {ar(sens({ weekly: 5 }))}. القدرتين اللي ماتقاسوش لو طلعوا فاضيين: {ar(map.scenarios.max)} بدل {ar(map.scenarios.min)}. الرقم مش ثابت، واللي بيحركه مكتوب فوق.
        </Callout>
    </>;
}

function Prediction() {
    const rows = ALNOUR.map((c) => {
        const sc = scoreCapability(c.indicators.map((i) => i.point));
        const t = angoffTarget(c.p, 2, SETTINGS.floor);
        return { id: c.id, order: c.order, name: c.name, score: sc.score, target: t.target, inScope: true };
    });
    const plan = computePlan({ rows, ceiling: SETTINGS.ceiling, tau: SETTINGS.tau, cycleHours: E0, transferSessions: SETTINGS.transferSessions });
    const measured = rows.filter((r) => r.score !== null).map((r) => r.score as number);
    const mean = measured.reduce((a, b) => a + b, 0) / measured.length;
    const sd = Math.sqrt(measured.reduce((a, b) => a + (b - mean) ** 2, 0) / (measured.length - 1));
    const sem = sd * Math.sqrt(1 - SETTINGS.reliabilityR);
    const sdiff = Math.SQRT2 * sem;
    const limit = 1.96 * sdiff;

    return <>
        <Paragraph>التوقّع بيتكتب قبل أول جلسة، وبيتحقق بعده بنفس الورقة. شرطين لازم يعدّوا، ولو واحد ما عدّاش يبقى الضمان ما اتحققش.</Paragraph>
        <Rows>
            {plan.rows.filter((r) => r.sessions !== null && r.sessions > 0).map((r) => <Row
                key={r.id}
                number={r.order}
                name={r.name}
                detail={`على نفس المقياس ${ar(r.predicted as number, 1)} مقابل هدف ${ar(r.target as number)}، وعلى حالة جديدة ${ar((r.target as number) - sdiff, 1)} أو أكتر`}
                value={`${ar(r.sessions)} جلسة`}
            />)}
        </Rows>
        <Facts items={[
            { label: 'توزيع الدرجات المقاسة', value: ar(sd, 1) },
            { label: 'ثبات المقياس', value: `${ar(SETTINGS.reliabilityR, 2)} مثال` },
            { label: 'خطأ القياس', value: ar(sem, 1) },
            { label: 'أقل فرق يستاهل', value: `${ar(limit)} نقطة` },
        ]} />
        <Caption>خطأ القياس = توزيع الدرجات × جذر (١ ناقص ثبات المقياس). وأقل فرق يستاهل = ١.٩٦ × جذر ٢ × خطأ القياس. الطريقة من جاكوبسون وترواكس ١٩٩١.</Caption>
        <Paragraph>يعني بعد آخر جلسة: الدرجة على نفس المقياس تعدّي الهدف، والفرق بين أول قياس وآخر قياس يعدّي {ar(limit)} نقطة. وعلى حالة ما اتدربش عليها، الدرجة تعدّي هدفها ناقص {ar(sdiff, 1)}.</Paragraph>

        <Heading sub="بعد أول قياسين">المعايرة: الرقم بيصحح نفسه</Heading>
        <Paragraph>لو قدرة تحديد ما يقدمه طلعت ٦٠ بعد ٤ جلسات (٨.٨ ساعة فعّالة) بدل ٨٥.٦ اللي اتوقعت، يبقى ثابت التعلّم الحقيقي = ٨.٨ مقسومة على لوغاريتم ٨٥ على ٣٥ = ٩.٩ ساعة، مش ٦. والباقي للهدف = ٩.٩ في لوغاريتم ٣٥ على ١٠ = ١٢.٤ ساعة، يعني ٦ جلسات زيادة مش ٢.</Paragraph>
        <Callout title="اللي مش في الحساب" tone="note">
            التدريب مش هو كل الفرق. في مراجعة على ٨٨ دراسة، التدريب المتعمّد فسّر ٢٦ بالمئة من الفرق في الألعاب، و٢١ في الموسيقى، و١٨ في الرياضة، و٤ في التعليم، وأقل من ١ في المهن. عشان كده الرقم بيتقال كمدى وبيتحقق، مش وعد.
        </Callout>
    </>;
}

function Sources() {
    return <>
        <Paragraph><TextLink href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4913118/">Koo and Li 2016</TextLink> — ثبات المقياس: أقل من ٠.٥ ضعيف، ومن ٠.٥ لـ ٠.٧٥ متوسط، ومن ٠.٧٥ لـ ٠.٩ كويس، وفوق ٠.٩ ممتاز. وبيوصّوا بتلاتة مقيّمين و٣٠ حالة على الأقل. إحنا عندنا ٦ قدرات، فالثبات نفسه تقدير ضعيف، وخده من جلسة تقييم مزدوجة.</Paragraph>
        <Paragraph><TextLink href="https://www.personal.kent.edu/~dfresco/CRM_Readings/JCCP_Jacobson_ClinSIG.pdf">Jacobson and Truax 1991</TextLink> — حد التغيّر الحقيقي: خطأ القياس من الثبات، وأقل فرق يستاهل = ١.٩٦ × جذر ٢ × خطأ القياس. أي تغيير أقل من كده جوه ضجيج المقياس.</Paragraph>
        <Paragraph><TextLink href="https://link.springer.com/article/10.3758/BF03212979">Heathcote, Brown and Mewhort 2000</TextLink> — شكل منحنى التعلّم: الدالة الأسّية وصفت بيانات المتعلم الواحد أحسن من دالة القوة في ٤٠ مجموعة بيانات و٧٩١٠ سلسلة، والفرق ظهر لما اتشالت المتوسطات. عشان كده الموديل أسّي، والثابت بيتقاس من بياناته هو مش من المعدل العام.</Paragraph>
        <Paragraph><TextLink href="https://www.uky.edu/~gmswan3/575/kulik_kulik_Bangert-Drowns_1990.pdf">Kulik, Kulik and Bangert-Drowns 1990</TextLink> — أرضية الإتقان: دراسات الإتقان اشترطت معيار ٧٠ بالمئة على الأقل، وأحجام تأثيرها من ٠.٢٥ لـ ٠.٧٨. الأرضية في الأداة ٧٠، وهي رقمك تقدر تغيّره.</Paragraph>
        <Paragraph><TextLink href="https://sedem.org/wp-content/uploads/2023/04/GUIA-37.pdf">Angoff method</TextLink> — الهدف: كل محكّم بيحكم على احتمال إجابة كل بند عند الحد الأدنى للكفاءة، ومتوسط أحكامهم هو الهدف. عشان كده الهدف بيتحسب من الخمس مؤشرات، مش رقم مختار.</Paragraph>
        <Paragraph><TextLink href="https://journals.sagepub.com/doi/10.1177/0956797614535810">Macnamara, Hambrick and Oswald 2014</TextLink> — اللي التدريب بيفسّره: ٢٦ بالمئة في الألعاب، ٢١ في الموسيقى، ١٨ في الرياضة، ٤ في التعليم، وأقل من ١ في المهن. التدريب مهم، ومش هو كل الفرق، فالرقم مدى بيتحقق.</Paragraph>
    </>;
}

function Main() {
    return <>
        <Group label="الخطوة ١" heading="المقياس">
            <Paragraph>ست قدرات، كل واحدة خمس مؤشرات بتتقاس على شغل حقيقي: ٢ موجودة كاملة، ١ موجودة ناقصة، ٠ مش موجودة، وفاضية يعني محدش شافها. الدرجة = ١٠٠ × النقاط ÷ (٢ × عدد المؤشرات اللي عندها دليل).</Paragraph>
            <Rows>
                {CAPABILITIES.map((c) => <Row key={c.id} number={Number(c.id.slice(1))} name={c.name} detail={c.what} value="٥ مؤشرات" />)}
            </Rows>
            <Callout title="قاعدة واحدة بتحمي الرقم" tone="note">
                القدرة بتتقاس بس لو ٣ مؤشرات من ٥ عندها دليل. أقل من كده تبقى مش متقاسة، ومفيش عليها رقم ولا جلسات. ده اللي بيمنع إن حد ياخد درجة على حاجة محدش شافها.
            </Callout>
            <Link className="file-button is-compact" data-variant="secondary" to="/waraqa">الورقة اللي بتتقاس بيها</Link>
        </Group>

        <Group label="الخطوة ٢" heading="الحساب والخريطة">
            <Paragraph>غيّر أي رقم وشوف الجلسات بتتحرك. الدرجة والهدف بيدخلوا، والفجوة والساعات والجلسات والتوقّع بيطلعوا. الأرقام اللي تحت هي حالة شركة النور زي ما اتقاست.</Paragraph>
            <Calculator />
        </Group>

        <Group label="الخطوة ٣" heading="التوقّع">
            <Prediction />
        </Group>

        <Group label="الخطوة ٤" heading="المصادر">
            <Sources />
        </Group>
    </>;
}

function Sheet() {
    const targets = [70, 80, 85];
    const tableRows = [];
    for (let s = 0; s <= 80; s += 10) {
        tableRows.push({
            label: `درجته ${ar(s)}`,
            values: targets.map((t) => ar(sessionsFor({ hours: hoursToTarget({ score: s, target: t, ceiling: SETTINGS.ceiling, tau: SETTINGS.tau }), cycleHours: E0 }))),
        });
    }
    return <>
        <Group label="الورقة" heading="اللي بيتقاس على الشغل">
            <Paragraph>اطبع الصفحة دي. كل مؤشر بيتقاس على شغل حقيقي، وقاعدة العدّ مكتوبة جنبه. المقيّم بيكتب درجته لوحده، والمقيّم التاني بيكتب لوحده، وبعدين نقارن: الاتفاق بينهم هو ثبات المقياس.</Paragraph>
            <Callout title="إزاي تكتب الدرجة" tone="note">
                في المربع: ٢ موجودة كاملة، ١ موجودة ناقصة، ٠ مش موجودة، وشرطة لو محدش شافها. القدرة بتتحسب بس لو ٣ مؤشرات من ٥ فيها درجة.
            </Callout>
            {ALNOUR.map((c) => <div key={c.id} className="rk-sheet">
                <Heading sub={CAPABILITIES.find((x) => x.id === c.id)?.what}>{c.name}</Heading>
                <Rows>
                    {(INDICATORS[c.id] || []).map((ind, i) => <Row
                        key={ind.id}
                        number={i + 1}
                        name={ind.text}
                        detail={ind.rule}
                        value="☐"
                    />)}
                </Rows>
            </div>)}
        </Group>
        <Group label="من غير الأداة" heading="الحساب من الجدول">
            <Paragraph>لو الأداة مش معاك: خد الدرجة والهدف من الورقة، واقرا الجلسات من الجدول. الجدول محسوب على ثابت تعلّم ٦ ساعات، وسقف ٩٥، و٢.٢ ساعة فعّالة في الدورة.</Paragraph>
            <Table
                caption="عدد الجلسات من الدرجة والهدف"
                options={targets.map((t) => ({ number: ar(t), name: `الهدف ${ar(t)}` }))}
                rows={tableRows}
            />
            <Caption>درجة ٠ وهدف ٨٥: ٧ جلسات. درجة ٦٠ وهدف ٨٠: ٣ جلسات. الفجوة الكبيرة بتاخد أكتر، بس مش بالتناسب: النقطة الأخيرة أغلى من الأولى.</Caption>
        </Group>
    </>;
}

export function App() {
    return <FileCard lang="ar" dir="rtl">
        <Header
            title="من القياس لعدد الجلسات"
            fact={`${CASE.name}، ١٣ ديسمبر ٢٠٢٦`}
            intro="المقياس بيطلع درجة، والدرجة بتطلع فجوة، والفجوة بتطلع عدد جلسات وتوقّع بيتحقق بعده. الحساب كله مكشوف، وكل رقم جنبه من فين جاي."
        />
        <nav className="file-nav" aria-label="صفحات الملف"><NavLink to="/" end>الحساب</NavLink><NavLink to="/waraqa">الورقة</NavLink></nav>
        <Routes><Route path="/" element={<Main />} /><Route path="/waraqa" element={<Sheet />} /></Routes>
        <Closing>الأرقام محسوبة على بيانات حالة شركة النور المحفوظة، ومفيش قياس حي ولا تدريب اتعمل. اللي رقمه هو: ثابت التعلّم، والسقف، والأرضية، وساعات التطبيق، وأحكام أنجوف، وكلها متغيرة على الصفحة.</Closing>
    </FileCard>;
}
