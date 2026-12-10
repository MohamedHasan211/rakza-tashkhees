/* راكزا — الجنس: إعداد عام للبرنامج.
   المرسل بيحكم صيغة المتكلم (عايز/عايزة، محتاج/محتاجة).
   العميل بيحكم صيغة المخاطب (بتعمل/بتعملي، تقدر/تقدري، ابعت/ابعتي).
   كل نص بيظهر للعميل بيمر على الاتنين، وفيه فحص بيمسك المخاطبة الغلط وبيصلحها أو بيرفضها. */
'use strict';
(function () {
  /* أزواج التحويل: مذكّر → مؤنث (صيغة المخاطب) */
  var TO_F = [
    ['بتعمل', 'بتعملي'], ['بتبيع', 'بتبيعي'], ['بتشتغل', 'بتشتغلي'], ['بتقابل', 'بتقابلي'],
    ['بتحضر', 'بتحضري'], ['بتفكر', 'بتفكري'], ['بتقدر', 'بتقدري'], ['تقدر', 'تقدري'],
    ['ابعت', 'ابعتي'], ['اتكلم', 'اتكلمي'], ['تجاوب', 'تجاوبي'], ['تجهز', 'تجهزي'],
    ['تحب', 'تحبي'], ['تقيس', 'تقيسي'], ['تعمل', 'تعملي'], ['تشتغل', 'تشتغلي'],
    ['تحضر', 'تحضري'], ['تقول', 'تقولي'], ['تشوف', 'تشوفي'], ['تعرف', 'تعرفي'],
    ['انت ', 'انتي '], ['أنت ', 'انتي '], ['أحسن منه', 'أحسن منها'], ['احسن منه', 'احسن منها'],
    ['واحد من عشرة', 'واحدة من عشرة'], ['لو تقدر', 'لو تقدري'], ['محتاج تجهز', 'محتاجة تجهزي'],
    ['مش محتاج ', 'مش محتاجة '], ['بتتعامل', 'بتتعاملي'], ['بتشتري', 'بتشتري'],
    ['عندك', 'عندك'], ['بتاعك', 'بتاعك'],
    ['محتاج ', 'محتاجة '], ['عايز ', 'عايزة '], ['بتعرف', 'بتعرفي'], ['بتقيس', 'بتقيسي'],
    ['بتقول', 'بتقولي'], ['بتشتري', 'بتشتري'], ['بتحسب', 'بتحسبي'], ['بتكتب', 'بتكتبي'],
    ['تحسب', 'تحسبي'], ['تكتب', 'تكتبي'], ['تحدد', 'تحددي'], ['تختار', 'تختاري']
  ];
  /* مذكّر → مؤنث (صيغة المتكلم، للمرسل) */
  var SELF_F = [['عايز ', 'عايزة '], ['محتاج ', 'محتاجة '], ['عايز أفهم', 'عايزة أفهم'], ['محتاج منك', 'محتاجة منك'], ['أنا محتاج', 'أنا محتاجة']];

  function settings() {
    var g = (window.__rakzaGender || null);
    if (!g) {
      try { g = JSON.parse(localStorage.getItem('rakza.gender') || 'null'); } catch (e) { g = null; }
    }
    return { sender: (g && g.sender) || 'm', client: (g && g.client) || 'm' };
  }

  function setSettings(patch) {
    var g = Object.assign(settings(), patch || {});
    window.__rakzaGender = g;
    try { localStorage.setItem('rakza.gender', JSON.stringify(g)); } catch (e) {}
    return g;
  }

  /* تحويل نص مخاطب للعميل حسب جنسه — تمريرة واحدة، الأطول أولًا، عشان مفيش تحويل مكرر */
  var TO_F_MAP = {};
  TO_F.forEach(function (p) { if (!TO_F_MAP[p[0]]) TO_F_MAP[p[0]] = p[1]; });
  var TO_F_KEYS = Object.keys(TO_F_MAP).sort(function (a, b) { return b.length - a.length; });
  var TO_F_RE = new RegExp(TO_F_KEYS.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');

  function toClient(text, clientG) {
    var t = String(text == null ? '' : text);
    if (clientG !== 'f') return t;
    return t.replace(TO_F_RE, function (m) { return TO_F_MAP[m] || m; });
  }

  var SELF_F_MAP = {};
  SELF_F.forEach(function (p) { if (!SELF_F_MAP[p[0]]) SELF_F_MAP[p[0]] = p[1]; });
  var SELF_KEYS = Object.keys(SELF_F_MAP).sort(function (a, b) { return b.length - a.length; });
  var SELF_RE = new RegExp(SELF_KEYS.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');

  /* تحويل صيغة المتكلم حسب جنس المرسل */
  function toSender(text, senderG) {
    var t = String(text == null ? '' : text);
    if (senderG !== 'f') return t;
    return t.replace(SELF_RE, function (m) { return SELF_F_MAP[m] || m; });
  }

  /* فحص: فيه مخاطبة مذكّر والنص المفروض مؤنث؟ أو العكس */
  var MALE_MARKS = ['بتعمل ', 'بتبيع ', 'تقدر ', 'ابعت ', 'اتكلم ', 'تجاوب ', 'تجهز ', 'انت ', 'أحسن منه', 'واحد من عشرة'];
  var FEM_MARKS = ['بتعملي', 'بتبيعي', 'تقدري', 'ابعتي', 'اتكلمي', 'تجاوبي', 'تجهزي', 'انتي', 'أحسن منها', 'واحدة من عشرة'];

  function hasMark(t, m) {
    var i = t.indexOf(m);
    while (i >= 0) {
      var after = t.charAt(i + m.length);
      if (after !== 'ا' && after !== 'ي' && after !== 'ة') return true;
      i = t.indexOf(m, i + 1);
    }
    return false;
  }

  function auditText(text, clientG) {
    var t = String(text == null ? '' : text);
    var wrong = clientG === 'f'
      ? MALE_MARKS.filter(function (m) { return hasMark(t, m); })
      : FEM_MARKS.filter(function (m) { return hasMark(t, m); });
    return { ok: wrong.length === 0, marks: wrong };
  }

  /* يمرّر كل نص على الإعدادين، ويصلح أو يرفض، ويعدّ */
  function applyList(items, opts) {
    opts = opts || {};
    var g = settings();
    var clientG = opts.client || g.client, senderG = opts.sender || g.sender;
    var fixed = 0, rejected = [], scanned = 0;
    var out = (items || []).map(function (it) {
      scanned++;
      var before = String(it.text || '');
      var after = toClient(toSender(before, senderG), clientG);
      if (after !== before) fixed++;
      var a = auditText(after, clientG);
      if (!a.ok) {
        /* لو لسه فيه مخاطبة غلط بعد التحويل، النص بيترفض بدل ما يخرج غلط */
        rejected.push({ text: after, marks: a.marks });
        return Object.assign({}, it, { text: after, genderRejected: true });
      }
      return Object.assign({}, it, { text: after });
    });
    return {
      items: out, scanned: scanned, fixed: fixed, rejected: rejected,
      line: 'نصوص اتفحصت: ' + scanned + ' — اتصلحت: ' + fixed + ' — اترفضت: ' + rejected.length
    };
  }

  /* نفس الحاجة على قالب الفورم: كل سؤال + وصفه + عنوان القسم */
  function applyTemplate(tpl, clientG) {
    var g = settings();
    var cg = clientG || g.client;
    var scanned = 0, fixed = 0, rejected = [];
    var copy = JSON.parse(JSON.stringify(tpl || {}));
    (copy.sections || []).forEach(function (sec) {
      ['title', 'hint'].forEach(function (k) {
        if (!sec[k]) return;
        scanned++;
        var before = sec[k];
        sec[k] = toClient(before, cg);
        if (sec[k] !== before) fixed++;
        var a = auditText(sec[k], cg);
        if (!a.ok) rejected.push({ where: 'section:' + sec.id, marks: a.marks });
      });
      (sec.questions || []).forEach(function (q) {
        ['q', 'help'].forEach(function (k) {
          if (!q[k]) return;
          scanned++;
          var before = q[k];
          q[k] = toClient(before, cg);
          if (q[k] !== before) fixed++;
          var a = auditText(q[k], cg);
          if (!a.ok) rejected.push({ where: 'q:' + (q.id || ''), marks: a.marks });
        });
      });
    });
    return {
      template: copy, scanned: scanned, fixed: fixed, rejected: rejected,
      line: 'نصوص الفورم: ' + scanned + ' — اتصلحت: ' + fixed + ' — اترفضت: ' + rejected.length
    };
  }

  window.RakzaGender = {
    settings: settings, setSettings: setSettings,
    toClient: toClient, toSender: toSender,
    auditText: auditText, applyList: applyList, applyTemplate: applyTemplate
  };
})();
