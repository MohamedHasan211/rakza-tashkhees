/* راكزا — واجهة البرنامج. كل الحساب محلي: المكتبة والمحرك جوه البرنامج،
   والصوت بيتحول لمكتوب على الجهاز. مفيش أي اتصال بالنت غير مرة واحدة لتنزيل موديل التحويل. */
(function () {
  'use strict';

  var api = window.rakza;
  var Engine = window.RakzaEngine;
  var Lib = window.RakzaLib;

  /* ---------------- أدوات صغيرة ---------------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function nowISO() { return new Date().toISOString(); }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' }) + ' · ' +
        d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
  }
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k === 'dataset') { Object.keys(v).forEach(function (dk) { node.dataset[dk] = v[dk]; }); }
        else if (k === 'style') node.setAttribute('style', v);
        else if (k === 'value' && (tag === 'textarea' || tag === 'input' || tag === 'select')) node.value = v;
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast'; }, 2600);
  }
  function isEmpty(v) {
    return v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
  }
  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  /* مدة بالمصري: ٧٥ ثانية -> «دقيقة و١٥ ثانية» */
  function durTxt(ms) {
    var sec = Math.max(1, Math.round((ms || 0) / 1000));
    var m = Math.floor(sec / 60), r = sec % 60;
    if (m <= 0) return ar(sec) + ' ثانية';
    return ar(m) + (m === 1 ? ' دقيقة' : ' دقايق') + (r ? ' و' + ar(r) + ' ثانية' : '');
  }

  function ar(n) {
    return String(n === undefined || n === null ? '' : n).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; });
  }
  var FLAG_LABELS = {
    price_pressure: 'ضغط على السعر',
    no_followup: 'مفيش متابعة',
    low_win: 'نسبة فوز ضعيفة',
    turnover: 'دوران في الفريق',
    no_training: 'مفيش تدريب قبل كده',
    owner_sells: 'صاحب الشغل بيبيع لوحده',
    concentration: 'دخل مركّز في عميل واحد',
    no_target: 'مفيش هدف رقمي',
    no_system: 'مفيش نظام بيع',
    external_motivation: 'دافع خارجي',
    no_time: 'مفيش وقت'
  };
  function flagLabel(code) { return FLAG_LABELS[code] || code; }
  function humanSize(b) {
    if (!b) return '';
    var mb = b / (1024 * 1024);
    return mb >= 1024 ? ar((mb / 1024).toFixed(1)) + ' جيجا' : ar(Math.round(mb)) + ' ميجا';
  }
  function secTitle(t) {
    return String(t || '').replace(/^([0-9]+)\./, function (m, d) { return ar(d) + '.'; });
  }
  function typeName(id) {
    var t = Lib.TYPE_BY_ID[id];
    return t ? t.name : (id || 'مش محدد');
  }
  function typeShort(id) {
    var t = Lib.TYPE_BY_ID[id];
    return t ? t.short : '—';
  }

  /* ---------------- الحالة ---------------- */
  function defaultLibrary() {
    return Engine.BANK.map(function (q) {
      return {
        id: q.id, dim: q.dim, type: q.type, q: q.q, options: q.options || [],
        low: q.low, high: q.high, kw: q.kw || [], why: q.why || '',
        source: q.source || null, uses: 0, builtin: true
      };
    });
  }
  function freshState() {
    return {
      version: 3,
      library: defaultLibrary(),
      clients: [],
      template: null,
      formMaps: {},
      design: { text: '', type: '', learner: true, last: null, clientName: '', senderGender: 'm', clientGender: '', beginMsg: '', beginFrom: '' },
      definition: { field: '', experience: '', daily: '', size: '', buyer: '', evidence: {} },
      harvest: null
    };
  }
  /* تنضيف الفورم المحفوظ: أي فورم اتعمل قبل التغييرات لسه شايل سؤال ميزانية أو حضور،
     أو عنوان قسم بيقول «وميزانيته». بنصلحه وقت التحميل عشان العميل ميشوفش كلام مش موجود. */
  var STALE_TITLES = [[/وميزانيته/g, ''], [/والميزانية/g, ''], [/وميزاني\S*/g, ''], [/والحضور/g, ''], [/وطريقة الحضور/g, '']];
  var DROPPED_IDS = { c_budget: 1, c_mode: 1, c_people: 1, learn_budget_commitment: 1 };

  function cleanTemplate(tpl) {
    if (!tpl || !tpl.sections) return tpl;
    tpl.sections.forEach(function (sec) {
      STALE_TITLES.forEach(function (r) { sec.title = String(sec.title || '').replace(r[0], r[1]); });
      sec.title = sec.title.replace(/\s{2,}/g, ' ').replace(/\s*([.٠-٩])\s*$/, '').replace(/\s+و$/, '').trim();
      sec.questions = (sec.questions || []).filter(function (q) {
        if (DROPPED_IDS[q.id]) return false;
        try { return !(window.RakzaEngine && RakzaEngine.isMoneyQuestion(q)); } catch (e) { return true; }
      });
    });
    tpl.sections = tpl.sections.filter(function (sec) { return (sec.questions || []).length; });
    return tpl;
  }

  function normalise(s) {
    var out = freshState();
    if (!s || typeof s !== 'object') return out;
    if (s.definition && typeof s.definition === 'object') {
      out.definition = {
        field: s.definition.field || '', experience: s.definition.experience || '',
        daily: s.definition.daily || '', size: s.definition.size || '', buyer: s.definition.buyer || '',
        evidence: s.definition.evidence || {}
      };
    }
    /* شاشة «البداية» بتخزن في state.design: اسم العميل، الرسالة المولّدة، ونص رد العميل.
       قبل كده كانت بتضيع مع أول حفظ، فالصندوق بيرجع فاضي بعد أي إعادة رسم. */
    if (s.design && typeof s.design === 'object') {
      out.design = {
        text: s.design.text || '', clientName: s.design.clientName || '',
        beginMsg: s.design.beginMsg || '', beginFrom: s.design.beginFrom || '',
        senderGender: s.design.senderGender || '', clientGender: s.design.clientGender || '',
        type: s.design.type || '', learner: s.design.learner !== false
      };
    }
    if (Array.isArray(s.library) && s.library.length) out.library = s.library;
    if (Array.isArray(s.clients)) {
      out.clients = s.clients.map(function (c) {
        return {
          id: c.id || uid('client'), name: c.name || '', phone: c.phone || '',
          type: c.type || '', answers: c.answers || {}, google: c.google || null,
          voice: (c.voice && typeof c.voice === 'object') ? { note: c.voice.note || null, byQuestion: c.voice.byQuestion || {} } : { note: null, byQuestion: {} },
          tests: Array.isArray(c.tests) ? c.tests : [],
          /* المتابعة وأوقات الخطوات لازم تفضل مع العميل: من غيرها الفويس نوتس والأسئلة بتضيع أول ما البرنامج يفتح */
          follow: {
            questions: Array.isArray((c.follow || {}).questions) ? c.follow.questions : [],
            notes: Array.isArray((c.follow || {}).notes) ? c.follow.notes : [],
            review: Array.isArray((c.follow || {}).review) ? c.follow.review : [],
            text: (c.follow && c.follow.text) || '',
            pulledAt: (c.follow && c.follow.pulledAt) || null
          },
          followAt: c.followAt || null,
          /* تاريخ التشخيصات وسجل التقدم جزء من العميل: من غيرهم المقارنة عبر الزمن بتضيع أول ما البرنامج يفتح */
          diagnoses: Array.isArray(c.diagnoses) ? c.diagnoses : [],
          progress: Array.isArray(c.progress) ? c.progress : [],
          stepTimes: (c.stepTimes && typeof c.stepTimes === 'object') ? c.stepTimes : {},
          stepTimesUpdatedAt: c.stepTimesUpdatedAt || null,
          createdAt: c.createdAt || nowISO(), updatedAt: c.updatedAt || nowISO()
        };
      });
    }
    /* المدربين وعدّاد التبديل: جزء من حالة البرنامج، ومابيتحذفش */
    out.trainers = Array.isArray(s.trainers) ? s.trainers.map(function (t) {
      return {
        id: t.id || '', name: t.name || '',
        specialties: Array.isArray(t.specialties) ? t.specialties : [],
        hourlyRate: (typeof t.hourlyRate === 'number' && t.hourlyRate > 0) ? t.hourlyRate : null,
        switches: Array.isArray(t.switches) ? t.switches : []
      };
    }) : [];
    /* سجل الأسئلة: أساس التقاعد التلقائي، ومابيتحذفش */
    out.qlog = (s.qlog && typeof s.qlog === 'object') ? s.qlog : {};
    if (s.template && s.template.sections) out.template = cleanTemplate(s.template);
    if (s.formMaps && typeof s.formMaps === 'object') out.formMaps = s.formMaps;
    if (s.planPrice) out.planPrice = Number(s.planPrice) || null;
    if (s.book && Array.isArray(s.book.chapters)) out.book = s.book;
    if (s.harvest && typeof s.harvest === 'object') out.harvest = window.RakzaHarvest ? window.RakzaHarvest.normaliseStore(s.harvest) : s.harvest;
    if (s.design && typeof s.design === 'object') {
      out.design = {
        text: s.design.text || '', type: s.design.type || '',
        learner: s.design.learner !== false, last: s.design.last || null,
        clientName: s.design.clientName || '', senderGender: s.design.senderGender || 'm', clientGender: s.design.clientGender || '', beginMsg: s.design.beginMsg || '', beginFrom: s.design.beginFrom || ''
      };
    }
    return out;
  }

  var state = freshState();
  var view = 'home';
  var reportKind = 'internal';
  var currentId = null;
  var saveTimer = null;
  var appSettings = { model: 'medium', models: [], dataDir: '', brandPhone: '01029674038', formIntro: '', pageSize: 5 };
  var googleStatus = { clientId: false, clientIdValue: '', signedIn: false, email: '' };

  /* حزمة القواعد الموقّعة: الحالة بتتجاب من العملية الرئيسية مرة واحدة عند الفتح */
  var packInfo = null;
  var pendingAudio = null;
  var recorder = null, recChunks = [], recT0 = 0, recTimer = null;
  var recTarget = null; /* null = الفويس نوت العام، أو معرّف السؤال اللي بنسجّل إجابته */

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      state.design = state.design || {};
      api.saveState(state).then(function (r) {
        if (r && r.ok === false) toast('مش قادر أحفظ: ' + (r.error || ''));
      });
    }, 250);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    return api.saveState(state);
  }
  function current() {
    for (var i = 0; i < state.clients.length; i++) if (state.clients[i].id === currentId) return state.clients[i];
    return null;
  }
  function template() {
    return state.template || { version: 2, title: '', sections: [] };
  }
  function progressOf(rec) {
    var req = 0, done = 0;
    (template().sections || []).forEach(function (s) {
      (s.questions || []).forEach(function (q) {
        if (q.required) { req++; if (!isEmpty(rec.answers[q.id])) done++; }
      });
    });
    return { req: req, done: done };
  }

  /* ---------------- مودال ---------------- */
  var modalEl, modalTitle, modalText, modalBarWrap, modalBar, modalActions;
  function modalOpen(opts) {
    modalEl.hidden = false;
    modalTitle.textContent = opts.title || 'لحظة…';
    modalText.textContent = opts.text || '';
    modalBarWrap.className = 'bar' + (opts.bar === false ? ' hide' : '');
    modalBar.style.width = (opts.pct || 0) + '%';
    modalActions.textContent = '';
    (opts.actions || []).forEach(function (a) {
      modalActions.appendChild(el('button', {
        class: 'btn' + (a.primary ? ' btn-primary' : ''), type: 'button',
        onclick: function () { a.onClick && a.onClick(); }
      }, [document.createTextNode(a.label)]));
    });
  }
  function modalBar_(pct) { modalBar.style.width = Math.max(0, Math.min(100, pct)) + '%'; }
  function modalClose() { modalEl.hidden = true; }

  /* ---------------- الشاشة ---------------- */
  var mainEl;
  function setSteps(list) {
    var box = document.getElementById('steps');
    box.textContent = '';
    list.forEach(function (s) {
      box.appendChild(el('button', {
        class: 'step' + (s.state ? ' ' + s.state : ''), type: 'button',
        title: s.label, onclick: s.onClick || function () {}
      }, [el('span', { class: 'num', text: s.state === 'done' ? '✓' : s.n }), document.createTextNode(s.label)]));
    });
  }

  /* سطر «بيفيد إيه» لكل خطوة: بلغة يومية، من غير كلام تسويقي */
  var STEP_PURPOSE = {
    voice: 'بيفيد إيه: بتسجّل كلام العميل بالصوت، والبرنامج يحوّله مكتوب على جهازك ويطلع منه الأسئلة.',
    design: 'بيفيد إيه: بتجهّز الفورم اللي العميل هيملاه — اختيارات ومقاييس، ومن غير أي سؤال عن فلوس.',
    answers: 'بيفيد إيه: الإجابات اللي رجعت من العميل، ومنها بيبدأ كل حساب في البرنامج.',
    result: 'بيفيد إيه: بيقول إيه أقوى حاجة عنده وإيه اللي بيعطّله، وكل حكم جنبه الدليل والمصدر.',
    gaps: 'بيفيد إيه: بيوريك المسافة بين اللي عنده واللي محتاجه، عشان التدريب يبدأ من أهم حاجة.',
    follow: 'بيفيد إيه: بتسأل العميل أسئلة على اللي اتعلمه، وإجاباته بترجع فويس نوتس — بأي ترتيب.',
    test: 'بيفيد إيه: بيقيس اللي اتعلمه، وبيقارن قبل وبعد التدريب برقم مش برأي.'
  };
  /* كل خطوة: اللي بعدها بالعربي + شرطها */
  var STEP_ORDER = [
    { view: 'script', label: 'البداية' },
    { view: 'voice', label: 'الفويس نوت' },
    { view: 'definition', label: 'حالة التعريف' },
    { view: 'design', label: 'الفورم' },
    { view: 'answers', label: 'الإجابات' },
    { view: 'result', label: 'التحليل' },
    { view: 'gaps', label: 'الفجوة' },
    { view: 'follow', label: 'المتابعة' },
    { view: 'test', label: 'الاختبار' },
    { view: 'report', label: 'التقرير' }
  ];
  function stepDone(rec) {
    var d = { voice: false, definition: false, design: false, answers: false, result: false, gaps: false, test: false, report: false };
    d.definition = !!(window.RakzaDef && window.RakzaDef.status(state.definition).ok);
    d.design = !!(state.template && (state.template.sections || []).length);
    d.voice = !!(state.design && state.design.last);
    if (rec) {
      var v = rec.voice || {};
      if ((v.note && v.note.text) || Object.keys(v.byQuestion || {}).length) d.voice = true;
      var pr = progressOf(rec);
      d.answers = !!(pr.req && pr.done >= pr.req);
      var R = analysisOf(rec);
      d.result = !!(R && (R.verdicts || []).length);
      d.gaps = !!(R && (R.verdicts || []).length);
      d.test = testsOf(rec).length > 0;
      d.report = !!(R && (R.verdicts || []).length);
    }
    return d;
  }
  /* شرط الوصول لأي خطوة، وكلمة واحدة تشرح الناقص */
  function stepGate(view, rec) {
    if (view === 'voice' || view === 'design' || view === 'settings' || view === 'library' || view === 'home' || view === 'definition' || view === 'script') return { ok: true };
    if (!rec) return { ok: false, missing: 'عميل' };
    var pr = progressOf(rec);
    if (view === 'answers') return pr.req ? { ok: true } : { ok: false, missing: 'فورم' };
    if (view === 'result') return pr.done > 0 ? { ok: true } : { ok: false, missing: 'إجابات' };
    var R = analysisOf(rec);
    if (!R || !(R.verdicts || []).length) return { ok: false, missing: 'تحليل' };
    if (view === 'follow' || view === 'test') return (R.verdicts || []).length ? { ok: true } : { ok: false, missing: 'تحليل' };
    return { ok: true };
  }
  function goStep(target) {
    var g = stepGate(target, current());
    if (!g.ok) { toast('ناقص: ' + g.missing); return; }
    view = target;
    render();
  }
  /* وقت كل خطوة: بيتقاس من تشغيله هو، ومفيش أي تقدير ولا وعد بوقت.
     بيتسجل لما يخرج من الخطوة، والمتوسط من آخر ٣ عملاء على نفس الخطوة. */
  var stepClock = { view: null, at: null };

  function stepKeyOf(v) {
    var names = { voice: 'voice', design: 'design', answers: 'answers', result: 'result', gaps: 'gaps', follow: 'follow', test: 'test', report: 'report' };
    return names[v] || null;
  }

  function markStepEntry(v) {
    var rec = current();
    var key = stepKeyOf(v);
    stepClock = { view: v, at: Date.now(), recId: rec && key ? rec.id : null };
  }

  function flushStepTime(prevView) {
    var key = stepKeyOf(prevView);
    if (!key || !stepClock.at) return;
    var rec = (state.clients || []).filter(function (c) { return c.id === stepClock.recId; })[0];
    var ms = Date.now() - stepClock.at;
    if (!rec || ms < 1500 || ms > 1000 * 60 * 240) return;
    if (!rec.stepTimes || typeof rec.stepTimes !== 'object') rec.stepTimes = {};
    rec.stepTimes[key] = (rec.stepTimes[key] || 0) + ms;
    rec.stepTimesUpdatedAt = nowISO();
    save();
  }

  function avgStepOf(rec, key) {
    var others = (state.clients || []).filter(function (c) {
      return c.id !== rec.id && c.stepTimes && typeof c.stepTimes[key] === 'number' && c.stepTimes[key] > 0;
    }).sort(function (a, b) {
      var ta = String(a.stepTimesUpdatedAt || a.updatedAt || '');
      var tb = String(b.stepTimesUpdatedAt || b.updatedAt || '');
      return tb < ta ? -1 : (tb > ta ? 1 : 0);
    }).slice(0, 3);
    if (!others.length) return null;
    var sum = 0;
    others.forEach(function (c) { sum += c.stepTimes[key]; });
    return { avgMs: Math.round(sum / others.length), n: others.length };
  }

  function durText(ms) {
    var sec = Math.round(ms / 1000);
    var m = Math.floor(sec / 60), r = sec % 60;
    if (!m) return ar(r) + ' ثانية';
    return ar(m) + ' دقيقة' + (r ? ' و' + ar(r) + ' ثانية' : '');
  }

  function stepTimeLine(v) {
    var rec = current();
    var key = stepKeyOf(v);
    if (!rec || !key) return el('span');
    var mine = (rec.stepTimes && rec.stepTimes[key]) || 0;
    var avg = avgStepOf(rec, key);
    var parts = [];
    parts.push(mine ? ('الوقت الفعلي للخطوة دي عندك: ' + durText(mine)) : 'الوقت الفعلي: لسه ماتقاسش — بيتسجل لما تخرج من الخطوة');
    parts.push(avg ? ('متوسط آخر ' + ar(avg.n) + ' عملاء على نفس الخطوة: ' + durText(avg.avgMs)) : 'أول مرة — مفيش متوسط لسه');
    return el('p', { class: 'hint step-time', 'data-no-i18n': '1', text: ar(parts.join(' · ')) });
  }

  function purposeLine(v) {
    var txt = STEP_PURPOSE[v];
    if (!txt) return el('span');
    return el('p', { class: 'purpose', 'data-no-i18n': '1', text: txt });
  }
  function stepNav(v) {
    var i = -1;
    for (var k = 0; k < STEP_ORDER.length; k++) if (STEP_ORDER[k].view === v) i = k;
    var bar = el('div', { class: 'step-nav' });
    if (i > 0) {
      var prev = STEP_ORDER[i - 1];
      bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { view = prev.view; render(); } }, [document.createTextNode('رجوع: ' + prev.label)]));
    }
    if (i >= 0 && i < STEP_ORDER.length - 1) {
      var next = STEP_ORDER[i + 1];
      bar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { goStep(next.view); } }, [document.createTextNode('التالي: ' + next.label)]));
    }
    return bar;
  }

  /* إعادة الرسم بتمسح الشاشة كلها، فلو الخانة اللي المستخدم بيكتب فيها اتشالت، الكتابة بتضيع.
     بنسجّل الخانة اللي عليها الفوكس ومكان المؤشر، ونرجّعهم بعد الرسم. */
  function captureFocus() {
    var a = document.activeElement;
    if (!a || !a.getAttribute) return null;
    var key = a.getAttribute('data-fkey');
    if (!key) return null;
    var out = { key: key, start: null, end: null };
    try { out.start = a.selectionStart; out.end = a.selectionEnd; } catch (e) {}
    return out;
  }
  function restoreFocus(k) {
    if (!k) return;
    var target = document.querySelector('[data-fkey="' + k.key + '"]');
    if (!target || !target.focus) return;
    try {
      target.focus();
      if (k.start !== null && k.start !== undefined && target.setSelectionRange) target.setSelectionRange(k.start, k.end);
    } catch (e) {}
  }
  function render() {
    var keepFocus = captureFocus();
    try { renderScreen(); } finally { restoreFocus(keepFocus); }
  }
  function renderScreen() {
    if (stepClock.view !== view) { flushStepTime(stepClock.view); markStepEntry(view); }
    mainEl.textContent = '';
    var doneMap = stepDone(current());
    var steps = [
      { n: '١', label: 'البداية', state: view === 'script' ? 'on' : '', onClick: function () { view = 'script'; render(); } },
      { n: '٢', label: 'الفويس نوت', state: view === 'voice' ? 'on' : (doneMap.voice ? 'done' : ''), onClick: function () { view = 'voice'; render(); } },
      { n: '٣', label: 'حالة التعريف', state: view === 'definition' ? 'on' : (doneMap.definition ? 'done' : ''), onClick: function () { view = 'definition'; render(); } },
      { n: '٤', label: 'الفورم', state: view === 'design' ? 'on' : (doneMap.design ? 'done' : ''), onClick: function () { view = 'design'; render(); } },
      { n: '٥', label: 'الإجابات', state: view === 'answers' ? 'on' : (doneMap.answers ? 'done' : ''), onClick: function () { goStep('answers'); } },
      { n: '٦', label: 'التحليل', state: view === 'result' ? 'on' : (doneMap.result ? 'done' : ''), onClick: function () { goStep('result'); } },
      { n: '٧', label: 'الفجوة', state: view === 'gaps' ? 'on' : (doneMap.gaps ? 'done' : ''), onClick: function () { goStep('gaps'); } },
      { n: '٨', label: 'المتابعة', state: view === 'follow' ? 'on' : '', onClick: function () { goStep('follow'); } },
      { n: '٩', label: 'الاختبار', state: view === 'test' ? 'on' : (doneMap.test ? 'done' : ''), onClick: function () { goStep('test'); } }
    ];
    setSteps(steps);
    document.getElementById('btn-home').className = 'tbtn' + (view === 'home' ? ' on' : '');
    document.getElementById('btn-settings').className = 'tbtn' + (view === 'settings' ? ' on' : '');
    var lb = document.getElementById('btn-library');
    if (lb) lb.className = 'tbtn' + (view === 'library' ? ' on' : '');

    if (view === 'script') return screenScript();
    if (view === 'voice') return screenVoice();
    if (view === 'definition') return screenDefinition();
    if (view === 'design') return screenDesign();
    if (view === 'answers') return screenAnswers();
    if (view === 'result') return screenResult();
    if (view === 'gaps') return screenGaps();
    if (view === 'follow') return screenFollow();
    if (view === 'test') return screenTest();
    if (view === 'map') return screenMap();
    if (view === 'report') return screenReport();
    if (view === 'library') { llmRefresh(); if (!llmModels) llmModelsRefresh(); return screenLibrary(); }
    if (view === 'settings') return screenSettings();
    return screenHome();
  }

  /* ---------------- التحديث الذاتي ---------------- */
  var updateState = { at: 0, checking: false, info: null, err: null, status: null, busy: false };

  function mbTxt(bytes) {
    var b = Number(bytes || 0);
    if (!(b > 0)) return 'حجم غير معروف';
    if (b < 1048576) return ar(Math.round(b / 1024)) + ' كيلو';
    return ar((Math.round(b / 104857.6) / 10).toFixed(1)) + ' ميجا';
  }

  function updCheck(force) {
    if (updateState.checking) return;
    if (!force && updateState.at && (Date.now() - updateState.at) < 120000 && (updateState.info || updateState.err)) return;
    updateState.checking = true;
    updateState.err = null;
    api.update.check().then(function (r) {
      updateState.checking = false;
      updateState.at = Date.now();
      if (r && r.ok) { updateState.info = r; updateState.err = null; }
      else { updateState.err = r || { code: 'ERROR', error: 'مش قادر أسأل جيت هب' }; }
      if (view === 'settings' || view === 'home') render();
    }).catch(function (e) {
      updateState.checking = false;
      updateState.at = Date.now();
      updateState.err = { code: 'ERROR', error: String((e && e.message) || e) };
      if (view === 'settings' || view === 'home') render();
    });
  }

  function updApply() {
    var u = updateState.info && updateState.info.update;
    if (!u || updateState.busy) return;
    updateState.busy = true;
    render();
    api.update.fetch({ version: u.version, url: u.url, size: u.size }).then(function (r) {
      updateState.busy = false;
      if (!r || !r.ok) {
        toast((r && r.error) || 'التنزيل فشل');
        render();
        return;
      }
      modalOpen({
        title: 'التحديث جاهز',
        text: 'البرنامج هيقفل لوحده، يبدّل الملفات، ويفتح تاني على نسخة ' + u.version + '. لو أي حاجة رجعت غلط، بيرجع النسخة اللي عندك دلوقتي ويفتحها.',
        bar: false,
        actions: [
          { label: 'حدّث دلوقتي', primary: true, onClick: function () {
            api.update.apply().then(function (r) {
              if (!r || !r.ok) { modalClose(); toast((r && r.error) || 'مش قادر أبدأ التحديث'); }
            });
          } },
          { label: 'بعدين', onClick: modalClose }
        ]
      });
    });
  }

  /* الكارت: بيقول النسخة الحالية، والحالة بكلام عادي، والزرار لو فيه جديد */
  function updateCard() {
    var card = el('div', { class: 'card', 'data-no-i18n': '1' });
    card.appendChild(el('h2', { text: 'التحديث' }));
    var ver = (appSettings && appSettings.appVersion) || (updateState.info && updateState.info.current) || '';
    if (ver) card.appendChild(el('p', { class: 'hint', text: 'الإصدار اللي شغال عندك: ' + ver }));

    var u = updateState.info && updateState.info.update;
    if (updateState.checking) {
      card.appendChild(el('p', { class: 'hint', text: 'بيسأل جيت هب عن آخر نسخة…' }));
      return card;
    }
    if (updateState.err) {
      var e = updateState.err;
      var hasToken = !!(appSettings && appSettings.updateToken);
      if (e.code === 'NOT_FOUND' || e.code === 'AUTH') {
        card.appendChild(el('p', { class: 'hint', text: hasToken
          ? 'جيت هب رفض التوكن المحفوظ. اتأكد إنه لسه شغال وعنده قراءة على المستودع rakza-tashkhees، وحطّه هنا تاني.'
          : 'محتاج تحط توكن جيت هب مرة واحدة عشان البرنامج يشوف الإصدارات. اعمل توكن قراءة للمستودع rakza-tashkhees (Contents: Read) وحطه هنا.' }));
        var inp = el('input', { type: 'password', placeholder: 'github_pat_…', style: 'max-width:420px' });
        card.appendChild(inp);
        card.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, [
          el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
            var v = String(inp.value || '').trim();
            if (!v) { toast('الصق التوكن الأول'); return; }
            api.update.setToken(v).then(function (r) {
              if (!r || !r.ok) { toast((r && r.error) || 'مش قادر أحفظ التوكن'); return; }
              if (appSettings) appSettings.updateToken = true;
              inp.value = '';
              toast('اتحفظ التوكن');
              updCheck(true);
            });
          } }, [document.createTextNode('احفظ التوكن')]),
          el('button', { class: 'btn', type: 'button', onclick: function () { updCheck(true); } }, [document.createTextNode('اتأكد تاني')])
        ]));
        return card;
      }
      card.appendChild(el('p', { class: 'hint', text: 'مش قادر أسأل جيت هب دلوقتي: ' + (e.error || 'خطأ') }));
      card.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { updCheck(true); } }, [document.createTextNode('اتأكد تاني')]));
      return card;
    }
    if (u) {
      card.appendChild(el('p', { class: 'hint', text: 'فيه نسخة جديدة: ' + u.version + ' · ' + mbTxt(u.size) + (u.publishedAt ? ' · ' + fmtDate(u.publishedAt) : '') }));
      card.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, [
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { updApply(); } }, [document.createTextNode(updateState.busy ? 'بيتنزّل…' : 'حدّث')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { updCheck(true); } }, [document.createTextNode('اتأكد تاني')])
      ]));
      if (updateState.busy) card.appendChild(el('p', { class: 'hint', text: 'بينزّل الملف ويتأكد منه. استنى شوية.' }));
      return card;
    }
    card.appendChild(el('p', { class: 'hint', text: 'إنت على آخر نسخة.' }));
    card.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { updCheck(true); } }, [document.createTextNode('اتأكد من التحديث')]));
    return card;
  }

  /* ---------------- ١. العملاء ---------------- */
  function screenHome() {
    var s = el('div', { class: 'screen' });
    updCheck(false);
    if (updateState.info && updateState.info.update) {
      var ub = updateState.info.update;
      s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1', style: 'display:flex;align-items:center;gap:12px;flex-wrap:wrap' }, [
        el('p', { class: 'hint', style: 'margin:0;flex:1;min-width:240px', text: 'فيه نسخة جديدة ' + ub.version + ' (' + mbTxt(ub.size) + '). التحديث بيمشي لوحده من غير ما تفتح فولدرات.' }),
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { updApply(); } }, [document.createTextNode(updateState.busy ? 'بيتنزّل…' : 'حدّث')])
      ]));
    }

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'العملاء' }),
        el('div', { class: 'sub', text: state.clients.length ? ar(state.clients.length) + ' عميل محفوظ على الجهاز' : 'لسه مفيش عملاء' })
      ])
    ]));

    if (!state.clients.length) {
      s.appendChild(el('div', { class: 'card' }, [
        el('h2', { text: 'ابدأ بأول عميل' }),
        el('p', { class: 'hint', text: 'دوس الزرار الكبير، حط الفويس نوت اللي بتتكلم فيه عن العميل، والبرنامج يجهّز الفورم.' })
      ]));
    } else {
      var grid = el('div', { class: 'client-grid' });
      state.clients.slice().reverse().forEach(function (rec) {
        var p = progressOf(rec);
        var pct = p.req ? Math.round(p.done / p.req * 100) : 0;
        grid.appendChild(el('div', {
          class: 'client-card',
          onclick: function () { currentId = rec.id; view = 'answers'; render(); }
        }, [
          el('div', { class: 'name', text: rec.name || 'بدون اسم' }),
          el('div', { class: 'meta', text: typeName(rec.type) + ' · ' + fmtDate(rec.updatedAt) }),
          el('div', { class: 'row' }, [
            el('span', { class: 'pct', text: ar(pct) + '٪' }),
            el('button', {
              class: 'btn btn-sm', type: 'button',
              onclick: function (e) { e.stopPropagation(); currentId = rec.id; view = 'result'; render(); }
            }, [document.createTextNode('التحليل')])
          ])
        ]));
      });
      s.appendChild(grid);
    }

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'big-btn', type: 'button',
      onclick: function () { view = 'voice'; render(); }
    }, [document.createTextNode('+ عميل جديد')]));
    var side = el('div', { class: 'side' });
    if (state.template) {
      side.appendChild(el('button', {
        class: 'btn', type: 'button',
        onclick: function () { newClientOnTemplate(); }
      }, [document.createTextNode('عميل جديد على الفورم المعتمد')]));
    }
    side.appendChild(el('button', {
      class: 'btn', type: 'button',
      onclick: function () { doBackup(); }
    }, [document.createTextNode('نسخة احتياطية')]));
    bar.appendChild(side);
    s.appendChild(bar);

    mainEl.appendChild(s);
  }

  function newClientOnTemplate() {
    var rec = { id: uid('client'), name: '', phone: '', type: '', answers: {}, createdAt: nowISO(), updatedAt: nowISO() };
    state.clients.push(rec);
    currentId = rec.id;
    view = 'answers';
    save();
    render();
  }

  /* ---------------- ٢. الفويس نوت ---------------- */
  function screenVoice() {
    var d = state.design;
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('voice'));
    s.appendChild(stepTimeLine('voice'));

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'الفويس نوت' }),
        el('div', { class: 'sub', text: 'حط الفويس نوت أو النص، والبرنامج يختار الأسئلة من المكتبة بالأوزان.' })
      ])
    ]));

    var LR = (window.I18N && window.I18N.lang) || 'en';
    var recRow = el('div', { class: 'card' }, [
      el('h2', { text: LR === 'en' ? 'Or record it now' : 'أو سجّله دلوقتي' }),
      el('p', { class: 'hint', text: LR === 'en'
        ? 'Record from the microphone, then it goes straight to transcription.'
        : 'سجّل من المايك، وبعدها بيتحوّل لمكتوب على طول.' }),
      el('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px' }, [
        el('button', {
          class: 'btn ' + (recorder ? 'btn-primary' : 'btn-soft'), type: 'button',
          onclick: function () { if (recorder) stopRecording(); else startRecording(null); }
        }, [document.createTextNode(recorder
          ? (LR === 'en' ? 'Stop and transcribe' : 'اقفل وحوّل لمكتوب')
          : (LR === 'en' ? 'Record from mic' : 'سجّل من المايك'))]),
        recorder ? el('span', { class: 'file-chip', id: 'rec-time', text: recElapsed() + 's' }) : el('span', {})
      ])
    ]);
    s.appendChild(recRow);
    var drop = el('div', { class: 'drop' }, [
      el('div', { class: 'big', text: 'اسحب الفويس نوت هنا' }),
      el('div', { class: 'small', text: 'أو اختاره من الجهاز — ogg / mp3 / m4a / wav' }),
      el('button', {
        class: 'btn btn-soft', type: 'button',
        onclick: function () { pickAudio(); }
      }, [document.createTextNode('اختار الفويس نوت')])
    ]);
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('hot'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('hot'); });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      drop.classList.remove('hot');
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      pendingAudio = { name: f.name, size: f.size, file: f };
      render();
    });

    var card = el('div', { class: 'card' }, [drop]);
    if (pendingAudio) {
      card.appendChild(el('div', { style: 'margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, [
        el('span', { class: 'file-chip' }, [document.createTextNode(pendingAudio.name + ' · ' + humanSize(pendingAudio.size))]),
        el('button', {
          class: 'btn btn-primary', type: 'button',
          onclick: function () { transcribe(); }
        }, [document.createTextNode('حوّل الصوت لمكتوب')]),
        el('button', {
          class: 'btn btn-sm', type: 'button',
          onclick: function () { pendingAudio = null; render(); }
        }, [document.createTextNode('شيل')])
      ]));
    }
    s.appendChild(card);
    if (window.I18N && window.I18N.telegramHint) s.appendChild(window.I18N.telegramHint(el));

    var ta = el('textarea', { class: 'transcript', placeholder: 'نص الفويس نوت: العميل عنده ٦ مندوبين، بيبيع مضخات، المشكلة إن المندوب بيسيب العميل بعد عرض السعر…' });
    ta.value = d.text || '';
    var count = el('div', { class: 'count' });
    function updateCount() {
      var n = (ta.value || '').trim().length;
      count.textContent = ar(n) + ' حرف · ' + (n < 30 ? 'محتاج كلام أكتر' : 'جاهز');
      count.className = 'count' + (n >= 30 ? ' ok' : '');
    }
    ta.addEventListener('input', function () { d.text = ta.value; updateCount(); save(); });
    updateCount();

    s.appendChild(el('div', { class: 'card' }, [
      el('h2', { text: 'نص الفويس نوت' }),
      el('p', { class: 'hint', text: 'لو حوّلت الصوت لمكتوب، النص بينزل هنا. تقدر تعدل فيه قبل التصميم.' }),
      ta,
      count
    ]));

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'big-btn', type: 'button',
      onclick: function () { runDesign(); }
    }, [document.createTextNode('التالي: صمّم الفورم')]));
    s.appendChild(bar);

    s.appendChild(stepNav('voice'));
    mainEl.appendChild(s);
  }

  /* ---------- تسجيل من المايك / record from the microphone ---------- */
  function recElapsed() { return Math.round((Date.now() - recT0) / 1000); }
  function stopRecording() {
    if (!recorder) return;
    try { recorder.stop(); } catch (e) {}
  }
  function startRecording(target) {
    recTarget = target || null;
    var L = (window.I18N && window.I18N.lang) || 'en';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast(L === 'en' ? 'No microphone access in this app' : 'مفيش وصول للمايك');
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var mime = '';
      ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].forEach(function (m) {
        if (!mime && window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) mime = m;
      });
      recChunks = [];
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recT0 = Date.now();
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      recorder.onstop = function () {
        clearInterval(recTimer); recTimer = null;
        stream.getTracks().forEach(function (t) { t.stop(); });
        var type = recorder.mimeType || 'audio/webm';
        var blob = new Blob(recChunks, { type: type });
        recorder = null;
        if (!blob.size) { render(); return; }
        var ext = type.indexOf('ogg') >= 0 ? '.ogg' : '.webm';
        pendingAudio = {
          name: 'record-' + new Date().toISOString().slice(11, 19).replace(/:/g, '') + ext,
          size: blob.size,
          file: new File([blob], 'record' + ext, { type: type })
        };
        render();
        if (recTarget === 'follow') { followAddAudio(pendingAudio.file, 'تسجيل ' + ar((followOf(current() || {}).notes || []).length + 1)); }
        else if (recTarget) { var r0 = current(); if (r0) transcribeAnswer(r0, recTarget); }
        else transcribe();
      };
      recorder.start();
      render();
      recTimer = setInterval(function () {
        var box = document.getElementById('rec-time');
        if (box) box.textContent = recElapsed() + 's';
      }, 500);
    }).catch(function (e) {
      recTarget = null;
      toast((L === 'en' ? 'Microphone not available: ' : 'المايك مش متاح: ') + (e && e.message ? e.message : ''));
    });
  }

  function pickAudio() {
    api.pickAudio().then(function (r) {
      if (!r) return;
      pendingAudio = { name: r.name, size: r.size, path: r.path };
      render();
    });
  }

  /* ---------- تحويل الصوت لمكتوب (على الجهاز) ---------- */
  function encodeWav(samples, rate) {
    var len = samples.length;
    var buf = new ArrayBuffer(44 + len * 2);
    var view = new DataView(buf);
    function str(off, s) { for (var i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); view.setUint32(4, 36 + len * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, len * 2, true);
    var off = 44;
    for (var i = 0; i < len; i++) {
      var v = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
      off += 2;
    }
    return new Uint8Array(buf);
  }

  async function decodeToWav16k(bytes) {
    var ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    var AC = window.AudioContext || window.webkitAudioContext;
    var ac = new AC();
    var audio;
    try {
      audio = await new Promise(function (res, rej) {
        var p = ac.decodeAudioData(ab, res, rej);
        if (p && p.then) p.then(res, rej);
      });
    } finally {
      try { ac.close(); } catch (e) {}
    }
    var rate = 16000;
    var frames = Math.max(1, Math.ceil(audio.duration * rate));
    var off = new OfflineAudioContext(1, frames, rate);
    var src = off.createBufferSource();
    src.buffer = audio;
    src.connect(off.destination);
    src.start();
    var rendered = await off.startRendering();
    return encodeWav(rendered.getChannelData(0), rate);
  }

  async function readAudioBytes(a) {
    if (a.file) return new Uint8Array(await a.file.arrayBuffer());
    var res = await api.readAudio(a.path);
    if (!res || res.ok === false) throw new Error(res && res.error ? res.error : 'مش قادر أقرا الملف');
    return new Uint8Array(res.bytes);
  }

  async function transcribe() {
    if (!pendingAudio) return;
    var model = appSettings.model || 'medium';
    try {
      modalOpen({ title: 'بجهّز الصوت', text: 'بفك ضغط الفويس نوت وأحوّله لمقاس الموديل…', pct: 5 });
      var bytes = await readAudioBytes(pendingAudio);
      var wav = await decodeToWav16k(bytes);
      modalBar_(15);

      var st = await api.modelStatus(model);
      if (!st.exists) {
        var label = 'موديل التحويل';
        (appSettings.models || []).forEach(function (m) { if (m.id === model) label = m.label; });
        modalOpen({
          title: 'تنزيل موديل التحويل مرة واحدة',
          text: 'التحويل بيشتغل على الجهاز. محتاج ينزّل ملف الموديل (' + label + ') مرة واحدة بس، وبعد كده البرنامج بيشتغل من غير نت.',
          bar: false,
          actions: [
            { label: 'نزّل دلوقتي', primary: true, onClick: function () { startDownloadAndTranscribe(wav, model); } },
            { label: 'إلغاء', onClick: function () { modalClose(); } }
          ]
        });
        return;
      }
      await runWhisper(wav, model);
    } catch (e) {
      modalClose();
      toast('التحويل وقف: ' + (e && e.message ? e.message : e));
    }
  }

  async function startDownloadAndTranscribe(wav, model) {
    modalOpen({ title: 'بينزّل الموديل…', text: 'سيبه شغال. مرة واحدة بس.', pct: 0 });
    var r = await api.ensureModel(model);
    if (!r.ok) {
      modalOpen({
        title: 'التنزيل ماقدرش يكمل',
        text: 'اتأكد إن فيه نت، وبعدين جرّب تاني. (' + (r.error || '') + ')',
        bar: false,
        actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }]
      });
      return;
    }
    await runWhisper(wav, model);
  }

  async function runWhisper(wav, model) {
    var saved = await api.saveWav(wav);
    if (!saved || !saved.path) throw new Error('مش قادر أحفظ الصوت المؤقت');
    modalOpen({ title: 'بيحوّل الصوت لمكتوب…', text: 'بيشتغل على المعالج. الفويس نوت الطويل بياخد وقت.', pct: 3 });
    var r = await api.transcribe({ wavPath: saved.path, model: model });
    if (!r.ok) {
      modalOpen({
        title: 'التحويل ماقدرش يكمل',
        text: (r.error || 'حصلت مشكلة') + '\nتقدر تكتب النص بإيدك تحت.',
        bar: false,
        actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }]
      });
      return;
    }
    state.design.text = r.text;
    pendingAudio = null;
    /* النص بيتحفظ مع العميل المفتوح كمان، مش بس في شاشة الفويس نوت */
    var recNote = current();
    if (recNote) {
      saveVoiceText(recNote, null, { text: r.text, segs: r.segs || [], cite: null, ms: r.ms || 0, audioSec: r.audioSec || 0, at: nowISO(), applied: false, label: '' });
    }
    /* بنسجّل الوقت الحقيقي على الجهاز عشان المرة الجاية نوريه رقم مش تخمين */
    if (r.ms && r.audioSec) {
      appSettings.lastRate = {
        model: model, ratio: Math.round((r.ms / 1000 / r.audioSec) * 100) / 100,
        ms: r.ms, audioSec: r.audioSec, threads: r.threads || 0, at: new Date().toISOString()
      };
      try { api.setSettings({ lastRate: appSettings.lastRate }); } catch (e) {}
    }
    save();
    modalClose();
    render();
    toast(r.ms ? 'اتحوّل لمكتوب في ' + durTxt(r.ms) : 'اتحوّل لمكتوب');
  }

  /* ---------- نص كل إجابة: تسجيل السؤال لوحده ----------
     كل سؤال بيتسجل لوحده، والنص بيتحفظ مع العميل، وبعد التحويل بنحاول نطبّقه
     على اختيارات السؤال. لو مفيش تطابق واضح، النص بيتحفظ والإجابة بتفضل فاضية
     لحد ما يختار بإيده — مفيش تخمين. */
  function voiceOf(rec) {
    if (!rec.voice || typeof rec.voice !== 'object') rec.voice = { note: null, byQuestion: {} };
    if (!rec.voice.byQuestion) rec.voice.byQuestion = {};
    return rec.voice;
  }

  /* توقيت مقروء: ٠:٤٢ */
  function mmss(ms) {
    var sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    return ar(Math.floor(sec / 60)) + ':' + ar(('0' + (sec % 60)).slice(-2));
  }
  /* نص للمقارنة: أرقام لاتينية، من غير ترقيم */
  function segNorm(t) {
    return digitsToAscii(String(t || '')).replace(/[^\u0621-\u064A0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  /* الجملة اللي فيها دليل الإجابة: أول مقطع فيه نص الإجابة أو رقمها، وباقي المقاطع بتتعدّ
     عشان الواجهة تقول إن الرقم اتقال أكتر من مرة بدل ما تخبّي ده. مفيش تطابق = مفيش توقيت. */
  function citeFor(segs, ans) {
    var list = (segs || []).filter(function (x) { return x && x.text; });
    if (!list.length) return null;
    var needles = [];
    if (Array.isArray(ans)) ans.forEach(function (x) { needles.push(String(x)); });
    else if (ans !== undefined && ans !== null && ans !== '') needles.push(String(ans));
    var hits = [];
    needles.forEach(function (n) {
      var nn = segNorm(n);
      if (!nn) return;
      var isNum = /^[0-9]+$/.test(nn);
      list.forEach(function (x) {
        var sn = segNorm(x.text);
        var found = isNum ? (' ' + sn + ' ').indexOf(' ' + nn + ' ') >= 0 : sn.indexOf(nn) >= 0;
        if (found && hits.indexOf(x) < 0) hits.push(x);
      });
    });
    if (!hits.length) return null;
    hits.sort(function (x, y) { return (x.from || 0) - (y.from || 0); });
    var first = hits[0];
    return { from: Number(first.from) || 0, to: Number(first.to) || 0, text: String(first.text), more: hits.length - 1 };
  }
  /* سطر التوقيت: «اتقال في ٠:٤٢ — «…»» أو «من غير توقيت» */
  function citeLine(cite, cls) {
    if (!cite) return el('div', { class: 'hint ' + (cls || ''), 'data-no-i18n': '1', text: 'من غير توقيت — التحويل مارجّعش مقاطع موقوتة للنص ده.' });
    return el('div', { class: 'hint ' + (cls || ''), 'data-no-i18n': '1',
      text: 'اتقال في ' + mmss(cite.from) + ' — «' + cite.text + '»' + (cite.more ? ' (وفي ' + ar(cite.more) + ' مقطع تاني فيه نفس الدليل)' : '') });
  }

  function saveVoiceText(rec, qid, info) {
    var v = voiceOf(rec);
    if (qid) v.byQuestion[qid] = info; else v.note = info;
    rec.updatedAt = nowISO();
  }

  /* الأرقام في الكلام: «٣٠٠ ألف» / «نص مليون» / 1,200,000.
     بنفضّل الرقم اللي جنبه وحدة (ألف/مليون) عشان «عندي ٦ مندوبين وإيرادي ٣٠٠ ألف» تاخد ٣٠٠ ألف. */
  var MULT = { '': 1, 'الف': 1000, 'الاف': 1000, 'مليون': 1e6, 'مليين': 1e6, 'مليار': 1e9 };
  function parseSpokenNumber(text) {
    var t = digitsToAscii(String(text || '')).replace(/[،,]/g, ' ').replace(/[إأآ]/g, 'ا');
    var re = /(?:(\d+(?:\.\d+)?)|(نص|نصف|ربع))\s*(الف|الاف|مليون|مليين|مليار)?/g;
    var m, best = null;
    while ((m = re.exec(t))) {
      var v = m[1] ? parseFloat(m[1]) : (m[2] === 'ربع' ? 0.25 : 0.5);
      var unit = m[3] || '';
      var cur = { num: v * (MULT[unit] || 1), unit: unit };
      if (!best) best = cur;
      else if (cur.unit && !best.unit) best = cur;
    }
    return best ? best.num : null;
  }

  /* مدى اختيار زي «٢٠٠ – ٥٠٠ ألف» أو «أقل من ٥٠ ألف» أو «أكتر من ٢ مليون» */
  function optionRange(opt) {
    var t = digitsToAscii(String(opt || '')).replace(/[٪%]/g, '').replace(/[إأآ]/g, 'ا').replace(/\s+/g, ' ').trim();
    function parts(s) {
      var mm = s.match(/(\d+(?:\.\d+)?)\s*(الف|الاف|مليون|مليين|مليار)?/);
      if (!mm) return null;
      return { v: parseFloat(mm[1]), mult: MULT[mm[2] || ''] || 1 };
    }
    var less = t.match(/^اقل من\s*(.+)$/);
    if (less) { var u = parts(less[1]); return u ? { min: -Infinity, max: u.v * u.mult } : null; }
    var more = t.match(/^(?:اكتر|اكثر|فوق)\s*من\s*(.+)$/);
    if (more) { var u2 = parts(more[1]); return u2 ? { min: u2.v * u2.mult, max: Infinity } : null; }
    var rng = t.split(/\s*(?:–|-|لـ|الي)\s*/);
    if (rng.length === 2) {
      function frac(s) {
        var w = normTitle(s);
        if (/^(نص|نصف)$/.test(w)) return 0.5;
        if (/^ربع$/.test(w)) return 0.25;
        return null;
      }
      var A = parts(rng[0]), B = parts(rng[1]);
      var fa = A ? null : frac(rng[0]), fb = B ? null : frac(rng[1]);
      if ((!A && fa === null) || (!B && fb === null)) return null;
      var unit = (A && A.mult !== 1) ? A.mult : ((B && B.mult !== 1) ? B.mult : 1);
      var bv = B ? B.v * (B.mult === 1 ? unit : B.mult) : null;
      var av = A ? A.v * (A.mult === 1 ? unit : A.mult) : null;
      var a = av !== null ? av : fa * bv;
      var b = bv !== null ? bv : fb * av;
      return { min: Math.min(a, b), max: Math.max(a, b) };
    }
    return null;
  }

  /* الرقم اللي قاله بيقع في مدى واحد بس → نختاره. لو وقع في اتنين، منختارش. */
  function bandFromText(q, text) {
    var num = parseSpokenNumber(text);
    if (num === null) return null;
    var hits = [];
    (q.options || []).forEach(function (opt) {
      var r = optionRange(opt);
      if (r && num >= r.min && num <= r.max) hits.push(opt);
    });
    return hits.length === 1 ? hits[0] : null;
  }

  /* اختيار من قايمة: بنشوف الاختيار نفسه جوه الكلام، وبعده أقرب اختيار بالتشابه */
  function matchOptions(options, text) {
    var t = normTitle(text);
    var hits = [], best = null, bestScore = 0;
    (options || []).forEach(function (opt) {
      var o = normTitle(opt);
      if (!o) return;
      if (t.indexOf(o) !== -1) { hits.push(opt); return; }
      var s = titleSim(opt, text);
      if (s > bestScore) { bestScore = s; best = opt; }
    });
    return { hits: hits, best: best, score: bestScore };
  }

  /* مقياس ١-٥ من الكلام: رقم، أو كلمة ترتيب */
  var SCALE_WORDS = [
    [/^(واحد|اول|أول|1)$/, 1], [/^(اتنين|اثنين|تاني|ثاني|2)$/, 2],
    [/^(تلاته|ثلاثه|ثلاثة|تلاتة|تالت|ثالث|3)$/, 3], [/^(اربعه|أربعة|رابع|4)$/, 4],
    [/^(خمسه|خمسة|خامس|5)$/, 5]
  ];
  function scaleFromText(text) {
    var t = digitsToAscii(text).replace(/[^\u0621-\u064A0-9\s]/g, ' ');
    var words = normTitle(t).split(' ').filter(function (w) { return w; });
    for (var i = 0; i < words.length; i++) {
      for (var k = 0; k < SCALE_WORDS.length; k++) {
        if (SCALE_WORDS[k][0].test(words[i])) return SCALE_WORDS[k][1];
      }
    }
    /* رقم لوحده بس: «٣٠٠ ألف» ميبقاش مقياس ٣ */
    var m = t.match(/(?:^|\s)([1-5])(?=\s|$)/);
    return m ? Number(m[1]) : null;
  }

  /* تطبيق نص على إجابة سؤال. بيرجّع {applied, label} */
  function applyAnswerText(rec, q, text) {
    var clean = String(text || '').trim();
    if (!clean) return { applied: false, label: '' };
    if (q.type === 'text') {
      rec.answers[q.id] = clean;
      if (q.id === 'client_name') rec.name = clean;
      if (q.id === 'client_phone') rec.phone = clean;
      return { applied: true, label: clean };
    }
    if (q.type === 'scale') {
      var n = scaleFromText(clean);
      if (n) { rec.answers[q.id] = n; return { applied: true, label: ar(n) + ' من ٥' }; }
      return { applied: false, label: '' };
    }
    var m = matchOptions(q.options, clean);
    if (q.type === 'multi') {
      if (m.hits.length) { rec.answers[q.id] = m.hits.slice(); return { applied: true, label: m.hits.join('، ') }; }
      if (m.best && m.score >= 0.6) { rec.answers[q.id] = [m.best]; return { applied: true, label: m.best }; }
      return { applied: false, label: '' };
    }
    if (m.hits.length) { rec.answers[q.id] = m.hits[0]; return { applied: true, label: m.hits[0] }; }
    var band = bandFromText(q, clean);
    if (band) { rec.answers[q.id] = band; return { applied: true, label: band }; }
    if (m.best && m.score >= 0.6) { rec.answers[q.id] = m.best; return { applied: true, label: m.best }; }
    return { applied: false, label: '' };
  }

  function findQuestion(qid) {
    var found = null;
    ((template().sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { if (q.id === qid) found = q; });
    });
    return found;
  }

  async function transcribeAnswer(rec, qid) {
    if (!pendingAudio) return;
    var q = findQuestion(qid);
    var model = appSettings.model || 'medium';
    try {
      modalOpen({ title: 'بجهّز التسجيل', text: 'بفك ضغط الصوت وأحوّله لمقاس الموديل…', pct: 5 });
      var bytes = await readAudioBytes(pendingAudio);
      var wav = await decodeToWav16k(bytes);
      modalBar_(15);
      var st = await api.modelStatus(model);
      if (!st.exists) {
        modalClose();
        toast('موديل التحويل مش منزّل. نزّله مرة واحدة من خطوة الفويس نوت، وبعدها كل الأسئلة بتتحوّل من غير نت.');
        return;
      }
      var saved = await api.saveWav(wav);
      if (!saved || !saved.path) throw new Error('مش قادر أحفظ الصوت المؤقت');
      modalOpen({ title: 'بيحوّل الصوت لمكتوب…', text: 'بيشتغل على المعالج.', pct: 3 });
      var r = await api.transcribe({ wavPath: saved.path, model: model });
      if (!r.ok) {
        modalOpen({
          title: 'التحويل ماقدرش يكمل', text: (r.error || 'حصلت مشكلة') + '\nتقدر تختار الإجابة بإيدك.',
          bar: false, actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }]
        });
        return;
      }
      pendingAudio = null;
      if (r.ms && r.audioSec) {
        appSettings.lastRate = {
          model: model, ratio: Math.round((r.ms / 1000 / r.audioSec) * 100) / 100,
          ms: r.ms, audioSec: r.audioSec, threads: r.threads || 0, at: nowISO()
        };
        try { api.setSettings({ lastRate: appSettings.lastRate }); } catch (e) {}
      }
      var res = q ? applyAnswerText(rec, q, r.text) : { applied: false, label: '' };
      if (res && res.applied) rec.answersAt = nowISO();
      var segs = (r.segs || []).map(function (x) { return { from: x.from, to: x.to, text: String(x.text || '') }; });
      var cite = citeFor(segs, res.applied && q ? rec.answers[qid] : null);
      saveVoiceText(rec, qid, {
        text: r.text, segs: segs, cite: cite, ms: r.ms || 0, audioSec: r.audioSec || 0,
        at: nowISO(), applied: res.applied, label: res.label || ''
      });
      save();
      modalClose();
      render();
      toast(res.applied ? ('اتسجل: ' + res.label) : 'النص اتحفظ، بس مفيش اختيار مطابق — اختار بإيدك');
    } catch (e) {
      modalClose();
      toast('التحويل وقف: ' + (e && e.message ? e.message : e));
    }
  }

  function voiceRow(rec, q) {
    var v = voiceOf(rec);
    var mine = v.byQuestion[q.id] || null;
    var isRec = !!(recorder && recTarget === q.id);
    var row = el('div', { class: 'voice-row', 'data-no-i18n': '1' });
    row.appendChild(el('button', {
      class: 'btn btn-sm ' + (isRec ? 'btn-primary' : 'btn-soft'), type: 'button',
      onclick: function () { if (isRec) stopRecording(); else startRecording(q.id); }
    }, [document.createTextNode(isRec ? 'اقفل وحوّل لمكتوب' : 'سجّل الإجابة بالصوت')]));
    if (isRec) row.appendChild(el('span', { class: 'file-chip', id: 'rec-time', text: recElapsed() + ' ثانية' }));
    if (mine) {
      var line = el('div', { class: 'voice-text', 'data-no-i18n': '1' });
      line.appendChild(el('span', { class: 'voice-tag', text: mine.applied ? ('اتسجل: ' + mine.label) : 'النص محفوظ، مفيش اختيار مطابق' }));
      line.appendChild(el('div', { class: 'voice-body', 'data-no-i18n': '1', text: mine.text || '' }));
      row.appendChild(line);
      /* التوقيت بيظهر دايمًا: لو التحويل مارجّعش مقاطع بنقول «من غير توقيت» بدل ما نسكت */
      row.appendChild(citeLine(mine.cite || null));
      row.appendChild(el('button', {
        class: 'btn btn-sm', type: 'button',
        onclick: function () { delete voiceOf(rec).byQuestion[q.id]; save(); render(); }
      }, [document.createTextNode('امسح النص')]));
    }
    return row;
  }

  /* ---------------- ٣. تصميم الفورم ---------------- */
  function runDesign() {
    var d = state.design;
    var text = (d.text || '').trim();
    if (text.length < 30) { toast('النص قصير، محتاج كلام أكتر عن العميل'); return; }
    /* فحص السكربت شرط: تسجيل ما جاوبش ولا سؤال من السكربت مايطلعش منه فورم */
    if (window.RakzaScript) {
      var chkS = window.RakzaScript.check(text, window.RakzaScript.CLIENT);
      if (chkS.answered.length === 0) { toast('التسجيل ما جاوبش ولا سؤال من رسالة العميل — ارجع وابعتله الرسالة تاني'); view = 'script'; render(); return; }
      if (!chkS.ok) toast('التسجيل ناقص ' + chkS.missing.length + ' سؤال من رسالة العميل');
    }
    /* حالة التعريف شرط: مفيش فورم قبل ما الحالة تتعرّف */
    if (window.RakzaDef) {
      var ds = window.RakzaDef.status(state.definition);
      if (!ds.ok) { toast(ds.line); view = 'definition'; render(); return; }
    }
    var typeId = d.type || Lib.classifyClient(text, null).type;
    var out = Engine.designForm(text, {
      clientType: typeId, learner: d.learner !== false, library: state.library, perDimension: 2,
      definition: state.definition
    });
    if (out && out.refused) { toast(out.reason || 'الحالة مش معرّفة'); view = 'definition'; render(); return; }
    /* كل نص في الفورم بيمر على إعداد الجنس قبل ما يتخزن */
    if (window.RakzaGender && out && out.template) {
      var gres = window.RakzaGender.applyTemplate(out.template, (window.RakzaGender.settings() || {}).client);
      out.template = gres.template;
      out.genderLine = gres.line;
      out.genderRejected = gres.rejected;
    }
    d.last = out;
    d.type = typeId;
    save();
    view = 'design';
    render();
  }

  /* ---------------- ٠. البداية ---------------- */
  /* أول خطوة: رسالة جاهزة تتبعت للعميل، يرد عليها بفويس نوت، والفويس نوت ده هو
     اللي بيدخل بيه على حالة التعريف والفورم. أسئلة المشكلة مكانها بعد التعريف. */
  function screenScript() {
    var s = el('div', { class: 'screen' });
    s.appendChild(stepTimeLine('script'));
    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'البداية' }),
        el('div', { class: 'sub', text: 'رسالة تبعتها للعميل، يرد بفويس نوت، والتسجيل ده هو اللي بيتبني عليه التعريف والفورم.' })
      ])
    ]));

    var d = state.design || (state.design = { text: '', type: '', learner: true, last: null });
    if (d.clientName === undefined) d.clientName = '';
    var gset = window.RakzaGender ? window.RakzaGender.settings() : { sender: 'm', client: 'm' };
    if (!d.senderGender) d.senderGender = gset.sender;
    if (!d.clientGender) d.clientGender = (window.RakzaScript && d.clientName) ? window.RakzaScript.guessGender(d.clientName) : gset.client;
    var genInfo = window.RakzaScript ? window.RakzaScript.generate(d.clientGender, d.senderGender) : { questions: [], rejected: [], line: '', library: '' };
    if (!d.beginMsg || d.beginFrom === 'قالب جاهز') d.beginMsg = window.RakzaScript ? window.RakzaScript.clientText(d.senderGender, d.clientGender) : '';
    if (!d.beginFrom) d.beginFrom = 'قالب جاهز';

    var nameCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'العميل' })]);
    nameCard.appendChild(el('input', {
      type: 'text', value: d.clientName || '', placeholder: 'اسم العميل', 'data-fkey': 'script:clientName',
      oninput: function (e) {
        d.clientName = e.target.value;
        if (window.RakzaScript) d.clientGender = window.RakzaScript.guessGender(d.clientName) || d.clientGender;
        if (d.beginFrom === 'قالب جاهز' && window.RakzaScript) d.beginMsg = window.RakzaScript.clientText(d.senderGender, d.clientGender);
        save();
        if (screenScript._t2) clearTimeout(screenScript._t2);
        screenScript._t2 = setTimeout(function () { if (view === 'script') render(); }, 500);
      }
    }));
    /* جنسين منفصلين: المرسل بيحكم صيغة المتكلم، والعميل بيحكم صيغة المخاطب */
    function genderRow(label, get, set) {
      var row = el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
        el('span', { class: 'tag', text: label }),
        el('button', {
          class: 'pill' + (get() === 'm' ? ' on' : ''), type: 'button',
          onclick: function () { set('m'); if (d.beginFrom === 'قالب جاهز' && window.RakzaScript) d.beginMsg = window.RakzaScript.clientText(d.senderGender, d.clientGender); save(); render(); }
        }, [document.createTextNode('راجل')]),
        el('button', {
          class: 'pill' + (get() === 'f' ? ' on' : ''), type: 'button',
          onclick: function () { set('f'); if (d.beginFrom === 'قالب جاهز' && window.RakzaScript) d.beginMsg = window.RakzaScript.clientText(d.senderGender, d.clientGender); save(); render(); }
        }, [document.createTextNode('ست')])
      ]);
      return row;
    }
    nameCard.appendChild(genderRow('المرسل', function () { return d.senderGender; }, function (v) { d.senderGender = v; }));
    nameCard.appendChild(genderRow('العميل', function () { return d.clientGender; }, function (v) { d.clientGender = v; }));
    s.appendChild(nameCard);

    /* عدّاد الشفافية: كام سؤال، كام عدّى شرط المقارنة، كام اترفض، والمكتبة شغالة ولا فاضية */
    var countCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'أسئلة الرسالة' }),
      el('p', { class: 'hint', text: genInfo.line || 'مفيش أسئلة' }),
      el('p', { class: 'hint', text: genInfo.library || '' })
    ]);
    if (genInfo.rejected && genInfo.rejected.length) {
      var rl = el('ul', { class: 'why-list' });
      genInfo.rejected.forEach(function (r) { rl.appendChild(el('li', { text: 'اترفض: ' + r.q + ' — السبب: ' + r.why.join('، ') })); });
      countCard.appendChild(rl);
    }
    s.appendChild(countCard);

    var genBar = el('div', { class: 'stepbar' });
    genBar.appendChild(el('button', {
      class: 'btn btn-primary', type: 'button',
      onclick: function () {
        var known = [];
        var def = state.definition || {};
        ['field', 'experience', 'daily', 'size', 'buyer'].forEach(function (k) { if (def[k]) known.push(def[k]); });
        var btn = this;
        btn.disabled = 'disabled';
        var done = function (txt, from) { d.beginMsg = txt; d.beginFrom = from; save(); render(); };
        if (api.llm && api.llm.compose) {
          api.llm.compose({ clientName: d.clientName || '', known: known.join(' — '), gender: d.clientGender || '', senderGender: d.senderGender || 'm' }).then(function (r) {
            if (r && r.ok && r.text && r.text.length > 40) done(r.text, 'الموديل المحلي');
            else { btn.disabled = null; done(window.RakzaScript.clientText(d.senderGender, d.clientGender), 'قالب جاهز (الموديل مش متاح)'); }
          }, function () { btn.disabled = null; done(window.RakzaScript.clientText(d.senderGender, d.clientGender), 'قالب جاهز (الموديل مش متاح)'); });
        } else {
          btn.disabled = null;
          done(window.RakzaScript.clientText(d.senderGender, d.clientGender), 'قالب جاهز (الموديل مش متاح)');
        }
      }
    }, [document.createTextNode('ولّد الرسالة')]));
    s.appendChild(genBar);

    var msgCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'الرسالة اللي هتبعتها' }),
      el('p', { class: 'hint', text: 'المصدر: ' + (d.beginFrom || 'قالب جاهز') })
    ]);
    msgCard.appendChild(el('pre', { style: 'white-space:pre-wrap;margin:0;font-family:inherit;line-height:1.9;text-align:right', text: d.beginMsg }));
    s.appendChild(msgCard);

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'btn btn-primary', type: 'button',
      onclick: function () {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(d.beginMsg).then(function () { toast('الرسالة اتنسخت — الصقها في واتساب'); }, function () { toast('مش قادر ينسخ'); });
        else toast('النسخ مش متاح');
      }
    }, [document.createTextNode('انسخ الرسالة')]));
    bar.appendChild(el('button', {
      class: 'btn', type: 'button',
      onclick: function () { api.saveBackup(d.beginMsg, '.txt').then(function (r) { if (r && r.ok) toast('اتحفظت: ' + r.path); }); }
    }, [document.createTextNode('احفظ الرسالة (TXT)')]));
    s.appendChild(bar);

    var recCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'رد العميل (فويس نوت)' })]);
    recCard.appendChild(el('p', { class: 'hint', text: 'ارفع التسجيل من جهازك، أو الزق النص بتاعه هنا. البرنامج بيفرّغه ويكمّل بيه.' }));
    var recBar = el('div', { class: 'stepbar' });
    recBar.appendChild(el('button', {
      class: 'btn', type: 'button',
      onclick: function () {
        var btn = this;
        btn.disabled = 'disabled';
        btn.textContent = 'بيفرّغ…';
        api.pickAudio().then(function (r) {
          if (!r || r.canceled) { btn.disabled = null; btn.textContent = 'ارفع الفويس نوت'; return null; }
          if (r.error) { btn.disabled = null; btn.textContent = 'ارفع الفويس نوت'; toast('مش قادر أقرا الملف'); return null; }
          return api.readAudio(r.path).then(function (a) {
            if (!a || a.error) { toast('مش قادر أقرا الصوت'); return null; }
            return api.transcribe({ bytes: a.bytes, name: r.name || 'note.wav' }).then(function (t) {
              btn.disabled = null; btn.textContent = 'ارفع الفويس نوت';
              if (!t || t.error || !t.text) { toast('التفريغ مارجعش نص'); return null; }
              d.text = t.text; save(); render();
              toast('اتفرّغ — راجع النص تحت');
              return null;
            });
          });
        }).catch(function () { btn.disabled = null; btn.textContent = 'ارفع الفويس نوت'; toast('حصلت مشكلة في الرفع'); });
      }
    }, [document.createTextNode('ارفع الفويس نوت')]));
    s.appendChild(recBar);
    recCard.appendChild(el('textarea', {
      rows: 6, style: 'width:100%;font-family:inherit;line-height:1.8', 'data-fkey': 'voice:text',
      placeholder: 'أو الزق نص التسجيل هنا…',
      value: d.text || '',
      oninput: function (e) {
        d.text = e.target.value; save();
        /* الفحص بيعيد الرسم بعد وقفة قصيرة، عشان سطر النتيجة يتحدّث مع الكتابة */
        if (screenScript._t) clearTimeout(screenScript._t);
        screenScript._t = setTimeout(function () { if (view === 'script') render(); }, 600);
      }
    }));
    s.appendChild(recCard);

    var transcript = d.text || '';
    var qs = window.RakzaScript ? window.RakzaScript.CLIENT : [];
    var chk = window.RakzaScript ? window.RakzaScript.check(transcript, qs) : null;
    if (chk && chk.total) {
      var c = el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'فحص التسجيل' }),
        el('p', { class: 'hint', text: transcript ? chk.line : 'لسه مفيش تسجيل.' })
      ]);
      if (transcript) {
        var ul = el('ul', { class: 'why-list' });
        chk.answered.forEach(function (a) { ul.appendChild(el('li', { text: 'اتجاوب: ' + a.q + ' — الدليل: ' + a.evidence })); });
        chk.missing.forEach(function (m) { ul.appendChild(el('li', { text: 'ناقص: ' + m.q })); });
        c.appendChild(ul);
        c.appendChild(el('div', { style: 'margin-top:10px' }, [
          el('button', {
            class: 'btn' + (chk.ok ? ' btn-primary' : ''), type: 'button',
            onclick: function () {
              if (!window.RakzaScript) return;
              /* النص بيتقري من الحالة نفسها، مش من نسخة وقت الرسم */
              var live = (state.design && state.design.text) || '';
              var built = window.RakzaScript.buildDefinition(live);
              state.definition = Object.assign({}, state.definition || {}, built);
              save(); view = 'definition'; render();
              toast(chk.ok ? 'حالة التعريف اتبنت من التسجيل — راجعها' : 'التعريف اتبنى من اللي اتقال — الناقص فاضل');
            }
          }, [document.createTextNode(chk.ok ? 'كمّل: حالة التعريف' : 'كمّل باللي اتقال (ناقص ' + ar(chk.missing.length) + ')')])
        ]));
      }
      s.appendChild(c);
    }

    var bar2 = el('div', { class: 'stepbar' });
    bar2.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { view = 'voice'; render(); } }, [document.createTextNode('التالي: الفويس نوت')]));
    s.appendChild(bar2);

    mainEl.appendChild(s);
  }

  /* ---------------- ٢-ب. حالة التعريف ---------------- */
  /* قبل أي فورم: مين العميل ده بالظبط. الحاجات دي حقائق عن الشخص، مش أسئلة تشخيص.
     بتتاخد من الفويس نوت لو قالها، أو تتكتب هنا. مفيش افتراض ولا قيمة افتراضية. */
  function screenDefinition() {
    if (!state.definition || typeof state.definition !== 'object') state.definition = { field: '', experience: '', daily: '', size: '', buyer: '', evidence: {} };
    var def = state.definition;
    var s = el('div', { class: 'screen' });
    s.appendChild(stepTimeLine('definition'));
    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'حالة التعريف' }),
        el('div', { class: 'sub', text: 'قبل الفورم: مين العميل ده بالظبط. الفورم مش بيتولد قبل ما الخمس حاجات تكتمل.' })
      ]),
      el('button', { class: 'btn', type: 'button', onclick: function () { view = 'voice'; render(); } }, [document.createTextNode('رجوع للفويس نوت')])
    ]));

    var st = window.RakzaDef ? window.RakzaDef.status(def) : { ok: false, missing: [], line: 'سجل التعريف مش محمّل' };
    s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'الحالة' }),
      el('p', { class: 'hint', text: st.line })
    ]));

    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'التعريف' })]);
    (window.RakzaDef ? window.RakzaDef.FIELDS : []).forEach(function (f) {
      var ev = (def.evidence || {})[f.id];
      card.appendChild(el('div', { class: 'why' }, [
        el('span', { class: 'tag', text: f.name }),
        document.createTextNode(' ' + f.ask),
        ev ? el('span', { class: 'tag', text: 'دليل من الفويس نوت: ' + ev, style: 'margin-inline-start:6px' }) : null
      ]));
      card.appendChild(el('input', {
        type: 'text', value: def[f.id] || '', placeholder: f.hint,
        oninput: function (e) { def[f.id] = e.target.value; save(); }
      }));
    });
    s.appendChild(card);

    /* أسئلة المشكلة: خطوة بعد التعريف، مش جزء من رسالة العميل الأولى */
    if (window.RakzaScript && window.RakzaScript.FLOOR) {
      var fc = el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'بعد كده: أسئلة المشكلة (تسجيل تاني)' }),
        el('p', { class: 'hint', text: 'التعريف بيقول مين العميل. الأسئلة دي بتقول إيه اللي بيوجعه. تلاتة ثابتة، مابتقلّش.' })
      ]);
      window.RakzaScript.FLOOR.forEach(function (q, i) {
        fc.appendChild(el('div', { class: 'why' }, [el('span', { class: 'tag', text: ar(i + 1) }), document.createTextNode(' ' + q.q)]));
        fc.appendChild(el('div', { class: 'why', style: 'margin:2px 0 10px' }, [
          el('span', { class: 'tag', text: 'الغرض' }),
          document.createTextNode(' ' + q.purpose.measures + ' ← ' + q.purpose.feeds),
          el('span', { class: 'tag', text: 'الإجابة المتوقعة: ' + q.purpose.expects, style: 'margin-inline-start:6px' })
        ]));
      });
      s.appendChild(fc);
    }

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'btn', type: 'button',
      onclick: function () {
        if (!window.RakzaDef) { toast('سجل التعريف مش محمّل'); return; }
        var text = (state.design && state.design.text) || '';
        var ex = window.RakzaDef.extract(text);
        var keys = Object.keys(ex.found);
        def.evidence = Object.assign({}, def.evidence || {}, ex.evidence);
        save(); render();
        toast(keys.length ? ('الفويس نوت فيه دليل على: ' + keys.map(function (k) { var f = window.RakzaDef.FIELDS.filter(function (x) { return x.id === k; })[0]; return f ? f.name : k; }).join('، ') + ' — اكتبهم في الخانات') : 'الفويس نوت مافيهوش تعريف واضح — اكتب الخمس حاجات بنفسك');
      }
    }, [document.createTextNode('استخرج من الفويس نوت')]));

    var st2 = window.RakzaDef ? window.RakzaDef.status(def) : { ok: false };
    bar.appendChild(el('button', {
      class: 'btn btn-primary', type: 'button',
      onclick: function () { if (!st2.ok) { toast('الحالة ناقصة: ' + (st2.missing || []).map(function (m) { return m.name; }).join('، ')); return; } view = 'design'; render(); },
      disabled: st2.ok ? null : 'disabled'
    }, [document.createTextNode(st2.ok ? 'التالي: الفورم' : 'الفورم مقفول لحد ما التعريف يكتمل')]));
    s.appendChild(bar);

    mainEl.appendChild(s);
  }

  function screenDesign() {
    var d = state.design;
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('design'));
    s.appendChild(stepTimeLine('design'));

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'الفورم' }),
        el('div', { class: 'sub', text: d.last ? 'متصمّم من نص الفويس نوت. عدّل أي سؤال قبل ما تعتمده.' : 'لسه مفيش فورم متصمّم.' })
      ]),
      el('button', { class: 'btn', type: 'button', onclick: function () { view = 'voice'; render(); } }, [document.createTextNode('رجوع للفويس نوت')])
    ]));

    if (!d.last) {
      s.appendChild(el('div', { class: 'card' }, [
        el('h2', { text: 'محتاج فويس نوت الأول' }),
        el('p', { class: 'hint', text: 'ارجع للخطوة ١ وحط نص كلامك عن العميل، وبعدها الفورم بيتصمّم لوحده.' }),
        el('div', { style: 'margin-top:10px' }, [
          el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { view = 'voice'; render(); } }, [document.createTextNode('روح للفويس نوت')])
        ])
      ]));
      mainEl.appendChild(s);
      return;
    }

    var tpl = d.last.template;
    var auto = Lib.classifyClient(d.text, null);

    var controls = el('div', { class: 'card' }, [
      el('h2', { text: 'إعدادات الفورم' }),
      el('p', { class: 'hint', text: 'نوع العميل بيحدد القياسات. المتوقع من النص: ' + typeName(auto.type) })
    ]);
    var pills = el('div', { class: 'pills' });
    pills.appendChild(el('button', {
      class: 'pill' + (d.type === '' ? ' on' : ''), type: 'button',
      onclick: function () { d.type = ''; runDesign(); }
    }, [document.createTextNode('تلقائي')]));
    Lib.TYPES.forEach(function (t) {
      pills.appendChild(el('button', {
        class: 'pill' + (d.type === t.id ? ' on' : ''), type: 'button',
        onclick: function () { d.type = t.id; runDesign(); }
      }, [document.createTextNode(t.name)]));
    });
    controls.appendChild(el('span', { class: 'field-label', text: 'نوع العميل' }));
    controls.appendChild(pills);
    controls.appendChild(el('span', { class: 'field-label', text: 'أسئلة المتدرب في الفورم', style: 'margin-top:14px' }));
    var lpills = el('div', { class: 'pills' });
    lpills.appendChild(el('button', {
      class: 'pill' + (d.learner ? ' on' : ''), type: 'button',
      onclick: function () { d.learner = !d.learner; runDesign(); }
    }, [document.createTextNode(d.learner ? 'داخلة الفورم (١٢ قياس)' : 'مش داخلة الفورم')]));
    controls.appendChild(lpills);
    controls.appendChild(el('p', {
      class: 'hint',
      text: d.learner
        ? 'الفورم بيسأل عن المتدرب كمان (دافعه، ومين طلب التدريب، ووقته). لو مش عايز، دوس الزرار وهيشيلها.'
        : 'الفورم بيسأل عن شغله بس. دوس الزرار لو عايز تضيف أسئلة المتدرب (دافعه، ومين طلب التدريب، ووقته).'
    }));
    s.appendChild(controls);

    var audit = Lib.auditForm(tpl);
    var count = 0;
    tpl.sections.forEach(function (sec) { count += sec.questions.length; });
    s.appendChild(el('div', { class: 'stats' }, [
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(count) }), el('div', { class: 'l', text: 'سؤال' })]),
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(tpl.sections.length) }), el('div', { class: 'l', text: 'أقسام' })]),
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(audit.score) + ' / ' + ar(100) }), el('div', { class: 'l', text: 'جودة الصياغة' })]),
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar((d.last.signals.keywords || []).length) }), el('div', { class: 'l', text: 'كلمات مفتاحية من كلامه' })])
    ]));

    if (d.last && d.last.signals && d.last.signals.speechLine) {
      s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'صياغة الأسئلة' }),
        el('p', { class: 'hint', text: 'قاعدة المكتبة: السؤال بصيغة اللي بيقوله حد، مش صيغة استمارة.' }),
        el('p', { text: d.last.signals.speechLine })
      ]));
    }

    if (d.last && d.last.genderLine) {
      s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'الجنس' }),
        el('p', { class: 'hint', text: 'الإعداد العام: ' + ((window.RakzaGender && window.RakzaGender.settings().sender === 'f') ? 'المرسل ست' : 'المرسل راجل') + ' · ' + ((window.RakzaGender && window.RakzaGender.settings().client === 'f') ? 'العميل ست' : 'العميل راجل') }),
        el('p', { text: d.last.genderLine })
      ]));
    }

    if (audit.issues && audit.issues.length) {
      s.appendChild(el('div', { class: 'card' }, [
        el('h2', { text: 'ملاحظات على الصياغة' }),
        el('p', { class: 'hint', text: 'كل ملاحظة مربوطة بقاعدة ومصدرها.' }),
        el('ul', { class: 'flags' }, audit.issues.slice(0, 6).map(function (it) {
          return el('li', { class: 'sev-' + it.issue.severity }, [
            el('strong', { text: it.issue.name + ': ' }),
            document.createTextNode(it.issue.hint + ' '),
            el('span', { class: 'tag', text: Lib.src(it.issue.source) })
          ]);
        }))
      ]));
    }

    var grid = el('div', { class: 'qgrid' });
    tpl.sections.forEach(function (sec) {
      var card = el('div', { class: 'card' }, [
        el('h2', { text: secTitle(sec.title) }),
        sec.hint ? el('p', { class: 'hint', text: sec.hint }) : null
      ]);
      sec.questions.forEach(function (q, qi) {
        var row = el('div', { class: 'qedit' }, [
          el('input', {
            type: 'text', value: q.q,
            oninput: function (e) { q.q = e.target.value; save(); }
          }),
          el('div', { class: 'why' }, [
            el('span', { class: 'tag', text: q.type === 'scale' ? 'مقياس' : q.type === 'multi' ? 'متعدد' : q.type === 'text' ? 'كتابة' : 'اختيار' }),
            document.createTextNode(' ' + (q.why || '')),
            q.source ? el('span', { class: 'tag', text: Lib.src(q.source), style: 'margin-inline-start:6px' }) : null
          ]),
          (function () {
            var pur = window.RakzaPurpose ? window.RakzaPurpose.get(q) : null;
            return el('div', { class: 'why', 'data-no-i18n': '1' }, [
              el('span', { class: 'tag', text: 'الغرض' }),
              document.createTextNode(' ' + (pur ? (pur.measures + ' ← ' + pur.feeds) : 'مفيش غرض مسجل — السؤال ده مش هيدخل الفورم'))
            ]);
          })()
        ]);
        card.appendChild(row);
      });
      grid.appendChild(card);
    });
    s.appendChild(grid);

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'big-btn', type: 'button',
      onclick: function () { approveForm(); }
    }, [document.createTextNode('اعتمد الفورم وابدأ الإجابات')]));
    s.appendChild(bar);

    s.appendChild(stepNav('design'));
    mainEl.appendChild(s);
  }

  function approveForm() {
    var d = state.design;
    if (!d.last || !d.last.template) { toast('مفيش فورم معتمد'); return; }
    state.template = clone(d.last.template);
    var rec = {
      id: uid('client'), name: '', phone: '', type: d.type || '',
      answers: {}, createdAt: nowISO(), updatedAt: nowISO()
    };
    state.clients.push(rec);
    currentId = rec.id;
    saveNow();
    view = 'answers';
    render();
    toast('الفورم معتمد، ابدأ الإجابات');
  }

  /* ---------------- ٥. الاختبار المخصصّ ---------------- */
  var testDraft = null; /* {clientId, test, answers, score} */
  var mapDraft = null; /* {recId, formId, items, resp, picks} — شاشة مطابقة أسئلة الفورم */

  function testsOf(rec) {
    if (!Array.isArray(rec.tests)) rec.tests = [];
    return rec.tests;
  }

  function analysisOf(rec) {
    try { return window.RakzaRules ? RakzaRules.analyze(rec.answers, { at: nowISO() }) : null; } catch (e) { return null; }
  }

  function dimName(id) {
    var m = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
    return m[id] || id;
  }

  /* ---------------- متابعة: أسئلة + فويس نوتس ---------------- */
  function followOf(rec) {
    if (!rec.follow || typeof rec.follow !== 'object') rec.follow = { questions: [], notes: [], review: [], text: '', pulledAt: null };
    var f = rec.follow;
    if (!Array.isArray(f.questions)) f.questions = [];
    if (!Array.isArray(f.notes)) f.notes = [];
    if (!Array.isArray(f.review)) f.review = [];
    return f;
  }

  /* أسئلة المتابعة بتتولّد من نتايج الفورم والتحليل — مفيش تخمين ومفيش كلام تسويقي */
  function followQuestionsFrom(rec) {
    var R = analysisOf(rec) || {};
    var out = [];
    var seen = {};
    (R.verdicts || []).forEach(function (v) {
      var name = v.name || dimName(v.dim);
      if (!name || seen[name]) return;
      seen[name] = true;
      var ev = (v.evidence || [])[0];
      out.push('في «' + name + '»: آخر ٣ مرات حصل إيه بالظبط؟' + (ev && ev.value ? ' إجابتك في الفورم كانت «' + ev.value + '»، وعايز مثال حقيقي.' : ''));
    });
    ((R.gaps && R.gaps.dimsWithoutEvidence) || []).forEach(function (d) {
      var name = dimName(d);
      if (!name || seen[name]) return;
      seen[name] = true;
      out.push('في «' + name + '»: آخر مرة عملت إيه؟ عايز موقف واحد بكلامك.');
    });
    (R.conflicts || []).forEach(function (c) {
      if (c && c.text) out.push('محتاج توضيح في نقطة: ' + c.text + ' — إيه الصح عندك؟');
    });
    out.push('كام ساعة في الأسبوع تقدر تخصصها للتدريب؟');
    out.push('فاضل كام أسبوع قبل ما تحتاج النتيجة تبان؟');
    out.push('إيه أهم حاجة عايز تتغير في شغلك بعد التدريب؟');
    return out;
  }

  function followBuildText(rec) {
    var f = followOf(rec);
    var lines = [];
    lines.push('أسئلة متابعة — ' + (rec.name || 'العميل'));
    lines.push('بعد ما قريت إجاباتك على الفورم، محتاج منك الإجابات دي. ينفع تبعتهم فويس نوت.');
    lines.push('');
    f.questions.forEach(function (q, i) {
      lines.push(ar(i + 1) + '. ' + q.text);
      lines.push('الإجابة:');
      lines.push('');
    });
    return lines.join('\n');
  }

  /* بنقرا الأسئلة من النص المعدّل: كل سطر مرقّم = سؤال، والإجابات القديمة بتفضل مربوطة بنفس نص السؤال */
  /* المحور من نص السؤال: الأسئلة المولّدة بتبدأ باسم المحور، فبنرجّعه من الاسم نفسه */
  var DIM_NAMES = { offer: 'المنتج والسعر', team: 'الفريق', process: 'طريقة البيع', problem: 'المشكلة', money: 'الأرقام', buyer: 'العميل وقراره' };
  function dimFromText(t) {
    var txt = String(t || '');
    var keys = Object.keys(DIM_NAMES);
    for (var i = 0; i < keys.length; i++) {
      if (txt.indexOf(DIM_NAMES[keys[i]]) >= 0) return keys[i];
    }
    return null;
  }

  function followParseText(rec, text) {
    var f = followOf(rec);
    var old = {};
    f.questions.forEach(function (q) { old[q.text] = q.answer; });
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var m = line.match(/^\s*[٠-٩0-9]+\s*[.)\-]\s*(.+?)\s*$/);
      if (m && m[1]) out.push({ id: 'fq_' + (out.length + 1), text: m[1], dim: dimFromText(m[1]), answer: old[m[1]] || null });
    });
    f.questions = out;
    f.text = String(text || '');
    rec.followAt = nowISO();
    save();
    return out.length;
  }

  var FOLLOW_STOP = ['من', 'في', 'على', 'عن', 'مع', 'اللي', 'ايه', 'إيه', 'هو', 'هي', 'كان', 'كانت', 'يكون',
    'آخر', 'اخر', 'مرة', 'كام', 'قد', 'ده', 'دي', 'أنا', 'انا', 'انت', 'احنا', 'بعد', 'قبل', 'حاجة',
    'عشان', 'مش', 'أيوه', 'ايوه', 'بالظبط', 'بالتحديد', 'مثال', 'حقيقي', 'كلامك', 'عايز', 'محتاج', 'مرات', 'حصل'];
  function followTokens(t) {
    return segNorm(t).split(' ').filter(function (w) { return w.length >= 3 && FOLLOW_STOP.indexOf(w) < 0; });
  }

  /* توزيع كلام الفويس نوتس على الأسئلة: تطابق بكلمات السؤال.
     أي جملة مش واضحة بتروح قايمة «محتاج تحديد» — ممنوع تخمين سؤال. */
  /* اختيارين في نفس الجملة، أو نفي قبل الاختيار = مفيش تطبيق. الجملة تروح المراجعة بسبب مكتوب. */
  /* كلمات الفويس بتربط الجملة بمحور — من غير ما نعتمد على نص سؤال المتابعة */
  var DIM_WORDS = {
    offer: ['سعر', 'أسعار', 'اسعار', 'أرخص', 'ارخص', 'أغلى', 'اغلى', 'غالي', 'رخيص', 'منافس', 'منافسين', 'سوق', 'قيمة', 'عرض', 'عروض', 'منتج', 'بضاعة'],
    team: ['فريق', 'مندوب', 'مندوبين', 'موظف', 'موظفين', 'تدريب', 'مبتدئ', 'خبرة', 'تعيين'],
    process: ['بيع', 'بيبيع', 'صفقة', 'صفقات', 'طريقة', 'خطوات', 'مكالمة', 'كول', 'واتساب', 'متابعة'],
    problem: ['مشكلة', 'مشاكل', 'خسارة', 'بنخسر', 'شكوى', 'تأخير', 'غلط', 'تعطل'],
    money: ['هامش', 'ربح', 'أرباح', 'ارباح', 'إيراد', 'ايراد', 'تكلفة', 'مصاريف', 'ميزانية', 'أرقام'],
    buyer: ['عميل', 'عملاء', 'قرار', 'بيقارن', 'مقارنة', 'ثقة']
  };
  function dimsInText(t) {
    var low = segNorm(t);
    var out = [];
    Object.keys(DIM_WORDS).forEach(function (d) {
      var hit = DIM_WORDS[d].some(function (w) { return low.indexOf(segNorm(w)) >= 0; });
      if (hit) out.push(d);
    });
    return out;
  }

  function optionHitsFor(q, text) {
    var t = segNorm(text);
    var hits = [];
    ((q && q.options) || []).forEach(function (o) {
      var on = segNorm(o);
      if (on && t.indexOf(on) >= 0) hits.push(o);
    });
    return hits;
  }
  function negatedBefore(text, option) {
    var t = segNorm(text), on = segNorm(option);
    var i = t.indexOf(on);
    if (i < 0) return false;
    var before = t.slice(Math.max(0, i - 14), i);
    return /(^|\s)(مش|ما|لا|مبت|غير|مب)\s*$/.test(before);
  }
  function rejectReason(text, tokens) {
    var t = String(text || '').trim();
    if (t.length < 8 || (tokens || []).length < 2) return 'مش مفهوم — الجملة قصيرة أو مافيهاش كلام كفاية';
    var dimWords = ['سعر', 'منتج', 'عميل', 'فريق', 'مندوب', 'بيع', 'صفقة', 'عرض', 'هامش', 'ربح', 'إيراد',
      'ايراد', 'تكلفة', 'مشكلة', 'قرار', 'متابعة', 'تدريب', 'شغل', 'شركة', 'سوق', 'منافس', 'قيمة'];
    var low = segNorm(t);
    var hit = dimWords.filter(function (w) { return low.indexOf(w) >= 0; });
    if (!hit.length) return 'مفيش أي كلمة تدل على محور من محاور التشخيص';
    return 'الكلام مالوش علاقة بأسئلة المتابعة';
  }

  /* أسئلة الفورم اللي بتخص محور — عشان نتأكد إن جملة الفويس واضحة قبل ما تتطبق */
  function formQsOfDim(dim) {
    var out = [], seen = {};
    var dimOfQid = {};
    ((window.RakzaRules && RakzaRules.RULES) || []).forEach(function (r) {
      (r.when || []).forEach(function (c) { if (c.q && !dimOfQid[c.q]) dimOfQid[c.q] = r.dim; });
    });
    var tpl = template();
    ((tpl && tpl.sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        var d = q.dim || dimOfQid[q.id];
        if (d === dim && !seen[q.id]) { seen[q.id] = 1; out.push(q); }
      });
    });
    if (!out.length) {
      ((window.RakzaRules && RakzaRules.RULES) || []).forEach(function (r) {
        if (r.dim !== dim) return;
        (r.when || []).forEach(function (c) {
          var qq = findQuestion(c.q);
          if (qq && !seen[qq.id]) { seen[qq.id] = 1; out.push(qq); }
        });
      });
    }
    return out;
  }

  function followDistribute(rec) {
    var f = followOf(rec);
    f.review = [];
    f.questions.forEach(function (q) { q.answer = null; });
    var all = [];
    f.notes.forEach(function (n, ni) {
      (n.segs || []).forEach(function (sg) { all.push({ noteIdx: ni, from: sg.from, text: String(sg.text || '') }); });
    });
    all.forEach(function (sg) {
      if (!sg.text) return;
      var st = followTokens(sg.text);
      var scored = f.questions.map(function (q, qi) {
        var qt = followTokens(q.text);
        var score = 0;
        st.forEach(function (w) { if (qt.indexOf(w) >= 0) score++; });
        return { qi: qi, score: score };
      }).sort(function (a, b) { return b.score - a.score; });
      var best = scored[0], second = scored[1];
      var ok = best && best.score >= 2 && (!second || best.score - second.score >= 1) && !f.questions[best.qi].answer;
      /* لو كلمات السؤال مش كفاية: نربط بالمحور اللي الجملة بتتكلم عنه */
      if (!ok) {
        var dims = dimsInText(sg.text);
        if (dims.length === 1) {
          for (var di = 0; di < f.questions.length; di++) {
            var fq2 = f.questions[di];
            if (fq2.answer) continue;
            if ((fq2.dim || dimFromText(fq2.text)) === dims[0]) { best = { qi: di, score: 2 }; ok = true; break; }
          }
        } else if (dims.length > 1) {
          f.review.push({ text: sg.text, from: sg.from, noteIdx: sg.noteIdx, questionId: '',
            reason: 'الكلام يخص أكتر من محور (' + dims.slice(0, 2).map(dimName).join(' و') + ') — محتاج تحديد' });
          return;
        }
      }
      if (ok) {
        var q = f.questions[best.qi];
        var qdim = q.dim || dimFromText(q.text);
        var hits = [];
        var negHit = null;
        formQsOfDim(qdim).forEach(function (fq3) {
          optionHitsFor(fq3, sg.text).forEach(function (h) {
            if (hits.indexOf(h) < 0) hits.push(h);
            if (!negHit && negatedBefore(sg.text, h)) negHit = h;
          });
        });
        if (hits.length >= 2) {
          f.review.push({ text: sg.text, from: sg.from, noteIdx: sg.noteIdx, questionId: q.id || '',
            reason: 'الكلام فيه أكتر من اختيار («' + hits.slice(0, 2).join('» و«') + '») — محتاج تحديد' });
          return;
        }
        if (negHit) {
          f.review.push({ text: sg.text, from: sg.from, noteIdx: sg.noteIdx, questionId: q.id || '',
            reason: 'الجملة فيها نفي قبل «' + negHit + '» — مينفعش تتطبق على طول' });
          return;
        }
        q.answer = { text: sg.text, from: sg.from, noteIdx: sg.noteIdx, score: best.score };
      } else {
        f.review.push({ text: sg.text, from: sg.from, noteIdx: sg.noteIdx, questionId: '', reason: rejectReason(sg.text, st), rejected: true });
      }
    });
    /* لو كل مقاطع فويس نوت اترفضت، غالبًا التحويل نفسه مش دقيق — بنقولها بصراحة مع خطوة عملية */
    f.notes.forEach(function (n, ni) {
      var segs = n.segs || [];
      if (!segs.length) return;
      var mine = f.review.filter(function (rv) { return rv.noteIdx === ni && rv.rejected; });
      n.allRejected = mine.length >= segs.length;
    });
    rec.followAt = nowISO();
    save();
  }

  /* تحويل ملف صوت لمكتوب وتخزينه كمقطع في المتابعة */
  function followAddAudio(file, label) {
    var rec = current();
    if (!rec) { toast('اختار عميل الأول'); return Promise.resolve(); }
    var f = followOf(rec);
    var model = appSettings.model || 'medium';
    modalOpen({ title: 'بجهّز الصوت', text: 'بفك ضغط الصوت وأحوّله لمقاس الموديل…', pct: 5 });
    return readAudioBytes({ file: file }).then(function (bytes) {
      return decodeToWav16k(bytes);
    }).then(function (wav) {
      modalBar_(15);
      return api.modelStatus(model).then(function (st) {
        if (!st || !st.exists) {
          modalClose();
          toast('موديل التحويل مش منزّل. نزّله مرة واحدة من خطوة الفويس نوت.');
          return null;
        }
        return api.saveWav(wav);
      });
    }).then(function (saved) {
      if (!saved || !saved.path) { modalClose(); return null; }
      modalOpen({ title: 'بيحوّل الصوت لمكتوب…', text: 'بيشتغل على المعالج.', pct: 3 });
      /* initial prompt: كلمات المجال + نص أسئلة المتابعة — بيرفع دقة اللهجة، ومش بيغيّر كلام العميل */
      var prompt = 'تشخيص، هامش ربح، مضخات، فريق البيع، السعر، الاعتراض، متابعة، صفقة، عميل، تدريب. ' +
        String(f.text || followBuildText(rec)).slice(0, 220);
      return api.transcribe({ wavPath: saved.path, model: model, prompt: prompt }).then(function (r) {
        if (!r || !r.ok) {
          modalClose();
          modalOpen({ title: 'التحويل ماقدرش يكمل', text: (r && r.error) || 'حصلت مشكلة', bar: false, actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }] });
          return null;
        }
        f.notes.push({
          idx: f.notes.length,
          label: label || ('فويس نوت ' + ar(f.notes.length + 1)),
          text: r.text || '',
          segs: (r.segs || []).map(function (x) { return { from: x.from, to: x.to, text: String(x.text || '') }; }),
          model: r.model || model,
          requestedModel: r.requestedModel || model,
          fellBack: !!r.fellBack,
          fallbackReason: r.fallbackReason || '',
          modelFile: r.modelFile || '',
          modelBytes: Number(r.modelBytes || 0),
          expectedBytes: Number(r.expectedBytes || 0),
          sizeMismatch: !!r.sizeMismatch,
          ms: Number(r.ms || 0),
          at: nowISO()
        });
        rec.followAt = nowISO();
        followDistribute(rec);
        save();
        modalClose();
        render();
        toast('اتضاف فويس نوت ' + ar(f.notes.length) + (r.fellBack ? ' — الموديل نزل لـ small' : ''));
        return true;
      });
    }).catch(function (e) {
      modalClose();
      toast('الملف ماقدرش يتقرا: ' + (e && e.message ? e.message : e));
      return null;
    });
  }

  /* مدخلات الخطة من المتابعة: الساعات والموعد اللي قالهم في فويس نوت متابعة */
  function followInputs(rec) {
    var out = { hours: null, deadline: null, sources: {} };
    var f = rec && rec.follow ? rec.follow : null;
    if (!f || !Array.isArray(f.questions)) return out;
    f.questions.forEach(function (q) {
      if (!q || !q.answer) return;
      var n = parseSpokenNumber(String(q.answer.text || ''));
      if (n === null) {
        var m = String(q.answer.text || '').match(/([0-9٠-٩]+)/);
        if (m) n = Number(digitsToAscii(m[1]));
      }
      if (n === null || isNaN(n)) return;
      if (/ساع/.test(q.text) && out.hours === null) { out.hours = n; out.sources.hours = q.answer; }
      if (/(اسبوع|أسبوع|أسابيع|شهر|شهور)/.test(q.text) && out.deadline === null) {
        out.deadline = /(شهر|شهور)/.test(q.text) ? n * 4 : n;
        out.sources.deadline = q.answer;
      }
    });
    return out;
  }
  /* نسبة كل محور من آخر اختبار، عشان ترتيب الخطة يبدأ من الأضعف */
  function testPctOf(rec) {
    var tests = testsOf(rec || {});
    var last = tests.length ? tests[tests.length - 1] : null;
    if (!last || !last.score || !Array.isArray(last.score.byDim)) return null;
    var out = {};
    last.score.byDim.forEach(function (d) { out[d.dim] = d.pct; });
    return out;
  }
  function planOpts(rec) {
    var tests = testsOf(rec);
    var base = tests.length ? (tests[0].score && tests[0].score.byDim) : null;
    var last = tests.length > 1 ? (tests[tests.length - 1].score && tests[tests.length - 1].score.byDim) : null;
    function mapOf(byDim) {
      if (!byDim || !Array.isArray(byDim)) return null;
      var o = {};
      byDim.forEach(function (d) { o[d.dim] = d.pct; });
      return o;
    }
    return { pricePerSession: state.planPrice || null, follow: followInputs(rec), testPct: testPctOf(rec),
      baselinePct: mapOf(base), retestPct: mapOf(last) };
  }

  /* ---------------- التحليلات التلاتة ----------------
     تحليل ١: الفورم. تحليل ٢: الفورم + المتابعة. تحليل ٣: + الاختبار. */
  function followOverrides(rec) {
    var out = { answers: {}, applied: [], conflicts: [], extras: [] };
    var f = rec && rec.follow ? rec.follow : null;
    if (!f || !Array.isArray(f.questions) || !f.questions.length) return out;
    var tpl = template();
    /* المحور في المكتبة مربوط بالقاعدة مش بالسؤال: بنبني خريطة سؤال ← محور من القواعد */
    var dimOfQid = {};
    ((window.RakzaRules && RakzaRules.RULES) || []).forEach(function (r) {
      (r.when || []).forEach(function (c) { if (c.q && !dimOfQid[c.q]) dimOfQid[c.q] = r.dim; });
    });
    var byDim = {};
    ((tpl && tpl.sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        var d = q.dim || dimOfQid[q.id];
        if (!d) return;
        if (!byDim[d]) byDim[d] = [];
        byDim[d].push(q);
      });
    });
    f.questions.forEach(function (fq) {
      if (!fq || !fq.answer) return;
      var dim = fq.dim || null;
      var text = String(fq.answer.text || '');
      if (!dim) { out.extras.push({ dim: null, text: text, from: fq.answer.from, noteIdx: fq.answer.noteIdx, q: fq.text }); return; }
      var cands = (byDim[dim] || []).slice();
      if (!cands.length) {
        /* احتياطي: نجيب أسئلة المحور من القواعد نفسها */
        ((window.RakzaRules && RakzaRules.RULES) || []).forEach(function (r) {
          if (r.dim !== dim) return;
          (r.when || []).forEach(function (c) {
            var qq = findQuestion(c.q);
            if (qq && cands.indexOf(qq) < 0) cands.push(qq);
          });
        });
      }
      var applied = null;
      for (var i = 0; i < cands.length && !applied; i++) {
        var q = cands[i];
        var hh = optionHitsFor(q, text);
        if (hh.length >= 2) { out.blocked = out.blocked || []; out.blocked.push({ qid: q.id, dim: dim, why: 'أكتر من اختيار («' + hh.slice(0, 2).join('» و«') + '»)' }); continue; }
        if (hh.length === 1 && negatedBefore(text, hh[0])) { out.blocked = out.blocked || []; out.blocked.push({ qid: q.id, dim: dim, why: 'نفي قبل «' + hh[0] + '»' }); continue; }
        var probe = { answers: {}, name: '', phone: '' };
        var res = applyAnswerText(probe, q, text);
        if (res && res.applied) {
          applied = { qid: q.id, value: probe.answers[q.id], label: res.label, q: q.q, dim: dim,
            from: fq.answer.from, noteIdx: fq.answer.noteIdx, text: text };
        }
      }
      if (applied) {
        var old = (rec.answers || {})[applied.qid];
        if (old !== undefined && old !== null && String(old) !== String(applied.value)) {
          out.conflicts.push({ qid: applied.qid, dim: dim, was: String(old), now: String(applied.value), from: applied.from, text: text });
        }
        out.answers[applied.qid] = applied.value;
        out.applied.push(applied);
      } else {
        out.extras.push({ dim: dim, text: text, from: fq.answer.from, noteIdx: fq.answer.noteIdx, q: fq.text });
      }
    });
    return out;
  }

  function analysesOf(rec) {
    if (!rec || !window.RakzaRules) return null;
    var ov = followOverrides(rec);
    var at1 = rec.answersAt || rec.updatedAt || null;
    var at2 = rec.followAt || at1;
    var tests = testsOf(rec);
    var last = tests.length ? tests[tests.length - 1] : null;
    var at3 = (last && last.at) || at2;
    var R1 = RakzaRules.analyze(rec.answers || {}, { at: at1 || nowISO() });
    var merged = {};
    Object.keys(rec.answers || {}).forEach(function (k) { merged[k] = rec.answers[k]; });
    Object.keys(ov.answers).forEach(function (k) { merged[k] = ov.answers[k]; });
    var R2 = RakzaRules.analyze(merged, { at: at2 || nowISO() });
    return {
      one: { n: 1, at: at1, R: R1, inputs: { form: true, follow: false, test: false }, follow: null, test: null },
      two: { n: 2, at: at2, R: R2, inputs: { form: true, follow: ov.applied.length > 0, test: false }, follow: ov, test: null },
      three: { n: 3, at: at3, R: R2, inputs: { form: true, follow: ov.applied.length > 0, test: !!last }, follow: ov, test: last ? last.score : null }
    };
  }

  /* سطر مصدر الحكم: مصدر من المكتبة، أو مكتوب صريح إنه استنتاج */
  function verdictSourceLine(v) {
    if (v && v.source) return 'المصدر: ' + v.source;
    return 'استنتاج من إجاباته — مفيش مصدر في المكتبة للقاعدة دي';
  }

  /* فحص الاتساق بين التحليلات: أي حكم اتغيّر بين تحليل وتحليل، وسببه */
  function analysisDiff(A) {
    if (!A) return [];
    var out = [];
    function byDim(R) {
      var m = {};
      ((R && R.verdicts) || []).forEach(function (v) { m[v.dim] = v; });
      return m;
    }
    var m1 = byDim(A.one.R), m2 = byDim(A.two.R), m3 = byDim(A.three.R);
    function whyFor(dim) {
      var ap = ((A.two.follow && A.two.follow.applied) || []).filter(function (a) { return a.dim === dim; });
      if (!ap.length) return '';
      return ap.map(function (a) {
        return 'السبب: إجابة المتابعة «' + a.text + '» ← ' + a.label + ' (فويس ' + ar((a.noteIdx || 0) + 1) + ' · ' + mmss(a.from) + ')';
      }).join('؛ ');
    }
    Object.keys(m2).forEach(function (dim) {
      var a = m1[dim], b = m2[dim];
      if (!a) { out.push({ kind: 'new', dim: dim, to: b.headline, why: whyFor(dim) }); return; }
      if (String(a.headline) !== String(b.headline)) out.push({ kind: 'changed', dim: dim, from: a.headline, to: b.headline, why: whyFor(dim) });
    });
    Object.keys(m1).forEach(function (dim) {
      if (!m2[dim]) out.push({ kind: 'gone', dim: dim, from: m1[dim].headline, why: whyFor(dim) });
    });
    Object.keys(m3).forEach(function (dim) {
      if (!m2[dim]) { out.push({ kind: 'new3', dim: dim, to: m3[dim].headline, why: 'من الاختبار' }); return; }
      if (String(m2[dim].headline) !== String(m3[dim].headline)) out.push({ kind: 'changed3', dim: dim, from: m2[dim].headline, to: m3[dim].headline, why: 'من الاختبار' });
    });
    return out;
  }

  function analysesCard(rec, A) {
    var card = el('div', { class: 'card', 'data-no-i18n': '1' });
    card.appendChild(el('h2', { text: 'التحليلات التلاتة' }));
    card.appendChild(el('p', { class: 'hint', text: 'نفس المحرك في التلاتة، والفرق في المدخلات. التدريب النهائي مبني على تحليل ٣.' }));
    var list = el('ul', { class: 'why-list' });
    [A.one, A.two, A.three].forEach(function (x) {
      var parts = ['الفورم'];
      if (x.inputs.follow) parts.push('المتابعة');
      if (x.inputs.test) parts.push('الاختبار');
      var verdicts = (x.R && x.R.verdicts || []).length;
      var when = x.at ? String(x.at).slice(0, 16).replace('T', ' · ') : 'لسه ماتحسبش';
      list.appendChild(el('li', { text: 'تحليل ' + ar(x.n) + ': ' + parts.join(' + ') + ' · ' + ar(verdicts) + ' حكم · ' + when }));
    });
    card.appendChild(list);
    if (A.two && A.two.follow && A.two.follow.applied.length) {
      var lines = A.two.follow.applied.map(function (a) { return '«' + a.q + '» ← ' + a.label + ' (فويس ' + ar((a.noteIdx || 0) + 1) + ' · ' + mmss(a.from) + ')'; });
      card.appendChild(el('p', { class: 'hint', text: 'المتابعة غيّرت إجابات: ' + lines.join('، ') }));
    } else if (A.two && A.two.follow) {
      card.appendChild(el('p', { class: 'hint', text: 'المتابعة ماغيّرتش أي إجابة في الفورم — كلامها محفوظ كدليل زيادة.' }));
    }
    if (A.two && A.two.follow && A.two.follow.conflicts.length) {
      var cl = A.two.follow.conflicts.map(function (c) { return '«' + c.text + '» بتقول ' + c.now + '، والفورم قال ' + c.was + ' (فويس ' + ar((c.noteIdx || 0) + 1) + ' · ' + mmss(c.from) + ')'; });
      card.appendChild(el('p', { class: 'hint', text: 'تناقض بين المتابعة والفورم: ' + cl.join('؛ ') }));
    }
    var diffs = analysisDiff(A);
    if (diffs.length) {
      var dl = el('ul', { class: 'why-list' });
      diffs.forEach(function (d) {
        var line = '';
        if (d.kind === 'changed') line = 'اتغيّر «' + dimName(d.dim) + '»: ' + d.from + ' ← ' + d.to;
        else if (d.kind === 'new') line = 'ظهر حكم جديد في «' + dimName(d.dim) + '»: ' + d.to;
        else if (d.kind === 'gone') line = 'اتشال حكم «' + dimName(d.dim) + '»: ' + d.from;
        else if (d.kind === 'changed3') line = 'الاختبار غيّر «' + dimName(d.dim) + '»: ' + d.from + ' ← ' + d.to;
        else line = 'ظهر حكم في «' + dimName(d.dim) + '»: ' + d.to;
        dl.appendChild(el('li', { text: line + (d.why ? ' — ' + d.why : '') }));
      });
      card.appendChild(el('h3', { class: 'rv-h3', text: 'فحص الاتساق بين التحليلات' }));
      card.appendChild(dl);
    } else if (A.one && A.two) {
      card.appendChild(el('p', { class: 'hint', text: 'فحص الاتساق: مفيش حكم اتغيّر بين التحليلات التلاتة.' }));
    }
    if (A.three && A.three.test) {
      card.appendChild(el('p', { class: 'hint', text: 'الاختبار: ' + ar(A.three.test.correct) + ' من ' + ar(A.three.test.total) + ' · ' + ar(A.three.test.pct) + '٪ — دخل ترتيب الجلسات في الخطة.' }));
    } else {
      card.appendChild(el('p', { class: 'hint', text: 'لسه مفيش نتيجة اختبار، فتحليل ٣ زي تحليل ٢.' }));
    }
    return card;
  }

  function screenFollow() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('follow'));
    s.appendChild(stepTimeLine('follow'));
    if (!rec) {
      s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' })]));
      mainEl.appendChild(s);
      return;
    }
    var f = followOf(rec);
    var R = analysisOf(rec);

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'المتابعة' }),
        el('div', { class: 'sub', text: 'أسئلة تبعتها للعميل، وإجاباته ترجع فويس نوتس — بأي ترتيب.' })
      ])
    ]));

    /* ١) أسئلة المتابعة */
    var qcard = el('div', { class: 'card', 'data-no-i18n': '1' });
    qcard.appendChild(el('h2', { text: 'أسئلة المتابعة' }));
    qcard.appendChild(el('p', { class: 'hint', text: 'بتتولّد من إجابات الفورم والتحليل. عدّلها زي ما تحب، وبعدها انسخها وابعتها للعميل.' }));
    var ta = el('textarea', { class: 'follow-text', rows: '12', spellcheck: 'false' });
    ta.value = f.text || followBuildText(rec);
    qcard.appendChild(ta);
    var qbar = el('div', { class: 'chips', style: 'margin-top:10px' });
    qbar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
      f.questions = followQuestionsFrom(rec).map(function (t, i) { return { id: 'fq_' + (i + 1), text: t, answer: null }; });
      f.text = followBuildText(rec);
      save(); render();
      toast('اتولّدت ' + ar(f.questions.length) + ' أسئلة');
    } }, [document.createTextNode('ولّد من نتايج الفورم والتحليل')]));
    qbar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
      var n = followParseText(rec, ta.value);
      toast(n ? ('اتعتمدت ' + ar(n) + ' أسئلة') : 'مفيش أسئلة مرقّمة في النص');
      render();
    } }, [document.createTextNode('اعتمد الأسئلة')]));
    qbar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
      var txt = ta.value || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast('اتنسخ'); }).catch(function () { toast('مش قادر أنسخ، حدد النص وانسخه بإيدك'); });
      } else { toast('مش قادر أنسخ، حدد النص وانسخه بإيدك'); }
    } }, [document.createTextNode('انسخ النص')]));
    qcard.appendChild(qbar);
    qcard.appendChild(el('p', { class: 'hint', text: 'الأسئلة المعتمدة: ' + ar(f.questions.length) + '.' }));
    s.appendChild(qcard);

    /* ٢) فويس نوتس المتابعة */
    var ncard = el('div', { class: 'card', 'data-no-i18n': '1' });
    ncard.appendChild(el('h2', { text: 'فويس نوتس المتابعة' }));
    ncard.appendChild(el('p', { class: 'hint', text: 'سجّل هنا أو اسحب ملفات صوت. كل فويس نوت بيتحوّل مكتوب بمقاطعه وتوقيته، والبرنامج يوزّع الكلام على الأسئلة — الترتيب مش شرط.' }));
    var nbar = el('div', { class: 'chips' });
    nbar.appendChild(el('button', { class: 'btn btn-soft' + (recorder && recTarget === 'follow' ? ' btn-primary' : ''), type: 'button', onclick: function () {
      if (recorder) stopRecording(); else startRecording('follow');
    } }, [document.createTextNode(recorder && recTarget === 'follow' ? 'اقفل وحوّل لمكتوب' : 'سجّل فويس نوت')]));
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'audio/*';
    fileInput.multiple = true;
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', function () {
      var files = Array.prototype.slice.call(fileInput.files || []);
      fileInput.value = '';
      if (!files.length) return;
      var chain = Promise.resolve();
      files.forEach(function (file) {
        chain = chain.then(function () { return followAddAudio(file, file.name); });
      });
      chain.then(function () { render(); });
    });
    ncard.appendChild(fileInput);
    nbar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { fileInput.click(); } }, [document.createTextNode('أضف ملفات صوت')]));
    nbar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
      if (!f.notes.length) { toast('مفيش فويس نوتس'); return; }
      followDistribute(rec);
      render();
      toast('اتوزّع ' + ar(f.questions.filter(function (q) { return q.answer; }).length) + ' إجابة');
    } }, [document.createTextNode('وزّع على الأسئلة')]));
    ncard.appendChild(nbar);
    if (f.notes.length) {
      var nlist = el('ul', { class: 'why-list' });
      f.notes.forEach(function (n) {
        var li = el('li', {});
        li.appendChild(el('div', { text: (n.label || ('فويس نوت ' + ar((n.idx || 0) + 1))) + ' · ' + ar((n.segs || []).length) + ' مقطع' }));
        /* اللي اشتغل الأول، وبعده السبب في سطر قصير. التفاصيل التقنية في التقرير الداخلي بس. */
        var tline = 'التحويل: ' + String(n.model || '—');
        if (n.fellBack) tline += ' · المطلوب ' + String(n.requestedModel || 'medium') + ' مش اشتغل فاتحوّل لوحده · السبب: ' + String(n.fallbackReason || 'مش معروف').slice(0, 70);
        else if (n.sizeMismatch) tline += ' · بس الملف اللي في مكانه مش هو الموديل ده';
        tline += ' · ' + secsText(n.ms || 0);
        li.appendChild(el('div', { class: 'hint', text: tline }));
        var ta2 = el('textarea', { class: 'inp', rows: '3', dir: 'rtl', style: 'width:100%;margin-top:4px' });
        ta2.value = String(n.text || '');
        ta2.addEventListener('change', function () {
          n.text = ta2.value;
          var segs = String(n.text || '').split(/[.؟!]\s+/).filter(function (x) { return x.trim(); });
          n.segs = segs.map(function (t, i) { return { from: i * 3, to: i * 3 + 3, text: t.trim() }; });
          n.edited = true;
          followDistribute(rec);
          save(); render();
          toast('اتعدّل النص واتوزّع من جديد');
        });
        li.appendChild(ta2);
        li.appendChild(el('div', { class: 'hint', text: 'النص قابل للتعديل بإيدك قبل التوزيع — اللي تكتبه إنت هو اللي يدخل التحليل.' }));
        nlist.appendChild(li);
      });
      ncard.appendChild(nlist);
      var anyAll = f.notes.some(function (n) { return n.allRejected; });
      if (anyAll) {
        ncard.appendChild(el('p', { class: 'hint', text: 'فيه فويس نوت اترفض بكامله: ده غالبًا معناه إن التحويل نفسه مش دقيق على الكلام ده، مش إن الكلام مالوش علاقة. جرّب موديل تحويل أكبر، أو اكتب النص بإيدك في خانة الأسئلة.' }));
      }
    } else {
      ncard.appendChild(el('p', { class: 'hint', text: 'لسه مفيش فويس نوتس.' }));
    }
    s.appendChild(ncard);

    /* ٣) الإجابات المرتبطة + اللي محتاج تحديد */
    var acard = el('div', { class: 'card', 'data-no-i18n': '1' });
    acard.appendChild(el('h2', { text: 'إجابات المتابعة' }));
    if (!f.questions.length) {
      acard.appendChild(el('p', { class: 'hint', text: 'اعتمد الأسئلة الأول، وبعدها الإجابات هتترتب عليها.' }));
    } else {
      var qlist = el('ul', { class: 'why-list' });
      f.questions.forEach(function (q, i) {
        var a = q.answer;
        qlist.appendChild(el('li', { text: ar(i + 1) + '. ' + q.text + (a ? ' ← ' + a.text + ' (فويس ' + ar((a.noteIdx || 0) + 1) + ' · ' + mmss(a.from) + ')' : ' ← لسه مفيش إجابة') }));
      });
      acard.appendChild(qlist);
    }
    var rejectedRows = f.review.filter(function (rv) { return rv.rejected; });
    var pickRows = f.review.filter(function (rv) { return !rv.rejected; });
    if (rejectedRows.length) {
      acard.appendChild(el('h3', { text: 'مرفوض — مش داخل التحليل ولا الخطة (' + ar(rejectedRows.length) + ')' }));
      acard.appendChild(el('p', { class: 'hint', text: 'جمل اتقالت في الفويس ومش بتخص التشخيص. مش بتتحسب في التحليل ولا في خطة التدريب، والسبب مكتوب جنب كل واحدة.' }));
      rejectedRows.forEach(function (rv) {
        var row = el('div', { class: 'chips', style: 'margin:6px 0' });
        row.appendChild(el('span', { class: 'pill', text: 'مرفوض' }));
        row.appendChild(el('span', { class: 'pill', text: mmss(rv.from) }));
        row.appendChild(el('span', { class: 'grow', text: rv.text }));
        row.appendChild(el('span', { class: 'hint', text: 'السبب: ' + (rv.reason || 'مالهاش علاقة') }));
        acard.appendChild(row);
      });
    }
    if (pickRows.length) {
      acard.appendChild(el('h3', { text: 'محتاج تحديد (' + ar(pickRows.length) + ')' }));
      acard.appendChild(el('p', { class: 'hint', text: 'جمل اتقالت ومش واضح تخص أي سؤال. اختار السؤال بنفسك — مش هتحط على سؤال بالتخمين.' }));
      pickRows.forEach(function (rv, ri) {
        var row = el('div', { class: 'chips', style: 'margin:6px 0' });
        row.appendChild(el('span', { class: 'pill', text: mmss(rv.from) }));
        row.appendChild(el('span', { class: 'grow', text: rv.text }));
        if (rv.reason) row.appendChild(el('span', { class: 'hint', text: 'السبب: ' + rv.reason }));
        var sel = document.createElement('select');
        sel.className = 'inp';
        sel.appendChild(new Option('اختار السؤال…', ''));
        f.questions.forEach(function (q, qi) { sel.appendChild(new Option(ar(qi + 1) + '. ' + q.text.slice(0, 60), String(qi))); });
        sel.addEventListener('change', function () {
          var qi = Number(sel.value);
          if (sel.value === '' || isNaN(qi)) return;
          if (!f.questions[qi].answer) f.questions[qi].answer = { text: rv.text, from: rv.from, noteIdx: rv.noteIdx, score: 0, manual: true };
          var at = f.review.indexOf(rv);
          if (at >= 0) f.review.splice(at, 1);
          save(); render();
        });
        row.appendChild(sel);
        acard.appendChild(row);
      });
    }
    s.appendChild(acard);
    s.appendChild(stepNav('follow'));
    mainEl.appendChild(s);
  }

  /* ---------------- الاختبار على جوجل فورم ---------------- */
  function testGoogleState(rec) {
    if (!rec.testGoogle || typeof rec.testGoogle !== 'object') {
      rec.testGoogle = { formId: '', responderUrl: '', editUrl: '', pulledAt: null, lastError: null };
    }
    return rec.testGoogle;
  }
  function testGoogleSpec(rec, test) {
    return {
      title: 'اختبار تشخيص' + (rec.name ? ' — ' + rec.name : ''),
      description: 'اختبار قصير، اختيار من متعدد. الإجابة بتاخد دقيقتين.',
      sections: [{
        title: 'الاختبار',
        questions: (test.items || []).map(function (it) {
          return { type: 'choice', title: it.q, options: it.options.slice(), required: true };
        })
      }]
    };
  }
  function makeTestForm(rec, test) {
    var tg = testGoogleState(rec);
    modalOpen({ title: 'بجهّز الاختبار على جوجل…', text: 'لو جوجل طلبت تسجيل دخول، كمّل في المتصفح وارجع للبرنامج.', bar: false, actions: [] });
    function attempt() {
      return api.gform.createForm(testGoogleSpec(rec, test), { reuseFormId: tg.formId || '' }).then(function (res) {
        if (res && res.ok) return res;
        if (res && res.code === 'NEEDS_SIGNIN') {
          return api.gform.signIn().then(function (sr) {
            if (!sr || !sr.ok) return { ok: false, code: (sr && sr.code) || 'AUTH', error: (sr && sr.error) || 'ماحصلش الربط' };
            googleStatus = sr.status || googleStatus;
            return api.gform.createForm(testGoogleSpec(rec, test), { reuseFormId: tg.formId || '' });
          });
        }
        return res;
      });
    }
    attempt().then(function (res) {
      if (!res || !res.ok) {
        tg.lastError = { code: (res && res.code) || 'ERROR', error: (res && res.error) || '', at: nowISO() };
        saveNow();
        modalOpen({
          title: 'مش قادر أعمل الاختبار على جوجل', text: (res && res.error) || 'حصل خطأ',
          bar: false, actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }]
        });
        render();
        return;
      }
      tg.formId = res.formId || '';
      tg.responderUrl = res.responderUrl || '';
      tg.editUrl = res.editUrl || '';
      tg.lastError = null;
      saveNow();
      modalClose();
      render();
      toast('الاختبار بقى على جوجل');
    });
  }
  function pullTestForm(rec, test) {
    var tg = testGoogleState(rec);
    if (!tg.formId) { toast('مفيش اختبار على جوجل للعميل ده'); return; }
    modalOpen({ title: 'بجيب إجابات الاختبار…', text: 'بقرا الردود من جوجل.', bar: false, actions: [] });
    function go() {
      return api.gform.responses(tg.formId).then(function (res) {
        if (res && res.ok) return res;
        if (res && res.code === 'NEEDS_SIGNIN') {
          return api.gform.signIn().then(function (sr) {
            if (!sr || !sr.ok) return res;
            googleStatus = sr.status || googleStatus;
            return api.gform.responses(tg.formId);
          });
        }
        return res;
      });
    }
    go().then(function (res) {
      if (!res || !res.ok) {
        tg.lastError = { code: (res && res.code) || 'ERROR', error: (res && res.error) || '', at: nowISO() };
        saveNow();
        modalOpen({
          title: 'مش قادر أجيب إجابات الاختبار', text: (res && res.error) || 'حصل خطأ',
          bar: false, actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }]
        });
        render();
        return;
      }
      var responses = (res.responses || []).slice();
      if (!responses.length) {
        tg.pulledAt = nowISO();
        saveNow();
        modalClose();
        render();
        toast('مفيش ردود على الاختبار لسه');
        return;
      }
      var r = responses[0];
      var byTitle = {};
      (r.answers || []).forEach(function (a) { if (a && a.title) byTitle[normTitle(a.title)] = String(a.value || ''); });
      var answers = {}, missing = [];
      (test.items || []).forEach(function (it) {
        var val = byTitle[normTitle(it.q)];
        if (val === undefined || val === '') { missing.push(it.q); return; }
        var idx = -1;
        (it.options || []).forEach(function (opt, oi) { if (idx < 0 && normTitle(opt) === normTitle(val)) idx = oi; });
        if (idx < 0) { missing.push(it.q); return; }
        answers[it.id] = idx;
      });
      if (missing.length) {
        modalOpen({
          title: 'فيه أسئلة مش مطابقة', text: 'الرد اللي رجع مش فيه إجابة واضحة على ' + ar(missing.length) + ' سؤال، فمش هحفظ نتيجة ناقصة.',
          bar: false, actions: [{ label: 'تمام', primary: true, onClick: function () { modalClose(); } }]
        });
        render();
        return;
      }
      var sc = window.RakzaTest.score(test, answers);
      var kind = testsOf(rec).length ? 'retest' : 'baseline';
      testsOf(rec).push({
        id: test.id, kind: kind, at: sc.at || nowISO(), source: 'google',
        dims: test.dims, version: test.version,
        itemIds: (test.items || []).map(function (x) { return x.id; }),
        answers: answers, score: sc
      });
      tg.pulledAt = nowISO();
      tg.lastPullResponseId = r.responseId || '';
      tg.lastError = null;
      rec.updatedAt = nowISO();
      saveNow();
      modalClose();
      render();
      toast('اتحفظت نتيجة الاختبار (' + ar(sc.pct) + '٪)');
    });
  }

  function screenTest() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('test'));
    s.appendChild(stepTimeLine('test'));
    if (!rec) {
      s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' })]));
      mainEl.appendChild(s);
      return;
    }
    var R = analysisOf(rec);
    var tests = testsOf(rec);
    var baseline = tests.filter(function (t) { return t.kind === 'baseline'; }).pop() || null;
    var retest = tests.filter(function (t) { return t.kind === 'retest'; }).pop() || null;
    var dims = [];
    ((R && R.verdicts) || []).forEach(function (v) { if (dims.indexOf(v.dim) === -1) dims.push(v.dim); });

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'الاختبار' }),
        el('div', { class: 'sub', text: 'أسئلة سيناريو بتتبنى من فجوات التشخيص، بتتصحح بنسبة، وبتتعاد بعد ٣٠ يوم بنفس الأسئلة.' })
      ])
    ]));

    var head = el('div', { class: 'card', 'data-no-i18n': '1' });
    head.appendChild(el('h2', { text: 'اللي الاختبار بيقيسه' }));
    if (!dims.length) {
      head.appendChild(el('p', { class: 'hint', text: 'مفيش حكم من التحليل لسه. املا الإجابات وشوف التحليل الأول، والاختبار هيتبنى من الفجوات اللي تطلع.' }));
    } else {
      var ul = el('ul', { class: 'why-list' });
      dims.forEach(function (d) {
        var v = (R.verdicts || []).filter(function (x) { return x.dim === d; })[0];
        ul.appendChild(el('li', { text: dimName(d) + (v && v.headline ? ' — ' + v.headline : '') }));
      });
      head.appendChild(ul);
    }
    s.appendChild(head);

    /* (١) خط الأساس */
    var bcard = el('div', { class: 'card', 'data-no-i18n': '1' });
    bcard.appendChild(el('h2', { text: 'خط الأساس' }));
    if (!baseline) {
      bcard.appendChild(el('p', { class: 'hint', text: 'الاختبار الأول بيتحفظ كخط أساس. أي اختبار بعده بيتقارن بيه.' }));
    } else {
      bcard.appendChild(el('p', { class: 'hint', text: 'خط الأساس: ' + ar(baseline.score.correct) + ' من ' + ar(baseline.score.total) + ' · ' + ar(baseline.score.pct) + '٪ · ' + String(baseline.at).slice(0, 10) }));
    }
    s.appendChild(bcard);

    /* (٢) الاختبار الجاري */
    if (testDraft && testDraft.clientId === rec.id) {
      var dcard = el('div', { class: 'card', 'data-no-i18n': '1' });
      dcard.appendChild(el('h2', { text: 'الأسئلة' }));
      testDraft.test.items.forEach(function (it, n) {
        var qbox = el('div', { class: 'q', 'data-no-i18n': '1' });
        qbox.appendChild(el('label', { class: 'q-label', text: ar(n + 1) + '. ' + it.q }));
        var chips = el('div', { class: 'chips' });
        it.options.forEach(function (opt, oi) {
          var input = el('input', { type: 'radio', name: it.id, value: String(oi) });
          if (testDraft.answers[it.id] === oi) input.checked = true;
          var lab = el('label', { class: 'chip-opt' + (input.checked ? ' on' : ''), 'data-no-i18n': '1' }, [input, document.createTextNode(opt)]);
          input.addEventListener('change', function () {
            testDraft.answers[it.id] = oi;
            Array.prototype.forEach.call(chips.children, function (c) { c.className = 'chip-opt'; });
            lab.className = 'chip-opt on';
          });
          chips.appendChild(lab);
        });
        qbox.appendChild(chips);
        dcard.appendChild(qbox);
      });
      var acts = el('div', { class: 'stepbar' });
      acts.appendChild(el('button', {
        class: 'big-btn', type: 'button',
        onclick: function () {
          var answered = Object.keys(testDraft.answers).length;
          if (answered < testDraft.test.items.length) { toast('لسه فيه ' + ar(testDraft.test.items.length - answered) + ' سؤال من غير إجابة'); return; }
          testDraft.score = window.RakzaTest.score(testDraft.test, testDraft.answers);
          render();
        }
      }, [document.createTextNode('صحّح الاختبار')]));
      dcard.appendChild(acts);
      s.appendChild(dcard);

      /* الاختبار على جوجل فورم: يتعمل في حسابه، يتبعت للعميل، وإجاباته ترجع هنا */
      var tg = testGoogleState(rec);
      var gcard = el('div', { class: 'card', 'data-no-i18n': '1' });
      gcard.appendChild(el('h2', { text: 'الاختبار على جوجل' }));
      gcard.appendChild(el('p', { class: 'hint', text: 'بيعمل نفس الاختبار جوجل فورم في حسابك، تبعته للعميل، وإجاباته ترجع هنا وتتحفظ كخط أساس أو إعادة اختبار.' }));
      var gbar = el('div', { class: 'chips' });
      gbar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { makeTestForm(rec, testDraft.test); } }, [document.createTextNode(tg.formId ? 'حدّث الاختبار على جوجل' : 'اعمل الاختبار جوجل فورم')]));
      if (tg.formId) {
        gbar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { pullTestForm(rec, testDraft.test); } }, [document.createTextNode('هات إجابات الاختبار من جوجل')]));
      }
      gcard.appendChild(gbar);
      if (tg.formId) {
        gcard.appendChild(el('div', { class: 'mono', text: tg.responderUrl || '' }));
        gcard.appendChild(el('p', { class: 'hint', text: tg.pulledAt ? ('آخر مرة اتنزلت الردود: ' + String(tg.pulledAt).slice(0, 16).replace('T', ' · ')) : 'الردود لسه ما اتنزلتش.' }));
        gcard.appendChild(el('p', { class: 'hint', text: 'لما العميل يجاوب، اضغط الزرار وهيتملا هنا لوحده. لو الفورم مش منشور، انشره من جوجل الأول.' }));
      }
      if (tg.lastError && tg.lastError.error) {
        gcard.appendChild(el('p', { class: 'hint', text: 'آخر خطأ من جوجل: ' + (tg.lastError.code || '') + ' · ' + tg.lastError.error }));
      }
      s.appendChild(gcard);

      if (testDraft.score) {
        var sc = el('div', { class: 'card', 'data-no-i18n': '1' });
        sc.appendChild(el('h2', { text: 'النتيجة: ' + ar(testDraft.score.pct) + '٪' }));
        sc.appendChild(el('p', { class: 'hint', text: ar(testDraft.score.correct) + ' صح من ' + ar(testDraft.score.total) }));
        testDraft.score.byDim.forEach(function (d) {
          sc.appendChild(el('div', { class: 'bar-row' }, [
            el('span', { class: 'bar-name', text: dimName(d.dim) }),
            el('span', { class: 'bar-track' }, [el('i', { style: 'width:' + d.pct + '%' })]),
            el('span', { class: 'bar-pct', text: ar(d.correct) + ' من ' + ar(d.total) + ' · ' + ar(d.pct) + '٪' })
          ]));
        });
        sc.appendChild(el('p', { class: 'hint', text: 'القياس قبل/بعد لكل محور في الخطة بيتبني على النتيجة دي. احفظها عشان تدخل الخطة والتقرير.' }));
        var saveRow = el('div', { class: 'stepbar' });
        saveRow.appendChild(el('button', {
          class: 'btn btn-primary', type: 'button',
          onclick: function () {
            var kind = baseline ? 'retest' : 'baseline';
            testsOf(rec).push({
              id: testDraft.test.id, kind: kind, at: testDraft.score.at || nowISO(),
              dims: testDraft.test.dims, version: testDraft.test.version,
              itemIds: testDraft.test.items.map(function (x) { return x.id; }),
              answers: testDraft.answers, score: testDraft.score
            });
            rec.updatedAt = nowISO();
            testDraft = null;
            saveNow();
            render();
            toast(kind === 'baseline' ? 'اتحفظ كخط أساس' : 'اتحفظ كإعادة اختبار');
          }
        }, [document.createTextNode(baseline ? 'احفظه كإعادة اختبار' : 'احفظه كخط أساس')]));
        saveRow.appendChild(el('button', {
          class: 'btn', type: 'button',
          onclick: function () { testDraft = null; render(); }
        }, [document.createTextNode('امسح المحاولة')]));
        sc.appendChild(saveRow);
        s.appendChild(sc);
      }
    } else {
      var start = el('div', { class: 'stepbar' });
      start.appendChild(el('button', {
        class: 'big-btn', type: 'button',
        onclick: function () {
          if (!dims.length) { toast('شغّل التحليل الأول عشان الاختبار يتبنى من الفجوات'); return; }
          testDraft = { clientId: rec.id, test: window.RakzaTest.build(R, { perDim: 2 }), answers: {}, score: null };
          render();
        }
      }, [document.createTextNode(baseline ? 'اعمل اختبار جديد (إعادة)' : 'اعمل الاختبار')]));
      s.appendChild(start);
    }

    /* (٣) قبل/بعد */
    if (baseline && retest) {
      /* التواريخ من سجل الاختبار نفسه، مش من لحظة التصحيح */
      var cmp = window.RakzaTest.compare(
        Object.assign({}, baseline.score, { at: baseline.at }),
        Object.assign({}, retest.score, { at: retest.at })
      );
      var ccard = el('div', { class: 'card', 'data-no-i18n': '1' });
      ccard.appendChild(el('h2', { text: 'قبل وبعد' }));
      ccard.appendChild(el('p', { class: 'hint', text: 'خط الأساس يوم ' + fmtDate(baseline.at) + '، وإعادة الاختبار يوم ' + fmtDate(retest.at) + '، يعني بعد ' + ar(cmp.days) + ' يوم.' }));
      /* الأرقام كلها بأسمائها: مفيش سهم بين رقمين */
      var totRow = el('div', { class: 'ba-total' });
      [['قبل', ar(cmp.before) + '٪'], ['بعد', ar(cmp.after) + '٪'], ['الفرق', (cmp.delta >= 0 ? '+' : '−') + ar(Math.abs(cmp.delta)) + ' نقطة']].forEach(function (x, i) {
        totRow.appendChild(el('div', { class: 'ba-chip' + (i === 2 ? ' ba-chip-delta' : '') }, [
          el('span', { class: 'ba-k', text: x[0] }),
          el('span', { class: 'ba-v', text: x[1] })
        ]));
      });
      ccard.appendChild(totRow);
      /* كل محور: شريطين على نفس المقياس (٠–١٠٠٪)، كل واحد جنبه قيمته باسمها */
      cmp.byDim.forEach(function (d) {
        var row = el('div', { class: 'ba-row' });
        row.appendChild(el('div', { class: 'ba-name', text: dimName(d.dim) }));
        var bars = el('div', { class: 'ba-bars' });
        [['before', 'قبل', d.before], ['after', 'بعد', d.after]].forEach(function (x) {
          bars.appendChild(el('div', { class: 'ba-line' }, [
            el('span', { class: 'ba-track' }, [el('i', { class: x[0], style: 'width:' + Math.max(0, Math.min(100, x[2])) + '%' })]),
            el('span', { class: 'ba-val', text: x[1] + ' ' + ar(x[2]) + '٪' })
          ]));
        });
        row.appendChild(bars);
        row.appendChild(el('div', { class: 'ba-d', text: (d.delta >= 0 ? '+' : '−') + ar(Math.abs(d.delta)) + ' نقطة' }));
        ccard.appendChild(row);
      });
      s.appendChild(ccard);
    } else if (baseline) {
      var days = Math.round((Date.now() - new Date(baseline.at).getTime()) / 86400000);
      var left = window.RakzaTest.RETEST_DAYS - days;
      s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'إعادة الاختبار' }),
        el('p', { class: 'hint', text: left > 0 ? ('فاضل ' + ar(left) + ' يوم على معاد الإعادة (٣٠ يوم من خط الأساس).') : 'معاد الإعادة وصل — اعمل الاختبار التاني بنفس الأسئلة.' })
      ]));
    }

    s.appendChild(stepNav('test'));
    mainEl.appendChild(s);
  }

  /* ---------------- ٥. خريطة الفجوة ---------------- */
  function dimEvidence(rec, dimId) {
    var total = 0, answered = 0;
    (template().sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        if (q.dim === dimId || (q.id && q.id.indexOf('q_' + dimId) === 0)) {
          total++;
          var v = (rec.answers || {})[q.id];
          if (!(v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length))) answered++;
        }
      });
    });
    return { total: total, answered: answered };
  }

  function gapLevel(sev) {
    if (sev >= 3) return { text: 'فجوة كبيرة', cls: 'sev-3' };
    if (sev === 2) return { text: 'فجوة متوسطة', cls: 'sev-2' };
    if (sev === 1) return { text: 'فجوة صغيرة', cls: 'sev-1' };
    return { text: 'مفيش إشارة', cls: 'sev-0' };
  }

  function screenGaps() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('gaps'));
    s.appendChild(stepTimeLine('gaps'));
    if (!rec) {
      s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' })]));
      mainEl.appendChild(s);
      return;
    }
    var head = el('div', { class: 'title-row' });
    head.appendChild(el('div', { class: 'grow' }, [
      el('h1', { text: 'خريطة الفجوة' }),
      el('p', { class: 'hint', text: 'كل محور في سطر: الشريط بيقيس خطورة الفجوة اللي القاعدة طلعتها (١ لـ ٣)، وجنبه الدليل اللي اتبنت عليه. المحور اللي مفيش عليه إجابات مش بيبان كأن فيه فجوة.' })
    ]));
    s.appendChild(head);

    var R = analysisOf(rec);
    if (!R) {
      s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'مفيش تحليل لسه' }),
        el('p', { class: 'hint', text: 'املا إجابات العميل وشغّل التحليل، وخريطة الفجوة هتتبني من الأحكام اللي تطلع.' })
      ]));
      mainEl.appendChild(s);
      return;
    }

    var qText = {};
    (template().sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { qText[q.id] = q.q; });
    });

    var noRule = (R.gaps && R.gaps.answeredWithoutRule) || [];

    /* تصنيف واحد بيتحسب مرة، والخلاصة والصفوف الاتنين بيقروا منه، فالأرقام لازم تتفق */
    var rows = (R.dims || []).map(function (d) {
      var ev = dimEvidence(rec, d.id);
      var known = ev.total > 0;
      var kind, badge, cls, note;
      if (d.count > 0) {
        var lv = gapLevel(d.topSev);
        kind = 'gap'; badge = lv.text; cls = lv.cls;
        note = 'الدليل: ' + ar(d.count) + ' إشارة' + (known ? ' · ' + ar(ev.answered) + ' من ' + ar(ev.total) + ' سؤال اتجاوب' : '');
      } else if (known && ev.answered > 0) {
        kind = 'noSignal'; badge = 'مفيش إشارة'; cls = 'sev-0';
        note = 'الدليل: ٠ إشارة · ' + ar(ev.answered) + ' من ' + ar(ev.total) + ' سؤال اتجاوب';
      } else {
        kind = 'noEvidence'; badge = 'مفيش دليل'; cls = 'sev-none';
        note = known ? ('مفيش إجابات في المحور ده · ٠ من ' + ar(ev.total) + ' سؤال') : 'مفيش أسئلة للمحور ده في الفورم';
      }
      return { d: d, ev: ev, known: known, kind: kind, badge: badge, cls: cls, note: note };
    });
    var nGap = rows.filter(function (r) { return r.kind === 'gap'; }).length;
    var nNoSig = rows.filter(function (r) { return r.kind === 'noSignal'; }).length;
    var nNoEv = rows.filter(function (r) { return r.kind === 'noEvidence'; }).length;

    var sum = el('div', { class: 'card', 'data-no-i18n': '1' });
    sum.appendChild(el('h2', { text: 'الخلاصة' }));
    sum.appendChild(el('p', { class: 'hint', text:
      ar(nGap) + ' محور فيهم فجوة · ' + ar(nNoSig) + ' محور اتجاوب ومفيش له إشارة · ' + ar(nNoEv) + ' محور من غير دليل' +
      (noRule.length ? ' · ' + ar(noRule.length) + ' سؤال اتجاوب ومفيش له قاعدة' : '') }));
    var goRow = el('div', { class: 'stepbar' });
    goRow.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { view = 'result'; render(); } }, [document.createTextNode('شوف التحليل')]));
    goRow.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { view = 'test'; render(); } }, [document.createTextNode('اعمل الاختبار من الفجوات')]));
    sum.appendChild(goRow);
    s.appendChild(sum);

    var map = el('div', { class: 'card', 'data-no-i18n': '1' });
    map.appendChild(el('h2', { text: 'المحاور' }));
    rows.forEach(function (r) {
      var d = r.d;
      var row = el('div', { class: 'gap-row' + (r.kind === 'gap' ? '' : ' gap-quiet') });
      row.appendChild(el('div', { class: 'gap-head' }, [
        el('span', { class: 'gap-name', text: d.name }),
        el('span', { class: 'gap-badge ' + r.cls, text: r.badge }),
        el('span', { class: 'gap-ev', text: r.note })
      ]));
      var pct = r.kind === 'gap' ? Math.round(Math.max(1, Math.min(3, d.topSev)) / 3 * 100) : 0;
      row.appendChild(el('div', { class: 'ba-track gap-track' + (pct ? '' : ' gap-track-empty') }, [
        el('i', { class: r.kind === 'gap' ? 'sev' + Math.max(1, Math.min(3, d.topSev)) : 'ev', style: 'width:' + pct + '%' })
      ]));
      if (d.top) {
        row.appendChild(el('p', { class: 'gap-line', text: d.top.signal }));
        row.appendChild(el('p', { class: 'gap-why', text: d.top.why }));
        if (d.top.evidence && d.top.evidence.length) {
          row.appendChild(el('ul', { class: 'why-list' }, d.top.evidence.slice(0, 4).map(function (e) {
            return el('li', { text: (qText[e.q] || e.q) + ': ' + String(e.value) });
          })));
        }
        row.appendChild(el('p', { class: 'gap-src', text: 'المصدر: ' + d.top.sourceLabel }));
        if (d.count > 1) row.appendChild(el('p', { class: 'gap-src', text: 'وفي ' + ar(d.count - 1) + ' إشارة تانية في نفس المحور.' }));
      } else if (r.kind === 'noSignal') {
        row.appendChild(el('p', { class: 'gap-line', text: 'الإجابات اتسجلت، ومفيش قاعدة اشتغلت على المحور ده، فمفيش حكم عليه.' }));
      } else {
        row.appendChild(el('p', { class: 'gap-line', text: 'مفيش إجابات كفاية في المحور ده، فمفيش حكم عليه. ده مش معناه إن مفيش فجوة، معناه إننا لسه ما سألناش.' }));
      }
      map.appendChild(row);
    });
    s.appendChild(map);

    if (noRule.length) {
      var nc = el('div', { class: 'card', 'data-no-i18n': '1' });
      nc.appendChild(el('h2', { text: 'أسئلة اتجاوبت ومفيش لها قاعدة' }));
      nc.appendChild(el('p', { class: 'hint', text: 'الإجابات دي محفوظة، بس مفيش قاعدة بتقراها، فمش داخلة في أي حكم. ده مش معناه إنها غلط.' }));
      nc.appendChild(el('ul', { class: 'why-list' }, noRule.map(function (qid) {
        return el('li', { text: qText[qid] || qid });
      })));
      s.appendChild(nc);
    }

    s.appendChild(stepNav('gaps'));
    mainEl.appendChild(s);
  }

  /* ---------------- ٤. الإجابات ---------------- */
  function questionControl(rec, q, secHint) {
    var wrap = questionControlBase(rec, q, secHint);
    wrap.appendChild(voiceRow(rec, q));
    return wrap;
  }

  function questionControlBase(rec, q, secHint) {
    var wrap = el('div', { class: 'q' });
    wrap.appendChild(el('label', { class: 'q-label' }, [q.q]));
    if (q.howto) {
      /* سؤال نسبة مئوية: كل خطوة في سطر، وبعدها مثال بالأرقام */
      var hl = el('div', { class: 'qhelp', 'data-no-i18n': '1' });
      String(q.howto).split('\n').forEach(function (line, i) {
        hl.appendChild(el('div', { text: line, class: i === 0 ? 'qhelp-head' : '' }));
      });
      wrap.appendChild(hl);
    } else if (q.help && q.help !== secHint) {
      wrap.appendChild(el('p', { class: 'q-help', text: q.help }));
    }
    if (q.bandsBasis === 'design') {
      wrap.appendChild(el('p', { class: 'q-help', 'data-no-i18n': '1', text: 'المدى ده اختيار تصميم على مقاس نوع العميل، مش رقم من مصدر. بيتعدّل من الإعدادات.' }));
    }

    var value = rec.answers[q.id];

    if (q.type === 'text') {
      var inp = el('input', { type: q.id === 'client_phone' ? 'tel' : 'text', placeholder: q.id === 'client_phone' ? '01xxxxxxxxx' : 'الاسم' });
      inp.value = value || '';
      inp.addEventListener('input', function () {
        rec.answers[q.id] = inp.value;
        rec.updatedAt = nowISO();
        rec.answersAt = nowISO();
        if (q.id === 'client_name') rec.name = inp.value;
        if (q.id === 'client_phone') rec.phone = inp.value;
        save();
        refreshProgress(rec);
      });
      wrap.appendChild(inp);
      return wrap;
    }

    if (q.type === 'scale') {
      var box = el('div', { class: 'scale' });
      var row = el('div', { class: 'scale-row' });
      [1, 2, 3, 4, 5].forEach(function (n) {
        var b = el('button', {
          class: 'scale-btn' + (String(value) === String(n) ? ' on' : ''), type: 'button'
        }, [document.createTextNode(String(n))]);
        b.addEventListener('click', function () {
          rec.answers[q.id] = n;
          Array.prototype.forEach.call(row.children, function (c) { c.className = 'scale-btn'; });
          b.className = 'scale-btn on';
          rec.updatedAt = nowISO();
          rec.answersAt = nowISO();
          save();
          refreshProgress(rec);
        });
        row.appendChild(b);
      });
      box.appendChild(row);
      box.appendChild(el('div', { class: 'scale-labels' }, [
        el('span', { text: q.low || '١' }), el('span', { text: q.high || '٥' })
      ]));
      wrap.appendChild(box);
      return wrap;
    }

    var chips = el('div', { class: 'chips' });
    (q.options || []).forEach(function (opt, i) {
      var multi = q.type === 'multi';
      var input = el('input', { type: multi ? 'checkbox' : 'radio', name: q.id, value: opt });
      var arr = Array.isArray(value) ? value.slice() : [];
      if (multi ? arr.indexOf(opt) !== -1 : String(value) === String(opt)) input.checked = true;
      var lab = el('label', { class: 'chip-opt' + (input.checked ? ' on' : '') }, [input, document.createTextNode(opt)]);
      input.addEventListener('change', function () {
        if (multi) {
          var cur = Array.isArray(rec.answers[q.id]) ? rec.answers[q.id].slice() : [];
          if (input.checked) { if (cur.indexOf(opt) === -1) cur.push(opt); }
          else { var k = cur.indexOf(opt); if (k !== -1) cur.splice(k, 1); }
          lab.className = 'chip-opt' + (input.checked ? ' on' : '');
          rec.answers[q.id] = cur;
        } else {
          rec.answers[q.id] = opt;
          Array.prototype.forEach.call(chips.children, function (c) { c.className = 'chip-opt'; });
          lab.className = 'chip-opt on';
        }
        rec.updatedAt = nowISO();
        rec.answersAt = nowISO();
        save();
        refreshProgress(rec);
      });
      chips.appendChild(lab);
    });
    wrap.appendChild(chips);
    return wrap;
  }

  function refreshProgress(rec) {
    var p = progressOf(rec);
    var pct = p.req ? Math.round(p.done / p.req * 100) : 0;
    var bar = document.querySelector('.progress > i');
    var lab = document.querySelector('.progress-label');
    if (bar) bar.style.width = pct + '%';
    if (lab) lab.textContent = ar(p.done) + ' من ' + ar(p.req) + ' سؤال · ' + ar(pct) + '٪';
  }

  function screenAnswers() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('answers'));
    s.appendChild(stepTimeLine('answers'));
    if (!rec) {
      s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' }), el('p', { class: 'hint', text: 'اختار عميل من قايمة العملاء.' })]));
      mainEl.appendChild(s);
      return;
    }
    var p = progressOf(rec);
    var pct = p.req ? Math.round(p.done / p.req * 100) : 0;

    var head = el('div', { class: 'card' });
    var nameInp = el('input', { type: 'text', placeholder: 'اسم العميل', 'data-fkey': 'answers:name', style: 'width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:10px;font-size:18px;font-weight:700' });
    nameInp.value = rec.name || '';
    nameInp.addEventListener('input', function () {
      rec.name = nameInp.value;
      rec.answers['client_name'] = nameInp.value;
      rec.updatedAt = nowISO();
      save();
      refreshProgress(rec);
    });
    var phoneInp = el('input', { type: 'tel', placeholder: 'تليفون العميل', 'data-fkey': 'answers:phone', style: 'width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:10px;margin-top:10px' });
    phoneInp.value = rec.phone || '';
    phoneInp.addEventListener('input', function () {
      rec.phone = phoneInp.value;
      rec.answers['client_phone'] = phoneInp.value;
      rec.updatedAt = nowISO();
      save();
      refreshProgress(rec);
    });
    head.appendChild(el('h2', { text: 'بيانات العميل' }));
    head.appendChild(el('p', { class: 'hint', text: 'الحقلين المكتوبين بس. الباقي كله اختيارات ومقاييس.' }));
    head.appendChild(nameInp);
    head.appendChild(phoneInp);
    head.appendChild(el('div', { style: 'margin-top:16px' }, [
      el('div', { class: 'progress' }, [el('i', { style: 'width:' + pct + '%' })]),
      el('div', { class: 'progress-label', text: ar(p.done) + ' من ' + ar(p.req) + ' سؤال · ' + ar(pct) + '٪' })
    ]));
    s.appendChild(head);
    s.appendChild(googleCard(rec));

    var grid = el('div', { class: 'qgrid' });
    (template().sections || []).forEach(function (sec) {
      if (sec.id === 'sec-client') return;
      var card = el('div', { class: 'card' }, [el('h2', { text: secTitle(sec.title) })]);
      if (sec.hint) card.appendChild(el('p', { class: 'hint', text: sec.hint }));
      sec.questions.forEach(function (q) { card.appendChild(questionControl(rec, q, sec.hint)); });
      grid.appendChild(card);
    });
    s.appendChild(grid);

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'big-btn', type: 'button',
      onclick: function () { saveNow(); view = 'result'; render(); }
    }, [document.createTextNode('خلصت — شوف التحليل')]));
    bar.appendChild(el('div', { class: 'side' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () { view = 'home'; render(); } }, [document.createTextNode('العملاء')])
    ]));
    s.appendChild(bar);

    s.appendChild(stepNav('answers'));
    mainEl.appendChild(s);
  }

  /* ---------------- ٥. التحليل ---------------- */
  /* الطبقة التركيبية: مين منهجية اتكلمت في كل محور، ومين اتفق */
  function synthesisCard(R) {
    var S = window.RakzaSynthesis ? RakzaSynthesis.build(R) : null;
    if (!S) return el('span');
    var card = el('div', { class: 'card', 'data-no-i18n': '1' });
    card.appendChild(el('h2', { text: 'المنهجيات في التحليل' }));
    card.appendChild(el('p', { class: 'hint', text: 'كل قاعدة معاها منهجيتها. لما منهجيتين يتكلموا في نفس المحور، الثقة أعلى. لما تختلف، التعارض بيظهر في الروست.' }));
    var list = el('ul', { class: 'why-list' });
    (S.dims || []).forEach(function (d) {
      var ms = (d.methods || []).map(function (m) { return m.method + ' (' + ar(m.count) + ')'; }).join('، ');
      list.appendChild(el('li', { text: d.name + ': ' + ms + (d.agreement ? ' — اتفاق أكتر من منهجية' : '') }));
    });
    card.appendChild(list);
    if ((S.conflicts || []).length) {
      card.appendChild(el('p', { class: 'hint', text: 'تعارضات في الإجابات: ' + ar(S.conflicts.length) + ' — مكانها بالظبط في الروست.' }));
    }
    return card;
  }

  /* الروست: نقد مبني على القواعد، وكل بند بمكانه بالظبط */
  function roastCard(rec, R, A) {
    if (!window.RakzaRoast) return el('span');
    var S = window.RakzaSynthesis ? RakzaSynthesis.build(R) : null;
    var list = RakzaRoast.items({ analyses: A, analysis: R, synthesis: S, diffs: analysisDiff(A) });
    var card = el('div', { class: 'card', 'data-no-i18n': '1' });
    card.appendChild(el('h2', { text: 'الروست — نقد النتيجة' }));
    card.appendChild(el('p', { class: 'hint', text: 'البنود كلها من قواعد مكتبتك، وكل بند بيقول مكانه بالظبط: أي تحليل، وأنهي إجابة، وأنهي قاعدة. الموديل مالوش دخل في أي بند ولا رقم — لو شغال بيصيغ جملة الإصلاح بس. البند اللي مكانه مش محدد مابيتكتبش.' }));
    if (!list.length) {
      card.appendChild(el('p', { class: 'hint', text: 'مفيش بند قادر أحدد مكانه بالظبط دلوقتي.' }));
      return card;
    }
    list.forEach(function (it, i) {
      var box = el('div', { class: 'rule-verdict' });
      box.appendChild(el('div', { class: 'rv-head' }, [
        el('span', { class: 'rv-dim', text: 'بند ' + ar(i + 1) + ' · ' + it.kind }),
        el('span', { class: 'rv-signal', text: 'تحليل ' + ar(it.analysis) })
      ]));
      box.appendChild(el('div', { class: 'rv-ev' }, [el('span', { class: 'rv-q', text: 'المكان' }), el('span', { class: 'rv-a', text: it.where })]));
      box.appendChild(el('div', { class: 'rv-why', text: 'العيب: ' + it.defect }));
      box.appendChild(el('div', { class: 'rv-why', text: 'الثغرة: ' + it.gap }));
      box.appendChild(el('div', { class: 'rv-why', text: 'الإصلاح المقترح: ' + it.fix }));
      box.appendChild(el('div', { class: 'rv-src', text: 'المصدر: ' + ((window.RakzaLib && RakzaLib.src(it.source)) || 'استنتاج — مفيش مصدر في المكتبة للبند ده') }));
      card.appendChild(box);
    });
    return card;
  }

  function screenResult() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    s.appendChild(purposeLine('result'));
    s.appendChild(stepTimeLine('result'));
    if (!rec) {
      s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' })]));
      mainEl.appendChild(s);
      return;
    }
    /* الحزمة لازم تكون موقّعة وسليمة قبل أي حكم */
    if (packInfo && packInfo.current && packInfo.current.version && !packInfo.current.ok) {
      var blocked = el('div', { class: 'screen' });
      blocked.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'التحليل موقوف: مكتبة القواعد مش مطابقة لتوقيعها' }),
        el('p', { class: 'hint', text: 'ملف المكتبة اتغيّر بعد ما اتوقّع، فالبرنامج مش هيطلع منه حكم. الإصدار ' + packInfo.current.version + ' · ' + (packInfo.current.hashOk ? 'التوقيع مش مطابق' : 'البصمة مش مطابقة') + '. من الإعدادات ترجع لنسخة محفوظة، أو تنزّل النسخة الأصلية تاني.' }),
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { view = 'settings'; render(); } }, [document.createTextNode('افتح الإعدادات')])
      ]));
      mainEl.appendChild(blocked);
      return;
    }

    var a = Engine.analyzeClient(rec, template());
    var stage2 = Engine.designStage2(rec, template());
    var all = Engine.analyzeAll(state.clients, template());

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: rec.name || 'بدون اسم' }),
        el('div', { class: 'sub', text: typeName(rec.type) + ' · آخر تحديث ' + fmtDate(rec.updatedAt) })
      ]),
      el('button', { class: 'btn', type: 'button', onclick: function () { view = 'answers'; render(); } }, [document.createTextNode('رجوع للإجابات')])
    ]));

    s.appendChild(el('div', { class: 'stats' }, [
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(a.completion) + '٪' }), el('div', { class: 'l', text: 'إكمال الفورم' })]),
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(a.flags.length) }), el('div', { class: 'l', text: 'إشارات' })]),
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(all.count) }), el('div', { class: 'l', text: 'عملاء على الجهاز' })]),
      el('div', { class: 'stat' }, [el('div', { class: 'v', text: ar(all.averageCompletion) + '٪' }), el('div', { class: 'l', text: 'متوسط إكمال الكل' })])
    ]));

    s.appendChild(el('div', { class: 'card' }, [
      el('h2', { text: 'الإشارات' }),
      el('p', { class: 'hint', text: 'كل إشارة طالعة من إجابة محددة في الفورم.' }),
      a.flags.length
        ? el('ul', { class: 'flags' }, a.flags.map(function (f) { return el('li', { class: 'sev-' + f.sev, text: f.text }); }))
        : el('p', { class: 'hint', text: 'مفيش إشارات واضحة.' })
    ]));

    /* التشخيص بالقواعد: كل حكم من قاعدة مكتوبة بمصدرها */
    var R = null;
    if (window.RakzaRules) {
      var qText = {};
      (template().sections || []).forEach(function (sec) {
        (sec.questions || []).forEach(function (q) { qText[q.id] = q.q; });
      });
      R = RakzaRules.analyze(rec.answers, { at: nowISO() });
      var Ares = analysesOf(rec);
      if (Ares) s.appendChild(analysesCard(rec, Ares));
      s.appendChild(synthesisCard(R));
      s.appendChild(roastCard(rec, R, Ares));
      var rcard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'التشخيص بالقواعد' }),
        el('p', { class: 'hint', text: 'مكتبة القواعد ' + R.version + ' · ' + R.packDate + ' · ' + ar(R.rulesTotal) + ' قاعدة. كل حكم جنبه القاعدة اللي شغلتها، والإجابة اللي اتبنى عليها، ومصدرها.' })
      ]);
      if (R.verdicts.length) {
        R.verdicts.slice(0, 4).forEach(function (v) {
          var box = el('div', { class: 'rule-verdict' });
          box.appendChild(el('div', { class: 'rv-head' }, [
            el('span', { class: 'rv-dim', text: v.name }),
            el('span', { class: 'rv-signal', text: v.headline })
          ]));
          box.appendChild(el('div', { class: 'rv-why', text: v.why }));
          (v.evidence || []).forEach(function (e) {
            box.appendChild(el('div', { class: 'rv-ev' }, [
              el('span', { class: 'rv-q', text: qText[e.q] || e.q }),
              el('span', { class: 'rv-a', text: String(e.value) })
            ]));
          });
          box.appendChild(el('div', { class: 'rv-src', text: verdictSourceLine(v) }));
          rcard.appendChild(box);
        });
      } else {
        rcard.appendChild(el('p', { class: 'hint', text: 'مفيش قاعدة اشتغلت على الإجابات دي، فالتحليل مش بيطلع حكم.' }));
      }
      if (R.conflicts.length) {
        rcard.appendChild(el('h3', { class: 'rv-h3', text: 'تناقضات بتوقف الحكم' }));
        rcard.appendChild(el('ul', { class: 'flags' }, R.conflicts.map(function (c) {
          return el('li', { class: 'sev-3', text: c.text });
        })));
      }
      if (R.confirms.length) {
        rcard.appendChild(el('p', { class: 'hint', text: 'تأكيدات: ' + R.confirms.map(function (c) { return c.id; }).join('، ') }));
      }
      if (R.gaps.answeredWithoutRule.length || R.gaps.dimsWithoutEvidence.length) {
        rcard.appendChild(el('h3', { class: 'rv-h3', text: 'مفيش قاعدة لهذا' }));
        if (R.gaps.dimsWithoutEvidence.length) {
          rcard.appendChild(el('p', { class: 'hint', text: 'محاور من غير دليل: ' + R.gaps.dimsWithoutEvidence.join('، ') }));
        }
        if (R.gaps.answeredWithoutRule.length) {
          rcard.appendChild(el('p', { class: 'hint', text: 'أسئلة اتجاوبت ومفيش لها قاعدة: ' + ar(R.gaps.answeredWithoutRule.length) + ' سؤال' }));
        }
      }
      s.appendChild(rcard);

      /* خطة التدريب: القالب ومولّد الجلسات من الفراغات اللي طلعت */
      if (window.RakzaTraining) {
        var plan = RakzaTraining.buildPlan(R, rec.answers || {}, planOpts(rec));
        var ctx = plan.ctx || {};
        var ctxLine = [
          ctx.raw && ctx.raw.hours ? 'وقت: ' + ctx.raw.hours : 'الوقت مش محدد',
          'جلسة: ' + (ctx.raw && ctx.raw.session ? ctx.raw.session : RakzaTraining.arN(plan.split.minutes) + ' دقيقة'),
          ctx.raw && ctx.raw.deadline ? 'موعد: ' + ctx.raw.deadline : 'مفيش موعد محدد',
          ctx.timeOfDay ? 'وقت اليوم: ' + ctx.timeOfDay : '',
          ctx.mode ? 'الحضور: ' + ctx.mode : ''
        ].filter(Boolean).join(' · ');

        var pcard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
          el('h2', { text: 'خطة التدريب' }),
          el('p', { class: 'hint', text: 'بتتحسب من ثلاث مدخلات: الفجوة، والوقت المتاح في الأسبوع، والموعد اللي عايز النتيجة فيه. إجاباته هو اللي بتتحسب، ومش بنفترض حاجة. التدريب أونلاين: مشاركة شاشة، تسجيل الجلسة، والواجب ملف.' }),
          el('div', { class: 'rv-ev' }, [
            el('span', { class: 'rv-q', text: 'المدخلات' }),
            el('span', { class: 'rv-a', text: ctxLine })
          ]),
          el('p', { class: 'hint', text: 'الجلسة ' + RakzaTraining.arN(plan.split.minutes) + ' دقيقة: ' + RakzaTraining.blocksLine(plan.split) + '.' }),
          el('p', { class: 'hint', text: 'التمرين ' + RakzaTraining.arN(plan.split.practice) + ' دقيقة (' + RakzaTraining.arN(plan.split.practiceShare) + '٪ من الجلسة) — مش بينزل عن النص، أي كانت المدة.' }),
          el('p', { class: 'hint', text: 'الخطة: ' + RakzaTraining.sessTxt(plan.sessions.length) + ' × ' + RakzaTraining.arN(plan.split.minutes) + ' دقيقة = ' + RakzaTraining.arN(plan.totalMinutes) + ' دقيقة' + (plan.weeksNeeded ? ' ≈ ' + RakzaTraining.weeksTxt(plan.weeksNeeded) + ' بالوقت المتاح' : '') + '.' })
        ]);

        (plan.tradeoffs || []).forEach(function (t) {
          var tbox = el('div', { class: 'rule-verdict' });
          tbox.appendChild(el('div', { class: 'rv-head' }, [
            el('span', { class: 'rv-dim', text: 'تعارض' }),
            el('span', { class: 'rv-signal', text: t.text })
          ]));
          tbox.appendChild(el('div', { class: 'rv-why', text: t.arithmetic }));
          tbox.appendChild(el('ul', { class: 'flags' }, (t.options || []).map(function (o) {
            return el('li', { text: o });
          })));
          pcard.appendChild(tbox);
        });

        plan.sessions.forEach(function (ps) {
          var box = el('div', { class: 'rule-verdict' });
          box.appendChild(el('div', { class: 'rv-head' }, [
            el('span', { class: 'rv-dim', text: 'جلسة ' + ar(ps.n) }),
            el('span', { class: 'rv-signal', text: ps.competency })
          ]));
          box.appendChild(el('div', { class: 'rv-why', text: ps.why }));
          box.appendChild(el('div', { class: 'rv-ev' }, [
            el('span', { class: 'rv-q', text: 'التمرين' }),
            el('span', { class: 'rv-a', text: ps.drill })
          ]));
          box.appendChild(el('div', { class: 'rv-ev' }, [
            el('span', { class: 'rv-q', text: 'الواجب' }),
            el('span', { class: 'rv-a', text: ps.homework })
          ]));
          if (ps.basis && ps.basis.rules && ps.basis.rules.length) {
            box.appendChild(el('div', { class: 'rv-src', text: 'القواعد: ' + ps.basis.rules.join('، ') }));
          }
          box.appendChild(el('div', { class: 'rv-src', text: ps.source ? ('المصدر: ' + ((window.RakzaLib && RakzaLib.src(ps.source)) || 'استنتاج — مفيش مصدر في المكتبة للبند ده')) : 'استنتاج — مفيش مصدر في المكتبة للبند ده' }));
          if (ps.measure && ps.measure.label) box.appendChild(el('div', { class: 'rv-src', text: 'القياس: ' + ps.measure.label }));
          pcard.appendChild(box);
        });
        if ((plan.measures || []).length) {
          var mlist = el('ul', { class: 'why-list' });
          plan.measures.forEach(function (m) { mlist.appendChild(el('li', { text: dimName(m.dim) + ' — ' + m.label })); });
          pcard.appendChild(el('h3', { class: 'rv-h3', text: 'قياس قبل/بعد لكل محور' }));
          pcard.appendChild(mlist);
        }

        pcard.appendChild(el('div', { class: 'chips', style: 'margin-top:10px' }, [
          el('button', { class: 'btn', type: 'button', onclick: function () {
            var txt = RakzaTraining.planText(plan, rec.name);
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(txt).then(function () { toast('الخطة اتنسخت'); }, function () { toast('مش قادر ينسخ'); });
            } else { toast('النسخ مش متاح'); }
          } }, [document.createTextNode('انسخ الخطة')]),
          el('button', { class: 'btn', type: 'button', onclick: function () {
            api.saveBackup(RakzaTraining.planText(plan, rec.name), '.txt').then(function (r) {
              if (r && r.ok) toast('الخطة اتحفظت: ' + r.path);
            });
          } }, [document.createTextNode('احفظ الخطة (TXT)')])
        ]));
        s.appendChild(pcard);
      }

    /* التقريران: داخلي كامل، وتقرير العميل من القائمة المسموح بها + فحص تسريب */
    if (window.RakzaReports && R) {
      var planR = window.RakzaTraining ? RakzaTraining.buildPlan(R, rec.answers || {}, planOpts(rec)) : null;
      var otherNames = (state.clients || []).filter(function (c) { return c.id !== rec.id; }).map(function (c) { return c.name; }).filter(Boolean);
      var clientRep = RakzaReports.buildClient(rec, R, planR, {});
      var leak = RakzaReports.leakTest(clientRep, { otherNames: otherNames });
      var rcard2 = el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'التقارير' }),
        el('p', { class: 'hint', text: 'تقرير داخلي فيه كل حاجة: الأحكام، والسبب، والدليل، والمصدر. وتقرير للعميل بيتبني من قائمة مسموح بها بس، ومش بيعدّي من غير فحص تسريب.' }),
        el('p', { class: 'hint', text: leak.ok ? 'فحص التسريب: سليم — مفيش قاعدة ولا مصدر ولا اسم عميل تاني في تقرير العميل.' : 'فحص التسريب: فيه ' + ar(leak.hits.length) + ' ملاحظة، والتقرير مش جاهز.' })
      ]);
      if (!leak.ok) {
        rcard2.appendChild(el('ul', { class: 'flags' }, leak.hits.slice(0, 6).map(function (h) {
          return el('li', { class: 'sev-3', text: h.why + ' — ' + h.at });
        })));
      }
      rcard2.appendChild(el('div', { class: 'chips', style: 'margin-top:10px' }, [
        el('button', { class: 'btn', type: 'button', onclick: function () { reportKind = 'internal'; view = 'report'; render(); } }, [document.createTextNode('التقرير الداخلي')]),
        el('button', { class: 'btn' + (leak.ok ? ' btn-primary' : ''), type: 'button', onclick: function () { reportKind = 'client'; view = 'report'; render(); } }, [document.createTextNode('تقرير العميل')])
      ]));
      s.appendChild(rcard2);
    }
    }

    if (all.flags.length) {
      s.appendChild(el('div', { class: 'card' }, [
        el('h2', { text: 'إشارات متكررة على كل العملاء' }),
        el('div', { class: 'chips', style: 'margin-top:8px' }, all.flags.slice(0, 8).map(function (f) {
          return el('span', { class: 'tag', text: flagLabel(f.code) + ' · ' + ar(f.count) });
        }))
      ]));
    }

    s.appendChild(el('div', { class: 'card' }, [
      el('h2', { text: 'أسئلة المرحلة التانية' }),
      el('p', { class: 'hint', text: 'أسئلة الفويس نوت الطويلة اللي تسألها للعميل بعد الفورم، وكل سؤال وسببه.' }),
      el('ol', { class: 'qlist' }, stage2.map(function (q) {
        return el('li', null, [
          el('div', { text: q.question }),
          el('div', { class: 'why', text: q.why })
        ]);
      }))
    ]));

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'big-btn', type: 'button',
      onclick: function () { doBackup(); }
    }, [document.createTextNode('نسخة احتياطية للبيانات')]));
    bar.appendChild(el('div', { class: 'side' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () { exportClientJson(rec); } }, [document.createTextNode('صدّر العميل')]),
      el('button', { class: 'btn', type: 'button', onclick: function () { exportAnalysisJson(rec, R); } }, [document.createTextNode('صدّر التحليل (JSON)')]),
      el('button', { class: 'btn', type: 'button', onclick: function () { exportCsv(); } }, [document.createTextNode('صدّر الكل CSV')]),
      el('button', { class: 'btn', type: 'button', onclick: function () { api.print(); } }, [document.createTextNode('اطبع')])
    ]));
    s.appendChild(bar);

    s.appendChild(stepNav('result'));
    mainEl.appendChild(s);
  }

  /* ---------------- التقرير ---------------- */
  /* ---------------- تتبّع الأرقام ----------------
     كل رقم في التقرير الداخلي ليه سطر: جاي من إجابة أنهي سؤال، وبأنهي قاعدة ومصدر.
     الأرقام بتتاخد من نفس اللي التحليل والخطة حسبوه، مش من حساب تاني. */
  var TRACE_INPUTS = [
    ['sessionMinutes', 'c_session_len', 'مدة الجلسة'],
    ['hoursWeek', 'c_hours_week', 'ساعاته في الأسبوع'],
    ['deadlineWeeks', 'c_deadline', 'الموعد اللي عايز النتيجة فيه']
  ];
  function traceCard(rec, R, plan) {
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'تتبّع الأرقام' }),
      el('p', { class: 'hint', text: 'كل رقم في التقرير، جنبه السؤال اللي جاله والإجابة اللي اتبنى عليها. لو الرقم افتراضي أو ناقص، مكتوب كده.' })
    ]);
    var rows = el('ul', { class: 'why-list' });
    function row(text) { rows.appendChild(el('li', { text: text })); }
    function qText(qid) {
      var q = findQuestion(qid);
      if (!q && Engine && Engine.BANK) q = Engine.BANK.filter(function (x) { return x.id === qid; })[0];
      return q ? String(q.q) : String(qid);
    }
    function aText(qid) { var v = (rec.answers || {})[qid]; return v === undefined || v === null || v === '' ? 'مفيش إجابة' : String(v); }
    function voiceCite(qid) {
      var v = voiceOf(rec);
      var q = v && v.byQuestion ? v.byQuestion[qid] : null;
      return q && q.cite ? q.cite : null;
    }

    var fired = (R && R.fired) || [];
    row('إشارات التحليل: ' + ar(fired.length) + (fired.length ? ' — ' + fired.map(function (f) { return f.dim; }).filter(function (d, i, a) { return a.indexOf(d) === i; }).map(dimName).join('، ') : ''));

    ((R && R.verdicts) || []).forEach(function (v) {
      row(dimName(v.dim) + ': ' + ar((v.signals || []).length) + ' إشارة — الحكم «' + (v.headline || '') + '»');
      (v.signals || []).forEach(function (sig) {
        (sig.evidence || []).forEach(function (e) {
          var vc = voiceCite(e.q);
          row('   • ' + (sig.signal || sig.id) + ' ← ' + qText(e.q) + ' ← إجابته: ' + String(e.value === undefined || e.value === null || e.value === '' ? 'مفيش إجابة' : e.value) +
            (vc ? ' · اتقال في ' + mmss(vc.from) + ': «' + vc.text + '»' : ''));
        });
        if (!(sig.evidence || []).length) row('   • ' + (sig.signal || sig.id) + ' ← مفيش إجابة مسجّلة، فالإشارة مش مبنية على حاجة');
      });
    });
    if (!((R && R.verdicts) || []).length) row('مفيش حكم لسه، فمفيش رقم اتبنى على إشارة.');

    if (plan && plan.ctx) {
      var ctx = plan.ctx, raw = ctx.raw || {};
      TRACE_INPUTS.forEach(function (t) {
        var key = t[0], qid = t[1], label = t[2];
        var val = ctx[key];
        var from = (raw[key.replace('Minutes', '').replace('Weeks', '').replace('Week', '')] !== null && raw[key.replace('Minutes', '').replace('Weeks', '').replace('Week', '')] !== undefined)
          ? 'من إجابته على: ' + qText(qid) + ' ← ' + aText(qid)
          : 'افتراضي، ومفيش إجابة على: ' + qText(qid);
        var unit = key === 'sessionMinutes' ? ' دقيقة' : (key === 'hoursWeek' ? ' ساعة' : (key === 'deadlineWeeks' ? ' أسبوع' : ''));
        var vc2 = voiceCite(qid);
        row(label + ': ' + (val === null || val === undefined ? 'مش محدد' : ar(val) + unit) + ' — ' + from +
          (vc2 ? ' · اتقال في ' + mmss(vc2.from) + ': «' + vc2.text + '»' : ''));
      });
      row('عدد الجلسات: ' + ar((plan.sessions || []).length) + ' — من عدد المحاور اللي فيها إشارة (' + ar(((R && R.verdicts) || []).length) + ') ومدة الجلسة فوق');
      if (plan.sources && plan.sources.follow && Object.keys(plan.sources.follow).length) {
        var fu = plan.sources.follow;
        var fsrc = followInputs(rec).sources || {};
        if (fu.hours) {
          var hs = fsrc.hours;
          row('ساعاته في الأسبوع: ' + ar(ctx.hoursWeek) + ' — من إجابة المتابعة' + (hs ? (' (فويس ' + ar((hs.noteIdx || 0) + 1) + ' · ' + mmss(hs.from) + '): «' + hs.text + '»') : '') + '. إجابة الفورم القديمة محفوظة كدليل «قبل».');
        }
        if (fu.deadline) {
          var ds = fsrc.deadline;
          row('الموعد اللي عايز النتيجة فيه: ' + ar(ctx.deadlineWeeks) + ' أسبوع — من إجابة المتابعة' + (ds ? (' (فويس ' + ar((ds.noteIdx || 0) + 1) + ' · ' + mmss(ds.from) + '): «' + ds.text + '»') : '') + '.');
        }
      }
      if (plan.sources && plan.sources.test) {
        var tp = testPctOf(rec) || {};
        row('ترتيب الجلسات: من الأضعف في الاختبار (' + ar(Object.keys(tp).length) + ' محور) — الاختبار مش الأساس لوحده، الفجوة والتحليل معاه.');
      }
      if ((ctx.missing || []).length) row('ناقص عشان الخطة تتحسب بالظبط: ' + ctx.missing.join('، '));
      if ((plan.arithmetic || []).length) row('الحساب: ' + plan.arithmetic[0]);
    } else {
      row('مفيش خطة محسوبة، فمفيش أرقام وقت.');
    }
    card.appendChild(rows);
    return card;
  }

  function screenReport() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    if (!rec) { s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' })])); mainEl.appendChild(s); return; }
    var Arep = analysesOf(rec);
    var R = Arep ? Arep.three.R : (window.RakzaRules ? RakzaRules.analyze(rec.answers, { at: nowISO() }) : null);
    var mergedAnswers = {};
    Object.keys(rec.answers || {}).forEach(function (k) { mergedAnswers[k] = rec.answers[k]; });
    if (Arep && Arep.three.follow) Object.keys(Arep.three.follow.answers).forEach(function (k) { mergedAnswers[k] = Arep.three.follow.answers[k]; });
    var plan = (window.RakzaTraining && R) ? RakzaTraining.buildPlan(R, mergedAnswers, planOpts(rec)) : null;
    var analysisOpts = Arep ? {
      analyses: [
        { n: 1, at: Arep.one.at, inputs: Arep.one.inputs, verdicts: (Arep.one.R && Arep.one.R.verdicts || []).length },
        { n: 2, at: Arep.two.at, inputs: Arep.two.inputs, verdicts: (Arep.two.R && Arep.two.R.verdicts || []).length },
        { n: 3, at: Arep.three.at, inputs: Arep.three.inputs, verdicts: (Arep.three.R && Arep.three.R.verdicts || []).length }
      ],
      diffs: analysisDiff(Arep),
      roast: window.RakzaRoast ? RakzaRoast.items({ analyses: Arep, analysis: R, synthesis: window.RakzaSynthesis ? RakzaSynthesis.build(R) : null, diffs: analysisDiff(Arep) }) : [],
      synthesis: window.RakzaSynthesis ? RakzaSynthesis.build(R) : null,
      analysisUsed: { n: 3, at: Arep.three.at, test: Arep.three.test || null,
        changed: (Arep.two.follow && Arep.two.follow.applied || []).length,
        conflicts: (Arep.two.follow && Arep.two.follow.conflicts || []).length }
    } : null;
    var otherNames = (state.clients || []).filter(function (c) { return c.id !== rec.id; }).map(function (c) { return c.name; }).filter(Boolean);

    var text = '';
    var repObj = null;
    if (window.RakzaReports && R) {
      if (reportKind === 'client') {
        repObj = RakzaReports.buildClient(rec, R, plan, analysisOpts || {});
        var leak = RakzaReports.leakTest(repObj, { otherNames: otherNames });
        text = RakzaReports.clientText(repObj);
        s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
          el('p', { class: 'hint', text: leak.ok ? 'فحص التسريب: سليم.' : 'فحص التسريب: ' + ar(leak.hits.length) + ' ملاحظة — متبعتش التقرير ده قبل ما تصلحها.' })
        ]));
        if (!leak.ok) repObj = null;   /* مفيش PDF لتقرير فاشل في الفحص */
      } else {
        repObj = RakzaReports.buildInternal(rec, R, plan, analysisOpts || {});
        text = RakzaReports.internalText(repObj);
        /* الفجوة بين تقييمه لنفسه وأدائه الفعلي: بتتحسب من رقم التسجيل + نتيجة الاختبار */
        var gapLine = (function () {
          var selfTen = (state.definition && state.definition.selfTen !== undefined) ? state.definition.selfTen : null;
          var tests = testsOf(rec);
          var last = tests.length ? tests[tests.length - 1] : null;
          var actual = last && last.score && (last.score.total !== undefined) ? last.score.total : null;
          if (selfTen === null || actual === null || !window.RakzaScript) return '';
          var g = window.RakzaScript.selfGap(selfTen, actual);
          return g ? ('\n\nالفجوة بين تقييمه لنفسه وأدائه: ' + g.line) : '';
        })();
        if (gapLine) text += gapLine;
      }
    }

    if (reportKind !== 'client' && Arep) s.appendChild(analysesCard(rec, Arep));
    if (reportKind !== 'client') s.appendChild(signalsCard(rec));
    if (reportKind !== 'client' && R) s.appendChild(traceCard(rec, R, plan));
    var page = el('div', { class: 'card report-page', 'data-no-i18n': '1', dir: 'rtl' }, [
      el('pre', { class: 'report-pre', text: text })
    ]);
    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: reportKind === 'client' ? 'تقرير العميل' : 'التقرير الداخلي' }),
        el('div', { class: 'sub', text: 'ده عرض قبل الإرسال. مفيش حاجة بتتبعت لوحدها.' })
      ]),
      el('button', { class: 'btn', type: 'button', onclick: function () { view = 'result'; render(); } }, [document.createTextNode('رجوع للتحليل')])
    ]));
    s.appendChild(page);
    s.appendChild(planFileCard(rec, R, mergedAnswers));
    if (reportKind !== 'client') {
      s.appendChild(historyCard(rec, R));
      s.appendChild(progressCard(rec));
      s.appendChild(benchCompareCard(rec));
    }

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', { class: 'big-btn', type: 'button', onclick: function () {
      if (!repObj || !window.RakzaReports) { toast('التقرير مش جاهز'); return; }
      var html = RakzaReports.toHtml(repObj);
      if (reportKind === 'client') {
        var g3 = clientGate('client-report', html);
        if (!g3.ok) return;
      }
      var nm = (reportKind === 'client' ? 'rakza-client-' : 'rakza-internal-') + (rec.name || 'client');
      api.reportPdf(html, nm).then(function (r) {
        if (r && r.ok) toast('اتحفظ: ' + r.path);
        else if (r && r.error) toast('مش قادر أحفظ PDF');
      });
    } }, [document.createTextNode('احفظ PDF')]));
    bar.appendChild(el('div', { class: 'side' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () {
        api.saveBackup(text, '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
      } }, [document.createTextNode('احفظ TXT')])
    ]));
    s.appendChild(bar);
    mainEl.appendChild(s);
  }


  /* نقطة العبور: كل نص بيروح للعميل بيعدّي من هنا قبل ما يتكتب */
  function clientGate(kind, text) {
    var C = window.RakzaCrossing;
    if (!C) return { ok: true, text: text };
    var r = C.cross(kind, text);
    if (!r.ok) {
      toast(r.line);
      return { ok: false, text: text, line: r.line };
    }
    return { ok: true, text: text };
  }

  /* ---------------- ملف التدريب: المخرج اللي بيتسلّم ---------------- */
  function planSettings() {
    var pm = (appSettings && appSettings.planMoney) || {};
    return { money: pm };
  }

  /* ---------------- تكرار التشخيص: مقارنة بالتشخيص اللي قبله ---------------- */
  function scorePctOf(rec) {
    var t = testsOf(rec);
    if (!t.length) return null;
    var last = t[t.length - 1];
    var pct = last && last.score ? last.score.pct : null;
    return (pct === undefined ? null : pct);
  }

  function historyCard(rec, R) {
    var H = window.RakzaHistory;
    if (!H) return el('div');
    if (!Array.isArray(rec.diagnoses)) rec.diagnoses = [];
    var snaps = rec.diagnoses;
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'مقارنة بالتشخيص اللي قبله' }),
      el('p', { class: 'hint', text: 'التشخيص بيتكرر كل ٣ شهور (أو قبل كده لو الحالة اتغيرت). كل تشخيص بيتحفظ بتاريخه، والمقارنة بتقول لكل رقم: كان كام، بقى كام، واتحسن ولا وقف ولا نزل. مفيش أي استنتاج — الأرقام من التشخيصين المحفوظين.' })
    ]);

    var cmp = H.compare(snaps);
    card.appendChild(el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
      el('div', { class: 'qhelp-head', text: 'المحفوظ: ' + ar(snaps.length) + ' تشخيص' }),
      el('div', { text: cmp.ok
        ? ('من ' + fmtDate(cmp.from) + ' لـ ' + fmtDate(cmp.to) + ': اتحسن ' + ar(cmp.better) + ' · نزل ' + ar(cmp.worse) + ' · وقف ' + ar(cmp.flat))
        : cmp.why })
    ]));
    if (cmp.ok) {
      cmp.rows.forEach(function (r) {
        var b = (r.before === null || r.before === undefined) ? 'مفيش' : ar(r.before);
        var a = (r.after === null || r.after === undefined) ? 'مفيش' : ar(r.after);
        card.appendChild(el('div', { text: r.label + ': كان ' + b + ' · بقى ' + a + ' · ' + H.TREND_AR[r.trend] }));
      });
    }
    if (snaps.length) {
      card.appendChild(el('div', { class: 'hint', text: 'التواريخ: ' + snaps.map(function (x) { return fmtDate(x.at); }).join(' · ') }));
    }

    var bar = el('div', { class: 'stepbar', style: 'margin-top:8px' });
    bar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
      var at = nowISO();
      var pct = scorePctOf(rec);
      var last = snaps.length ? snaps[snaps.length - 1] : null;
      if (last && fmtDate(last.at) === fmtDate(at) && last.scorePct === pct) { toast('التشخيص ده محفوظ بالفعل'); return; }
      if (!R) { toast('مفيش تحليل أحفظه'); return; }
      snaps.push({ at: at, R: R, scorePct: pct });
      rec.updatedAt = at;
      saveNow();
      render();
      toast('اتحفظ التشخيص رقم ' + ar(snaps.length));
    } }, [document.createTextNode('احفظ نتيجة التشخيص في تاريخ العميل')]));
    bar.appendChild(el('div', { class: 'side' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () {
        var txt = H.text(H.compare(snaps));
        api.saveBackup(txt, 'rakza-history-' + (rec.name || 'client') + '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
      } }, [document.createTextNode('احفظ المقارنة TXT')])
    ]));
    card.appendChild(bar);
    return card;
  }

  /* ---------------- الجدول المرجعي: مدى لكل نوع عميل وحجم ---------------- */
  var benchDraft = { type: '', size: 'small' };

  /* أرقام العميل اللي بتتقارن بالمدى. مفيش رقم افتراضي — الخانة فاضية لحد ما تتكتب. */
  function benchCompareCard(rec) {
    var B = window.RakzaBench;
    if (!B) return el('div');
    var tbl = (appSettings.bench = Array.isArray(appSettings.bench) ? appSettings.bench : []);
    var act = (rec.benchActual = rec.benchActual || {});
    var who = (rec.benchClient = rec.benchClient || { type: '', size: 'small' });
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'مقارنة بالجدول المرجعي' }),
      el('p', { class: 'hint', text: 'أرقام العميل جنب المدى المسجل لنوعه وحجمه. مفيش رقم افتراضي من عندنا: المدى اللي مش متسجل بيقول «مفيش مدى متسجل»، والمدى المعلّم مبدئي بيبان في وش القارئ إنه مبدئي.' })
    ]);

    /* نوع العميل وحجمه: بيفتحوا المدى اللي بيتقارن بيه */
    card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('span', { class: 'tag', text: 'نوع العميل' }),
      el('input', {
        type: 'text', class: 'inp', value: who.type, placeholder: 'مثال: مطعم', style: 'width:160px', 'data-fkey': 'benchwho:type',
        oninput: function (e) { who.type = e.target.value; rec.updatedAt = nowISO(); if (card._t) clearTimeout(card._t); card._t = setTimeout(function () { saveNow(); }, 400); }
      }),
      el('span', { class: 'tag', text: 'الحجم' })
    ].concat(Object.keys(B.SIZES).map(function (sz) {
      return el('button', {
        class: 'pill' + (who.size === sz ? ' on' : ''), type: 'button',
        onclick: function () { who.size = sz; saveNow(); render(); }
      }, [document.createTextNode(B.SIZES[sz])]);
    }))));

    Object.keys(B.DIMS).forEach(function (dim) {
      var c = B.compareOne(tbl, who, dim, act[dim]);
      var label = el('span', { class: 'hint', text: c.rangeLabel + ' → ' + c.label });
      card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
        el('span', { class: 'tag', text: B.DIMS[dim] + ' (' + B.UNITS[dim] + ')' }),
        el('input', {
          type: 'number', class: 'inp inp-num', value: (act[dim] === undefined || act[dim] === null ? '' : act[dim]),
          placeholder: 'رقم العميل', 'data-fkey': 'benchact:' + dim,
          /* مفيش إعادة رسم وسط الكتابة: الحكم بيتحدّث في مكانه */
          oninput: function (e) {
            var v = Number(e.target.value);
            if (!e.target.value || !(v >= 0)) { delete act[dim]; } else { act[dim] = v; }
            var cc = B.compareOne(tbl, who, dim, act[dim]);
            label.textContent = cc.rangeLabel + ' → ' + cc.label;
            rec.updatedAt = nowISO();
            if (card._t) clearTimeout(card._t);
            card._t = setTimeout(function () { saveNow(); }, 400);
          }
        }),
        label
      ]));
    });

    if (!tbl.length) {
      card.appendChild(el('p', { class: 'hint', text: 'الجدول فاضي. اكتب المدى من الإعدادات، وساعتها المقارنة تشتغل.' }));
    }
    card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () { view = 'settings'; render(); } }, [document.createTextNode('افتح الجدول المرجعي')]),
      el('div', { class: 'side' }, [
        el('button', { class: 'btn', type: 'button', onclick: function () {
          var txt = B.text(tbl, who, act);
          api.saveBackup(txt, 'rakza-bench-' + (rec.name || 'client') + '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
        } }, [document.createTextNode('احفظ المقارنة TXT')])
      ])
    ]));
    return card;
  }

  /* كارت الإعدادات: المدى بيتكتب هنا، ومفيش مدى بيتحفظ من غير مصدر أو تعليم «مبدئي» */
  function benchSettingsCard() {
    var B = window.RakzaBench;
    if (!B) return el('div');
    var tbl = (appSettings.bench = Array.isArray(appSettings.bench) ? appSettings.bench : []);
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'الجدول المرجعي للمقارنة' }),
      el('p', { class: 'hint', text: 'المدى الطبيعي لكل نوع عميل وحجم: صفقات شهرية، نسبة إغلاق، مدة الدورة. الجدول بيبدأ فاضي — مفيش رقم من عندنا. كل مدى تكتبه بنفسك، ولو هو تقدير مش من مصدر علّمه «مبدئي» عشان يبان في المقارنة.' }),
      el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
        el('div', { class: 'qhelp-head', text: 'المحفوظ' }),
        el('div', { text: B.summary(tbl).line })
      ])
    ]);

    card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('span', { class: 'tag', text: 'نوع العميل' }),
      el('input', {
        type: 'text', class: 'inp', value: benchDraft.type, placeholder: 'مثال: مطعم',
        style: 'width:160px', 'data-fkey': 'bench:type',
        oninput: function (e) { benchDraft.type = e.target.value; }
      }),
      el('span', { class: 'tag', text: 'الحجم' })
    ].concat(Object.keys(B.SIZES).map(function (sz) {
      return el('button', {
        class: 'pill' + (benchDraft.size === sz ? ' on' : ''), type: 'button',
        onclick: function () { benchDraft.size = sz; render(); }
      }, [document.createTextNode(B.SIZES[sz])]);
    }))));

    Object.keys(B.DIMS).forEach(function (dim) {
      var d = { min: '', max: '', source: '', provisional: false };
      var row = el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
        el('span', { class: 'tag', text: B.DIMS[dim] }),
        el('input', { type: 'number', class: 'inp inp-num', placeholder: 'من', 'data-fkey': 'bench:' + dim + ':min', oninput: function (e) { d.min = e.target.value; } }),
        el('input', { type: 'number', class: 'inp inp-num', placeholder: 'إلى', 'data-fkey': 'bench:' + dim + ':max', oninput: function (e) { d.max = e.target.value; } }),
        el('input', { type: 'text', class: 'inp', placeholder: 'المصدر (لو مش مبدئي)', style: 'width:190px', 'data-fkey': 'bench:' + dim + ':src', oninput: function (e) { d.source = e.target.value; } }),
        el('button', {
          class: 'pill' + (d.provisional ? ' on' : ''), type: 'button',
          onclick: function (ev) {
            d.provisional = !d.provisional;
            ev.target.className = 'pill' + (d.provisional ? ' on' : '');
          }
        }, [document.createTextNode('مبدئي')]),
        el('button', { class: 'btn', type: 'button', onclick: function () {
          var r = B.add(tbl, {
            type: benchDraft.type, size: benchDraft.size, dim: dim,
            min: d.min === '' ? NaN : Number(d.min), max: d.max === '' ? NaN : Number(d.max),
            source: d.source, provisional: d.provisional, at: nowISO()
          });
          if (!r.ok) { toast(r.why[0]); return; }
          api.setSettings({ bench: tbl });
          render();
          toast('اتحفظ مدى ' + B.DIMS[dim]);
        } }, [document.createTextNode('احفظ المدى')])
      ]);
      card.appendChild(row);
    });

    if (tbl.length) {
      var list = el('div', { style: 'margin-top:12px' });
      tbl.forEach(function (r) {
        list.appendChild(el('div', { class: 'stepbar', style: 'margin-top:6px' }, [
          el('span', { text: r.type + ' · ' + B.SIZES[r.size] + ' · ' + B.DIMS[r.dim] + ': ' + B.arN(r.min) + '–' + B.arN(r.max) + ' ' + B.UNITS[r.dim] + (r.provisional ? ' — مبدئي' : ' — مصدر: ' + r.source) }),
          el('div', { class: 'side' }, [
            el('button', { class: 'btn', type: 'button', onclick: function () {
              var g = B.remove(tbl, r.type, r.size, r.dim);
              if (!g.ok) { toast(g.why[0]); return; }
              api.setSettings({ bench: tbl });
              render();
              toast('اتشال');
            } }, [document.createTextNode('شيل')])
          ])
        ]));
      });
      card.appendChild(list);
    }
    return card;
  }

  /* ---------------- سجل تقدم المتدرب ---------------- */
  function progressCard(rec) {
    var P = window.RakzaProgress;
    if (!P) return el('div');
    var rows = P.list(rec);
    var sum = P.summary(rec);
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'سجل تقدم المتدرب' }),
      el('p', { class: 'hint', text: 'كل متابعة بتتسجل بالدليل. الحكم من غير دليل مابيتقبلش، و«التزم» مش بيتقال غير لما يبقى فيه ' + ar(3) + ' بنود موثقة على الأقل.' }),
      el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
        el('div', { class: 'qhelp-head', text: 'الملخص' }),
        el('div', { text: sum.line })
      ])
    ]);
    if (rows.length) {
      var listBox = el('div', { style: 'margin-top:8px' });
      rows.slice(-5).forEach(function (r) {
        listBox.appendChild(el('div', { class: 'hint', text: fmtDate(r.at) + ' · ' + r.session + ' · ' + r.did + ' · الدليل: ' + r.evidence + ' · ' + (P.summary({ progress: [r] }).lastVerdict || '') }));
      });
      card.appendChild(listBox);
    }

    var form = el('div', { style: 'margin-top:10px;display:flex;flex-direction:column;gap:8px' });
    var fDate = el('input', { type: 'date', value: nowISO().slice(0, 10) });
    var fSession = el('input', { type: 'text', placeholder: 'الجلسة (مثال: مكثفة ٢ — اليوم ٣)', 'data-fkey': 'progress:session' });
    var fDid = el('textarea', { rows: '2', placeholder: 'اللي اتعمل فعلاً', 'data-fkey': 'progress:did' });
    var fEv = el('textarea', { rows: '2', placeholder: 'الدليل (تسجيل، شات، رقم، ملاحظة مكتوبة)', 'data-fkey': 'progress:evidence' });
    var fVerdict = el('select');
    [['up', 'في تطور'], ['flat', 'واقف'], ['down', 'اتأخر']].forEach(function (o) {
      var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; fVerdict.appendChild(op);
    });
    [fDate, fSession, fDid, fEv, fVerdict].forEach(function (x) { form.appendChild(x); });
    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
      var res = P.add(rec, { at: fDate.value, session: fSession.value, did: fDid.value, evidence: fEv.value, verdict: fVerdict.value });
      if (!res.ok) { toast('مش هينفع: ' + res.why.join(' · ')); return; }
      rec.updatedAt = nowISO();
      saveNow();
      render();
      toast('اتسجل بند ' + ar(res.count));
    } }, [document.createTextNode('أضف متابعة للسجل')]));
    bar.appendChild(el('div', { class: 'side' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () {
        api.saveBackup(P.text(rec), 'rakza-progress-' + (rec.name || 'client') + '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
      } }, [document.createTextNode('احفظ السجل TXT')])
    ]));
    form.appendChild(bar);
    card.appendChild(form);
    return card;
  }

  /* ---------------- المدربين وعدّاد التبديل ---------------- */
  /* ---------------- إشارات من كلام العميل ---------------- */
  function signalsCard(rec) {
    var S = window.RakzaSignals;
    if (!S) return el('div');
    var txt = '';
    try {
      if (rec && rec.voice && rec.voice.note && rec.voice.note.text) txt = rec.voice.note.text;
      else if (rec && rec.voice && rec.voice.byQuestion) {
        txt = Object.keys(rec.voice.byQuestion).map(function (k) { return (rec.voice.byQuestion[k] || {}).text || ''; }).join(' ');
      }
    } catch (e) {}
    var sum = S.summary(txt);
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'إشارات من كلام العميل' }),
      el('p', { class: 'hint', text: 'جمل قالها هو بنفسه، وكل جملة مربوطة بالبُعد اللي بتتكلم عنه. دي إشارات مش أحكام — الحكم بيطلع من القواعد بدليل.' })
    ]);
    card.appendChild(el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
      el('div', { class: 'qhelp-head', text: 'الملخص' }),
      el('div', { text: sum.line })
    ]));
    sum.groups.forEach(function (g) {
      card.appendChild(el('div', { style: 'margin-top:10px' }, [
        el('div', { text: '«' + g.quote + '»' }),
        el('div', { class: 'hint', text: g.dims.map(function (d) { return S.dimAr(d); }).join(' · ') })
      ]));
    });
    if (sum.groups.length) {
      card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
        el('button', { class: 'btn', type: 'button', onclick: function () {
          api.saveBackup(S.text(txt), 'rakza-signals-' + (rec.name || 'client') + '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
        } }, [document.createTextNode('احفظ الإشارات TXT')])
      ]));
    }
    return card;
  }

  /* نص السؤال بالعربي: مفيش مفاتيح إنجليزية في الواجهة */
  function qText(id) {
    var t = window.RakzaEngine && window.RakzaEngine.questionText ? window.RakzaEngine.questionText(id) : null;
    return t || 'سؤال محذوف';
  }

  /* ---------------- سجل الأسئلة والتقاعد التلقائي ---------------- */
  function qlogCard() {
    var Q = window.RakzaQlog;
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'سجل الأسئلة' }),
      el('p', { class: 'hint', text: 'كل سؤال بيتسجل له نتيجة كل مرة. ' + ar(3) + ' فشل من آخر ' + ar(5) + ' مرات = السؤال بيتقاعد. والشكوى المباشرة من العميل = تقاعد فوري. المتقاعد مابيتسألش تاني، وتاريخه بيفضل محفوظ.' })
    ]);
    if (!Q) return card;
    Q.normalise(state);
    var sum = Q.summary(state);
    card.appendChild(el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
      el('div', { class: 'qhelp-head', text: 'الملخص' }),
      el('div', { text: sum.line })
    ]));
    if (sum.rows.length) {
      sum.rows.forEach(function (r) {
        card.appendChild(el('div', { class: 'card', style: 'margin-top:8px;background:#fafafa', 'data-no-i18n': '1' }, [
          el('div', { style: 'font-weight:600', text: qText(r.id) }),
          el('div', { class: 'hint', text: 'متقاعد: ' + (r.reason || '') + ' · اتسأل ' + ar(r.asked) + ' مرة' }),
          el('button', { class: 'btn', type: 'button', style: 'margin-top:6px', onclick: function () {
            Q.revive(state, r.id);
            saveNow();
            render();
            toast('السؤال رجع شغال');
          } }, [document.createTextNode('رجّع السؤال')])
        ]));
      });
    }
    /* تسجيل يدوي: شكوى مباشرة على أي سؤال */
    var idInp = el('input', { type: 'text', placeholder: 'نص السؤال أو رقمه', 'data-fkey': 'qlog:id', style: 'margin-top:10px;width:100%' });
    card.appendChild(idInp);
    card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () {
        var res = Q.log(state, idInp.value, 'complaint', { at: nowISO() });
        if (!res.ok) { toast('مش هينفع: ' + res.why.join(' · ')); return; }
        saveNow();
        render();
        toast('اتسجلت شكوى — السؤال اتقاعد');
      } }, [document.createTextNode('سجل شكوى مباشرة')]),
      el('button', { class: 'btn', type: 'button', onclick: function () {
        var res = Q.log(state, idInp.value, 'unclear', { at: nowISO() });
        if (!res.ok) { toast('مش هينفع: ' + res.why.join(' · ')); return; }
        saveNow();
        render();
        toast(res.retired ? 'السؤال اتقاعد' : 'اتسجل «مش واضح» (' + ar(res.fails) + ' من ' + ar(Q.WINDOW) + ')');
      } }, [document.createTextNode('سجل مش واضح')])
    ]));
    return card;
  }

  function trainersCard() {
    var T = window.RakzaTrainers;
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'المدربين' }),
      el('p', { class: 'hint', text: 'كل تبديل مدرب بيتسجل بسببه. المدرب اللي بيتغيّر ' + ar(2) + ' مرات بيخرج من الترشيح لوحده — بالعدّاد والسبب، مش برأي حد. التاريخ مابيتحذفش.' })
    ]);
    if (!T) return card;
    T.normalise(state);
    var sum = T.summary(state);
    card.appendChild(el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
      el('div', { class: 'qhelp-head', text: 'الملخص' }),
      el('div', { text: sum.line })
    ]));

    state.trainers.forEach(function (t) {
      var st = T.status(t);
      var box = el('div', { class: 'card', style: 'margin-top:10px;background:#fafafa', 'data-no-i18n': '1' }, [
        el('div', { style: 'font-weight:600', text: t.name + (st.excluded ? ' — مش بيترشح' : '') }),
        el('div', { class: 'hint', text: st.line }),
        el('div', { class: 'hint', text: 'التخصصات: ' + (t.specialties.length ? t.specialties.map(function (x) { return (window.RakzaPlanFile ? RakzaPlanFile.dimAr(x) : x); }).join('، ') : 'مش محددة') })
      ]);
      if (t.switches.length) {
        t.switches.slice(-3).forEach(function (sw) {
          box.appendChild(el('div', { class: 'hint', text: fmtDate(sw.at) + ' — ' + sw.reason }));
        });
      }
      var reasonInp = el('input', { type: 'text', placeholder: 'سبب التبديل (إجباري)', 'data-fkey': 'trainer:reason:' + t.id, style: 'margin-top:8px;width:100%' });
      box.appendChild(reasonInp);
      box.appendChild(el('button', { class: 'btn', type: 'button', style: 'margin-top:8px', onclick: function () {
        var res = T.recordSwitch(state, t.id, { at: nowISO(), reason: reasonInp.value });
        if (!res.ok) { toast('مش هينفع: ' + res.why.join(' · ')); return; }
        saveNow();
        render();
        toast(res.excluded ? 'اتسجل — المدرب خرج من الترشيح' : 'اتسجل تبديل رقم ' + ar(res.count));
      } }, [document.createTextNode('سجل تبديل')]));
      card.appendChild(box);
    });

    var nameInp = el('input', { type: 'text', placeholder: 'اسم المدرب', 'data-fkey': 'trainer:new', style: 'margin-top:10px;width:100%' });
    card.appendChild(nameInp);
    card.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
        var res = T.add(state, { name: nameInp.value });
        if (!res.ok) { toast('مش هينفع: ' + res.why.join(' · ')); return; }
        saveNow();
        render();
        toast('اتضاف المدرب');
      } }, [document.createTextNode('ضيف مدرب')])
    ]));
    return card;
  }

  function planFileCard(rec, R, answers) {
    var PF = window.RakzaPlanFile;
    if (!PF) return el('div');
    var pf = PF.build(R, answers || {}, { settings: planSettings(), at: nowISO() });
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'ملف التدريب' }),
      el('p', { class: 'hint', text: 'ده اللي بيتسلّم للعميل. التقرير ملحق داخلي. كل رقم هنا محسوب بالكود، والملف بيعدّي على فئة «تصميم التدريب» في المكتبة قبل ما يتكتب.' })
    ]);

    var sp = pf.diagnosis.trainerSpec;
    card.appendChild(el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
      el('div', { class: 'qhelp-head', text: 'التشخيص اللي بيتكتب منه التدريب' }),
      el('div', { text: 'الساعات الفاضية في الأسبوع: ' + pf.diagnosis.freeHoursWeek.label }),
      el('div', { text: 'الحالة المطلوب الوصول لها: ' + pf.diagnosis.requiredState.text }),
      el('div', { text: 'المدرب المطلوب: ' + (sp.specialty.join('، ') || 'مش محدد') + ' · طبع ' + sp.temperament.kind + ' · جنس ' + sp.gender.value + ' · أقصى سعر ساعة ' + PF.money(sp.maxHourlyRate) + ' جنيه' })
    ]));

    pf.tracks.forEach(function (t) {
      var box = el('div', { class: 'card', style: 'margin-top:10px;background:#fafafa', 'data-no-i18n': '1' }, [
        el('h2', { text: t.name }),
        el('div', { text: PF.dtxt(t.days) + ' مكثفة × ' + PF.htxt(t.hoursPerDay) + ' في اليوم · البريك ' + PF.arN(t.breakMinutes) + ' دقيقة مش محسوب · إجمالي ' + PF.htxt(t.totalHours) + ' (' + PF.htxt(t.intensiveHours) + ' مكثفة + ' + PF.htxt(t.followUp.hours) + ' متابعة)' }),
        el('div', { text: 'نظري ' + PF.arN(t.theoryPct) + '٪ · عملي ' + PF.arN(t.practicePct) + '٪ · متابعة ' + PF.wtxt(t.followUp.weeks) + '، جلسة ' + PF.arN(t.followUp.minutesPerSession) + ' دقيقة' }),
        el('div', { style: 'margin-top:6px', text: 'الحالة النهائية: ' + t.state.map(function (x) { return x.text; }).join(' · ') })
      ]);
      var moneyLine = (t.price === null)
        ? 'السعر متوقف — سعر الساعة مش متحدد (التسعير محمّد هيقرره)'
        : ('السعر ' + PF.money(t.price) + ' جنيه · سقف ساعة المدرب ' + (t.trainerMaxRate === null ? 'مش متحدد' : PF.money(t.trainerMaxRate)) +
           ' · ' + (t.margin === null || t.marginPct === null
             ? 'الهامش مش متحدد — سقف ساعة المدرب مش متحدد'
             : 'هامش إجمالي ' + PF.money(t.margin) + ' جنيه (' + PF.arN(t.marginPct) + '٪)'));
      box.appendChild(el('div', { style: 'margin-top:6px;font-weight:600', text: moneyLine }));
      box.appendChild(el('div', { class: 'hint', text: pf.money.note }));
      var bar = el('div', { class: 'stepbar', style: 'margin-top:8px' });
      bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
        var html = PF.toHtml(pf, { clientName: rec.name || '', trackId: t.id });
        var gate = clientGate('training-file', html);
        if (!gate.ok) return;
        api.reportPdf(html, 'rakza-training-' + (rec.name || 'client') + '-' + t.id).then(function (r) {
          if (r && r.ok) toast('اتحفظ: ' + r.path); else toast('مش قادر أحفظ PDF');
        });
      } }, [document.createTextNode('احفظ المسار PDF')]));
      bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
        var txt = PF.trackText(t, pf);
        var g2 = clientGate('training-txt', txt);
        if (!g2.ok) return;
        api.saveBackup(txt, '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
      } }, [document.createTextNode('احفظ TXT للعميل')]));
      bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
        api.saveBackup(PF.trackText(t, pf, { mode: 'internal' }), '.txt').then(function (r) { if (r && r.ok) toast('اتحفظ: ' + r.path); });
      } }, [document.createTextNode('احفظ TXT داخلي')]));
      box.appendChild(bar);
      card.appendChild(box);
    });

    var g = pf.design;
    var gateLine = pf.deliverable
      ? 'قابل للتسليم: عدّى فئة تصميم التدريب (' + ar((g && g.applied || []).length) + ' قاعدة اتطبقت).'
      : 'مش قابل للتسليم: ' + ar((g && g.violations || []).length) + ' مخالفة تصميم.';
    var gateCard = el('div', { class: 'qhelp', 'data-no-i18n': '1', style: 'margin-top:10px' }, [
      el('div', { class: 'qhelp-head', text: 'فئة تصميم التدريب' }),
      el('div', { text: gateLine })
    ]);
    ((g && g.violations) || []).forEach(function (v) { gateCard.appendChild(el('div', { text: 'مخالفة: ' + v.text + ' — ' + (v.rules || []).join('، ') })); });
    card.appendChild(gateCard);
    return card;
  }

  /* ---------------- الإعدادات ---------------- */
  function rollbackPack(version) {
    modalOpen({
      title: 'ترجع لمكتبة ' + version + '؟',
      text: 'البرنامج بيستبدل ملف المكتبة بالنسخة دي وبيفتح تاني لوحده. التحليل هيشتغل بالنسخة اللي تختارها، وممكن ترجع للتانية من نفس الشاشة.',
      bar: false,
      actions: [
        { label: 'ارجع للنسخة دي', primary: true, onClick: function () {
          modalClose();
          api.pack.rollback(version).then(function (r) {
            if (r && r.ok) {
              toast('رجعت لمكتبة ' + version + ' — البرنامج بيفتح تاني');
              api.relaunch();
            } else {
              toast('مش قادر أرجع: ' + ((r && r.error) || 'سبب غير معروف'));
            }
          });
        } },
        { label: 'إلغاء', onClick: modalClose }
      ]
    });
  }

  /* ---------------- المكتبة اللي بتكبر (الحاصد) ---------------- */
  var Hv = window.RakzaHarvest;
  var pasteDraft = { abstract: '', doi: '', title: '', year: '', qid: '', opt: '', sample: 'companies', result: null };

  function harvestStore() {
    state.harvest = Hv.normaliseStore(state.harvest);
    return state.harvest;
  }
  function harvestQuestions() {
    var map = {}, list = [];
    (template().sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        if (!q.options || !q.options.length || map[q.id]) return;
        map[q.id] = { id: q.id, q: q.q, dim: q.dim, options: q.options.slice() };
        list.push(map[q.id]);
      });
    });
    return { map: map, list: list };
  }
  function harvestSave(store, msg) {
    state.harvest = store;
    save();
    if (msg) toast(msg);
    render();
  }
  /* وسم المصدر: مين كتب الصياغة، ومن أنهي جملة، وبنهي نسخة موديل. */
  function originLine(x) {
    if (!x) return '';
    if (x.origin === 'model' || (x.model && x.model.used)) {
      return 'صياغة موديل: ' + (x.model.name || 'موديل محلي') + (x.model.version ? (' ' + x.model.version) : '') +
        (x.model.at ? (' · ' + fmtDate(x.model.at)) : '') + ' · الرقم والجملة من الورقة نفسها';
    }
    return 'مصدر مباشر: اقتباس حرفي من الورقة، والموديل مش دخل فيها';
  }
  function gateLine(item) {
    if (!item || !item.gateId) return (item && (item.gateReason || item.gate)) || '';
    return 'البوابة ' + ar(item.gateId) + ': ' + (Hv.GATES[item.gateId] || '') + ' — ' + (item.gateReason || '');
  }
  function switchRow(title, hint, on, onClick) {
    var row = el('div', { class: 'chips', style: 'margin-top:12px;align-items:flex-start' });
    row.appendChild(el('button', { class: 'btn' + (on ? ' btn-primary' : ''), type: 'button', onclick: onClick }, [document.createTextNode(on ? 'شغال' : 'مقفول')]));
    row.appendChild(el('div', { style: 'flex:1' }, [
      el('div', { class: 'name', text: title }),
      el('div', { class: 'hint', text: hint })
    ]));
    return row;
  }
  function hSel(options, value, onChange) {
    var box = el('select', { style: 'padding:8px;border:1px solid var(--line);border-radius:8px;font-size:13px;max-width:100%' });
    options.forEach(function (o) {
      var op = el('option', { value: o[0], text: o[1] });
      if (String(o[0]) === String(value)) op.selected = true;
      box.appendChild(op);
    });
    box.addEventListener('change', function () { onChange(box.value); });
    return box;
  }
  function hInp(placeholder, value, onInput, wide) {
    var i = el('input', { type: 'text', placeholder: placeholder, style: 'padding:8px;border:1px solid var(--line);border-radius:8px;font-size:13px;' + (wide ? 'width:100%;' : 'width:150px;') });
    i.value = value || '';
    i.addEventListener('input', function () { onInput(i.value); });
    return i;
  }
  function harvestQueueRow(item, store) {
    var box = el('div', { class: 'qhelp', 'data-no-i18n': '1' });
    var src = item.source || {};
    box.appendChild(el('div', { class: 'qhelp-head', text: (src.title || 'ورقة من غير عنوان') + (src.year ? ' · ' + src.year : '') + (src.doi ? ' · ' + src.doi : '') }));
    box.appendChild(el('div', { class: 'q-label', style: 'margin-top:6px', text: '«' + (item.quote || '') + '»' }));
    box.appendChild(el('div', { class: 'hint', text: gateLine(item) }));
    if (item.condition) box.appendChild(el('div', { class: 'hint', text: 'المحور: ' + dimName(item.dim) + ' · الشرط: ' + item.condition }));
    box.appendChild(el('div', { class: 'hint', text: originLine(item) }));
    if (item.why) box.appendChild(el('div', { class: 'q-label', style: 'margin-top:4px', text: 'السبب: ' + item.why }));
    var bar = el('div', { class: 'chips', style: 'margin-top:8px' });
    var picked = item.condition || '';
    var pickedSample = item.sample || '';
    if (!item.condition) {
      /* رقم من ورقة بيتكلم عن المحور بس مش مركّب على اختيار: هو اللي يختار الشرط قبل ما تدخل. */
      var qopts = (harvestQuestions().map[item.qid] || {}).options || [];
      if (qopts.length) {
        bar.appendChild(hSel([['', 'اختار الشرط من الفورم']].concat(qopts.map(function (o) { return [o, o]; })), '', function (v) { picked = v; }));
      }
    }
    if (!item.sample) {
      /* عينة الورقة مش معروفة: هو اللي يقولها قبل ما تدخل، عشان البوابة ٩. */
      bar.appendChild(hSel([['', 'العينة اللي الورقة اتعملت عليها'],
        ['companies', 'شركات زي عملائك'], ['individuals', 'أفراد'], ['employees', 'موظفين'],
        ['general', 'عامة'], ['other', 'مختلفة عن عميلك']], '', function (v) { pickedSample = v; }));
    }
    bar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
      if (!picked) { toast('اختار الشرط الأول، القاعدة من غير شرط مش هتتركب على سؤال'); return; }
      if (!pickedSample) { toast('قول العينة اللي الورقة اتعملت عليها الأول'); return; }
      var st2 = harvestStore();
      (st2.queue || []).forEach(function (x) { if (x.id === item.id) { x.condition = picked; x.sample = pickedSample; } });
      var r = Hv.approve(st2, item.id, { now: nowISO() });
      harvestSave(r.store, 'دخلت المكتبة، ومعلَّمة آلي');
    } }, [document.createTextNode('أضفها بإيدي')]));
    bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
      var r = Hv.reject(store, item.id, { now: nowISO() });
      harvestSave(r.store, 'اترفضت، ومسجّلة ٣٠ يوم');
    } }, [document.createTextNode('ارفض')]));
    box.appendChild(bar);
    return box;
  }
  function harvestRuleRow(rule, store) {
    var box = el('div', { class: 'qhelp', 'data-no-i18n': '1' });
    var src = rule.source || {};
    var seq = String(rule.id || '').replace(/^auto-/, '');
    var head = 'قاعدة آلية ' + ar(seq) + ' · ' + dimName(rule.dim) + (rule.condition ? ' · ' + rule.condition : '') +
      (rule.num !== null && rule.num !== undefined ? ' · ' + ar(rule.num) + (rule.unit || '') : '');
    box.appendChild(el('div', { class: 'qhelp-head', text: head }));
    box.appendChild(el('div', { class: 'q-label', style: 'margin-top:6px', text: '«' + (rule.quote || '') + '»' }));
    box.appendChild(el('div', { class: 'hint', text: 'المصدر: ' + (src.title || '') + (src.year ? ' · ' + src.year : '') + (src.doi ? ' · ' + src.doi : '') }));
    box.appendChild(el('div', { class: 'hint', text: (rule.byHand ? 'اعتمدتها بإيدك' : 'قاعدة آلية، عدّت البوابات') + ' · اتضافت: ' + fmtDate(rule.at) }));
    box.appendChild(el('div', { class: 'hint', text: originLine(rule) }));
    if (rule.why) box.appendChild(el('div', { class: 'q-label', style: 'margin-top:4px', text: 'السبب: ' + rule.why }));
    var bar = el('div', { class: 'chips', style: 'margin-top:8px' });
    bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
      var r = Hv.removeRule(store, rule.id, { now: nowISO() });
      harvestSave(r.store, 'اتشالت، ورجعت الطابور، والسجل محفوظ');
    } }, [document.createTextNode('شيلها')]));
    box.appendChild(bar);
    return box;
  }
  function runPasteCheck() {
    var Q = harvestQuestions();
    var abstract = String(pasteDraft.abstract || '').trim();
    if (abstract.length < 80) { toast('الصق الملخص كامل، أقل من كده مش هينفع'); return; }
    if (!pasteDraft.qid || !pasteDraft.opt) { toast('اختار السؤال والشرط الأول'); return; }
    var quote = Hv.pickQuote(abstract);
    var cand = {
      qid: pasteDraft.qid, condition: pasteDraft.opt, dim: (Q.map[pasteDraft.qid] || {}).dim || '',
      sample: pasteDraft.sample, quote: quote || '', sourceText: abstract, signal: quote || '', why: '',
      source: {
        title: String(pasteDraft.title || '').trim(), publisher: '', year: String(pasteDraft.year || '').trim(),
        url: 'https://doi.org/' + String(pasteDraft.doi || '').trim(), doi: String(pasteDraft.doi || '').trim()
      }
    };
    var g = Hv.gate(cand, { questions: Q.map, rules: harvestStore().rules });
    pasteDraft.result = { cand: cand, gate: g, noQuote: !quote };
    render();
  }
  /* ---------------- الباحث التلقائي: الشبكة في العملية الرئيسية، والبوابات هنا ---------------- */
  function hvEnabledSources(store) {
    return ((store || harvestStore()).settings.sources || []).filter(function (s) { return s.on; }).map(function (s) { return s.id; });
  }
  function hvPushConfig() {
    if (!api.harvest || !api.harvest.config) return;
    var store = harvestStore();
    try {
      api.harvest.config({ on: !!store.settings.on, sources: hvEnabledSources(store) }).catch(function () {});
    } catch (e) {}
  }
  function hvLastBlock() {
    var store = harvestStore();
    var day = Hv.dayKey(nowISO());
    var list = (store.log && store.log[day]) || [];
    var box = el('div', { style: 'margin-top:10px' });
    if (!list.length) {
      box.appendChild(el('p', { class: 'hint', text: 'لسه مفيش دورة بحث. افتح مصدر تحت واضغط «جرّب دلوقتي»، والدورة بتاخد أقل من دقيقة.' }));
      return box;
    }
    var l = list[list.length - 1];
    box.appendChild(el('div', { class: 'hint', 'data-no-i18n': '1',
      text: 'آخر دورة: ' + ar(l.papers) + ' ورقة · ' + ar(l.sentences) + ' جملة فيها رقم · دخلت المكتبة ' + ar(l.accept) +
        ' · طابور المراجعة ' + ar(l.queue) + ' · اتوقف ' + ar((l.reject || 0) + (l.noQuestion || 0)) }));
    if (l.sources) {
      box.appendChild(el('div', { class: 'hint', dir: 'ltr', style: 'text-align:left;opacity:.75', text: l.sources }));
    }
    (l.fails || []).forEach(function (f) {
      var row = el('div', { class: 'hint', style: 'margin-top:2px' });
      row.appendChild(el('span', { text: 'مصدر مش راضي يرد: ' }));
      row.appendChild(el('span', { text: f.note || 'المصدر مش راضي يرد دلوقتي' }));
      box.appendChild(row);
    });
    return box;
  }
  function harvestNetCard() {
    var store = harvestStore();
    var srcs = store.settings.sources || [];
    var c = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'البحث في المكتبات العلمية' }),
      el('p', { class: 'hint', text: 'أربع مكتبات بس: OpenAlex، Crossref، PubMed، arXiv. البرنامج بيسألهم بكلمات مواضيع عامة من مكتبتنا (زي «win rate» و«sales cycle»)، ومفيش اسم عميل ولا إجابة ولا نص من ملفاته بيطلع من الجهاز. كل ورقة بتترشح لازم تعدي البوابات التسعة، واللي بيعدي بيستنى مراجعتك.' })
    ]);
    srcs.forEach(function (src) {
      var hint = src.url + (src.count ? (' · ' + ar(src.count) + ' ورقة اتقرأت') : '');
      c.appendChild(switchRow('مصدر: ' + src.name, hint, !!src.on, function () {
        var s2 = harvestStore();
        (s2.settings.sources || []).forEach(function (x) { if (x.id === src.id) x.on = !x.on; });
        if (!hvEnabledSources(s2).length) s2.settings.on = false;
        harvestSave(s2, null);
        hvPushConfig();
      }));
    });
    var row = el('div', { class: 'chips', style: 'margin-top:12px' });
    row.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { hvRunNow(true); } }, [document.createTextNode('جرّب دلوقتي')]));
    c.appendChild(row);
    c.appendChild(hvLastBlock());
    return c;
  }
  function hvRunNow(force) {
    if (!api.harvest || !api.harvest.run) { toast('البحث مش متاح في النسخة دي'); return; }
    var store = harvestStore();
    if (!hvEnabledSources(store).length) { toast('افتح مصدر واحد على الأقل الأول'); return; }
    toast('بيبحث في المكتبات… أقل من دقيقة');
    api.harvest.run({ force: !!force }).then(function (r) {
      if (r && r.ok) return;
      var code = r && r.error;
      toast(code === 'ceiling' ? 'وصلت سقف دورات النهاردة، نكمل بكره'
        : code === 'busy' ? 'فيه دورة شغالة دلوقتي'
        : code === 'battery' ? 'الجهاز على البطارية، بوصل الشاحن وأكمل'
        : 'الدورة ماجاتش بنتيجة، المحاولة الجاية بعد نص ساعة');
    }).catch(function () { toast('الدورة ماجاتش بنتيجة، المحاولة الجاية بعد نص ساعة'); });
  }
  /* كل ورقة بتوصل من العملية الرئيسية بتتفحص هنا بالبوابات، والمخزن هنا هو المصدر الوحيد. */
  function hvModelReady() {
    return !!(llmStatus && llmStatus.enabled && llmStatus.phase === 'ready');
  }
  function hvParseModel(text) {
    var m = String(text || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { var o = JSON.parse(m[0]); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  async function hvPhrase(cands, Q, now) {
    if (!hvModelReady() || !api.llm || !api.llm.phrase) return 0;
    var used = 0;
    for (var i = 0; i < cands.length && used < 3; i++) {
      try {
        var r = await api.llm.phrase({ quote: cands[i].quote, question: (Q.map[cands[i].qid] || {}).q || '' });
        if (!r || !r.ok) continue;
        var j = hvParseModel(r.text);
        if (!j || j.num === null || j.num === undefined) continue;
        cands[i].model = { used: true, name: (llmStatus.model || {}).name || '', version: (llmStatus.model || {}).quant || '', at: now, num: Number(j.num) };
        cands[i].why = String(j.why || '');
        used++;
      } catch (e) {}
    }
    return used;
  }
  function hvScreenPapers(payload) { hvScreenPapersAsync(payload); return null; }
  async function hvScreenPapersAsync(payload) {
    if (!payload || !Array.isArray(payload.papers)) return null;
    var store = harvestStore();
    var Q = harvestQuestions();
    var now = nowISO();
    var t = { papers: payload.papers.length, sentences: 0, noQuestion: 0, accept: 0, queue: 0, reject: 0, hold: 0, model: 0 };
    var cands = [];
    payload.papers.forEach(function (p) {
      Hv.quoteCandidates(p.abstract).forEach(function (quote) {
        t.sentences++;
        var n = Hv.numberIn(quote) || {};
        var map = Hv.mapToQuestion(n.num, n.unit, Q.list, quote);
        if (!map) {
          /* الرقم بيتكلم عن موضوع سؤال عندنا بس مش واقع في اختيار من اختياراته:
             مفيش قبول، بتروح طابور المراجعة ببوابة ٥ (٥ في الدورة بالكتير). */
          map = Hv.mapToDimension(n.num, n.unit, Q.list, quote);
          if (!map || t.queue >= 5) { t.noQuestion++; return; }
        }
        var cand = {
          qid: map.qid, condition: map.condition, dim: map.dim, sample: '', quote: quote,
          sourceText: p.abstract, signal: quote.slice(0, 90), why: '',
          source: { title: p.title, publisher: p.publisher, year: p.year, url: p.url, doi: p.doi || '', pmid: p.pmid || '', arxiv: p.arxiv || '' }
        };
        cands.push(cand);
      });
    });
    t.model = await hvPhrase(cands, Q, now);
    cands.forEach(function (cand) {
      var res = Hv.accept(store, cand, { questions: Q.map, now: now });
      store = res.store;
      if (res.action === 'accept') t.accept++;
      else if (res.action === 'queue') t.queue++;
      else if (res.action === 'reject') t.reject++;
      else t.hold++;
    });
    var day = Hv.dayKey(now);
    store.log = store.log || {};
    store.log[day] = (store.log[day] || []).concat([{
      at: now, topic: payload.topic || '', papers: t.papers, sentences: t.sentences,
      accept: t.accept, queue: t.queue, reject: t.reject, noQuestion: t.noQuestion,
      sources: (payload.log || []).map(function (l) { return l.source + ':' + (l.ok ? l.got : 'x'); }).join(' '),
      fails: (payload.log || []).filter(function (l) { return l && !l.ok; }).map(function (l) { return { id: l.source, note: String(l.note || '') }; })
    }]).slice(-30);
    (payload.log || []).forEach(function (l) {
      if (!l || !l.ok) return;
      (store.settings.sources || []).forEach(function (src) {
        if (src.id === l.source) { src.count = (Number(src.count) || 0) + (Number(l.got) || 0); src.lastAt = now; }
      });
    });
    state.harvest = store;
    save();
    var msg = (t.accept || t.queue)
      ? ('الحاصد: ' + ar(t.accept) + ' قاعدة جديدة، ' + ar(t.queue) + ' مستنية مراجعتك')
      : ('الحاصد: ' + ar(t.papers) + ' ورقة، مفيش حاجة عدّت البوابات');
    toast(msg);
    if (view === 'library') render();
    return t;
  }

  /* ---------------- الموديل المحلي: مفتاح، والحالة، والتنزيل بدوسة ---------------- */
  var llmStatus = null, llmProgress = 0, llmBusy = false, llmWhat = '';
  function llmRefresh() {
    if (!api.llm || !api.llm.status) return;
    api.llm.status().then(function (st) {
      var before = llmStatus && llmStatus.phase;
      llmStatus = st || null;
      if (view === 'library' && before !== (st && st.phase)) render();
    }).catch(function () {});
  }
  function llmPhaseText(st) {
    if (!st) return 'بنسأل الموديل…';
    var map = {
      'off': 'مقفول. البرنامج شغال بالطريقة العادية (قوالب وطابور مراجعة) زي ما هو.',
      'no-model-record': 'بيانات الموديل مش متسجلة في النسخة دي.',
      'no-runner': 'مشغّل الموديل مش متسجل في النسخة دي.',
      'needs-runner': 'المشغّل محتاج يتنزّل (٢٤.٥ ميجا) قبل الموديل. تقدر تنزّله من هنا، أو تحط ملف الموديل في فولدره وتدوس تاني.',
      'downloading-runner': 'بيتنزّل المشغّل…',
      'downloading-model': 'بيتنزّل الموديل…',
      'needs-download': 'ملف الموديل مش موجود في الفولدر. تقدر تحطه بنفسك، أو تنزّله من هنا.',
      'stopped': 'الموديل جاهز على الجهاز، وبيشتغل أول ما تحتاجه.',
      'ready': 'الموديل شغال على الجهاز.',
      'error': st.error || 'حصلت مشكلة في الموديل.'
    };
    return map[st.phase] || '';
  }
  function gb(n) { return ar((Number(n) / 1073741824).toFixed(1)) + ' جيجا'; }
  /* حجم بالميجا لو أقل من جيجا، عشان ٢٤.٥ ميجا ما تطلعش 0.0 جيجا */
  function sizeText(n) {
    var v = Number(n) || 0;
    if (v > 0 && v < 1073741824) return ar(Math.round(v / 1048576)) + ' ميجا';
    return gb(v);
  }
  /* ---------- الموديلات اللي على الجهاز: قايمة، اختيار، وبصمة ---------- */
  var llmModels = null, llmCheck = null, llmHashPct = 0, llmCmp = null, llmCmpBusy = false, llmCmpSec = 0, llmCmpTimer = null;
  function llmModelsRefresh() {
    if (!api.llm || !api.llm.models) return;
    api.llm.models().then(function (r) {
      llmModels = r || null;
      llmCheck = (r && r.check) || null;
      if (view === 'library') render();
    }).catch(function () {});
  }
  function fileSizeText(n) {
    var v = Number(n) || 0;
    if (v >= 1073741824) return ar((v / 1073741824).toFixed(2)) + ' جيجا';
    return ar(Math.round(v / 1048576)) + ' ميجا';
  }
  function secsText(ms) { return ar((Number(ms) || 0) / 1000) + ' ثانية'; }
  function modelPickCard() {
    var c = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'الموديلات اللي على الجهاز' })]);
    var dirLine = (llmModels && llmModels.dir) ? llmModels.dir : '';
    c.appendChild(el('p', { class: 'hint', text: 'الفولدر: ' + dirLine }));
    c.appendChild(el('p', { class: 'hint', text: 'البرنامج بيعرض ملفات .gguf اللي في الفولدر ده بس. مفيش تنزيل من هنا، ومفيش تبديل تلقائي لموديل جديد ينزل: اللي تختاره هو اللي بيشتغل، وده بيفضل زي ما هو لحد ما تغيّره بنفسك.' }));
    var chosen = llmModels && llmModels.chosen;
    if (chosen) {
      var box = el('div', { style: 'margin:8px 0' });
      var crow = el('div', { class: 'chips', style: 'flex-wrap:wrap' });
      crow.appendChild(el('span', { class: 'pill', text: 'شغال دلوقتي' }));
      crow.appendChild(el('span', { class: 'grow', dir: 'ltr', style: 'text-align:left', text: chosen.fileName }));
      box.appendChild(crow);
      box.appendChild(el('div', { class: 'hint', text: 'الحجم: ' + fileSizeText(chosen.bytes) + ' · اتختار في ' + String(chosen.pickedAt || '').slice(0, 16).replace('T', ' ') }));
      box.appendChild(el('div', { class: 'hint', dir: 'ltr', style: 'text-align:left;font-size:11px;opacity:.75', text: 'sha256 ' + String(chosen.sha256 || '') }));
      box.appendChild(el('div', { class: 'hint', text: 'البصمة دي البرنامج حسبها بنفسه أول ما اخترت الملف. الموديل ملوش أي رأي في أي حكم ولا أي رقم: الأحكام من مكتبة القواعد، والأرقام من إجابات العميل.' }));
      c.appendChild(box);
    } else {
      c.appendChild(el('p', { class: 'hint', text: 'لسه مفيش موديل مختار. البرنامج شغال عادي من غيره.' }));
    }
    if (llmCheck && llmCheck.state === 'changed') {
      var warn = el('div', { class: 'chips', style: 'margin:8px 0;flex-wrap:wrap' });
      warn.appendChild(el('span', { class: 'pill', style: 'background:#7a1d1d;color:#fff', text: 'البصمة اتغيرت' }));
      warn.appendChild(el('span', { class: 'grow', text: 'الملف اللي في الفولدر اتغير بعد ما اخترته (الحجم أو وقت التعديل مختلف، والبصمة الجديدة مش زي المحفوظة). مش هيشتغل غير لما تدوس «أكد إن ده الملف الصح».' }));
      warn.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { llmChoose(llmCheck.fileName); } }, [document.createTextNode('أكد إن ده الملف الصح')]));
      c.appendChild(warn);
      c.appendChild(el('div', { class: 'hint', dir: 'ltr', style: 'text-align:left;font-size:11px', text: 'was ' + String(llmCheck.was || '').slice(0, 24) + '… · now ' + String(llmCheck.now || '').slice(0, 24) + '…' }));
    }
    var list = (llmModels && llmModels.models) || [];
    if (!list.length) {
      c.appendChild(el('p', { class: 'hint', text: 'مفيش أي ملف .gguf في الفولدر. حطّ الملفات في الفولدر ده وارجع للشاشة، وهتظهر هنا كلها.' }));
    } else {
      var rows = el('div', { style: 'margin-top:8px' });
      list.forEach(function (m) {
        var row = el('div', { class: 'chips', style: 'margin:6px 0;flex-wrap:wrap' });
        row.appendChild(el('span', { class: 'pill', text: m.chosen ? 'المختار' : (m.registered ? 'مسجل في النسخة' : 'ملف على الجهاز') }));
        row.appendChild(el('span', { class: 'grow', dir: 'ltr', style: 'text-align:left', text: m.fileName }));
        row.appendChild(el('span', { class: 'hint', text: fileSizeText(m.bytes) }));
        if (!m.chosen) {
          row.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { llmChoose(m.fileName); } }, [document.createTextNode('اختار الموديل ده')]));
        }
        rows.appendChild(row);
      });
      c.appendChild(rows);
    }
    if (llmHashPct) c.appendChild(el('p', { class: 'hint', text: 'بحسب البصمة: ' + ar(llmHashPct) + '٪ — الملف بيتقرا مرة واحدة بس، بعد كده بنقارن الحجم ووقت التعديل.' }));
    var chosenBytes = chosen ? Number(chosen.bytes) || 0 : 0;
    if (chosenBytes > 6 * 1073741824) {
      c.appendChild(el('p', { class: 'hint', text: 'الموديل ده كبير (' + fileSizeText(chosenBytes) + '): التوليد ممكن ياخد دقيقة أو أكتر على الأجهزة المتوسطة. الشاشة بتوريك عدّاد الثواني وهو شغال، مش بتسكت.' }));
    }
    var cmpBar = el('div', { class: 'chips', style: 'margin-top:10px;flex-wrap:wrap' });
    var canCmp = list.length >= 2 && !llmCmpBusy;
    cmpBar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', disabled: canCmp ? null : 'disabled', onclick: function () { llmCompareRun(); } }, [document.createTextNode('قارن موديلين على نفس النص')]));
    cmpBar.appendChild(el('span', { class: 'hint', text: list.length >= 2 ? 'بيشتغلوا واحد ورا التاني، مش مع بعض، عشان الرام.' : 'محتاج موديلين على الأقل في الفولدر.' }));
    c.appendChild(cmpBar);
    if (llmCmpBusy) {
      c.appendChild(el('div', { class: 'hint', id: 'cmpTick', text: 'شغال… عدّى ' + ar(llmCmpSec) + ' ثانية' }));
      c.appendChild(el('p', { class: 'hint', text: 'الموديل الكبير ممكن ياخد دقيقة أو أكتر. سيب الشاشة مفتوحة، العداد بيتحرك لوحده.' }));
    }
    if (llmCmp && llmCmp.rows && llmCmp.rows.length) {
      c.appendChild(el('h3', { text: 'نتيجة المقارنة' }));
      if (llmCmp.error) c.appendChild(el('p', { class: 'hint', text: llmCmp.error }));
      llmCmp.rows.forEach(function (r) {
        var box = el('div', { style: 'margin:8px 0;padding:8px;border:1px solid #ddd;border-radius:8px' });
        box.appendChild(el('div', { class: 'chips', style: 'flex-wrap:wrap' }, [
          el('span', { class: 'pill', dir: 'ltr', text: r.fileName }),
          el('span', { class: 'pill', text: fileSizeText(r.bytes) }),
          el('span', { class: 'pill', text: r.error ? 'فشل' : secsText(r.ms) })
        ]));
        box.appendChild(el('p', { class: 'hint', text: r.error ? ('السبب: ' + r.error) : ('الناتج: ' + (r.text || '(فاضي)')) }));
        c.appendChild(box);
      });
      c.appendChild(el('p', { class: 'hint', text: 'الاختيار بإيدك: البرنامج مش بيبدّل الموديل لوحده بعد المقارنة.' }));
    }
    return c;
  }
  function llmChoose(fileName) {
    if (!api.llm || !api.llm.chooseModel) { toast('اختيار الموديل مش متاح في النسخة دي'); return; }
    llmHashPct = 1; render();
    api.llm.chooseModel(fileName).then(function (r) {
      llmHashPct = 0;
      if (r && r.ok) { toast('الموديل اتختار واتحسبت بصمته'); llmModelsRefresh(); }
      else { toast((r && r.error) || 'مش قادر أختار الملف'); }
      render();
    }).catch(function () { llmHashPct = 0; toast('مش قادر أختار الملف'); render(); });
  }
  function llmCompareRun() {
    if (!api.llm || !api.llm.compare || llmCmpBusy) return;
    var files = ((llmModels && llmModels.models) || []).slice(0, 2).map(function (m) { return m.fileName; });
    llmCmpBusy = true; llmCmpSec = 0; llmCmp = null; render();
    if (llmCmpTimer) clearInterval(llmCmpTimer);
    llmCmpTimer = setInterval(function () {
      llmCmpSec++;
      var t = document.getElementById('cmpTick');
      if (t) t.textContent = 'شغال… عدّى ' + ar(llmCmpSec) + ' ثانية';
    }, 1000);
    api.llm.compare({ files: files }).then(function (r) {
      llmCmpBusy = false; clearInterval(llmCmpTimer); llmCmpTimer = null;
      llmCmp = r || null;
      render();
    }).catch(function (e) {
      llmCmpBusy = false; clearInterval(llmCmpTimer); llmCmpTimer = null;
      llmCmp = { error: 'المقارنة مكملتش: ' + String(e && e.message || e), rows: [] };
      render();
    });
  }

  function harvestModelCard() {
    var st = llmStatus;
    var c = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'الموديل المحلي' }),
      el('p', { class: 'hint', text: 'موديل عربي على الجهاز بس. استخداماته تلاتة، وبس: (١) صياغة نص أسئلة المتابعة، (٢) توزيع كلام الفويس نوت على الأسئلة لما المطابقة مش قاطعة، (٣) صياغة إصلاح الروست المقترح. ممنوع في أي حكم أو رقم: الأحكام كلها من مكتبة القواعد، والأرقام من إجاباته. مفيش أي نت في المسار ده. المفتاح مقفول افتراضيًا، والبرنامج من غيره شغال بنفس الجودة في كل حاجة تانية.' })
    ]);
    var on = !!(st && st.enabled);
    c.appendChild(switchRow('الموديل المحلي', llmPhaseText(st), on, function () {
      if (!api.llm || !api.llm.set) { toast('الموديل مش متاح في النسخة دي'); return; }
      api.llm.set(!on).then(function (s2) { llmStatus = s2 || null; render(); }).catch(function () { toast('مش قادر أفتح الموديل'); });
    }));
    if (st) {
      var rows = el('div', { style: 'margin-top:10px' });
      if (st.model) {
        rows.appendChild(el('div', { class: 'hint', text: 'الموديل المسجل في النسخة (مش بالضرورة اللي شغال دلوقتي — اللي شغال مكتوب تحت في «الموديلات اللي على الجهاز»):' }));
        rows.appendChild(el('div', { class: 'hint', dir: 'ltr', style: 'text-align:left', text: (st.model.name || '') + ' ' + (st.model.quant || '') + ' · ' + gb(st.model.bytes) }));
        rows.appendChild(el('div', { class: 'hint', dir: 'ltr', style: 'text-align:left;opacity:.7;font-size:11px', text: 'sha256 ' + String(st.model.sha256 || '').slice(0, 24) + '…' }));
      }
      if (st.phase === 'needs-runner' || st.phase === 'needs-download') {
        var needRunner = !!(st.runner && st.runner.recorded && !st.runner.installed);
        var needModel = st.phase === 'needs-download';
        var btnLabel = needRunner && needModel ? ('نزّل اللي ناقص (' + sizeText((st.runner || {}).bytes || 0) + ' + ' + sizeText((st.model || {}).bytes || 0) + ')')
          : needRunner ? ('نزّل المشغّل (' + sizeText((st.runner || {}).bytes || 0) + ')')
          : ('نزّل الموديل (' + sizeText((st.model || {}).bytes || 0) + ')');
        var bar = el('div', { class: 'chips', style: 'margin-top:8px' });
        bar.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { llmDownload(needRunner && !needModel ? 'runner' : (needModel ? 'model' : 'auto')); } }, [document.createTextNode(btnLabel)]));
        bar.appendChild(el('span', { class: 'pill', text: 'فاضي على الجهاز: ' + gb(st.free || 0) }));
        rows.appendChild(bar);
        rows.appendChild(el('p', { class: 'hint', text: 'مش هينزل حاجة غير لما تدوس. بعد التنزيل بيتحقق من الحجم والبصمة، ولو مش مطابقة بيتمسح ومش بيتحمّل.' }));
      }
      if (llmBusy || llmProgress) {
        rows.appendChild(el('div', { class: 'hint', text: (llmWhat === 'runner' ? 'بيتنزّل المشغّل: ' : 'بيتنزّل الموديل: ') + ar(llmProgress) + '٪' }));
      }
      if (st.phase === 'needs-runner' || st.phase === 'stopped' || st.phase === 'ready' || st.phase === 'error') {
        var b2 = el('div', { class: 'chips', style: 'margin-top:8px' });
        b2.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () {
          if (!api.llm || !api.llm.pickDir) return;
          api.llm.pickDir().then(function (r) {
            if (r && r.ok) { llmStatus = r.status || null; toast('فولدر الموديل اتغير'); render(); }
          }).catch(function () {});
        } }, [document.createTextNode('فولدر الموديل')]));
        rows.appendChild(b2);
        if (st.phase === 'error') rows.appendChild(el('p', { class: 'hint', text: 'البرنامج شغال بالطريقة العادية دلوقتي، ومفيش حاجة اتغيرت في المكتبة.' }));
      }
      c.appendChild(rows);
    }
    return c;
  }
  function llmDownload(what) {
    if (!api.llm || !api.llm.download) { toast('التنزيل مش متاح في النسخة دي'); return; }
    llmBusy = true; llmProgress = 0; llmWhat = what || 'auto'; render();
    api.llm.download(llmWhat).then(function (r) {
      llmBusy = false; llmProgress = 0;
      if (r && r.ok) toast('اتنزل واتحقق منه');
      else toast((r && r.message) || 'التنزيل مكملش');
      llmRefresh(); render();
    }).catch(function () { llmBusy = false; llmProgress = 0; toast('التنزيل مكملش'); render(); });
  }


  /* ---------------- فئة تصميم التدريب في المكتبة ---------------- */
  function designCard() {
    var D = window.RakzaDesign;
    var card = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'تصميم التدريب' })]);
    if (!D) { card.appendChild(el('p', { class: 'hint', text: 'الفئة مش محمّلة.' })); return card; }
    var g = D.gate();
    card.appendChild(el('p', { class: 'hint', text: 'على أي أساس بيتصمم التدريب: قواعد محمّد نفسه الأول، وبعدها قواعد العلم. كل قاعدة بمصدرها، والبوابة بترفض اللي مالوش مصدرين مستقلين. أي ملف تدريب بيتولّد بيعدّي من هنا قبل ما يتكتب.' }));
    var pills = el('div', { class: 'pills', style: 'margin-top:6px' });
    pills.appendChild(el('span', { class: 'pill', text: 'مقبولة: ' + ar(g.accepted.length) }));
    pills.appendChild(el('span', { class: 'pill', text: 'مرفوضة: ' + ar(g.rejected.length) }));
    pills.appendChild(el('span', { class: 'pill', text: 'قواعد محمّد: ' + ar(D.OWNER_RULES.length) }));
    card.appendChild(pills);

    var owner = el('div', { style: 'margin-top:12px' });
    owner.appendChild(el('div', { class: 'qhelp-head', text: 'قواعد محمّد (فويس ٩٠٨٩٤١٠٠) — دي بتتقدم على أي مصدر خارجي' }));
    function ruleRow(r, i) {
      var off = D.offList().indexOf(r.id) >= 0;
      var row = el('div', { style: 'margin-top:6px;font-size:13px;display:flex;gap:8px;align-items:flex-start' }, [
        el('div', { style: 'flex:1', text: (i ? ar(i) + '. ' : '') + r.rule + ' — بتحكم: ' + (D.govAr ? D.govAr(r.governs) : (r.governs || []).join('، ')) + (off ? ' (متشالة)' : '') }),
        el('button', {
          class: 'btn', type: 'button', style: 'padding:2px 8px;font-size:12px',
          onclick: function () {
            var cur = D.offList();
            var k = cur.indexOf(r.id);
            if (k >= 0) cur.splice(k, 1); else cur.push(r.id);
            D.setOff(cur);
            toast(k >= 0 ? 'رجّعت القاعدة' : 'شلت القاعدة — مش هتحكم في أي ملف تدريب');
            render();
          }
        }, [document.createTextNode(off ? 'رجّعها' : 'شيلها')])
      ]);
      return row;
    }
    D.OWNER_RULES.forEach(function (r, i) { owner.appendChild(ruleRow(r, i + 1)); });
    card.appendChild(owner);

    var sci = el('div', { style: 'margin-top:12px' });
    sci.appendChild(el('div', { class: 'qhelp-head', text: 'قواعد العلم — كل واحدة بمصدرين مستقلين على الأقل' }));
    g.accepted.filter(function (r) { return r.kind === 'science'; }).forEach(function (r) {
      var srcTxt = r.sources.map(function (s) { return s.a + ' (' + ar(s.y) + ')'; }).join(' · ');
      var row = el('div', { style: 'margin-top:6px' }, [ruleRow(r, 0)]);
      row.appendChild(el('div', { class: 'hint', text: 'المصادر: ' + srcTxt }));
      sci.appendChild(row);
    });
    ((g && g.candidates) || []).forEach(function (c) {
      sci.appendChild(el('div', { style: 'margin-top:8px;font-size:13px', text: 'مرشح (مش قاعدة): ' + c.rule + ' — ' + c.why }));
    });
    card.appendChild(sci);

    if (g.rejected.length) {
      var rej = el('div', { style: 'margin-top:12px' });
      rej.appendChild(el('div', { class: 'qhelp-head', text: 'مرفوضة من البوابة (متسجلة، مش مخفية)' }));
      g.rejected.forEach(function (r) {
        var rule = D.SCIENCE_RULES.filter(function (x) { return x.id === r.id; })[0] || D.OWNER_RULES.filter(function (x) { return x.id === r.id; })[0] || {};
        rej.appendChild(el('div', { style: 'margin-top:6px;font-size:13px', text: (rule.rule || 'قاعدة محذوفة') + ' — السبب: ' + (r.why || []).join('؛ ') }));
      });
      card.appendChild(rej);
    }
    return card;
  }

  function screenLibrary() {
    var store = harvestStore();
    var st = Hv.stats(store, nowISO());
    var Q = harvestQuestions();
    var s = el('div', { class: 'screen' });

    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'المكتبة اللي بتكبر' }),
        el('div', { class: 'sub', text: 'ملخص ورقة علمية بيدخل، البرنامج بيطلع منه الجملة اللي فيها رقم واتجاه، ويحكم عليها بتسع بوابات. اللي تعدي بتدخل المكتبة معلَّمة «آلي» وجنبها الجملة اللي جت منها. اللي تتوقف بتروح طابور مراجعتك. مفيش قاعدة بتوصل لعميل غير لما تعتمدها.' })
      ])
    ]));

    var stat = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'الحالة' })]);
    var pills = el('div', { class: 'pills', style: 'margin-top:6px' });
    pills.appendChild(el('span', { class: 'pill', text: 'قواعد آلية: ' + ar(st.rules) }));
    pills.appendChild(el('span', { class: 'pill', text: 'مستنية مراجعتك: ' + ar(st.queue) }));
    pills.appendChild(el('span', { class: 'pill', text: 'النهاردة: ' + ar(st.today) + ' من ' + ar(st.ceiling) }));
    stat.appendChild(pills);
    s.appendChild(stat);
    s.appendChild(designCard());

    var sw = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'المفاتيح' }),
      el('p', { class: 'hint', text: 'القواعد الآلية بتتجمع وتتعرض، ولسه مش داخلة التحليل. اللي بعدها: موافقتك على القاعدة، وبعدها تدخل تشخيص العميل.' })
    ]);
    sw.appendChild(switchRow('راجع كل حاجة قبل ما تدخل',
      'لو شغال: البرنامج يجمع ويحكم، ومفيش قاعدة بتدخل المكتبة من غير موافقتك، حتى اللي عدّت البوابات.',
      st.reviewEverything, function () {
        var s2 = harvestStore(); s2.settings.reviewEverything = !s2.settings.reviewEverything;
        harvestSave(s2, s2.settings.reviewEverything ? 'المكتبة مش هتتغير غير بموافقتك' : 'اللي بيعدي البوابات هيدخل لوحده');
      }));
    sw.appendChild(switchRow('الباحث التلقائي',
      'لو شغال: البرنامج بيسأل المكتبات اللي فتحتها تحت، على الكهربا والجهاز مش مستخدم، كل نص ساعة. مفيش أي حاجة عن عميل بتطلع من الجهاز، ومفيش ورقة بتدخل التحليل من غير مراجعتك.',
      st.on, function () {
        var s2 = harvestStore(); s2.settings.on = !s2.settings.on;
        harvestSave(s2, s2.settings.on ? 'مسجّل: الباحث التلقائي شغال' : 'مسجّل: الباحث التلقائي مقفول');
        hvPushConfig();
      }));
    var ceilRow = el('div', { class: 'chips', style: 'margin-top:12px;align-items:flex-start' });
    ceilRow.appendChild(hInp('٢٠', String(st.ceiling), function (v) {
      var n = Number(String(v).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }));
      if (!(n >= 1 && n <= 100)) return;
      var s2 = harvestStore(); s2.settings.ceiling = n; save();
    }, false));
    ceilRow.appendChild(el('div', { style: 'flex:1' }, [
      el('div', { class: 'name', text: 'السقف اليومي' }),
      el('div', { class: 'hint', text: 'أقصى عدد قواعد آلية تدخل في اليوم. الباقي بيستنى بكره، ومش بيضغط على المصادر.' })
    ]));
    sw.appendChild(ceilRow);
    s.appendChild(sw);
    s.appendChild(harvestNetCard());
    s.appendChild(harvestModelCard());
    s.appendChild(modelPickCard());

    var pc = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'افحص ملخص ورقة' }),
      el('p', { class: 'hint', text: 'الصق الملخص زي ما هو، واكتب معرّف الورقة (DOI). البرنامج بيطلع أقوى جملة فيها رقم واتجاه، ويحكم عليها بالبوابات. الاقتباس لازم منسوخ حرفياً من اللي لصقته، مش معاد صياغته.' })
    ]);
    var row1 = el('div', { class: 'chips', style: 'margin-top:10px;flex-wrap:wrap' });
    row1.appendChild(hInp('عنوان الورقة', pasteDraft.title, function (v) { pasteDraft.title = v; }, true));
    row1.appendChild(hInp('DOI مثال 10.1234/abc', pasteDraft.doi, function (v) { pasteDraft.doi = v; }, false));
    row1.appendChild(hInp('السنة', pasteDraft.year, function (v) { pasteDraft.year = v; }, false));
    pc.appendChild(row1);
    var row2 = el('div', { class: 'chips', style: 'margin-top:10px;flex-wrap:wrap' });
    row2.appendChild(hSel([['', 'اختار السؤال']].concat(Q.list.map(function (q) { return [q.id, String(q.q).slice(0, 60)]; })), pasteDraft.qid, function (v) {
      pasteDraft.qid = v; pasteDraft.opt = ''; pasteDraft.result = null; render();
    }));
    var optList = (Q.map[pasteDraft.qid] || {}).options || [];
    row2.appendChild(hSel([['', 'اختار الشرط']].concat(optList.map(function (o) { return [o, o]; })), pasteDraft.opt, function (v) { pasteDraft.opt = v; pasteDraft.result = null; }));
    row2.appendChild(hSel([['companies', 'العينة: شركات'], ['individuals', 'العينة: أفراد'], ['employees', 'العينة: موظفين'], ['general', 'العينة: عامة'], ['other', 'العينة: مختلفة عن عميلك']], pasteDraft.sample, function (v) { pasteDraft.sample = v; }));
    pc.appendChild(row2);
    var ta = el('textarea', { rows: '6', placeholder: 'الصق الملخص هنا', style: 'width:100%;margin-top:10px;padding:8px;border:1px solid var(--line);border-radius:8px;font-size:13px' });
    ta.value = pasteDraft.abstract;
    ta.addEventListener('input', function () { pasteDraft.abstract = ta.value; });
    pc.appendChild(ta);
    pc.appendChild(el('div', { class: 'chips', style: 'margin-top:10px' }, [
      el('button', { class: 'btn btn-primary', type: 'button', onclick: runPasteCheck }, [document.createTextNode('افحص بالبوابات')])
    ]));
    var res = pasteDraft.result;
    if (res) {
      var rb = el('div', { class: 'qhelp', style: 'margin-top:10px', 'data-no-i18n': '1' });
      if (res.noQuote) {
        rb.appendChild(el('div', { class: 'qhelp-head', text: 'مفيش جملة فيها رقم واتجاه في الملخص ده' }));
        rb.appendChild(el('div', { class: 'hint', text: 'الورقة دي بتروح طابور المراجعة، مش المكتبة. لو الرقم في جملة تانية، الصق الملخص كامل.' }));
      } else {
        rb.appendChild(el('div', { class: 'qhelp-head', text: 'الجملة اللي لقاها' }));
        rb.appendChild(el('div', { class: 'q-label', text: '«' + res.cand.quote + '»' }));
        rb.appendChild(el('div', { class: 'hint', text: res.gate.verdict === 'pass' ? 'عدّت البوابات التسعة.' : gateLine({ gateId: res.gate.gateId, gateReason: res.gate.reason }) }));
        rb.appendChild(el('div', { class: 'chips', style: 'margin-top:8px' }, [
          el('button', { class: 'btn btn-primary', type: 'button', onclick: function () {
            var r = Hv.accept(harvestStore(), res.cand, { questions: Q.map, now: nowISO() });
            var msg = r.action === 'accept' ? 'دخلت المكتبة، ومعلَّمة آلي'
              : r.action === 'queue' ? 'راحت طابور المراجعة'
              : r.action === 'hold' ? 'السقف اتقفل، بتستنى بكره'
              : r.action === 'reject' ? ('مرفوضة: ' + r.reason) : r.reason;
            pasteDraft.result = null;
            harvestSave(r.store, msg);
          } }, [document.createTextNode('احفظ القرار')])
        ]));
      }
      pc.appendChild(rb);
    }
    s.appendChild(pc);

    if (store.queue.length) {
      var qc = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'محتاج مراجعة (' + ar(store.queue.length) + ')' })]);
      qc.appendChild(el('p', { class: 'hint', text: 'كل عنصر فيه الجملة زي ما جت، والبوابة اللي وقفته، والمصدر. اللي تضيفه بإيدك بيدخل المكتبة معلَّم آلي برضه.' }));
      store.queue.slice().reverse().forEach(function (item) { qc.appendChild(harvestQueueRow(item, store)); });
      s.appendChild(qc);
    } else {
      s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'محتاج مراجعة' }),
        el('p', { class: 'hint', text: 'مفيش حاجة مستنية. أي ورقة تتوقف في بوابة هتظهر هنا بجملتها والسبب.' })
      ]));
    }

    var rc = el('div', { class: 'card', 'data-no-i18n': '1' }, [el('h2', { text: 'قواعد آلية في المكتبة (' + ar(store.rules.length) + ')' })]);
    if (store.rules.length) {
      store.rules.slice().reverse().forEach(function (rule) { rc.appendChild(harvestRuleRow(rule, store)); });
    } else {
      rc.appendChild(el('p', { class: 'hint', text: 'المكتبة لسه زي ما هي. أول ورقة تعدي البوابات هتظهر هنا.' }));
    }
    s.appendChild(rc);

    mainEl.appendChild(s);
  }

  function screenSettings() {
    var s = el('div', { class: 'screen' });
    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'الإعدادات' }),
        el('div', { class: 'sub', text: 'البرنامج محلي بالكامل. مفيش بيانات بتطلع من الجهاز، إلا لما تحوّل فورم لجوجل بنفسك.' })
      ])
    ]));

    /* إعداد عام للجنس: المرسل بيحكم صيغة المتكلم، والعميل بيحكم صيغة المخاطب */
    if (window.RakzaGender) {
      var gg = window.RakzaGender.settings();
      var gcard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'الجنس' }),
        el('p', { class: 'hint', text: 'المرسل: صيغة المتكلم (عايز / عايزة). العميل: صيغة المخاطب (بتعمل / بتعملي). الإعداد بيمشي على كل نص بيظهر للعميل.' })
      ]);
      function grow(label, key) {
        var cur = gg[key];
        var row = el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
          el('span', { class: 'tag', text: label }),
          el('button', { class: 'pill' + (cur === 'm' ? ' on' : ''), type: 'button',
            onclick: function () { window.RakzaGender.setSettings({ sender: window.RakzaGender.settings().sender, client: window.RakzaGender.settings().client }); window.RakzaGender.setSettings((key === 'sender' ? { sender: 'm' } : { client: 'm' })); render(); } }, [document.createTextNode('راجل')]),
          el('button', { class: 'pill' + (cur === 'f' ? ' on' : ''), type: 'button',
            onclick: function () { window.RakzaGender.setSettings((key === 'sender' ? { sender: 'f' } : { client: 'f' })); render(); } }, [document.createTextNode('ست')])
        ]);
        return row;
      }
      gcard.appendChild(grow('المرسل', 'sender'));
      gcard.appendChild(grow('العميل', 'client'));
      s.appendChild(gcard);
    }

    var L = (window.I18N && window.I18N.lang) || 'en';
    var langCard = el('div', { class: 'card' }, [
      el('h2', { text: L === 'en' ? 'Language' : 'اللغة' }),
      el('p', { class: 'hint', text: L === 'en'
        ? 'English is the default. Arabic keeps the same questions and sources; voice recognition is Arabic either way.'
        : 'العربي هو الافتراضي. الإنجليزي بنفس الأسئلة والمصادر، وتحويل الصوت بالعربي في الحالتين.' }),
      el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, [
        el('button', { class: 'btn' + (L === 'en' ? ' btn-primary' : ''), type: 'button',
          onclick: function () { if (window.I18N) window.I18N.set('en'); } }, [document.createTextNode('English')]),
        el('button', { class: 'btn' + (L === 'ar' ? ' btn-primary' : ''), type: 'button',
          onclick: function () { if (window.I18N) window.I18N.set('ar'); } }, [document.createTextNode('العربية')])
      ])
    ]);
    s.appendChild(langCard);
    updCheck(false);
    s.appendChild(updateCard());

    var hst = Hv.stats(harvestStore(), nowISO());
    s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'المكتبة اللي بتكبر' }),
      el('p', { class: 'hint', text: 'قواعد آلية: ' + ar(hst.rules) + ' · مستنية مراجعتك: ' + ar(hst.queue) + ' · النهاردة: ' + ar(hst.today) + ' من ' + ar(hst.ceiling) }),
      el('div', { class: 'chips', style: 'margin-top:10px' }, [
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { view = 'library'; render(); } }, [document.createTextNode('افتح المكتبة')])
      ])
    ]));

    /* كتاب التدريب: مصدر تمارين وترتيب ومصطلح، مش مصدر قياس */
    var bk = state.book && Array.isArray(state.book.chapters) ? state.book : null;
    var bookCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'كتاب التدريب' }),
      el('p', { class: 'hint', text: 'بتستورد فصول الكتاب (JSON) فتبقى مصدر التمارين وترتيب المواضيع والمصطلح. كل تمرين بيتكتب جنبه رقم الفصل، وأي قاعدة جاية منه بتتكتب «من كتابه» مش ورقة علمية. الكتاب مش مصدر قياس ولا أرقام سوق.' }),
      el('p', { class: 'hint', text: bk ? 'مستورد: ' + ar(bk.chapters.length) + ' فصل' + (bk.title ? ' — ' + bk.title : '') : 'مفيش كتاب مستورد.' })
    ]);
    bookCard.appendChild(el('div', { class: 'chips', style: 'margin-top:10px' }, [
      el('button', { class: 'btn', type: 'button', onclick: function () { importBook(); } }, [document.createTextNode('استورد فصول الكتاب (JSON)')]),
      bk ? el('button', { class: 'btn', type: 'button', onclick: function () { state.book = null; if (window.RakzaTraining) RakzaTraining.setBook(null); save(); render(); } }, [document.createTextNode('شيل الكتاب')]) : null
    ]));
    s.appendChild(bookCard);

    /* حزمة القواعد: الإصدار والتوقيع والتغييرات والرجوع لنسخة قديمة */
    var pk = (packInfo && packInfo.current && packInfo.current.version) ? packInfo.current : null;
    if (pk) {
      var packCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
        el('h2', { text: 'حزمة القواعد الموقّعة' }),
        el('p', { class: 'hint', text: 'المكتبة اللي التحليل بيشتغل بيها معاها بصمة وتوقيع. لو أي حد عدّل فيها، البرنامج بيمنع التحليل ويقول السبب.' })
      ]);
      var packState = pk.ok ? 'موقّعة وسليمة' : (pk.hashOk ? 'التوقيع مش مطابق' : 'الملف اتعدّل بعد التوقيع');
      packCard.appendChild(el('div', { class: 'qhelp' }, [
        el('div', { class: 'qhelp-head', text: 'الحالة: ' + packState }),
        el('div', { text: 'الإصدار ' + pk.version + ' · ' + (pk.date || '') + ' · ' + ar(pk.rulesTotal) + ' قاعدة · البصمة ' + String(pk.sha || '').slice(0, 12) + '…' })
      ]));
      var cl = (pk.changelog || []).slice(0, 5);
      if (cl.length) {
        packCard.appendChild(el('div', { style: 'margin-top:12px' }, [
          el('div', { class: 'name', text: 'آخر التغييرات في المكتبة' }),
          el('ul', { class: 'flags' }, cl.map(function (c) {
            return el('li', { text: c.version + ' — ' + (c.date || '') + ': ' + (c.notes || '') });
          }))
        ]));
      }
      var savedPacks = (packInfo && packInfo.packs) || [];
      var savedBox = el('div', { style: 'margin-top:12px' }, [
        el('div', { class: 'name', text: 'النسخ المحفوظة على الجهاز' })
      ]);
      if (savedPacks.length) {
        var chipsBox = el('div', { class: 'chips', style: 'margin-top:8px' });
        savedPacks.forEach(function (sp) {
          var isCur = sp.version === pk.version;
          var attrs = { class: 'btn', type: 'button' };
          if (isCur) attrs.disabled = 'disabled';
          chipsBox.appendChild(el('button', attrs, [document.createTextNode(isCur ? ('شغّالة دلوقتي: ' + sp.version) : ('ارجع لـ ' + sp.version))]));
          if (!isCur) {
            chipsBox.lastChild.addEventListener('click', function () { rollbackPack(sp.version); });
          }
        });
        savedBox.appendChild(chipsBox);
      } else {
        savedBox.appendChild(el('p', { class: 'hint', text: 'مفيش نسخ محفوظة لسه. أي نسخة بتشتغل على الجهاز بتتحفظ هنا لوحدها.' }));
      }
      packCard.appendChild(savedBox);
      s.appendChild(packCard);
    }

    var modelCard = el('div', { class: 'card' }, [
      el('h2', { text: 'المدى الرقمي لكل نوع عميل' }),
      el('p', { class: 'hint', text: 'المدى اختيار تصميم، مش من مصدر. الفاصل بين المدى والتاني «|»، من الأصغر للأكبر. لو العميل قال رقم في الفويس نوت، المدى بيتبني حوالين الرقم ده لوحده.' })
    ]);
    [['freelancer', 'فريلانسر'], ['owner', 'صاحب مشروع قائم'], ['prelaunch', 'هيبدأ'], ['small', 'شركة صغيرة'], ['large', 'شركة كبيرة']].forEach(function (t) {
      var cur = (appSettings.bands && appSettings.bands[t[0]] && appSettings.bands[t[0]].revenue) || null;
      var val = (cur && cur.length ? cur : (window.RakzaEngine ? RakzaEngine.defaultBands('revenue', t[0]) : [])).join(' | ');
      var ta = el('textarea', { rows: '2', style: 'width:100%;margin-top:6px;padding:8px;border:1px solid var(--line);border-radius:8px;font-size:13px', 'data-no-i18n': '1' });
      ta.value = val;
      ta.addEventListener('change', function () {
        var list = String(ta.value).split('|').map(function (x) { return x.trim(); }).filter(Boolean);
        if (list.length < 3) { toast('المدى محتاج ٣ خانات على الأقل'); return; }
        appSettings.bands = appSettings.bands || {};
        appSettings.bands[t[0]] = appSettings.bands[t[0]] || {};
        appSettings.bands[t[0]].revenue = list;
        api.setSettings({ bands: appSettings.bands });
        if (window.RakzaEngine) RakzaEngine.setBandOverrides(appSettings.bands);
        toast('اتحفظ المدى');
      });
      modelCard.appendChild(el('div', { style: 'margin-top:10px' }, [
        el('div', { class: 'name', 'data-no-i18n': '1', text: 'إيراد الشهر — ' + t[1] }),
        ta
      ]));
    });
    s.appendChild(modelCard);
    modelCard = el('div', { class: 'card' }, [
      el('h2', { text: 'شكل الفورم اللي بيشوفه العميل' }),
      el('p', { class: 'hint', text: 'الأجزاء بعنوان محايد بس («الجزء ٢»)، ومن غير أي وصف. تقدر تخليه صفحة واحدة.' })
    ]);
    [['parts', 'أجزاء (الجزء ١، الجزء ٢…)'], ['single', 'صفحة واحدة']].forEach(function (o) {
      modelCard.appendChild(el('div', { class: 'opt' }, [
        el('input', {
          type: 'radio', name: 'formPaging', checked: (appSettings.formPaging || 'parts') === o[0],
          onchange: function () {
            appSettings.formPaging = o[0];
            api.setSettings({ formPaging: o[0] });
            toast('اتغيّر شكل الفورم');
          }
        }),
        el('div', { style: 'flex:1' }, [el('div', { class: 'name', text: o[1] })])
      ]));
    });
    s.appendChild(modelCard);
    modelCard = el('div', { class: 'card' }, [
      el('h2', { text: 'موديل تحويل الصوت' }),
      el('p', { class: 'hint', text: 'المتوسط أسرع على المعالج، والدقيق أبطأ وأدق في العربي. التنزيل مرة واحدة بس.' })
    ]);
    if (appSettings.lastRate && appSettings.lastRate.ms) {
      var lr = appSettings.lastRate;
      modelCard.appendChild(el('div', { class: 'qhelp', 'data-no-i18n': '1' }, [
        el('div', { class: 'qhelp-head', text: 'آخر تحويل على الجهاز ده' }),
        el('div', { text: durTxt(lr.audioSec * 1000) + ' صوت خدوا ' + durTxt(lr.ms) + ' — يعني ' + ar(lr.ratio) + ' × طول الفويس نوت.' }),
        el('div', { text: 'الرقم ده من جهازك إنت، مش تقدير. المرة الجاية بيتحدّث لوحده.' })
      ]));
    }
    (appSettings.models || []).forEach(function (m) {
      var row = el('div', { class: 'opt' }, [
        el('input', {
          type: 'radio', name: 'model', checked: appSettings.model === m.id,
          onchange: function () {
            appSettings.model = m.id;
            api.setSettings({ model: m.id });
            toast('اتغيّر الموديل');
            render();
          }
        }),
        el('div', { style: 'flex:1' }, [
          el('div', { class: 'name', text: m.label }),
          el('div', { class: 'desc', text: m.downloaded ? 'متنزّل على الجهاز' : 'هينزل أول مرة تحوّل صوت' })
        ])
      ]);
      modelCard.appendChild(row);
    });
    /* لغة التفريغ مثبتة، مش auto: على التسجيلات القصيرة الموديل بيخمّن وبيطلع كلام بلغة تانية */
    var curLang = (appSettings.whisperLang === 'en') ? 'en' : 'ar';
    modelCard.appendChild(el('div', { class: 'stepbar', style: 'margin-top:10px' }, [
      el('span', { class: 'tag', text: 'لغة التفريغ' }),
      el('button', {
        class: 'pill' + (curLang === 'ar' ? ' on' : ''), type: 'button',
        onclick: function () { appSettings.whisperLang = 'ar'; api.setSettings({ whisperLang: 'ar' }); toast('اللغة عربي'); render(); }
      }, [document.createTextNode('عربي')]),
      el('button', {
        class: 'pill' + (curLang === 'en' ? ' on' : ''), type: 'button',
        onclick: function () { appSettings.whisperLang = 'en'; api.setSettings({ whisperLang: 'en' }); toast('اللغة إنجليزي'); render(); }
      }, [document.createTextNode('إنجليزي')])
    ]));
    modelCard.appendChild(el('p', { class: 'hint', text: 'اللغة مثبتة مش تلقائية. لو النص رجع بلغة تانية (زي ما حصل: ٤ ثواني عربي طلعت هندي) البرنامج بيرفضه ويقول «مش واضح» بدل ما يحفظه.' }));
    s.appendChild(modelCard);

    var dataCard = el('div', { class: 'card' }, [
      el('h2', { text: 'البيانات' }),
      el('p', { class: 'hint', text: 'كل العملاء والإجابات محفوظين على الجهاز في الفولدر ده.' }),
      el('div', { class: 'mono', text: appSettings.dataDir || '' }),
      el('div', { style: 'display:flex;gap:8px;margin-top:14px;flex-wrap:wrap' }, [
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { doBackup(); } }, [document.createTextNode('نسخة احتياطية')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { doRestore(); } }, [document.createTextNode('استرجاع نسخة')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { api.openDataFolder(); } }, [document.createTextNode('افتح فولدر البيانات')])
      ])
    ]);
    s.appendChild(dataCard);

    s.appendChild(brandCard());
    s.appendChild(googleSettingsCard());

    s.appendChild(el('div', { class: 'card' }, [
      el('h2', { text: 'عن البرنامج' }),
      el('p', { class: 'hint', text: 'راكزا — المرحلة الأولى من التشخيص. الفورم اختيارات ومقاييس، والمكتبة مبنية على مصادر مذكورة جوه البرنامج. مفيش أي ذكاء اصطناعي على النت.' })
    ]));

    /* تسعير ملف التدريب: الأرقام اللي الآلة بتحسب بيها. دي قيم مبدئية، والتسعير النهائي محمّد هيقرره. */
    var pm = (appSettings.planMoney = appSettings.planMoney || {});
    var moneyCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'تسعير ملف التدريب' }),
      el('p', { class: 'hint', text: 'قيمة مبدئية — التسعير النهائي لسه محمّد هيقرره. البرنامج بيحسب: ساعات التدريب × سعر الساعة = السعر، وسقف ساعة المدرب بيحدد الهامش.' })
    ]);
    /* الخانة فاضية لحد ما محمّد يكتب. الرقم اللي في التلميح مثال، مش قيمة محفوظة ولا قرار. */
    function moneyRow(label, key, hint) {
      moneyCard.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
        el('span', { class: 'tag', text: label }),
        el('input', {
          type: 'number', class: 'inp inp-num', value: (pm[key] === undefined || pm[key] === null ? '' : pm[key]),
          placeholder: 'مثال: ' + hint, 'data-fkey': 'money:' + key,
          /* مفيش إعادة رسم هنا: إعادة الرسم وسط الكتابة بتشيل الخانة التانية اللي المستخدم رايحلها */
          oninput: function (e) {
            var v = Number(e.target.value);
            if (!e.target.value || !(v > 0)) { delete pm[key]; } else { pm[key] = v; }
            if (moneyCard._t) clearTimeout(moneyCard._t);
            moneyCard._t = setTimeout(function () {
              api.setSettings({ planMoney: pm });
              toast(pm.traineeHour ? 'اتحفظ — الحساب شغال بالأرقام دي' : 'اتحفظ — الحساب متوقف لحد ما تكتب سعر الساعة');
            }, 400);
          }
        })
      ]));
    }
    moneyRow('سعر ساعة المتدرب (جنيه)', 'traineeHour', '…');
    moneyRow('سقف ساعة المدرب (جنيه)', 'trainerCap', '…');
    moneyCard.appendChild(el('p', { class: 'hint', text: pm.traineeHour ? 'الحساب شغال بالأرقام اللي كتبتها. أي تعديل بيمشي على الملف الجديد.' : 'الحساب متوقف: مفيش سعر ساعة متحدد، فالسعر والهامش مش بيتحسبوا ولا بيظهروا.' }));
    moneyCard.appendChild(el('div', { class: 'stepbar', style: 'margin-top:8px' }, [
      el('span', { class: 'tag', text: 'طريقة الهامش' }),
      el('button', {
        class: 'pill' + ((pm.mode || 'fixed') === 'fixed' ? ' on' : ''), type: 'button',
        onclick: function () { pm.mode = 'fixed'; api.setSettings({ planMoney: pm }); render(); }
      }, [document.createTextNode('الفرق (السعر − سقف المدرب)')]),
      el('button', {
        class: 'pill' + (pm.mode === 'half' ? ' on' : ''), type: 'button',
        onclick: function () { pm.mode = 'half'; api.setSettings({ planMoney: pm }); render(); }
      }, [document.createTextNode('٥٠ / ٥٠')])
    ]));
    s.appendChild(moneyCard);
    s.appendChild(benchSettingsCard());
    s.appendChild(trainersCard());
    s.appendChild(qlogCard());

    mainEl.appendChild(s);
  }

  /* ---------------- جوجل فورم ---------------- */
  function copyText(txt) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt);
        return true;
      }
    } catch (e) {}
    try {
      var ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  var BRAND_NAME = 'راكزا — Rakza';
  var DEFAULT_INTRO = '';
  var DEFAULT_BRAND_PHONE = '01029674038';

  function formDescription() {
    // الوصف اللي العميل بيشوفه: اسم البراند، وسطر قصير لو اتكتب في الإعدادات، ورقم التواصل
    var lines = [BRAND_NAME];
    var intro = (appSettings.formIntro || '').trim();
    if (intro) lines.push(intro);
    var phone = (appSettings.brandPhone || '').trim();
    if (phone) lines.push('للتواصل: ' + phone);
    return lines.join('\n');
  }

  function googleSpec(rec) {
    var tpl = template();
    var name = ((rec && rec.name) || '').trim();
    var spec = {
      title: 'فورم تشخيص' + (name ? ' — ' + name : ''),
      description: formDescription(),
      sections: []
    };
    // بنجمع كل الأسئلة في قايمة واحدة، وبعدين بنقسّمها صفحات — عدد الأسئلة في الصفحة من الإعدادات
    var flat = [];
    (tpl.sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        var type = q.type === 'multi' ? 'multi' : q.type === 'scale' ? 'scale' : q.type === 'text' ? 'text' : 'choice';
        var out = {
          type: type,
          title: q.q || '',
          // العميل بيشوف نص السؤال، والاختيارات، وسطر «إزاي تحسبها» لو السؤال بالنسبة المئوية.
          // سبب السؤال والمصدر بيفضلوا جوه البرنامج.
          description: (q.howto || ''),
          required: q.required !== false
        };
        if (type === 'choice' || type === 'multi') {
          out.options = (q.options || []).slice(0, 10);
          if (!out.options.length) return;
        }
        if (type === 'scale') {
          out.low = 1;
          out.high = 5;
          out.lowLabel = q.low || '';
          out.highLabel = q.high || '';
        }
        if (!out.title) return;
        flat.push({ q: out, sec: secTitle(sec.title) });
      });
    });
    /* عناوين الأجزاء في الفورم اللي بيشوفه العميل: عنوان محايد بس («الجزء ٢»).
       مفيش أي كلام داخلي (اسم القياس، المتدرب، الأدلة) في العنوان، ومفيش وصف خالص.
       الفرق بين «أجزاء» و«صفحة واحدة» في مكان واحد: appSettings.formPaging. */
    var single = appSettings.formPaging === 'single';
    var size = single ? flat.length : Math.max(2, Math.min(10, Number(appSettings.pageSize) || 5));
    var part = 0;
    for (var i = 0; i < flat.length; i += size) {
      var chunk = flat.slice(i, i + size);
      part++;
      spec.sections.push({
        title: single ? 'أسئلة التشخيص' : ('الجزء ' + ar(part)),
        description: '',
        questions: chunk.map(function (c) { return c.q; })
      });
    }
    return spec;
  }

  /* ---------------- جلب إجابات الفورم من جوجل ----------------
     بيقرا أسئلة الفورم من جوجل، ويطابقها بالعنوان مع أسئلة الفورم المعتمد،
     ويملا إجابات العميل. لو فيه أكتر من رد، بيسأله يختار. */
  function normTitle(t) {
    return String(t || '')
      .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED]/g, '')
      .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[\u200f\u200e«»"'،,.؟?!:;()\-–—]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function templateByTitle() {
    var map = {};
    ((template().sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { map[normTitle(q.q)] = q; });
    });
    return map;
  }

  /* أرقام عربية → إنجليزية، لأن المقاييس بتتخزن أرقام */
  function digitsToAscii(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }

  /* تشابه نصين بالكلمات: مش لازم العنوانين متطابقين حرف بحرف */
  function titleSim(a, b) {
    var ta = normTitle(a).split(' ').filter(function (w) { return w.length > 1; });
    var tb = normTitle(b).split(' ').filter(function (w) { return w.length > 1; });
    if (!ta.length || !tb.length) return 0;
    var setB = {};
    tb.forEach(function (w) { setB[w] = 1; });
    var hit = 0;
    ta.forEach(function (w) { if (setB[w]) hit++; });
    return (2 * hit) / (ta.length + tb.length);
  }

  /* ربط أسئلة الفورم اللي على جوجل بأسئلة المكتبة عندنا.
     الترتيب: نص مطابق، وبعده أقرب نص، وبعده الترتيب نفسه لو الفورم اتعمل من البرنامج. */
  function resolveFormMap(items, savedMap) {
    var qs = [];
    ((template().sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { qs.push(q); });
    });
    /* خريطة اتأكدت مرة بإيد صاحب الشغل: بتتستخدم زي ما هي، من غير أي تخمين */
    if (savedMap && Object.keys(savedMap).length) {
      var byQid = {};
      qs.forEach(function (q) { byQid[q.id] = q; });
      var m1 = {}, m2 = {}, un = [];
      (items || []).forEach(function (it) {
        var q = byQid[savedMap[itemKey(it)]];
        if (q) { m1[itemKey(it)] = q; if (it.questionId) m2[it.questionId] = q; }
        else un.push(it.title);
      });
      return { byItemId: m1, byQuestionId: m2, unmatched: un, matched: Object.keys(m1).length, byExact: 0, byFuzzy: 0, byOrder: 0, byMap: Object.keys(m1).length };
    }
    var exact = {};
    qs.forEach(function (q) {
      var k = normTitle(q.q);
      if (k && !exact[k]) exact[k] = q;
    });
    var used = {};
    var byItemId = {};
    var byQuestionId = {};
    var pending = [];
    var pairs = [];
    var byExact = 0;
    var byFuzzy = 0;
    var byOrder = 0;
    function bind(it, q) {
      byItemId[it.itemId] = q;
      if (it.questionId) byQuestionId[it.questionId] = q;
    }
    (items || []).forEach(function (it, idx) {
      var q = exact[normTitle(it.title)];
      if (q && !used[q.id]) {
        used[q.id] = 1;
        bind(it, q);
        byExact++;
        pairs.push([idx, qs.indexOf(q)]);
      } else {
        pending.push({ it: it, idx: idx });
      }
    });
    var still = [];
    pending.forEach(function (p) {
      var best = null;
      var bestScore = 0;
      var tie = false;
      qs.forEach(function (q) {
        if (used[q.id]) return;
        var sc = titleSim(p.it.title, q.q);
        if (sc > bestScore + 0.05) { best = q; bestScore = sc; tie = false; }
        else if (best && Math.abs(sc - bestScore) <= 0.05) { tie = true; }
      });
      if (best && bestScore >= 0.6 && !tie) {
        used[best.id] = 1;
        bind(p.it, best);
        byFuzzy++;
        pairs.push([p.idx, qs.indexOf(best)]);
      } else {
        still.push(p);
      }
    });
    /* الترتيب: بنستخدم المطابقات بالنص كمراسي، وبنطابق الباقي بالترتيب
       بمحاذاة بتسمح بسؤال قديم اتشال أو سؤال زيادة في الفورم (فرق لحد ٣).
       لو الفرق أكبر، أو مفيش مراسي كفاية، بنسيبها من غير مقابل بدل التخمين. */
    var anchors = pairs.slice().sort(function (a, b) { return a[0] - b[0]; });
    var aligned = {};
    function typeCompat(itType, qType) {
      if (itType === qType) return true;
      if (itType === 'choice' && qType === 'multi') return true;
      if (itType === 'multi' && qType === 'choice') return true;
      return false;
    }
    if (anchors.length >= 3) {
      var itemsLeft = still.slice().sort(function (a, b) { return a.idx - b.idx; });
      var qsLeft = qs.filter(function (q) { return !used[q.id]; });
      if (itemsLeft.length && qsLeft.length && Math.abs(itemsLeft.length - qsLeft.length) <= 3) {
        /* أطول تتابع مشترك على نوع السؤال: بيسمح بحذف أو زيادة من غير ما يزحزح الباقي */
        var n = itemsLeft.length;
        var k = qsLeft.length;
        var dp = [];
        for (var i = 0; i <= n; i++) { dp.push(new Array(k + 1).fill(0)); }
        for (var a1 = 1; a1 <= n; a1++) {
          for (var b1 = 1; b1 <= k; b1++) {
            if (typeCompat(itemsLeft[a1 - 1].it.type, qsLeft[b1 - 1].type)) {
              dp[a1][b1] = dp[a1 - 1][b1 - 1] + 1;
            } else {
              dp[a1][b1] = Math.max(dp[a1 - 1][b1], dp[a1][b1 - 1]);
            }
          }
        }
        var pairsOut = [];
        var x = n;
        var y = k;
        while (x > 0 && y > 0) {
          if (typeCompat(itemsLeft[x - 1].it.type, qsLeft[y - 1].type) && dp[x][y] === dp[x - 1][y - 1] + 1) {
            pairsOut.push([itemsLeft[x - 1], qsLeft[y - 1]]);
            x--;
            y--;
          } else if (dp[x - 1][y] >= dp[x][y - 1]) {
            x--;
          } else {
            y--;
          }
        }
        pairsOut.forEach(function (pr) {
          var it = pr[0].it;
          var q = pr[1];
          if (used[q.id] || byItemId[it.itemId]) return;
          used[q.id] = 1;
          bind(it, q);
          byOrder++;
          aligned[it.itemId] = 1;
        });
      }
    }
    still = still.filter(function (p) { return !aligned[p.it.itemId]; });

    return {
      byItemId: byItemId,
      byQuestionId: byQuestionId,
      unmatched: still.map(function (p) { return p.it.title; }),
      matched: Object.keys(byItemId).length,
      byExact: byExact,
      byFuzzy: byFuzzy,
      byOrder: byOrder
    };
  }

  function itemKey(it) {
    return it.itemId || (it.questionId ? 'qid:' + it.questionId : 't:' + normTitle(it.title));
  }

  function formMapOf(formId) {
    if (!formId || !state.formMaps) return null;
    var m = state.formMaps[formId];
    return (m && Object.keys(m).length) ? m : null;
  }

  /* قيمة الإجابة من جوجل لازم تتحوّل لاختيار من اختيارات السؤال.
     لو النص متغيّر شوية (فورم قديم) بنجيب أقرب اختيار، ولو مفيش قريب بنرفض — مفيش تخمين. */
  function matchOptionValue(q, raw) {
    var opts = q.options || [];
    var v = String(raw == null ? '' : raw);
    if (!opts.length) return { value: v, adjusted: false };
    var nv = normTitle(v);
    for (var i = 0; i < opts.length; i++) {
      if (normTitle(String(opts[i])) === nv) return { value: opts[i], adjusted: false };
    }
    var band = bandFromText(q, v);
    if (band) return { value: band, adjusted: true };
    var m = matchOptions(opts, v);
    if (m.hits.length === 1) return { value: m.hits[0], adjusted: true };
    if (m.hits.length > 1) {
      /* أكتر من اختيار موجود جوه النص: بناخد الأطول (الأكثر تحديداً) */
      var longest = m.hits.slice().sort(function (a, b) { return String(b).length - String(a).length; })[0];
      return { value: longest, adjusted: true };
    }
    if (m.best && m.score >= 0.7) return { value: m.best, adjusted: true };
    return null;
  }

  /* بنخطط الأول، ومنكتبش ولا إجابة غير لما الخريطة تبقى كفاية */
  function planFill(rec, resp, items, savedMap) {
    var map = resolveFormMap(items, savedMap);
    var plan = [];
    var missed = [];
    var adjusted = 0;
    (resp.answers || []).forEach(function (a) {
      var q = map.byQuestionId[a.questionId] || map.byItemId[a.itemId] || null;
      /* لو فيه خريطة اتأكدت بإيده، بنمشي عليها بس: السؤال اللي قال «متطابقش» ميتكتبش */
      if (!q && a.title && !savedMap) {
        var direct = templateByTitle()[normTitle(a.title)];
        if (direct) q = direct;
      }
      if (!q) { missed.push(a.title || 'سؤال من غير عنوان'); return; }
      var v = a.value;
      if (q.type === 'multi') {
        var picked = String(v).split(' · ').map(function (x) { return x.trim(); }).filter(Boolean);
        var kept = [];
        picked.forEach(function (x) {
          var mv = matchOptionValue(q, x);
          if (mv) { kept.push(mv.value); if (mv.adjusted) adjusted++; }
        });
        if (!kept.length) { missed.push(a.title || 'متعدد'); return; }
        plan.push({ q: q, value: kept });
      } else if (q.type === 'scale') {
        var n = Number(digitsToAscii(v).trim());
        if (!isFinite(n) || n < 1 || n > 5) n = scaleFromText(v);
        if (!n || n < 1 || n > 5) { missed.push(a.title || 'مقياس'); return; }
        plan.push({ q: q, value: n });
      } else if (q.type === 'choice') {
        var mv2 = matchOptionValue(q, v);
        if (!mv2) { missed.push(a.title || 'اختيار'); return; }
        if (mv2.adjusted) adjusted++;
        plan.push({ q: q, value: String(mv2.value) });
      } else {
        plan.push({ q: q, value: String(v == null ? '' : v) });
      }
    });
    return { map: map, plan: plan, missed: missed, adjusted: adjusted };
  }

  function applyResponse(rec, resp, items, diag) {
    items = items || (resp && resp.items) || [];
    var formId = resp.formId || (rec.google && (rec.google.formId || rec.google.draftFormId)) || '';
    var savedMap = formMapOf(formId);
    var out = planFill(rec, resp, items, savedMap);
    var total = (resp.answers || []).length;
    /* الرد وأسئلة الفورم بيتحفظوا مع العميل، فالخريطة تتظبط بعدين من غير سحب تاني */
    rec.google = Object.assign({}, rec.google || {}, {
      lastDiag: diag || null,
      lastError: null,
      lastResponseId: resp.responseId || '',
      lastResponseAt: resp.submittedAt || '',
      pulledAt: nowISO(),
      lastItems: (items || []).map(function (it) { return { itemId: it.itemId || '', questionId: it.questionId || '', title: it.title || '', type: it.type || '' }; }),
      lastResp: {
        formId: formId, responseId: resp.responseId || '', submittedAt: resp.submittedAt || '',
        answers: (resp.answers || []).map(function (a) { return { itemId: a.itemId || '', questionId: a.questionId || '', title: a.title || '', value: a.value }; })
      }
    });
    var half = Math.max(1, Math.ceil(total / 2));
    if (!savedMap && out.plan.length < half) {
      /* الربط مش كفاية: منكتبش أي إجابة، وبنفتح شاشة المطابقة */
      saveNow();
      mapDraft = { recId: rec.id, formId: formId, items: rec.google.lastItems, resp: rec.google.lastResp, picks: {} };
      view = 'map';
      render();
      modalClose();
      toast('الفورم مش متطابق — طابق الأسئلة مرة واحدة');
      return;
    }
    var filled = 0;
    out.plan.forEach(function (p) {
      rec.answers[p.q.id] = p.value;
      if (p.q.id === 'client_name') rec.name = String(p.value);
      if (p.q.id === 'client_phone') rec.phone = String(p.value);
      filled++;
    });
    rec.google.lastPull = {
      filled: filled, missed: out.missed.length, matched: out.map.matched,
      byOrder: out.map.byOrder || 0, byMap: out.map.byMap || 0, adjusted: out.adjusted || 0,
      missedTitles: out.missed.slice(0, 8)
    };
    rec.updatedAt = nowISO();
    saveNow();
    view = 'answers';
    render();
    modalClose();
    toast('اتجابت ' + ar(filled) + ' إجابة من جوجل' + (out.missed.length ? ' · ' + ar(out.missed.length) + ' سؤال مالهمش مقابل' : ''));
  }

  function pullGoogleAnswers(rec) {
    var formId = (rec.google && (rec.google.formId || rec.google.draftFormId)) || '';
    if (!formId) { toast('مفيش فورم على جوجل للعميل ده'); return; }
    modalOpen({ title: 'بجيب الإجابات من جوجل…', text: 'لحظة واحدة، بقرا الردود من الفورم.', bar: false, actions: [] });
    function go() {
      return api.gform.responses(formId).then(function (res) {
        if (res && res.ok) return res;
        if (res && res.code === 'NEEDS_SIGNIN') {
          return api.gform.signIn().then(function (sr) {
            if (!sr || !sr.ok) return res;
            googleStatus = sr.status || googleStatus;
            return api.gform.responses(formId);
          });
        }
        return res;
      });
    }
    go().then(function (res) {
      if (!res || !res.ok) {
        /* بنحفظ رد جوجل نفسه، فالكارت يقول اللي رجع مش اللي افترضناه */
        rec.google = Object.assign({}, rec.google || {}, {
          lastError: { code: (res && res.code) || 'ERROR', error: (res && res.error) || '', status: (res && res.status) || 0, at: nowISO() }
        });
        saveNow();
        var errText = (res && res.error) || 'حصل خطأ';
        var codeTxt = 'جوجل رجّع: ' + ((res && res.status) ? (res.status + ' · ') : '') + ((res && res.code) || 'ERROR') + (errText ? (' · ' + errText) : '');
        if (/scope|PERMISSION_DENIED|insufficient/i.test(errText)) {
          errText = 'جوجل محتاج إذن جديد لقراءة ردود الفورم. افتح الإعدادات، اعمل «خروج» من جوجل، وبعدها «دخول» تاني — الإذن الجديد بيطلب مرة واحدة بس.';
        }
        modalOpen({
          title: 'مش قادر أجيب الإجابات',
          text: errText + '\n\n' + codeTxt,
          bar: false,
          actions: [{ label: 'تمام', primary: true, onClick: modalClose }]
        });
        return;
      }
      var list = res.responses || [];
      if (!list.length) {
        modalOpen({
          title: 'مفيش ردود لسه',
          text: 'الفورم ملهوش ولا رد لحد دلوقتي. لما العميل يملاه، اضغط الزرار تاني.',
          bar: false,
          actions: [{ label: 'تمام', primary: true, onClick: modalClose }]
        });
        return;
      }
      if (list.length === 1) { applyResponse(rec, list[0], res.items, res.diag); return; }
      modalOpen({
        title: 'فيه ' + ar(list.length) + ' ردود',
        text: 'اختار الرد اللي عايز تملا بيه إجابات العميل.',
        bar: false,
        actions: list.slice(0, 6).map(function (r, i) {
          return {
            label: fmtDate(r.submittedAt) || ('رد ' + ar(i + 1)),
            primary: i === 0,
            onClick: function () { applyResponse(rec, r, res.items, res.diag); }
          };
        }).concat([{ label: 'إلغاء', onClick: modalClose }])
      });
    });
  }

  /* ---------------- مطابقة أسئلة الفورم القديم ----------------
     الفورم اللي اتعمل من نسخة قديمة من المكتبة مش هيتطابق لوحده. هنا بنعرض سؤال
     الفورم جنبه اختيار السؤال المقابل، متظبط بأقرب تشابه، والخريطة بتتحفظ مع
     رقم الفورم فتشتغل لوحدها بعد كده. مفيش إجابة بتتكتب غير لما الخريطة تتحفظ. */
  function screenMap() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    var d = mapDraft;
    if (!rec || !d || !d.items || !d.items.length) {
      s.appendChild(el('div', { class: 'card' }, [
        el('h2', { text: 'مفيش فورم للسحب' }),
        el('p', { class: 'hint', text: 'اسحب الإجابات من جوجل الأول. لو المطابقة مش كفاية، الشاشة دي بتفتح لوحدها بأسئلة الفورم.' })
      ]));
      var bk = el('div', { class: 'stepbar' });
      bk.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { mapDraft = null; view = 'answers'; render(); } }, [document.createTextNode('رجوع للإجابات')]));
      s.appendChild(bk);
      mainEl.appendChild(s);
      return;
    }
    var lib = [];
    ((template().sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { lib.push({ q: q, secTitle: secTitle(sec.title) }); });
    });
    var card = el('div', { class: 'card', 'data-no-i18n': '1' });
    card.appendChild(el('h2', { text: 'طابق أسئلة الفورم' }));
    card.appendChild(el('p', { class: 'hint', text: 'الفورم ده مش من نفس نسخة المكتبة اللي عندك، فمفيش تطابق تلقائي آمن. اختار لكل سؤال في الفورم السؤال المقابل عندك، والخريطة بتتحفظ مع الفورم وتشتغل لوحدها بعد كده.' }));
    var dgM = googleDiagLine(current() || {});
    if (dgM) card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: dgM }));
    var titlesMissing = d.items.filter(function (x) { return !(x && x.title); }).length;
    if (d.items.length && titlesMissing === d.items.length) {
      card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: 'كل أسئلة الفورم وصلت من غير عنوان، فمفيش حاجة نطابق عليها. رجّع للإجابات، وسجّل خروج ودخول لجوجل من الإعدادات، وبعدها اسحب الإجابات تاني.' }));
    }
    d.items.forEach(function (it, idx) {
      var key = itemKey(it);
      var row = el('div', { class: 'map-row' });
      row.appendChild(el('div', { class: 'map-form-q', text: ar(idx + 1) + '. ' + (it.title || '(عنوان مش واصل من جوجل)') }));
      var sel = el('select', { class: 'map-select' });
      var none = el('option', { value: '' }, [document.createTextNode('متطابقش')]);
      sel.appendChild(none);
      var best = null, bestScore = 0;
      lib.forEach(function (L) {
        var sc = titleSim(it.title || '', L.q.q);
        if (sc > bestScore) { bestScore = sc; best = L.q; }
      });
      lib.forEach(function (L) {
        var o = el('option', { value: L.q.id }, [document.createTextNode((L.secTitle ? L.secTitle + ' — ' : '') + L.q.q)]);
        if (d.picks[key] !== undefined) { if (d.picks[key] === L.q.id) o.selected = true; }
        else if (best && best.id === L.q.id && bestScore >= 0.35) o.selected = true;
        sel.appendChild(o);
      });
      if (d.picks[key] === undefined) d.picks[key] = sel.value || '';
      sel.addEventListener('change', function () { d.picks[key] = sel.value || ''; });
      row.appendChild(sel);
      card.appendChild(row);
    });
    s.appendChild(card);
    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', {
      class: 'big-btn', type: 'button',
      onclick: function () {
        var picks = {};
        Object.keys(d.picks).forEach(function (k) { if (d.picks[k]) picks[k] = d.picks[k]; });
        var n = Object.keys(picks).length;
        if (!n) { toast('مفيش ولا سؤال متطابق — اختار سؤال واحد على الأقل'); return; }
        if (!state.formMaps) state.formMaps = {};
        if (d.formId) state.formMaps[d.formId] = picks;
        var resp = d.resp;
        mapDraft = null;
        if (resp && resp.answers && resp.answers.length) {
          applyResponse(rec, resp, d.items, (rec.google && rec.google.lastDiag) || null);
        } else {
          saveNow();
          view = 'answers';
          render();
          toast('اتحفظت الخريطة: ' + ar(n) + ' سؤال');
        }
      }
    }, [document.createTextNode('احفظ الخريطة وسجّل الإجابات')]));
    bar.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { mapDraft = null; view = 'answers'; render(); } }, [document.createTextNode('إلغاء')]));
    s.appendChild(bar);
    mainEl.appendChild(s);
  }

  /* سطر تشخيص: اللي جوجل رجّعه فعلاً — عدد الأسئلة، وكام واحد بعنوان، وأي رفض */
  function googleDiagLine(rec) {
    var g = (rec && rec.google) || {};
    if (g.lastError) {
      var e = g.lastError;
      return 'آخر سحب فشل: جوجل رجّع ' + (e.status ? (e.status + ' · ') : '') + (e.code || 'ERROR') + (e.error ? (' · ' + e.error) : '');
    }
    var d = g.lastDiag;
    if (!d) return '';
    return 'آخر سحب: جوجل رجّع ' + ar(d.itemsQuestions) + ' سؤال في الفورم · ' + ar(d.itemsWithTitle) + ' بعنوان · ' + ar(d.itemsWithoutTitle) + ' من غير عنوان';
  }

  function googleCard(rec) {
    var card = el('div', { class: 'card' });
    card.appendChild(el('h2', { text: 'جوجل فورم' }));
    card.appendChild(el('p', { class: 'hint', text: 'بيحوّل الفورم المعتمد لملف جاهز على جوجل، عشان العميل يملاه من اللينك. البرنامج بيكلّم جوجل في اللحظة دي بس.' }));
    if (rec.google && rec.google.responderUrl) {
      card.appendChild(el('div', { class: 'mono', text: rec.google.responderUrl }));
      card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: 'لما العميل يملأ الفورم، اضغط «هات الإجابات من جوجل» وهيتملا لوحده. لو الفورم مش منشور، انشره من جوجل الأول.' }));
      card.appendChild(el('p', { class: 'hint', text: 'الفورم مقفول لحد ما تنشره من جوجل.' + (rec.google.createdAt ? ' اتعمل: ' + fmtDate(rec.google.createdAt) : '') }));
      if (rec.google.lastPull) {
        var lp = rec.google.lastPull;
        card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: 'آخر سحب: ' + ar(lp.filled) + ' إجابة اتسجلت من ' + ar(lp.matched) + ' سؤال في الفورم'
          + (lp.byMap ? ' · ' + ar(lp.byMap) + ' بالخريطة' : '')
          + (lp.byOrder ? ' · ' + ar(lp.byOrder) + ' بترتيب الفورم' : '')
          + (lp.adjusted ? ' · ' + ar(lp.adjusted) + ' قيمة اتظبطت لاختيار قريب' : '')
          + (lp.missed ? ' · ' + ar(lp.missed) + ' سؤال لسه من غير مقابل' : ' · كله اتطابق')
          + (rec.google.pulledAt ? ' · ' + fmtDate(rec.google.pulledAt) : '') }));
      }
      var dg = googleDiagLine(rec);
      if (dg) {
        card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: dg }));
        var dd = rec.google.lastDiag;
        if (dd && dd.itemsQuestions > 0 && dd.itemsWithoutTitle === dd.itemsQuestions) {
          card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: 'جوجل رجّع الأسئلة من غير عناوين، فمفيش حاجة نطابق عليها. سجّل خروج ودخول لجوجل من الإعدادات (بيطلب صلاحية قراءة الفورم وقراءة الردود مرة واحدة)، وبعدها اضغط «هات الإجابات من جوجل» تاني.' }));
        }
      }
      card.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { pullGoogleAnswers(rec); } }, [document.createTextNode('هات الإجابات من جوجل')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { api.gform.openLink(rec.google.editUrl); } }, [document.createTextNode('افتح الفورم في جوجل')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { toast(copyText(rec.google.responderUrl) ? 'اتنسخ اللينك' : 'مش قادر أنسخ'); } }, [document.createTextNode('انسخ لينك الإرسال')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { makeGoogleForm(rec); } }, [document.createTextNode('اعمل نسخة جديدة')]),
        (rec.google.lastItems && rec.google.lastItems.length)
          ? el('button', {
              class: 'btn', type: 'button',
              onclick: function () {
                var fid = rec.google.formId || rec.google.draftFormId || '';
                mapDraft = {
                  recId: rec.id, formId: fid, items: rec.google.lastItems,
                  resp: rec.google.lastResp || null,
                  picks: Object.assign({}, formMapOf(fid) || {})
                };
                view = 'map';
                render();
              }
            }, [document.createTextNode('طابق أسئلة الفورم')])
          : null
      ]));
    } else {
      card.appendChild(el('div', { style: 'margin-top:12px' }, [
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { makeGoogleForm(rec); } }, [document.createTextNode('حوّله لجوجل فورم')])
      ]));
      card.appendChild(el('p', { class: 'hint', text: googleStatus.signedIn ? 'متوصل بحساب ' + (googleStatus.email || 'جوجل') : 'أول مرة هيفتح جوجل تسجّل دخول مرة واحدة بس.' }));
    }
    return card;
  }

  function makeGoogleForm(rec) {
    if (!state.template || !(state.template.sections || []).length) { toast('اعتمد الفورم الأول'); return; }
    var spec = googleSpec(rec);
    var total = 0;
    spec.sections.forEach(function (sec) { total += sec.questions.length; });
    if (!total) { toast('مفيش أسئلة في الفورم'); return; }

    modalOpen({ title: 'بجهّز الفورم على جوجل…', text: 'لو جوجل طلبت تسجيل دخول، كمّل في المتصفح وارجع للبرنامج.', bar: false, actions: [] });

    function tr(text) {
      try { return (window.I18N && window.I18N.tr) ? window.I18N.tr(text) : text; } catch (e) { return text; }
    }
    function draftId() { return (rec.google && rec.google.draftFormId) || ''; }

    function attempt() {
      return api.gform.createForm(spec, { reuseFormId: draftId() }).then(function (res) {
        if (res && res.ok) return res;
        if (res && res.code === 'NEEDS_SIGNIN') {
          modalText.textContent = 'افتح المتصفح وسجّل دخول جوجل، وبعدها نكمّل لوحدنا.';
          return api.gform.signIn().then(function (sr) {
            if (!sr || !sr.ok) return { ok: false, code: (sr && sr.code) || 'AUTH', error: (sr && sr.error) || 'ماحصلش الربط' };
            googleStatus = sr.status || googleStatus;
            modalText.textContent = tr('بجهّز الفورم…');
            return api.gform.createForm(spec, { reuseFormId: draftId() });
          });
        }
        return res;
      });
    }

    attempt().then(function (res) {
      if (!res || !res.ok) {
        var code = res && res.code;
        modalClose();
        if (res && res.formId) {
          // فورم مسودة اتعمل على جوجل وما اكتملش: بنحفظه عشان المرة الجاية نكمّل عليه
          rec.google = Object.assign({}, rec.google || {}, {
            draftFormId: res.formId,
            draftEditUrl: 'https://docs.google.com/forms/d/' + res.formId + '/edit',
            draftAt: nowISO()
          });
          saveNow();
        }
        if (code === 'NEEDS_CLIENT_ID' || code === 'NEEDS_SECRET') {
          modalOpen({
            title: code === 'NEEDS_SECRET' ? 'محتاج Client secret' : 'محتاج Client ID',
            text: code === 'NEEDS_SECRET'
              ? 'جوجل عايز الـ Client secret كمان. افتح الإعدادات والصقه، وبعدها جرّب تاني.'
              : 'افتح الإعدادات والصق Client ID من Google Cloud، وبعدها جرّب تاني.',
            bar: false,
            actions: [
              { label: 'افتح الإعدادات', primary: true, onClick: function () { modalClose(); view = 'settings'; render(); } },
              { label: 'تمام', onClick: modalClose }
            ]
          });
        } else {
          var msg = tr((res && res.error) || 'حصل خطأ');
          if (res && res.formId) {
            if (!/[.!?]\s*$/.test(msg)) msg += '.';
            msg += ' ' + tr('اتعمل فورم مسودة على جوجل وما اكتملش. جرّب تاني وهنكمّل على نفس الفورم بدل ما نعمل واحد جديد.');
          }
          modalOpen({ title: tr('ماحصلش'), text: msg, bar: false, actions: [{ label: 'تمام', primary: true, onClick: modalClose }] });
        }
        return;
      }
      rec.google = {
        formId: res.formId, responderUrl: res.responderUrl, editUrl: res.editUrl,
        items: res.items, createdAt: nowISO()
      };
      saveNow();
      render();
      modalOpen({
        title: 'الفورم جاهز على جوجل',
        text: res.responderUrl + ' — الفورم مقفول لحد ما تنشره من جوجل.',
        bar: false,
        actions: [
          { label: 'افتح في جوجل', primary: true, onClick: function () { api.gform.openLink(res.editUrl); } },
          { label: 'انسخ اللينك', onClick: function () { toast(copyText(res.responderUrl) ? 'اتنسخ اللينك' : 'مش قادر أنسخ'); } },
          { label: 'تمام', onClick: modalClose }
        ]
      });
    }).catch(function (e) {
      modalClose();
      modalOpen({ title: 'ماحصلش', text: (e && e.message) || 'حصل خطأ', actions: [{ label: 'تمام', primary: true, onClick: modalClose }] });
    });
  }

  function connectGoogle() {
    modalOpen({ title: 'بنربط جوجل…', text: 'افتح المتصفح وسجّل دخول، وبعدها ارجع للبرنامج.', bar: false, actions: [] });
    api.gform.signIn().then(function (res) {
      modalClose();
      if (res && res.ok) {
        googleStatus = res.status || googleStatus;
        toast('اتربط جوجل' + (googleStatus.email ? ': ' + googleStatus.email : ''));
      } else {
        toast((res && res.error) || 'ماحصلش الربط');
      }
      render();
    });
  }

  function brandCard() {
    var card = el('div', { class: 'card' });
    card.appendChild(el('h2', { text: 'بيانات البراند' }));
    card.appendChild(el('p', { class: 'hint', text: 'التليفون والوصف دول اللي بيتكتبوا في أول الفورم اللي بيتبعت للعميل.' }));

    var phoneInp = el('input', {
      type: 'tel', placeholder: 'تليفون البراند',
      style: 'width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-top:10px'
    });
    phoneInp.value = appSettings.brandPhone || '';
    var brandTimer = null;
    function saveBrand() {
      appSettings.brandPhone = phoneInp.value;
      appSettings.formIntro = introInp.value;
      clearTimeout(brandTimer);
      brandTimer = setTimeout(function () {
        api.setSettings({ brandPhone: phoneInp.value, formIntro: introInp.value });
      }, 400);
    }
    phoneInp.addEventListener('input', saveBrand);
    card.appendChild(phoneInp);

    var introInp = el('textarea', {
      placeholder: 'سطر قصير بيظهر للعميل تحت اسم راكزا (اختياري)',
      style: 'width:100%;min-height:64px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-top:10px;font-family:inherit;font-size:14px'
    });
    introInp.value = appSettings.formIntro || '';
    introInp.addEventListener('input', saveBrand);
    card.appendChild(introInp);

    var pageInp = el('input', {
      type: 'number', min: '2', max: '10', step: '1',
      style: 'width:120px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-top:10px'
    });
    pageInp.value = String(appSettings.pageSize || 5);
    pageInp.addEventListener('change', function () {
      appSettings.pageSize = Math.max(2, Math.min(10, parseInt(pageInp.value, 10) || 5));
      api.setSettings({ pageSize: appSettings.pageSize });
    });
    card.appendChild(el('p', { class: 'hint', text: 'عدد الأسئلة في كل صفحة من صفحات الفورم. أقل رقم = صفحات أقل ودوس Next أقل.', style: 'margin-top:14px' }));
    card.appendChild(pageInp);

    var preview = el('textarea', {
      readonly: true, rows: '3',
      style: 'width:100%;padding:10px 12px;border:1px dashed var(--line);border-radius:10px;margin-top:10px;font-family:inherit;font-size:13px;color:#5b6675;background:#f8fafc'
    });
    preview.value = formDescription();
    card.appendChild(preview);

    card.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [
      el('button', {
        class: 'btn btn-primary', type: 'button',
        onclick: function () {
          appSettings.brandPhone = phoneInp.value;
          appSettings.formIntro = introInp.value;
          api.setSettings({ brandPhone: phoneInp.value, formIntro: introInp.value, pageSize: appSettings.pageSize });
          toast('اتحفظت بيانات البراند');
          render();
        }
      }, [document.createTextNode('حفظ بيانات البراند')])
    ]));
    return card;
  }

  function googleSettingsCard() {
    var card = el('div', { class: 'card' });
    card.appendChild(el('h2', { text: 'جوجل فورم' }));
    card.appendChild(el('p', { class: 'hint', text: googleStatus.signedIn
      ? 'متوصل بحساب ' + (googleStatus.email || 'جوجل') + '. البرنامج بيكلّم جوجل بس لما تحوّل فورم.'
      : 'مش متوصل. الربط مرة واحدة، والبرنامج بيكلّم جوجل بس لما تحوّل فورم.' }));

    var idInp = el('input', {
      type: 'text', placeholder: 'Client ID من Google Cloud',
      style: 'width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-top:10px;font-family:ui-monospace,monospace;font-size:12px;direction:ltr'
    });
    idInp.value = googleStatus.clientIdValue || '';
    card.appendChild(idInp);

    var secInp = el('input', {
      type: 'password', placeholder: googleStatus.hasSecret ? 'Client secret محفوظ — سيبه فاضي عشان يفضل زي ما هو' : 'Client secret (اختياري)',
      style: 'width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;margin-top:8px;font-family:ui-monospace,monospace;font-size:12px;direction:ltr'
    });
    card.appendChild(secInp);

    var row = el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' });
    row.appendChild(el('button', {
      class: 'btn', type: 'button',
      onclick: function () {
        var secret = (secInp.value || '').trim();
        var chain = api.gform.setClientId(idInp.value);
        if (secret) chain = chain.then(function () { return api.gform.setSecret(secret); });
        chain.then(function (st) {
          googleStatus = st || googleStatus;
          toast(googleStatus.clientId ? 'اتحفظت بيانات جوجل' : 'اتمسح الـ Client ID');
          render();
        });
      }
    }, [document.createTextNode('حفظ بيانات جوجل')]));

    if (googleStatus.signedIn) {
      row.appendChild(el('button', {
        class: 'btn', type: 'button',
        onclick: function () {
          api.gform.signOut().then(function (st) {
            googleStatus = st || googleStatus;
            toast('اتفصل الربط');
            render();
          });
        }
      }, [document.createTextNode('افصل الربط')]));
    } else {
      row.appendChild(el('button', { class: 'btn btn-primary', type: 'button', onclick: connectGoogle }, [document.createTextNode('اربط جوجل')]));
    }
    card.appendChild(row);
    card.appendChild(el('p', { class: 'hint', text: 'الإعداد مرة واحدة: مشروع في Google Cloud، تفعيل Forms API، و OAuth client نوعه Desktop app. بعدها الصق الـ Client ID هنا واربط.' }));
    card.appendChild(el('p', { class: 'hint', text: 'الـ Client secret اختياري، ولو جوجل طلبته الصقه في الخانة التانية. بيتخزن مشفّر على الجهاز ومش بيتكتب في اللوج.' }));
    return card;
  }

  /* ---------------- تصدير ونسخ احتياطي ---------------- */
  function doBackup() {
    saveNow().then(function () {
      var payload = JSON.stringify(Object.assign({}, state, { purposes: (window.RAKZA_PURPOSES || null) }), null, 2);
      api.saveBackup(payload, '.json').then(function (r) {
        if (r && r.ok) toast('اتحفظت النسخة: ' + r.path);
      });
    });
  }

  function doRestore() {
    api.openBackup().then(function (r) {
      if (!r || r.canceled) return;
      if (r.error) { toast('مش قادر أقرا الملف'); return; }
      try {
        var parsed = JSON.parse(r.text);
        state = normalise(parsed);        if (window.RakzaTraining) RakzaTraining.setBook(state.book || null);
        saveNow();
        currentId = state.clients.length ? state.clients[state.clients.length - 1].id : null;
        view = 'home';
        render();
        toast('اترجع النسخة');
      } catch (e) { toast('الملف مش نسخة صالحة'); }
    });
  }

  function exportClientJson(rec) {
    var payload = {
      client: rec,
      analysis: Engine.analyzeClient(rec, template()),
      stage2: Engine.designStage2(rec, template()),
      exportedAt: nowISO()
    };
    api.saveBackup(JSON.stringify(payload, null, 2), '.json').then(function (r) {
      if (r && r.ok) toast('اتصدّر: ' + r.path);
    });
  }

  function importBook() {
    api.openBackup().then(function (r) {
      if (!r || r.canceled) return;
      if (r.error) { toast('مش قادر أقرا الملف'); return; }
      var parsed;
      try { parsed = JSON.parse(r.text); } catch (e) { toast('الملف مش JSON صالح'); return; }
      var v = window.RakzaTraining ? RakzaTraining.validateBook(parsed) : { ok: false, problems: ['طبقة التدريب مش محمّلة'] };
      if (!v.ok) {
        modalOpen({ title: 'الملف فيه مشاكل', text: v.problems.join(' · '), actions: [{ label: 'تمام', primary: true, onClick: modalClose }] });
        return;
      }
      state.book = parsed;
      if (window.RakzaTraining) RakzaTraining.setBook(parsed);
      saveNow();
      render();
      toast('استوردنا ' + ar(v.chapters) + ' فصل');
    });
  }

  function exportAnalysisJson(rec, R) {
    var payload = {
      client: { id: rec.id, name: rec.name, phone: rec.phone, type: rec.type },
      rules: R,
      plan: (window.RakzaTraining && R) ? RakzaTraining.buildPlan(R, rec.answers || {}, planOpts(rec)) : null,
      exportedAt: nowISO()
    };
    api.saveBackup(JSON.stringify(payload, null, 2), '.json').then(function (r) {
      if (r && r.ok) toast('اتصدّر: ' + r.path);
    });
  }

  function csvCell(v) {
    var s = Array.isArray(v) ? v.join(' | ') : (v === undefined || v === null ? '' : String(v));
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var qs = [];
    (template().sections || []).forEach(function (sec) {
      sec.questions.forEach(function (q) { qs.push(q); });
    });
    var head = ['العميل', 'التليفون', 'النوع', 'الإكمال'].concat(qs.map(function (q) { return q.q; }));
    var lines = [head.map(csvCell).join(',')];
    state.clients.forEach(function (rec) {
      var a = Engine.analyzeClient(rec, template());
      var row = [rec.name || '', rec.phone || '', typeName(rec.type), a.completion + '%'];  // CSV keeps latin digits
      qs.forEach(function (q) { row.push(rec.answers[q.id]); });
      lines.push(row.map(csvCell).join(','));
    });
    api.saveBackup('\ufeff' + lines.join('\r\n'), '.csv').then(function (r) {
      if (r && r.ok) toast('اتصدّر: ' + r.path);
    });
  }

  /* ---------------- بدء التشغيل ---------------- */
  async function init() {
    mainEl = document.getElementById('main');
    modalEl = document.getElementById('modal');
    modalTitle = document.getElementById('modal-title');
    modalText = document.getElementById('modal-text');
    modalBarWrap = document.getElementById('modal-bar-wrap');
    modalBar = document.getElementById('modal-bar');
    modalActions = document.getElementById('modal-actions');

    document.getElementById('btn-home').addEventListener('click', function () { view = 'home'; render(); });
    document.getElementById('btn-settings').addEventListener('click', function () { view = 'settings'; render(); });
    var lbBtn = document.getElementById('btn-library');
    if (lbBtn) lbBtn.addEventListener('click', function () { view = 'library'; render(); });

    if (api.llm && api.llm.onProgress) {
      api.llm.onProgress(function (p) {
        if (p && p.what) llmWhat = p.what;
        llmProgress = p && typeof p.pct === 'number' ? p.pct : Math.min(99, Math.round(((p && p.received) || 0) / Math.max(1, (p && p.total) || 1) * 100));
        if (view === 'library') render();
      });
    }
    llmRefresh();

    if (api.harvest && api.harvest.onPapers) {
      api.harvest.onPapers(function (payload) { hvScreenPapers(payload); });
    }

    api.onProgress(function (p) {
      if (!p) return;
      if (p.phase === 'download' && p.total) {
        modalBar_(Math.round(p.received / p.total * 100));
        modalText.textContent = 'بيتنزّل: ' + humanSize(p.received) + ' من ' + humanSize(p.total);
      } else if (p.phase === 'transcribe') {
        modalBar_(Math.max(5, p.pct || 0));
      }
    });

    try {
      var loaded = await api.loadState();
      if (loaded) state = normalise(loaded);
      if (window.RakzaTraining) RakzaTraining.setBook(state.book || null);
    } catch (e) {}
    try { appSettings = await api.getSettings(); } catch (e) {}
    if (appSettings && appSettings.bands && window.RakzaEngine) RakzaEngine.setBandOverrides(appSettings.bands);
    if (!appSettings) appSettings = { model: 'medium', models: [], dataDir: '', brandPhone: DEFAULT_BRAND_PHONE, formIntro: '' };
    // رقم البراند معروف ومتأكد منه، بنحطه جاهز وبيتعدل من الإعدادات
    if (!(appSettings.brandPhone || '').trim()) appSettings.brandPhone = DEFAULT_BRAND_PHONE;
    if (!(Number(appSettings.pageSize) > 0)) appSettings.pageSize = 5;
    try { googleStatus = await api.gform.status(); } catch (e) {}
    try { packInfo = await api.pack.info(); } catch (e) { packInfo = null; }
    try {
      var ust = await api.update.status();
      if (ust && ust.status === 'rollback') toast('التحديث الأخير مرجعش صح، فرجّعنا النسخة اللي قبله والبرنامج شغال زي ما كان.');
      else if (ust && ust.status === 'ok') toast('اتحدّث البرنامج لآخر نسخة.');
    } catch (e) {}
    hvPushConfig();
    render();
    updCheck(false);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
