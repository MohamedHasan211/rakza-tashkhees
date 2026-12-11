/* مرصد — مكان الأدوات الخارجية مرة واحدة.
   ffmpeg/ffprobe: تقطيع الصوت والمشاهد والحركة. whisper: التفريغ. tesseract: النص على الشاشة.
   القاعدة: مفيش سكوت. كل أداة ناقصة بترجع سبب عربي + الأماكن اللي دوّرنا فيها + فين يحطها. */
'use strict';
const fs = require('fs');
const path = require('path');

function exe(name) {
  return process.platform === 'win32' ? name + '.exe' : name;
}

function onPath(name, env) {
  const dirs = String((env && env.PATH) || process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (let i = 0; i < dirs.length; i++) {
    const p = path.join(dirs[i], exe(name));
    try { if (fs.statSync(p).isFile()) return p; } catch (e) {}
  }
  return null;
}

/* كل الأماكن اللي بنشوف فيها: المتغيّر، جوه الباكدج، مجلد المستخدم، وبعدها PATH */
function candidates(name, opts) {
  const out = [];
  if (opts.env && opts.env[name.toUpperCase()]) out.push(opts.env[name.toUpperCase()]);
  (opts.dirs || []).forEach(function (d) { if (d) out.push(path.join(d, exe(name))); });
  return out;
}

function find(name, opts) {
  const tried = candidates(name, opts);
  for (let i = 0; i < tried.length; i++) {
    try { if (fs.statSync(tried[i]).isFile()) return { path: tried[i], tried: tried }; } catch (e) {}
  }
  const p = onPath(name, opts.env);
  if (p) return { path: p, tried: tried.concat(['PATH']) };
  return { path: null, tried: tried };
}

/* opts: { appDir, userDir, env, whisperModel } */
function resolve(opts) {
  opts = opts || {};
  const appDir = opts.appDir || process.cwd();
  const userDir = opts.userDir || '';
  const env = opts.env || process.env;
  const dirs = [
    path.join(appDir, 'vendor', 'ffmpeg'),
    path.join(appDir, 'vendor', 'marsad'),
    path.join(appDir, 'marsad', 'vendor'),
    userDir ? path.join(userDir, 'marsad', 'bin') : ''
  ];

  const ffmpeg = find('ffmpeg', { env: { FFMPEG: env.MARSAD_FFMPEG, PATH: env.PATH }, dirs: dirs });
  const ffprobe = find('ffprobe', { env: { FFPROBE: env.MARSAD_FFPROBE, PATH: env.PATH }, dirs: dirs });
  const tesseract = find('tesseract', { env: { TESSERACT: env.MARSAD_TESSERACT, PATH: env.PATH }, dirs: dirs });

  /* whisper: متغيّر، أو الملف اللي الباكدج بيشيله أصلاً */
  const wExe = exe('whisper-cli');
  const wCands = [];
  if (env.RAKZA_WHISPER_BIN) wCands.push(env.RAKZA_WHISPER_BIN);
  if (env.MARSAD_WHISPER_BIN) wCands.push(env.MARSAD_WHISPER_BIN);
  wCands.push(path.join(appDir, 'vendor', 'whisper', wExe), path.join(appDir, 'vendor', 'whisper', 'main' + (process.platform === 'win32' ? '.exe' : '')));
  let whisper = null;
  for (let i = 0; i < wCands.length; i++) { try { if (fs.statSync(wCands[i]).isFile()) { whisper = wCands[i]; break; } } catch (e) {} }
  if (!whisper) whisper = onPath('whisper-cli', env);

  const model = opts.whisperModel && fs.existsSync(opts.whisperModel) ? opts.whisperModel : null;

  const missing = [];
  const where = 'حطّه في: ' + (userDir ? path.join(userDir, 'marsad', 'bin') : 'مجلد bin بتاع مرصد');
  if (!ffmpeg.path) missing.push({ tool: 'ffmpeg', why: 'مفيش ffmpeg — من غيره مفيش صوت ولا مشاهد ولا حركة.', tried: ffmpeg.tried, fix: where });
  if (!ffprobe.path) missing.push({ tool: 'ffprobe', why: 'مفيش ffprobe — من غيره مفيش قياس للملف (المدة والأبعاد).', tried: ffprobe.tried, fix: where });
  if (!tesseract.path) missing.push({ tool: 'tesseract', why: 'مفيش tesseract — من غيره مفيش قراءة النص اللي على الشاشة.', tried: tesseract.tried, fix: where });
  if (!whisper) missing.push({ tool: 'whisper', why: 'مفيش محرك تفريغ — من غيره مفيش كلام مكتوب من الصوت.', tried: wCands, fix: where });
  if (!model) missing.push({ tool: 'whisper-model', why: 'موديل التفريغ مش متنزّل — نزّله من إعدادات البرنامج الأول.', tried: [opts.whisperModel || ''], fix: 'إعدادات البرنامج → موديل التحويل → نزّل' });

  return {
    ffmpeg: ffmpeg.path, ffprobe: ffprobe.path, tesseract: tesseract.path,
    whisper: whisper, whisperModel: model,
    missing: missing,
    /* التفريغ ممكن بالكابشن لو الملف معاه srt/vtt، فغياب whisper مش بيمنع الشغل كله */
    canRun: !!(ffmpeg.path && ffprobe.path)
  };
}

/* اللي بيتحط في بيئة العامل */
function envFor(bins) {
  const env = {};
  if (bins.ffmpeg) env.MARSAD_FFMPEG = bins.ffmpeg;
  if (bins.ffprobe) env.MARSAD_FFPROBE = bins.ffprobe;
  if (bins.tesseract) env.MARSAD_TESSERACT = bins.tesseract;
  if (bins.whisper) env.MARSAD_WHISPER_BIN = bins.whisper;
  if (bins.whisperModel) env.MARSAD_WHISPER_MODEL = bins.whisperModel;
  return env;
}

module.exports = { resolve: resolve, envFor: envFor, find: find, onPath: onPath };
