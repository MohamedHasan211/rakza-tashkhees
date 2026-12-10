/* مرصد — ملف الدور (role profile). الحد الفاصل بين المحرك والتطبيق اللي بيستخدمه.
   كل دور ليه مجلد تخزين، ومجلد بروفايل براوزر، وملف مكتبة، ومجموعة جامعات وقياسات. */
'use strict';
const fs = require('fs');
const path = require('path');

/* «library» مش شرط: مكتبة مرصد اتشالت لأن مفيش حد بيقراها */
const REQUIRED = ['name', 'storage', 'browserProfile'];

function loadRole(rolePath) {
  const abs = path.resolve(rolePath);
  const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
  REQUIRED.forEach(function (k) {
    if (!raw[k] || typeof raw[k] !== 'string') throw new Error('الدور ناقص: ' + k + ' في ' + abs);
  });
  const baseDir = path.dirname(abs);
  const root = path.resolve(baseDir, raw.storage);
  const role = {
    name: raw.name,
    root: root,
    browserProfileDir: path.resolve(baseDir, raw.browserProfile),
    libraryFile: raw.library ? path.resolve(baseDir, raw.library) : null,
    collectors: raw.collectors || [],
    measures: raw.measures || [],
    paths: {
      media: path.join(root, 'media'),
      frames: path.join(root, 'frames'),
      text: path.join(root, 'text'),
      queue: path.join(root, 'queue.json'),
      items: path.join(root, 'items.json'),
      sources: path.join(root, 'sources.json'),
      heartbeat: path.join(root, 'heartbeat.json')
    }
  };
  if (role.name === 'undefined') throw new Error('اسم الدور مطلوب');
  return role;
}

function ensureRoleDirs(role) {
  [role.root, role.paths.media, role.paths.frames, role.paths.text, role.browserProfileDir,
   role.libraryFile ? path.dirname(role.libraryFile) : role.root].forEach(function (d) { fs.mkdirSync(d, { recursive: true }); });
  return role;
}

module.exports = { loadRole, ensureRoleDirs };
