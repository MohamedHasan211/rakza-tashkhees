/* مرصد — قنوات يوتيوب: رابط قناة → قايمة فيديوهات → الطابور واحد ورا التاني.
   التفريغ هو الخط البطيء، فالتصميم كله على إن الشغل يتوقف ويكمّل: كل فيديو ليه حالة على القرص،
   والطابور هو اللي بيقول مين شغال، واللي خلص مابيتعادش.
   حدود مقصودة: سقف عدد الفيديوهات اللي بتتسحب من القناة، وسقف اللي بيتحوّل للطابور في المرة،
   وسقف حجم على القرص — قناة فيها مئات الفيديوهات مابتملاش الجهاز في ليلة. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { arabicWhy } = require('./why');

function nowIso() { return new Date().toISOString(); }

function isChannelUrl(url) {
  const u = String(url || '');
  if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(u)) return false;
  if (/\/(watch|playlist|shorts\/[^\/?]+|embed)\b/i.test(u)) return false;
  return /youtube\.com\/(@[^\/?]+|channel\/[^\/?]+|c\/[^\/?]+|user\/[^\/?]+)/i.test(u);
}

/* نفس الفيديو بصور مختلفة: بنوحّد الرابط قبل ما نقارن */
function videoUrl(id) { return 'https://www.youtube.com/watch?v=' + id; }

function createChannels(opts) {
  opts = opts || {};
  const root = opts.root;
  const log = opts.log || function () {};
  const file = opts.file || path.join(root, 'channels.json');
  const mediaDir = opts.mediaDir || path.join(root, 'media');
  const run = opts.run || function (cmd, args, o) {
    return new Promise(function (resolve, reject) {
      execFile(cmd, args, Object.assign({ maxBuffer: 1 << 26 }, o || {}), function (err, stdout, stderr) {
        if (err) return reject(new Error(String(stderr || err.message || '').slice(-300)));
        resolve({ stdout: String(stdout), stderr: String(stderr) });
      });
    });
  };
  const ytdlp = opts.ytdlp || function () { try { return require('./collector'); } catch (e) { return null; } };
  const ytdlpPath = opts.ytdlpPath || '';
  const maxVideos = opts.maxVideos || Number(process.env.MARSAD_CHANNEL_MAX || 30);
  const batch = opts.batch || Number(process.env.MARSAD_CHANNEL_BATCH || 2);
  const diskMaxMb = opts.diskMaxMb || Number(process.env.MARSAD_DISK_MAX_MB || 4000);

  function read() {
    try {
      const d = JSON.parse(fs.readFileSync(file, 'utf8'));
      return { channels: Array.isArray(d.channels) ? d.channels : [] };
    } catch (e) { return { channels: [] }; }
  }
  function write(doc) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2));
    fs.renameSync(tmp, file);
    return doc;
  }

  function dirSizeMb(dir) {
    let total = 0;
    const walk = function (d) {
      let list = [];
      try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
      list.forEach(function (e) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else { try { total += fs.statSync(p).size; } catch (err) {} }
      });
    };
    walk(dir);
    return Math.round(total / 1048576);
  }

  /* سحب قايمة الفيديوهات من القناة: yt-dlp في وضع القايمة بس، من غير تنزيل.
     السقف بيتحط على الأداة نفسها (--playlist-end) عشان مانسحبش قناة كاملة في الذاكرة. */
  async function enumerate(url, options) {
    const o = options || {};
    const limit = o.max || maxVideos;
    const col = ytdlp();
    const bin = (col && col.available && col.available()) ? (o.ytdlpPath || null) : null;
    const exe = o.ytdlpPath || ytdlpPath || bin || (o.binPath || '');
    if (!exe) {
      throw new Error('محتاج أداة تنزيل للروابط (yt-dlp) عشان يسحب قايمة فيديوهات القناة. ' +
        (col && col.whereToPut ? col.whereToPut() : ''));
    }
    const target = /\/videos\/?$/i.test(url) ? url : url.replace(/\/+$/, '') + '/videos';
    const args = ['--flat-playlist', '--no-warnings', '--no-progress', '--ignore-errors',
      '--playlist-end', String(limit), '--print', '%(id)s\t%(title)s', '--', target];
    const r = await run(exe, args, { timeout: 180000 });
    const videos = [];
    const seen = {};
    r.stdout.split('\n').forEach(function (line) {
      const parts = line.split('\t');
      const id = (parts[0] || '').trim();
      if (!/^[A-Za-z0-9_-]{6,}$/.test(id) || seen[id]) return;
      seen[id] = 1;
      videos.push({ id: id, title: (parts[1] || '').trim().slice(0, 300), state: 'waiting', jobId: null, reason: '' });
    });
    return { url: url, videos: videos, capped: limit };
  }

  function register(result) {
    const doc = read();
    let ch = doc.channels.filter(function (c) { return c.url === result.url; })[0];
    if (!ch) {
      ch = { url: result.url, title: result.title || '', addedAt: nowIso(), videos: [] };
      doc.channels.push(ch);
    }
    ch.lastEnumeratedAt = nowIso();
    ch.capped = result.capped;
    (result.videos || []).forEach(function (v) {
      if (ch.videos.some(function (x) { return x.id === v.id; })) return;
      ch.videos.push(v);
    });
    write(doc);
    return ch;
  }

  function markVideo(videoId, patch) {
    const doc = read();
    let hit = null;
    doc.channels.forEach(function (c) {
      c.videos.forEach(function (v) { if (v.id === videoId) { Object.assign(v, patch); hit = v; } });
    });
    write(doc);
    return hit;
  }

  /* الفيديو اللي بيتحول للطابور: واحد واحد، وبسقف في المرة.
     الشغل نفسه بيقعد في الطابور، فلو البرنامج اتقفل وهو شغال، الفيديو بيرجع «في الطابور» ويكمّل. */
  function enqueueNext(store, options) {
    const o = options || {};
    const perRun = o.batch || batch;
    const used = dirSizeMb(mediaDir);
    const doc = read();
    let added = 0;
    const addedJobs = [];
    if (used > diskMaxMb) {
      return { added: 0, reason: 'القرص وصل ' + used + ' ميجا من ' + diskMaxMb + ' — وقفت سحب فيديوهات جديدة' };
    }
    doc.channels.forEach(function (c) {
      c.videos.forEach(function (v) {
        if (added >= perRun) return;
        if (v.state !== 'waiting') return;
        const job = store.addJob({ kind: 'url', source: '', sourceUrl: videoUrl(v.id), channel: c.url, videoId: v.id, title: v.title });
        v.state = 'queued';
        v.jobId = job.id;
        v.queuedAt = nowIso();
        added++;
        addedJobs.push({ video: v.id, job: job.id });
      });
    });
    if (added) write(doc);
    if (added) log({ event: 'channel-enqueued', count: added, videos: addedJobs });
    return { added: added, jobs: addedJobs };
  }

  /* بعد ما شغلانة تخلص: الفيديو بتاعها بيتكتب خلص أو فشل بسببه */
  function syncFromJobs(store) {
    const q = store.queue();
    const doc = read();
    let changed = 0;
    doc.channels.forEach(function (c) {
      c.videos.forEach(function (v) {
        if (!v.jobId) return;
        const job = (q.jobs || []).filter(function (j) { return j.id === v.jobId; })[0];
        if (!job) return;
        if (job.state === 'done' || job.state === 'awaiting_review') {
          if (v.state !== 'done') { v.state = 'done'; v.finishedAt = nowIso(); changed++; }
        } else if (job.state === 'failed' || job.state === 'capped') {
          if (v.state !== 'failed') { v.state = 'failed'; v.reason = job.reason || ''; v.finishedAt = nowIso(); changed++; }
        }
      });
    });
    if (changed) write(doc);
    return changed;
  }

  function status() {
    const doc = read();
    return doc.channels.map(function (c) {
      const count = function (s) { return c.videos.filter(function (v) { return v.state === s; }).length; };
      return {
        url: c.url, title: c.title, total: c.videos.length, capped: c.capped,
        done: count('done'), waiting: count('waiting'), queued: count('queued'), failed: count('failed'),
        lastEnumeratedAt: c.lastEnumeratedAt || null,
        videos: c.videos.map(function (v) { return { id: v.id, title: v.title, state: v.state, reason: v.reason || '' }; })
      };
    });
  }

  return { enumerate: enumerate, register: register, markVideo: markVideo, enqueueNext: enqueueNext, syncFromJobs: syncFromJobs, status: status, file: file, dirSizeMb: dirSizeMb };
}

module.exports = { createChannels: createChannels, isChannelUrl: isChannelUrl, videoUrl: videoUrl };
