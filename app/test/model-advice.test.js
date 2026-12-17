'use strict';
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { fileRole, ggufMetadata, suggest, readLatest } = require('../model-advice');
const { createLocalModel } = require('../localmodel');
const manifest = require('../vendor/llm/model.json');
const names = ['Qwen2.5-14B-Instruct-Q4_K_M.gguf', 'ALLaM-AI_ALLaM-7B-Instruct-preview-Q4_K_M.gguf', 'Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf', 'mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf'];
const [large, small, visual, projector] = names;
const task = ['diagnosis','question','finding'];
const make = name => ({ fileName: name, ...fileRole(name), bytes: 123, mtimeMs: 456, chosen: name === large });
const models = names.map(make);
const localHost = { cpu: 'offline test CPU', cores: 8, totalRam: 32000000000 };
const hex = 'c'.repeat(64), fileMeta = name => ({ name, bytes: 123, mtime: 456, hash: hex });
const host = { ...localHost, context: 2048, device: 'CPU', runner: manifest.runtime.tag, asset: manifest.runtime.asset, tokens: manifest.limits.maxTokens, timeoutMs: manifest.limits.timeoutMs };
const answer = (model, ms, points, route = 'ar') => task.map(t => ({ caseId: 'session-1', task: t, route, model, modelHash: hex, status: 'ok', reasoningStatus: 'ok', ms, points, metrics: { finishReason: 'stop', outputTokens: 60 } }));
const report = rows => ({ host, models: names.map(fileMeta), rows, flags: { history: true } });
assert.equal(fileRole(large).role, 'analysis');
assert.equal(fileRole(small).role, 'speed');
assert.equal(fileRole(visual).kind, 'vision');
assert.equal(fileRole(projector).kind, 'companion');
assert.equal(fileRole('renamed.gguf', { 'general.architecture': 'clip' }).kind, 'companion');
assert.equal(fileRole('model-00002-of-00002.gguf').kind, 'companion');
assert.deepEqual(suggest(models, null, localHost), { basis: 'judgment', reason: 'unmeasured', model: large, role: 'analysis' });
assert.equal(suggest(models, report([...answer(large, 80000, 2), ...answer(small, 10000, 1)]), localHost).model, large);
assert.equal(suggest(models, report([...answer(large, 80000, 2), ...answer(small, 10000, 2)]), localHost).model, small);
const alt = report([...answer(large, 90001, 2), ...answer(large, 25000, 2, 'en'), ...answer(small, 34025, 1)]);
assert.equal(suggest(models, alt, localHost).model, small);
assert.equal(suggest(models, alt, localHost).best.medianMs, 34025);
assert.equal(suggest(models, alt, {...localHost, cores: 4}).reason, 'stale');
assert.equal(suggest(models, report([...answer(large, 90001, 2), ...answer(small, 10000, 2).map(r => ({...r, hardFail:'flag'}))]), localHost).basis, 'no-fit');
assert.equal(suggest(models.map(m => m.fileName === small ? {...m, mtimeMs: 789 } : m), alt, localHost).basis, 'no-fit');
assert.equal(suggest(models.map(m => m.fileName === small ? {...m, chosenSha: 'a'.repeat(64) } : m), alt, localHost).basis, 'no-fit');
assert.equal(suggest(models, report(answer(large, 83000, 2).slice(1)), localHost).reason, 'incomplete');
assert.equal(suggest(models, report(answer(large, 83000, 2).map(r => ({...r, metrics: { finishReason: 'length', outputTokens: 220 }}))), localHost).basis, 'no-fit');
const mk = (n, len) => { const b = Buffer.alloc(len); if (len === 8) b.writeBigUInt64LE(BigInt(n)); else b.writeUInt32LE(n); return b; };
const str = s => Buffer.concat([mk(Buffer.byteLength(s), 8), Buffer.from(s)]);
const clip = Buffer.concat([Buffer.from('GGUF'),mk(3,4),mk(0,8),mk(1,8),str('general.architecture'),mk(8,4),str('clip')]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rakza-model-advice-'));
(async () => {
  try {
    const llm = Buffer.concat([Buffer.from('GGUF'),mk(3,4),mk(0,8),mk(1,8),str('general.architecture'),mk(8,4),str('llama')]);
    for (const f of [...names, 'renamed.gguf', 'bogus.gguf']) fs.writeFileSync(path.join(dir, f), f === 'bogus.gguf' ? 'test' : f === 'renamed.gguf' ? clip : llm);
    assert.equal(ggufMetadata(path.join(dir, 'renamed.gguf'))['general.architecture'], 'clip');
    const model = createLocalModel({ dataDir: dir, modelDir: dir });
    assert.deepEqual(model.listGguf().map(m => m.fileName).sort(), [large, small, visual].sort());
    for (const f of [projector, 'renamed.gguf', 'bogus.gguf', visual]) {
      model.setChosen({ fileName: f });
      assert.equal((await model.start()).code, 'not-text');
      assert.equal((await model.start({ modelPath: path.join(dir, f) })).code, 'not-text');
    }
    const a = path.join(dir, 'rakza-measure-results','run-123'); fs.mkdirSync(a, {recursive:true});
    fs.writeFileSync(path.join(a, 'قياس-راكزا.json'), JSON.stringify(alt));
    assert.deepEqual(readLatest([dir]), alt);
    console.log('Model advice: projector rejected, vision read-only, same-device Arabic scores select one recommendation.');
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
})().catch(e => { console.error(e); process.exitCode = 1; });
