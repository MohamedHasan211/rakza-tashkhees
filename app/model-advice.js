'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const manifest = require('./vendor/llm/model.json');
const TASKS = new Set(['diagnosis', 'question', 'finding']);
const companions = /(?:^|[._-])(?:mmproj|projector)(?:[._-]|$)/i;
function fileRole(fileName, metadata = {}) {
  const name = path.basename(String(fileName));
  const family = [name, metadata['general.name'], metadata['general.basename'], metadata['general.architecture']].join(' ');
  if (companions.test(name) || /^(?:clip|mmproj)$/i.test(metadata['general.architecture'] || '') || (/-\d{5}-of-\d{5}\.gguf$/i.test(name) && !/-00001-of-/i.test(name))) return { kind: 'companion', role: null };
  if (metadata.gguf === false) return { kind: 'invalid', role: null };
  if (/(?:^|[\s_.-])(?:vl|vision|llava|pixtral|moondream|mllama)(?:[\s_.-]|$)|qwen\d+(?:\.\d+)?vl/i.test(family)) return { kind: 'vision', role: 'images' };
  const size = family.match(/(?:^|[^\d.])(\d{1,3}(?:\.\d+)?)\s*b(?:\b|[-_])/i);
  return { kind: 'text', role: size && Number(size[1]) >= 13 ? 'analysis' : size && Number(size[1]) < 10 ? 'speed' : 'general' };
}
/* Bounded GGUF lookup. A renamed projector remains a projector if its architecture is CLIP. */
function ggufMetadata(file) {
  const b = Buffer.alloc(2 * 1024 * 1024); let fd;
  try {
    fd = fs.openSync(file, 'r');
    const end = fs.readSync(fd, b, 0, b.length, 0);
    if (end < 24 || b.toString('ascii', 0, 4) !== 'GGUF' || ![2, 3].includes(b.readUInt32LE(4))) return { gguf: false };
    let i = 16;
    const requireBytes = n => { if (!Number.isSafeInteger(n) || n < 0 || i + n > end) throw Error('metadata limit'); };
    const u32 = () => { requireBytes(4); const n = b.readUInt32LE(i); i += 4; return n; };
    const u64 = () => { requireBytes(8); const n = Number(b.readBigUInt64LE(i)); i += 8; return n; };
    const str = keep => { const n = u64(); requireBytes(n); const t = keep ? b.toString('utf8', i, i + n) : ''; i += n; return t; };
    const total = Math.min(2000, u64()), out = { gguf: true };
    try {
      const len = [1, 1, 2, 2, 4, 4, 4, 1, 0, 0, 8, 8, 8];
      for (let k = 0; k < total; k++) {
        const key = str(true), type = u32();
        if (type === 8) { const want = ['general.name', 'general.size_label', 'general.basename', 'general.architecture'].includes(key); const value = str(want); if (want) out[key] = value; }
        else if (type === 9) {
          const subtype = u32(), n = u64();
          if (subtype === 8) { if (n > 200000) break; for (let j = 0; j < n; j++) str(false); }
          else { if (!len[subtype]) break; requireBytes(n * len[subtype]); i += n * len[subtype]; }
        } else { if (!len[type]) break; requireBytes(len[type]); i += len[type]; }
      }
    } catch (_) { /* Keep metadata ahead of a large tokenizer table. */ }
    return out;
  } catch (_) { return { gguf: false }; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
function sameRunner(report, host) {
  const h = report?.host;
  return !!h && h.device === 'CPU' && h.cpu === host.cpu && h.cores === host.cores && h.totalRam === host.totalRam && h.context === 2048 && h.runner === manifest.runtime.tag && h.asset === manifest.runtime.asset && h.tokens === manifest.limits.maxTokens && h.timeoutMs === manifest.limits.timeoutMs;
}
function suggest(models, report, host) {
  const local = models.filter(m => m.kind === 'text' && m.bytes > 0);
  const provisional = [...local].sort((a, b) => (Number(b.role === 'analysis') - Number(a.role === 'analysis')) || (Number(b.chosen) - Number(a.chosen)) || b.bytes - a.bytes)[0];
  const fallback = (reason = 'unmeasured') => provisional ? { basis: 'judgment', reason, model: provisional.fileName, role: provisional.role } : { basis: 'none', reason };
  if (!report) return fallback();
  if (!sameRunner(report, host) || !Array.isArray(report.models) || !Array.isArray(report.rows)) return fallback('stale');
  const rows = report.rows.filter(r => r && r.route === 'ar' && typeof r.caseId === 'string' && TASKS.has(r.task));
  if (!rows.length) return fallback('incomplete');
  const keys = new Set(rows.map(r => `${r.caseId}/${r.task}`));
  if (keys.size % 3 !== 0 || ![...new Set(rows.map(r => r.caseId))].every(c => [...TASKS].every(t => keys.has(`${c}/${t}`)))) return fallback('incomplete');
  const compared = [];
  for (const candidate of local) {
    const id = report.models.find(m => m && m.name === candidate.fileName && m.bytes === candidate.bytes && Math.round(m.mtime) === candidate.mtimeMs && /^[a-f0-9]{64}$/.test(m.hash || '') && (!candidate.chosenSha || m.hash === candidate.chosenSha));
    if (!id) continue;
    const slice = rows.filter(r => r.model === id.name);
    if (slice.length !== keys.size || new Set(slice.map(r => `${r.caseId}/${r.task}`)).size !== keys.size) continue;
    const valid = slice.filter(r => r.status === 'ok' && !r.hardFail && r.reasoningStatus === 'ok' && r.modelHash === id.hash && Number.isFinite(r.ms) && r.ms > 0 && r.ms <= manifest.limits.timeoutMs && r.metrics?.finishReason === 'stop' && (r.metrics.outputTokens === null || (Number.isInteger(r.metrics.outputTokens) && r.metrics.outputTokens >= 0 && r.metrics.outputTokens <= manifest.limits.maxTokens)) && Number.isInteger(r.points) && r.points >= 0 && r.points <= 2);
    if (valid.length !== keys.size) { compared.push({ name: id.name, total: keys.size, complete: valid.length }); continue; }
    const times = valid.map(r => r.ms).sort((a, b) => a - b), i = (times.length - 1) / 2;
    compared.push({ name: id.name, total: keys.size, complete: valid.length, score: valid.reduce((s, r) => s + r.points, 0), medianMs: (times[Math.floor(i)] + times[Math.ceil(i)]) / 2 });
  }
  const best = compared.filter(r => r.complete === r.total).sort((a, b) => b.score - a.score || a.medianMs - b.medianMs)[0];
  return best ? { basis: 'measured', model: best.name, tested: compared.length, best, history: !!report.flags?.history } : compared.length ? { basis: 'no-fit', tested: compared.length, total: keys.size } : fallback('stale');
}
function readLatest(roots) {
  const entries = [];
  for (const dir of new Set(roots)) {
    try {
      const root = path.join(dir, 'rakza-measure-results');
      for (const d of fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && /^run-[A-Za-z0-9]+$/.test(d.name))) {
        const file = path.join(root, d.name, 'قياس-راكزا.json');
        try { const stat = fs.lstatSync(file); if (stat.isFile() && stat.size <= 10 * 1024 * 1024) entries.push({ file, at: stat.mtimeMs }); } catch (_) {}
      }
    } catch (_) { /* This launcher location has no finished run. */ }
  }
  const latest = entries.sort((a, b) => b.at - a.at)[0];
  if (!latest) return null;
  try { return JSON.parse(fs.readFileSync(latest.file, 'utf8')); } catch (_) { return {}; }
}
function currentHost() { const cpus = os.cpus(); return { cpu: cpus[0]?.model || null, cores: cpus.length, totalRam: os.totalmem() }; }
module.exports = { fileRole, ggufMetadata, suggest, readLatest, currentHost };
