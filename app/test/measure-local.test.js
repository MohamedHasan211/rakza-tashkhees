'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { measure, inventory, ggufMetadata, budget, verdict, protect, score, packAt } = require('../measure-local');
const B = require('../vendor/llm/model.json').limits;
const { extract } = require('../measure-history');
const taskNames = ['diagnosis','question','finding'];
const source = [{ id: 'a', ar: 'الطلب ١٢ جنيه والهدف تحسين النشر' }];
const expected = { key: [{ any: ['تحسين النشر'], refs: ['a'] }, { any: ['الطلب'], refs: ['a'] }], forbid: ['تم تحقيق الهدف'] };
const sampleAr = 'الطلب تحسين النشر';
const model = (name, band) => ({ name, file: name, band, size: band, quant: 'Q4_K_M', bytes: 4e9, mtime: 0 });
const m7 = model('Arabic-7B', 7), mq = model('Candidate-7B', 7), m14 = model('Candidate-14B', 14);
const cases = () => [{ id: 'pilot1', input: 'audio', source, asrMs: 40, protectedPhrases: [], tasks: Object.fromEntries(taskNames.map(t => [t, { ...expected, ar: 'ما الهدف؟', en: 'What is the goal?' }])) }];
function response(answer, refs, time = 1800) { return { status: 'ok', ms: time, metrics: { finishReason: 'stop', promptTokens: 130, outputTokens: 55, tokensPerSecond: 12 }, response: JSON.stringify({ answer, refs }) }; }
const fake = fail14 => () => ({
  launch: async () => {}, stop: async () => {}, ask: async (m, system, p) => {
    if (system.startsWith('Translate')) {
      const values = JSON.parse(p.split('\n')[1]);
      for (const k of Object.keys(values)) {
        const saved = (values[k].match(/\{\{KEEP\d+\}\}/g) || []).join(' ');
        values[k] = p.startsWith('Translate the values to English') ? `The request is publishing ${saved}`.trim() : `${sampleAr}${values[k].includes('?') ? '؟' : ''} ${saved}`.trim();
      }
      return { status: 'ok', ms: 700, response: JSON.stringify(values) };
    }
    if (fail14 && m === m14) return { status: 'timeout', ms: 90000 };
    const english = system.startsWith('Answer only');
    const body = english ? 'What request changes publishing?' : 'الطلب إيه؟';
    return response(system.includes('"goal"') ? { goal: body, gap: body, unknown: body } : body, [p.includes('"s1":') ? 's1' : 'a']);
  }
});
async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-measure-test-'));
  try {
    const node = (n, len) => { const b = Buffer.alloc(len); if (len === 8) b.writeBigUInt64LE(BigInt(n)); else b.writeUInt32LE(n); return b; };
    const str = s => Buffer.concat([node(Buffer.byteLength(s), 8), Buffer.from(s)]);
    const gguf = Buffer.concat([Buffer.from('GGUF'),node(3,4),node(0,8),node(1,8),str('general.size_label'),node(8,4),str('14.7B')]);
    const fakeRoaming = path.join(root, 'appdata');
    const modelDir = path.join(fakeRoaming, 'Rakza', 'models');
    fs.mkdirSync(modelDir, { recursive: true });
    const fakeGg = path.join(modelDir, 'unnamed.gguf'); fs.writeFileSync(fakeGg, gguf);
    assert.equal(ggufMetadata(fakeGg)['general.size_label'], '14.7B');
    assert.equal(inventory(fakeRoaming).fourteen.band, 14);
    const protectTest = protect('سعر اسم ١٢٫٥ جنيه', ['اسم'], 'en');
    assert.match(protectTest.masked, /KEEP0.*KEEP1/);
    assert.match(protectTest.unmask('The {{KEEP0}} price is {{KEEP1}} Egyptian pounds'), /12\.5/);
    assert.throws(() => protectTest.unmask('The price is 12.5'));
    assert.throws(() => protectTest.unmask('The {{KEEP1}} price is {{KEEP0}}.'));
    assert.equal(score({ answer: 'سعر 13 جنيه', refs: ['a'] }, expected, source, 'finding').points, 0);
    assert.ok(score({ answer: 'الطلب تحسين النشر؟', refs:['a'] }, expected, source, 'question').points === 2);
    assert.equal(budget({ metrics: { finishReason: 'stop', outputTokens: B.maxTokens } }, B.timeoutMs - 1), 'ok');
    assert.equal(budget({ metrics: { finishReason: 'stop', outputTokens: 3 } }, B.timeoutMs + 1), 'timeout');
    assert.equal(budget({ metrics: { finishReason: 'length' } }, 200), 'limit');
    assert.equal(budget({}, 200), 'invalid');
    assert.equal(packAt(root), null);
    const realPack = path.join(root, 'rakza-measure-cases.json');
    fs.writeFileSync(realPack, JSON.stringify({ version: 1, cases: [{ id:'fixture', spans: source, tasks: cases()[0].tasks }] }));
    assert.equal(packAt(root).cases[0].id, 'fixture');
    for (const [status, model14, mode, pattern] of [
      ['ok', m14, false, /١٤ مليار \(Candidate-14B\) خلّص 6\/6 .*1\.8 ثانية/],
      ['timeout', m14, true, /١٤ مليار \(Candidate-14B\) ما رجّعش إجابة صالحة جوه الميزانية/],
      ['no14', null, false, /١٤ مليار مش متسطّب؛ سؤاله لسه مفتوح/]
    ]) {
      const logs = [];
      const value = await measure({ root, writer: s => logs.push(s), overrides: {
        inventory: () => ({ models: [m7, mq, ...(model14 ? [m14] : [])], baseline: m7, smallArabic: m7, seven: mq, fourteen: model14, translator: mq }),
        packAt: () => ({ cases: cases() }), speaker: fake(mode), hash: async s => s, prepare: async () => {}
      } });
      assert.match(value.answer, pattern);
      assert.equal(logs.at(-1), value.answer);
      assert.equal(fs.readFileSync(path.join(value.out, 'قياس-راكزا.txt'), 'utf8').trim().split('\r\n').at(-1), value.answer);
      assert.equal(value.rows.filter(r => r.band === 14 && r.status === status).length, model14 ? 6 : 1);
      assert.equal(value.rows.filter(r => r.model === mq.name).length, 6);
      assert(value.rows.some(r => r.band === 7 && r.route === 'en' && r.totalMs === 3240));
      assert(value.pairs.some(p => p && p.wins > p.losses));
    }
    assert.match(verdict([{ caseId: 'z', status: 'invalid', band: 14 }], [], {}), /موجود، بس مفيش إجابة صالحة/);
    const stock = await measure({ root, writer: () => {}, appdata: fakeRoaming, overrides: { packAt: () => null } });
    assert.match(stock.answer, /ملف جلسات راكزا لسه مش موجود/);
    assert.equal(stock.rows.find(r => r.status === 'noPack').model, 'الحالات');
    assert.equal(fs.readdirSync(modelDir).length, 1);
    const frozen = {
      clients: [
        { id: 'LATEST_PRIVATE_ID', name: 'اسم سري', phone: '01234567890', voice: { note: { text: 'الكلام الأحدث من الجلسة ما يتخلطش', at: '2026-12-04T00:00:00Z' }, byQuestion: { old: { text: 'الطلب تحسين النشر كل أسبوع', at: '2026-12-02T00:00:00Z', segs: [{ from: 1000, to: 3000, text: 'الطلب تحسين النشر كل أسبوع' }] } } }, diagnoses: [
          { at: '2026-12-03T00:00:00Z', R: { verdicts: [ { headline: 'العنوان الناتج مش دليل', evidence: [{ q: 'client_name', value: 'اسم سري' }, { q: 'scope', value: 'خطة النشر لسه مش جاهزة' }] } ] } },
          { at: '2026-12-02T00:00:00Z', R: { fired: [{ evidence: [{ q:'period', value: 'مفيش وقت محدد للمراجعة' }] }] } }
        ] },
        { id: 'OLD_PRIVATE_ID', diagnoses: [{ at:'2026-11-25T00:00:00Z', R:{ confirms: [{ evidence: [{ q:'proof', value: 'متابعة الجدول كل شهر' }] }] } }] },
        { id: 'not-saved', voice: { note: {text:'كلام ملوش تشخيص', at:'2026-12-06T00:00:00Z'} } },
        { id: 'FUTURE_WITHOUT_EVIDENCE', voice: { note: {text:'كلام جديد على جلسة أقدم ثبت تاريخها', at:'2026-12-07T00:00:00Z'} }, diagnoses:[{ at:'2026-12-06T00:00:00Z', R:{} }] }
      ]
    };
    const pulled = extract(frozen);
    assert.equal(pulled.cases.length, 3);
    assert.equal(pulled.noOriginal, 1);
    assert.equal(pulled.cases[0].source[0].from, 1);
    assert.match(JSON.stringify(pulled.cases[0]), /خطة النشر/);
    assert.doesNotMatch(JSON.stringify(pulled), /اسم سري|كلام ملوش تشخيص|الكلام الأحدث|العنوان الناتج|01234567890|PRIVATE_ID/);
    const stateFile = path.join(fakeRoaming, 'Rakza', 'rakza-data.json');
    const raw = JSON.stringify(frozen); fs.writeFileSync(stateFile, raw);
    const logs = [];
    const fromStore = await measure({ root, appdata: fakeRoaming, writer: s => logs.push(s), overrides:{
      inventory: () => ({ models:[m7, m14], baseline:m7, fourteen:m14, translator:m7 }),
      packAt: () => null, speaker: fake(false), hash: async s => s
    } });
    assert.match(logs.join('\n'), /استخدمنا 3 من أحدث جلسات تشخيص/);
    assert.match(fromStore.answer, /على فحوص الدليل والشكل في جلساته بس/);
    assert.equal(fromStore.rows.filter(r => r.band === 14).length, 3 * 6);
    assert.equal(fs.readFileSync(stateFile, 'utf8'), raw);
    assert.equal(fs.readdirSync(path.dirname(stateFile)).sort().join(','), 'models,rakza-data.json');
    const metrics = fs.readFileSync(path.join(fromStore.out, 'قياس-راكزا.json'), 'utf8');
    assert.doesNotMatch(metrics, /خطة النشر|تحسين النشر|What request|اسم سري|PRIVATE_ID/);
    assert.match(metrics,/saved-transcript/);

    console.log('Measure: GGUF inventory, budget, source/number guards, same-case matrix, and all three last lines pass.');
  } finally { fs.rmSync(root,{ recursive:true, force:true }); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
