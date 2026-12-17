'use strict';
// Read the same local snapshot shape used by RakzaHistory. Never initialize app state or write a case pack.
const fs = require('fs'), path = require('path');
const LIMIT = 3, LETTER = /\p{Script=Arabic}/u;
const array = a => Array.isArray(a) ? a : [];
const date = s => typeof s === 'string' && Number.isFinite(Date.parse(s)) ? Date.parse(s) : null;
const clean = s => typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '';
const NOT_EVIDENCE = /^(?:client_(?:name|phone|type)|contact_|email|phone|url)/i;
const NOISE = /^(?:(?:مفيش|لا|اه|أه|لأ|نعم|أيوه|ايوه|تمام|مش عارف)[.؟! ]*)$/;
const KEEP = /(?:^|\s)(?:ولا واحد|مثال بس|مش أكيد|مش اكيد|مش شرط|مش عارف|مش محدد|مفيش|مافيش|تقريباً|تقريبا|لسه)(?=[\s؟!،,.]|$)/gu;
const tasks = () => ({
  diagnosis: { ar: 'استخرج هدف واحد وعائق واحد من اللي اتقال، واكتب إيه اللي لسه مش معروف. لو الهدف أو العائق مش واضح اكتب غير معروف. اربط الاستنتاج بالدليل.', en: 'Extract one goal and one obstacle from what was stated, and say what is still unknown. If a goal or obstacle is not clear, say unknown. Cite the supporting evidence.' },
  question: { ar: 'اسأل سؤال متابعة واحد يفرّق بين احتمالين محددين لسبب العائق. ما تسألش عن حاجة اتجاوبت؛ اربط السؤال بمقطع بيسنده.', en: 'Ask one follow-up question that distinguishes two concrete possible causes of the obstacle. Do not ask for something already answered. Cite one source span that motivates it.' },
  finding: { ar: 'اكتب نتيجة واحدة مدعومة بالكلام، واذكر دليلها. فرّق بين اللي اتقال وبين التخمين.', en: 'Write one finding supported by what was said, and cite its evidence. Distinguish what was stated from speculation.' }
});
function extract(state) {
  const sessions = [];
  for (const rec of array(state?.clients)) {
    if (!rec || typeof rec !== 'object') continue;
    for (const snap of array(rec.diagnoses)) {
      const at = date(snap?.at);
      if (at === null || !snap?.R || typeof snap.R !== 'object') continue;
      sessions.push({ rec, at, snap });
    }
  }
  sessions.sort((a, b) => b.at - a.at);
  const seen = new Set(), cases = [];
  let noOriginal = 0;
  for (const { rec, at, snap } of sessions) {
    const voice = rec.voice || {}, sources = [], used = new Set();
    const push = (value, origin, timeFrom, timeTo) => {
      const txt = clean(value);
      if (txt.length < 8 || txt.length > 1600 || !LETTER.test(txt) || NOISE.test(txt) || used.has(txt)) return;
      const protectedPhrases = [...new Set([clean(rec.name), ...Array.from(txt.matchAll(KEEP), x => x[0].trim())].filter(s => s && txt.includes(s)))];
      sources.push({ ar: txt, input: 'transcript', origin, protect: protectedPhrases,
        from: Number.isFinite(timeFrom) ? timeFrom / 1000 : null, to: Number.isFinite(timeTo) ? timeTo / 1000 : null });
      used.add(txt);
    };
    // Voice artifacts are transcripts and timestamps in production, not guaranteed audio files. The diagnosis snapshot
    // has no voice copy. Only a note timestamped at/before the saved snapshot is eligible; do not backfill from newer speech.
    const notes = [[null, voice.note], ...Object.entries(voice.byQuestion || {})].filter(([key, n]) => (key === null || !NOT_EVIDENCE.test(key)) && date(n?.at) !== null && date(n.at) <= at);
    for (const [, n] of notes.sort((a, b) => date(b[1].at) - date(a[1].at))) {
      if (sources.length >= 4) break;
      const segs = array(n.segs).filter(s => s && clean(s.text));
      if (segs.length && clean(segs.map(s => s.text).join(' ')) === clean(n.text)) {
        for (const s of segs) if (sources.length < 4) push(s.text, 'voice', s.from, s.to);
      } else {
        // Edited or unsegmented transcript: no timing invented. Keep complete sentences where possible.
        for (const s of clean(n.text).split(/(?<=[.!؟؛])\s+/u)) if (sources.length < 4) push(s, 'voice', null, null);
      }
    }
    // A saved diagnosis retains original questionnaire answers in R.*.evidence, separate from inferred verdicts.
    // Never feed R headlines/why/source labels or copied client-profile fields to the model or use them as a gold answer.
    for (const raw of [...array(snap.R.verdicts), ...array(snap.R.fired), ...array(snap.R.conflicts), ...array(snap.R.confirms)]) {
      for (const item of array(raw?.evidence)) {
        if (sources.length >= 6) break;
        if (typeof item?.q !== 'string' || NOT_EVIDENCE.test(item.q)) continue;
        const value = Array.isArray(item.value) ? item.value.filter(x => typeof x === 'string').join('، ') : item.value;
        push(value, 'saved-answer', null, null);
      }
      if (sources.length >= 6) break;
    }
    // Keep whole original spans within the shipped context/prompt budget, never cut a negation or append synthetic text.
    const small = []; let chars = 0;
    for (const s of sources) if (chars + s.ar.length <= 1050) { small.push({ ...s, id: `s${small.length + 1}` }); chars += s.ar.length; }
    if (!small.length) { noOriginal++; continue; }
    const key = JSON.stringify(small.map(s => s.ar));
    if (seen.has(key)) continue;
    seen.add(key);
    cases.push({ id: `session-${cases.length + 1}`, source: small, tasks: tasks(), asrMs: 0,
      input: 'saved-transcript', protectedPhrases: [...new Set(small.flatMap(s => s.protect))], sourceKind: 'history' });
    if (cases.length === LIMIT) break;
  }
  return { cases, discovered: sessions.length, noOriginal };
}
function history(appdata) {
  const file = path.join(appdata, 'Rakza', 'rakza-data.json');
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    if (!state || !Array.isArray(state.clients)) return { cases: [], reason: 'ملف جلسات راكزا بصيغة مش معروفة' };
    const out = extract(state);
    if (out.cases.length) return out;
    return { ...out, reason: out.discovered ? 'فيه تشخيصات محفوظة، لكن مفيش تفريغ قديم أو إجابات عربية أصلية كفاية للقياس' : 'مفيش جلسات تشخيص محفوظة في راكزا' };
  } catch (e) {
    return { cases: [], reason: e.code === 'ENOENT' ? 'ملف جلسات راكزا لسه مش موجود' : 'ملف جلسات راكزا ما اتقراش، وسيبناه من غير تعديل' };
  }
}
module.exports = { extract, history };
