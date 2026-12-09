/* راكزا — أداة التشخيص. محلية بالكامل: مفيش نت، مفيش مكتبات خارجية، مفيش أي بيانات بتطلع من الجهاز.
   الفورم كله اختيارات ومقاييس؛ الحقلين المكتوبين بس: اسم العميل وتليفونه. */
(function () {
  'use strict';

  var STORAGE_KEY = 'rakza.tool.v2';

  /* ---------------- أدوات ---------------- */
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
    toast._t = setTimeout(function () { t.className = 'toast'; }, 2400);
  }
  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }
  function slug(s) { return String(s || 'عميل').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 50); }
  function isEmpty(v) { return v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length); }

  /* ---------------- الحالة ---------------- */
  var storageOK = true;
  var memoryState = null;

  function defaultLibrary() {
    return RakzaEngine.BANK.map(function (q) {
      return { id: q.id, dim: q.dim, type: q.type, q: q.q, options: q.options || [], low: q.low, high: q.high, kw: q.kw || [], why: q.why || '', source: q.source || null, uses: 0, builtin: true };
    });
  }

  function freshState() {
    return { version: 2, library: defaultLibrary(), clients: [], template: null, design: { text: '', type: '', learner: true, last: null } };
  }

  function normalise(s) {
    var out = freshState();
    if (!s || typeof s !== 'object') return out;
    if (Array.isArray(s.library) && s.library.length) out.library = s.library;
    if (Array.isArray(s.clients)) {
      out.clients = s.clients.map(function (c) {
        return {
          id: c.id || uid('client'), name: c.name || '', phone: c.phone || '',
          type: c.type || '', answers: c.answers || {}, createdAt: c.createdAt || nowISO(), updatedAt: c.updatedAt || nowISO()
        };
      });
    }
    if (s.template && s.template.sections) out.template = s.template;
    if (s.design && typeof s.design === 'object') {
      out.design = { text: s.design.text || '', type: s.design.type || '', learner: s.design.learner !== false, last: s.design.last || null };
    }
    return out;
  }

  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { storageOK = false; }
    if (!storageOK) { memoryState = memoryState || freshState(); return memoryState; }
    if (!raw) { var s = freshState(); persist(s); return s; }
    try { return normalise(JSON.parse(raw)); }
    catch (e) {
      try { window.localStorage.setItem(STORAGE_KEY + '.broken.' + Date.now(), raw); } catch (e2) {}
      var s2 = freshState(); persist(s2); return s2;
    }
  }

  function persist(s) {
    if (!storageOK) { memoryState = s; return; }
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); }
    catch (e) { storageOK = false; memoryState = s; }
  }

  var state = load();
  var currentId = null;
  var view = 'form';
  var viewEl = null;
  var searchTerm = '';
  var saveTimer = null;

  function saveState() { persist(state); }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveState, 300); }
  function current() {
    for (var i = 0; i < state.clients.length; i++) if (state.clients[i].id === currentId) return state.clients[i];
    return null;
  }
  function template() { return state.template || { sections: [] }; }
  function allQuestions() {
    var out = [];
    template().sections.forEach(function (s) { s.questions.forEach(function (q) { out.push(q); }); });
    return out;
  }
  function progressOf(rec) {
    var req = 0, done = 0;
    allQuestions().forEach(function (q) {
      if (!q.required) return;
      req++;
      if (!isEmpty(rec.answers[q.id])) done++;
    });
    return { req: req, done: done };
  }

  /* ---------------- الشريط الجانبي ---------------- */
  function renderSidebar() {
    var list = document.getElementById('client-list');
    list.textContent = '';
    var items = state.clients.slice().sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
    if (searchTerm.trim()) {
      var t = searchTerm.trim().toLowerCase();
      items = items.filter(function (c) { return ((c.name || '') + ' ' + (c.phone || '')).toLowerCase().indexOf(t) !== -1; });
    }
    if (!items.length) {
      list.appendChild(el('div', { class: 'empty-list', text: state.clients.length ? 'مفيش نتيجة بالاسم ده.' : 'مفيش عملاء لسه.' }));
    }
    items.forEach(function (c) {
      var p = progressOf(c);
      var full = p.req > 0 && p.done === p.req;
      list.appendChild(el('button', {
        class: 'client-item' + (c.id === currentId ? ' active' : ''), type: 'button',
        onclick: function () { currentId = c.id; view = 'form'; render(); }
      }, [
        el('div', { class: 'name', text: c.name || 'عميل بدون اسم' }),
        el('div', { class: 'meta', text: (full ? 'مكتمل' : p.done + '/' + p.req) + ' · ' + fmtDate(c.updatedAt) })
      ]));
    });
    var note = document.getElementById('storage-note');
    if (!note) return;
    if (!storageOK) { note.className = 'storage-note warn'; note.textContent = 'المتصفح مش بيسمح بالحفظ. صدّر نسخة قبل ما تقفل.'; }
    else { note.className = 'storage-note'; note.textContent = 'البيانات على الجهاز ده بس. صدّر نسخة احتياطية كل فترة.'; }
  }

  /* ---------------- رسم الفورم ---------------- */
  var TABS = [['form', 'الفورم'], ['design', 'تصميم الفورم'], ['analytics', 'التحليل'], ['stage2', 'المرحلة التانية'], ['library', 'المكتبة']];

  function tabsNode() {
    var nav = el('nav', { class: 'tabs' });
    TABS.forEach(function (t) {
      nav.appendChild(el('button', {
        class: 'tab' + (view === t[0] ? ' on' : ''), type: 'button', dataset: { view: t[0] },
        onclick: function () { view = t[0]; render(); }
      }, [document.createTextNode(t[1])]));
    });
    return nav;
  }

  function render() {
    renderSidebar();
    var main = document.getElementById('main');
    main.textContent = '';
    main.appendChild(tabsNode());
    viewEl = el('div', { class: 'view' });
    main.appendChild(viewEl);
    if (view === 'design') { renderDesign(); return; }
    if (view === 'analytics') { renderAnalytics(); return; }
    if (view === 'stage2') { renderStage2(); return; }
    if (view === 'library') { renderLibrary(); return; }
    if (current()) renderForm(); else renderEmpty();
  }

  function renderEmpty() {
    viewEl.appendChild(el('div', { class: 'empty-state' }, [
      el('h1', { text: 'ابدأ من تصميم الفورم' }),
      el('p', { text: 'حط نص الفويس نوت بتاعك عن العميل، والأداة تصمم الفورم بالأوزان، وبعدها تراجعه قبل ما يتبعت. كل الأسئلة اختيارات ومقاييس.' }),
      el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { view = 'design'; render(); }, text: 'تصميم الفورم' }),
      el('button', { class: 'btn', type: 'button', style: 'margin-inline-start:8px', onclick: newClient, text: '+ عميل جديد' })
    ]));
  }

  function questionControl(rec, q) {
    var wrap = el('div', { class: 'q', dataset: { qid: q.id } });
    wrap.appendChild(el('label', { class: 'q-label' }, [q.q, q.required ? el('span', { class: 'req', text: ' *' }) : null]));
    if (q.help) wrap.appendChild(el('p', { class: 'q-help', text: q.help }));

    var value = rec.answers[q.id];

    if (q.type === 'text') {
      var inp = el('input', { type: q.id === 'client_phone' ? 'tel' : 'text', placeholder: q.id === 'client_phone' ? '01xxxxxxxxx' : 'الاسم' });
      inp.value = value || '';
      inp.addEventListener('input', function () {
        rec.answers[q.id] = inp.value;
        if (q.id === 'client_name') { rec.name = inp.value; renderSidebar(); }
        if (q.id === 'client_phone') rec.phone = inp.value;
        rec.updatedAt = nowISO(); scheduleSave(); updateProgress(rec);
      });
      wrap.appendChild(inp);
      return wrap;
    }

    if (q.type === 'scale') {
      var box = el('div', { class: 'scale' });
      var labels = el('div', { class: 'scale-labels' }, [
        el('span', { text: q.low || '١' }), el('span', { text: q.high || '٥' })
      ]);
      var row = el('div', { class: 'scale-row' });
      [1, 2, 3, 4, 5].forEach(function (n) {
        var b = el('button', { class: 'scale-btn' + (String(value) === String(n) ? ' on' : ''), type: 'button', text: String(n) });
        b.addEventListener('click', function () {
          rec.answers[q.id] = n;
          Array.prototype.forEach.call(row.children, function (c) { c.className = 'scale-btn'; });
          b.className = 'scale-btn on';
          rec.updatedAt = nowISO(); saveState(); updateProgress(rec); renderSidebar();
        });
        row.appendChild(b);
      });
      box.appendChild(row);
      box.appendChild(labels);
      wrap.appendChild(box);
      return wrap;
    }

    var chips = el('div', { class: 'chips' });
    (q.options || []).forEach(function (opt) {
      var id = q.id + '--' + String(opt).replace(/[^\w\u0621-\u064A]/g, '').slice(0, 20);
      var multi = q.type === 'multi';
      var arr = Array.isArray(value) ? value.slice() : [];
      var input = el('input', { type: multi ? 'checkbox' : 'radio', name: q.id, id: id, value: opt });
      if (multi ? arr.indexOf(opt) !== -1 : String(value) === String(opt)) input.checked = true;
      var lab = el('label', { class: 'chip-opt' + (input.checked ? ' on' : ''), for: id }, [input, document.createTextNode(opt)]);
      input.addEventListener('change', function () {
        if (multi) {
          if (input.checked) { if (arr.indexOf(opt) === -1) arr.push(opt); }
          else { var i = arr.indexOf(opt); if (i !== -1) arr.splice(i, 1); }
          lab.className = 'chip-opt' + (input.checked ? ' on' : '');
          rec.answers[q.id] = arr.slice();
        } else {
          rec.answers[q.id] = opt;
          Array.prototype.forEach.call(chips.children, function (c) { c.className = 'chip-opt'; });
          lab.className = 'chip-opt on';
        }
        rec.updatedAt = nowISO(); saveState(); updateProgress(rec); renderSidebar();
      });
      chips.appendChild(lab);
    });
    wrap.appendChild(chips);
    return wrap;
  }

  function renderForm() {
    var rec = current();
    var main = viewEl;
    if (!rec) { renderEmpty(); return; }
    var p = progressOf(rec);
    var full = p.req > 0 && p.done === p.req;

    main.appendChild(el('div', { class: 'record-head' }, [
      el('div', { class: 'record-title' }, [
        el('input', { type: 'text', value: rec.name || '', placeholder: 'اسم العميل', oninput: function (e) {
          rec.name = e.target.value; rec.answers['client_name'] = e.target.value; rec.updatedAt = nowISO(); scheduleSave(); renderSidebar();
        } }),
        el('div', { class: 'record-sub', text: 'آخر تحديث: ' + fmtDate(rec.updatedAt) })
      ]),
      el('div', { class: 'record-actions' }, [
        el('span', { class: 'chip' + (full ? ' done' : ''), text: full ? 'مكتمل' : p.done + ' من ' + p.req }),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { view = 'stage2'; render(); }, text: 'أسئلة المرحلة التانية' }),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { window.print(); }, text: 'طباعة / PDF' }),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { exportRecord(rec); }, text: 'تصدير' }),
        el('button', { class: 'btn btn-sm btn-danger', type: 'button', onclick: function () { removeClient(rec); }, text: 'حذف' })
      ])
    ]));

    var bar = el('i');
    main.appendChild(el('div', { class: 'progress-wrap' }, [
      el('div', { class: 'progress' }, [bar]),
      el('div', { class: 'progress-label', text: p.done + ' من ' + p.req + ' سؤال مطلوب' })
    ]));
    bar.style.width = (p.req ? Math.round(p.done / p.req * 100) : 0) + '%';

    template().sections.forEach(function (sec) {
      var card = el('div', { class: 'section' }, [el('h2', { text: sec.title })]);
      if (sec.hint) card.appendChild(el('p', { class: 'section-hint', text: sec.hint }));
      sec.questions.forEach(function (q) { card.appendChild(questionControl(rec, q)); });
      main.appendChild(card);
    });
  }

  function updateProgress(rec) {
    var p = progressOf(rec);
    var bar = document.querySelector('.progress > i');
    var label = document.querySelector('.progress-label');
    var chip = document.querySelector('.record-actions .chip');
    if (bar) bar.style.width = (p.req ? Math.round(p.done / p.req * 100) : 0) + '%';
    if (label) label.textContent = p.done + ' من ' + p.req + ' سؤال مطلوب';
    if (chip) { var full = p.req > 0 && p.done === p.req; chip.className = 'chip' + (full ? ' done' : ''); chip.textContent = full ? 'مكتمل' : p.done + ' من ' + p.req; }
  }

  function newClient() {
    var rec = { id: uid('client'), name: '', phone: '', type: '', answers: {}, createdAt: nowISO(), updatedAt: nowISO() };
    state.clients.push(rec);
    currentId = rec.id; view = 'form'; saveState(); render();
    var t = document.querySelector('.record-title input');
    if (t) t.focus();
  }

  function removeClient(rec) {
    if (!window.confirm('تحذف العميل «' + (rec.name || 'بدون اسم') + '»؟ الحذف نهائي من الجهاز.')) return;
    state.clients = state.clients.filter(function (c) { return c.id !== rec.id; });
    currentId = state.clients.length ? state.clients[0].id : null;
    saveState(); render(); toast('اتحذف');
  }

  /* ---------------- تصميم الفورم ---------------- */
  function renderDesign() {
    var main = viewEl;
    var d = state.design || (state.design = { text: '', type: '', learner: true, last: null });

    main.appendChild(el('div', { class: 'record-head' }, [
      el('div', { class: 'record-title' }, [
        el('h1', { style: 'font-size:20px;margin:0', text: 'تصميم الفورم من الفويس نوت' }),
        el('div', { class: 'record-sub', text: 'نص الفويس نوت بينزل هنا، والأداة تختار الأسئلة بالأوزان من المكتبة.' })
      ]),
      el('div', { class: 'record-actions' }, [
        el('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: runDesign, text: 'صمّم' }),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { d.text = ''; d.last = null; saveState(); render(); }, text: 'امسح' })
      ])
    ]));

    main.appendChild(el('div', { class: 'editor-note' }, [
      document.createTextNode('التحويل من صوت لنص بيحصل على جهازك (faster-whisper). حط النص هنا أو استورد ملف .txt، وبعدها راجع الفورم قبل ما يتبعت.')
    ]));

    var ta = el('textarea', { class: 'design-input', placeholder: 'نص الفويس نوت: العميل عنده ٦ مندوبين، بيبيع مضخات، المشكلة إن المندوب بيسيب العميل بعد عرض السعر…' });
    ta.value = d.text || '';
    ta.addEventListener('input', function () { d.text = ta.value; scheduleSave(); });
    main.appendChild(ta);

    var fileInput = el('input', { type: 'file', accept: '.txt,text/plain', hidden: true });
    fileInput.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { d.text = String(r.result || ''); saveState(); render(); toast('اتقرا الملف'); };
      r.readAsText(f, 'utf-8');
    });
    main.appendChild(fileInput);

    var types = RakzaLib.TYPES;
    var typeRow = el('div', { class: 'field-row' }, [
      el('span', { class: 'field-label', text: 'نوع العميل:' }),
      el('button', { class: 'pill' + (d.type === '' ? ' on' : ''), type: 'button', onclick: function () { d.type = ''; saveState(); render(); }, text: 'تلقائي' })
    ]);
    types.forEach(function (t) {
      typeRow.appendChild(el('button', {
        class: 'pill' + (d.type === t.id ? ' on' : ''), type: 'button',
        onclick: function () { d.type = t.id; saveState(); render(); }, text: t.name
      }));
    });
    main.appendChild(typeRow);

    main.appendChild(el('div', { class: 'field-row' }, [
      el('span', { class: 'field-label', text: 'تشخيص المتدرب:' }),
      el('button', { class: 'pill' + (d.learner ? ' on' : ''), type: 'button', onclick: function () { d.learner = !d.learner; saveState(); render(); }, text: d.learner ? 'مضمّن' : 'مش مضمّن' }),
      el('span', { class: 'field-hint', text: 'أسئلة المتدرب مبنية على مكتبة التعلّم (١٢ قياس).' })
    ]));

    if (!d.last) return;
    var sig = d.last.signals || {};
    var auto = RakzaLib.classifyClient(d.text, null);
    main.appendChild(el('div', { class: 'section' }, [
      el('h2', { text: 'إشارات النص' }),
      el('div', { class: 'chips', style: 'margin:8px 0' }, (sig.keywords || []).slice(0, 10).map(function (k) {
        return el('span', { class: 'chip', text: k.word + ' ×' + k.count });
      })),
      el('div', { class: 'field-hint', text: 'نوع العميل المتوقع من النص: ' + (RakzaLib.TYPE_BY_ID[auto.type] ? RakzaLib.TYPE_BY_ID[auto.type].name : auto.type) + (d.type ? ' (إنت محدد: ' + (RakzaLib.TYPE_BY_ID[d.type] ? RakzaLib.TYPE_BY_ID[d.type].name : d.type) + ')' : '') })
    ]));

    var audit = RakzaLib.auditForm(d.last.template);
    main.appendChild(el('div', { class: 'section' }, [
      el('h2', { text: 'جودة الأسئلة: ' + audit.score + ' / ١٠٠' }),
      el('p', { class: 'section-hint', text: audit.total + ' سؤال · ' + audit.issues.length + ' ملاحظة. كل ملاحظة مربوطة بقاعدة ومصدرها.' }),
      audit.issues.length ? el('ul', { class: 'flags' }, audit.issues.slice(0, 10).map(function (it) {
        return el('li', { class: 'sev-' + it.issue.severity }, [
          el('strong', { text: it.issue.name + ': ' }),
          document.createTextNode(it.issue.hint + ' '),
          el('span', { class: 'src', text: RakzaLib.src(it.issue.source) })
        ]);
      })) : el('p', { class: 'section-hint', text: 'مفيش ملاحظات على الصياغة.' })
    ]));

    var tpl = d.last.template;
    var count = 0;
    tpl.sections.forEach(function (s) { count += s.questions.length; });

    main.appendChild(el('div', { class: 'record-head', style: 'margin-top:8px' }, [
      el('div', { class: 'record-title' }, [
        el('h2', { style: 'font-size:17px;margin:0', text: 'المعاينة: ' + count + ' سؤال في ' + tpl.sections.length + ' أقسام' }),
        el('div', { class: 'record-sub', text: 'دي نفس الشاشة اللي العميل هيشوفها. عدّل قبل الاعتماد.' })
      ]),
      el('div', { class: 'record-actions' }, [
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { fixAll(); }, text: 'صلّح الصياغة' }),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { exportClientForm(); }, text: 'فورم للعميل (HTML)' }),
        el('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: function () { approveForm(); }, text: 'اعتمد وابدأ' })
      ])
    ]));

    tpl.sections.forEach(function (sec) {
      var card = el('div', { class: 'section' }, [el('h2', { text: sec.title })]);
      if (sec.hint) card.appendChild(el('p', { class: 'section-hint', text: sec.hint }));
      sec.questions.forEach(function (q, qi) {
        var row = el('div', { class: 'gen-row' }, [
          el('input', { type: 'text', class: 'gen-q', value: q.q, oninput: function (e) { q.q = e.target.value; saveState(); } }),
          el('span', { class: 'tag', text: q.type === 'scale' ? 'مقياس' : q.type === 'multi' ? 'متعدد' : q.type === 'text' ? 'كتابة' : 'اختيار' }),
          el('button', { class: 'icon-btn danger', type: 'button', title: 'امسح', onclick: function () { sec.questions.splice(qi, 1); saveState(); render(); }, text: '✕' })
        ]);
        card.appendChild(row);
        if (q.options && q.options.length) {
          card.appendChild(el('div', { class: 'q-help', text: q.options.join(' · ') }));
        }
        if (q.why) card.appendChild(el('div', { class: 'q-help', text: 'ليه: ' + q.why + (q.source ? ' — ' + RakzaLib.src(q.source) : '') }));
      });
      main.appendChild(card);
    });
  }

  function runDesign() {
    var d = state.design;
    var text = (d.text || '').trim();
    if (text.length < 30) { toast('النص قصير، محتاج كلام أكتر عن العميل'); return; }
    var typeId = d.type || RakzaLib.classifyClient(text, null).type;
    var out = RakzaEngine.designForm(text, { clientType: typeId, learner: d.learner !== false, library: state.library, perDimension: 2 });
    d.last = out;
    d.type = typeId;
    saveState();
    render();
    toast('الفورم اتولّد');
  }

  function fixAll() {
    var d = state.design;
    if (!d || !d.last) return;
    var changed = 0;
    d.last.template.sections.forEach(function (s) {
      s.questions.forEach(function (q) {
        if (q.type === 'text') return;
        var fixed = RakzaLib.fixQuestion(q.q);
        if (fixed && fixed !== q.q) { q.q = fixed; changed++; }
      });
    });
    saveState(); render();
    toast(changed ? 'اتصلّح ' + changed + ' سؤال' : 'مفيش حاجة محتاجة تصليح');
  }

  function approveForm() {
    var d = state.design;
    if (!d || !d.last) return;
    state.template = clone(d.last.template);
    // المكتبة بتكبر: كل سؤال مستخدم بياخد استخدام
    var byId = {};
    state.library.forEach(function (q) { byId[q.id] = q; });
    state.template.sections.forEach(function (s) {
      s.questions.forEach(function (q) {
        if (byId[q.id]) byId[q.id].uses = (byId[q.id].uses || 0) + 1;
        else if (q.id.indexOf('q_') === 0) {
          state.library.push({ id: q.id, dim: 'custom', type: q.type, q: q.q, options: q.options || [], kw: RakzaEngine.topKeywords(q.q, 4).map(function (k) { return k.word; }), why: q.why || '', source: q.source || null, uses: 1, builtin: false });
        }
      });
    });
    saveState();
    if (!current()) newClient(); else { view = 'form'; render(); }
    toast('الفورم اتعتمد');
  }

  /* ---------------- تصدير ---------------- */
  function exportRecord(rec) {
    download('rakza-' + slug(rec.name) + '-' + nowISO().slice(0, 10) + '.json',
      JSON.stringify({ tool: 'rakza', version: 2, exportedAt: nowISO(), client: rec, template: template() }, null, 2));
    toast('اتصدّر');
  }

  function csvCell(v) {
    var s = Array.isArray(v) ? v.join(' | ') : String(v === undefined || v === null ? '' : v);
    return '"' + s.replace(/\r?\n/g, ' ').replace(/"/g, '""') + '"';
  }

  function exportAllCSV() {
    if (!state.clients.length) { toast('مفيش عملاء'); return; }
    var qs = allQuestions();
    var rows = [['اسم العميل', 'التليفون', 'آخر تحديث'].concat(qs.map(function (q) { return q.q; })).map(csvCell).join(',')];
    state.clients.forEach(function (c) {
      rows.push([c.name || '', c.phone || '', fmtDate(c.updatedAt)].concat(qs.map(function (q) { return csvCell(c.answers[q.id]); })).join(','));
    });
    download('rakza-clients-' + nowISO().slice(0, 10) + '.csv', '\ufeff' + rows.join('\r\n'), 'text/csv;charset=utf-8');
    toast('اتصدّر');
  }

  function backupAll() {
    download('rakza-backup-' + nowISO().slice(0, 10) + '.json',
      JSON.stringify({ tool: 'rakza', version: 2, exportedAt: nowISO(), state: state }, null, 2));
    toast('اتعملت نسخة');
  }

  function summaryText(rec) {
    var lines = ['تشخيص راكزا', 'العميل: ' + (rec.name || 'بدون اسم'), 'التليفون: ' + (rec.phone || '—'), 'التاريخ: ' + fmtDate(rec.updatedAt), ''];
    template().sections.forEach(function (s) {
      var rows = [];
      s.questions.forEach(function (q) {
        var v = rec.answers[q.id];
        if (isEmpty(v)) return;
        rows.push('• ' + q.q + ': ' + (Array.isArray(v) ? v.join(' · ') : v));
      });
      if (rows.length) { lines.push('— ' + s.title + ' —'); lines = lines.concat(rows); lines.push(''); }
    });
    var a = RakzaEngine.analyzeClient(rec, template());
    if (a.flags.length) {
      lines.push('— الإشارات —');
      a.flags.forEach(function (f) { lines.push('• ' + f.text); });
    }
    return lines.join('\n');
  }

  /* فورم مستقل للعميل: ملف HTML واحد، بيفتح من غير نت، والعميل يصدّر إجاباته JSON */
  function exportClientForm() {
    var d = state.design;
    if (!d || !d.last) return;
    var tpl = d.last.template;
    var payload = JSON.stringify(tpl).replace(/</g, '\\u003c');
    var html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>فورم تشخيص</title><style>' +
      'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;background:#f5f6f9;color:#12141a;margin:0;padding:20px;line-height:1.8}' +
      '.wrap{max-width:760px;margin:0 auto}.card{background:#fff;border:1px solid #e3e6ec;border-radius:14px;padding:18px 20px;margin-bottom:14px}' +
      'h1{font-size:20px;margin:0 0 6px}h2{font-size:16px;margin:0 0 8px}.sub{color:#767d8d;font-size:13px;margin-bottom:14px}' +
      '.q{margin-bottom:16px}.lbl{font-weight:600;font-size:14px;margin-bottom:6px}.hint{color:#767d8d;font-size:12px;margin-bottom:6px}' +
      'input[type=text],input[type=tel]{width:100%;padding:9px 12px;border:1px solid #e3e6ec;border-radius:10px;background:#fbfbfd}' +
      '.chips{display:flex;flex-wrap:wrap;gap:8px}.opt{border:1px solid #e3e6ec;border-radius:999px;padding:6px 12px;font-size:13px;background:#fbfbfd;display:inline-flex;gap:6px;align-items:center}' +
      '.opt.on{background:#e6f2ee;border-color:#bfdcd2;color:#0f6b52;font-weight:600}.scale-row{display:flex;gap:6px}.sbtn{width:40px;height:40px;border-radius:10px;border:1px solid #e3e6ec;background:#fbfbfd;font-weight:600}' +
      '.sbtn.on{background:#0f6b52;color:#fff;border-color:#0f6b52}.btn{background:#0f6b52;color:#fff;border:none;border-radius:10px;padding:10px 18px;font-weight:700;font-size:14px}' +
      '.scale-labels{display:flex;justify-content:space-between;font-size:11px;color:#767d8d;max-width:230px}' +
      '</style></head><body><div class="wrap"><div class="card"><h1>فورم تشخيص</h1><div class="sub">جاوب بالاختيار. الحاجة الوحيدة اللي بتتكتب: اسمك وتليفونك.</div>' +
      '<div id="form"></div><button class="btn" id="save">خلاص، صدّر إجاباتي</button></div></div>' +
      '<script>var TPL=' + payload + ';var ANS={};' +
      'var f=document.getElementById("form");' +
      'TPL.sections.forEach(function(s){var c=document.createElement("div");c.className="card";var h=document.createElement("h2");h.textContent=s.title;c.appendChild(h);' +
      's.questions.forEach(function(q){var w=document.createElement("div");w.className="q";var l=document.createElement("div");l.className="lbl";l.textContent=q.q;w.appendChild(l);' +
      'if(q.help){var p=document.createElement("div");p.className="hint";p.textContent=q.help;w.appendChild(p);}' +
      'if(q.type==="text"){var i=document.createElement("input");i.type=q.id==="client_phone"?"tel":"text";i.oninput=function(){ANS[q.id]=i.value;};w.appendChild(i);}' +
      'else if(q.type==="scale"){var r=document.createElement("div");r.className="scale-row";[1,2,3,4,5].forEach(function(n){var b=document.createElement("button");b.className="sbtn";b.textContent=n;b.onclick=function(){ANS[q.id]=n;Array.prototype.forEach.call(r.children,function(x){x.className="sbtn";});b.className="sbtn on";};r.appendChild(b);});w.appendChild(r);' +
      'var lb=document.createElement("div");lb.className="scale-labels";lb.innerHTML="<span>"+(q.low||"")+"</span><span>"+(q.high||"")+"</span>";w.appendChild(lb);}' +
      'else{var ch=document.createElement("div");ch.className="chips";var multi=q.type==="multi";(q.options||[]).forEach(function(o){var lab=document.createElement("label");lab.className="opt";var inp=document.createElement("input");inp.type=multi?"checkbox":"radio";inp.name=q.id;' +
      'inp.onchange=function(){if(multi){var a=ANS[q.id]||[];var k=a.indexOf(o);if(inp.checked){if(k<0)a.push(o);}else if(k>=0)a.splice(k,1);ANS[q.id]=a;}else{ANS[q.id]=o;Array.prototype.forEach.call(ch.children,function(x){x.className="opt";});}lab.className=inp.checked?"opt on":"opt";};' +
      'lab.appendChild(inp);lab.appendChild(document.createTextNode(" "+o));ch.appendChild(lab);});w.appendChild(ch);}c.appendChild(w);});f.appendChild(c);});' +
      'document.getElementById("save").onclick=function(){var b=new Blob([JSON.stringify({tool:"rakza",answers:ANS},null,2)],{type:"application/json"});var u=URL.createObjectURL(b);var a=document.createElement("a");a.href=u;a.download="rakza-answers.json";a.click();};' +
      '<\/script></body></html>';
    download('rakza-form-' + nowISO().slice(0, 10) + '.html', html, 'text/html;charset=utf-8');
    toast('الفورم اتصدّر كملف HTML');
  }

  /* ---------------- التحليل ---------------- */
  var FLAG_NAMES = {
    price_pressure: 'ضغط سعري', no_followup: 'مفيش متابعة', low_win: 'نسبة فوز ضعيفة', turnover: 'دوران في الفريق',
    no_training: 'مفيش تدريب قبل كده', owner_sells: 'المالك بيبيع لوحده', concentration: 'تركيز في عميل واحد',
    no_target: 'مفيش هدف رقمي', no_system: 'مفيش نظام', external_motivation: 'دافع خارجي', no_time: 'مفيش وقت'
  };
  function flagName(c) { return FLAG_NAMES[c] || c; }

  function renderAnalytics() {
    var main = viewEl;
    var all = RakzaEngine.analyzeAll(state.clients, template());
    if (!all.count) {
      main.appendChild(el('div', { class: 'empty-state' }, [el('h1', { text: 'مفيش بيانات لسه' }), el('p', { text: 'التحليل بيبدأ بعد أول عميل.' })]));
      return;
    }
    main.appendChild(el('div', { class: 'record-head' }, [
      el('div', { class: 'record-title' }, [
        el('h1', { style: 'font-size:20px;margin:0', text: 'التحليل' }),
        el('div', { class: 'record-sub', text: all.count + ' عميل · متوسط الإكمال ' + all.averageCompletion + '٪' })
      ])
    ]));

    main.appendChild(el('div', { class: 'stat-grid' }, [
      statCard('العملاء', String(all.count)),
      statCard('متوسط الإكمال', all.averageCompletion + '٪'),
      statCard('أكتر إشارة', all.flags.length ? flagName(all.flags[0].code) + ' (' + all.flags[0].count + ')' : '—'),
      statCard('أضعف سؤال', all.weakestQuestions.length ? all.weakestQuestions[0].label.slice(0, 30) : '—')
    ]));

    main.appendChild(el('div', { class: 'section' }, [
      el('h2', { text: 'الإشارات المتكررة' }),
      all.flags.length ? el('div', { class: 'chips', style: 'margin-top:8px' }, all.flags.map(function (f) {
        return el('span', { class: 'chip', text: flagName(f.code) + ' · ' + f.count });
      })) : el('p', { class: 'section-hint', text: 'مفيش إشارات متكررة.' })
    ]));

    var table = el('table', { class: 'table' }, [el('tr', null, [el('th', { text: 'العميل' }), el('th', { text: 'النوع' }), el('th', { text: 'الإكمال' }), el('th', { text: 'إشارات' }), el('th', { text: '' })])]);
    all.per.forEach(function (p) {
      var typeId = p.client.type || '';
      table.appendChild(el('tr', null, [
        el('td', { text: p.client.name || 'بدون اسم' }),
        el('td', { text: RakzaLib.TYPE_BY_ID[typeId] ? RakzaLib.TYPE_BY_ID[typeId].short : '—' }),
        el('td', { text: p.analysis.completion + '٪' }),
        el('td', { text: String(p.analysis.flags.length) }),
        el('td', null, [el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { currentId = p.client.id; view = 'form'; render(); }, text: 'افتح' })])
      ]));
    });
    main.appendChild(el('div', { class: 'section' }, [el('h2', { text: 'العملاء' }), table]));

    var rec = current();
    if (rec) {
      var a = RakzaEngine.analyzeClient(rec, template());
      main.appendChild(el('div', { class: 'section' }, [
        el('h2', { text: 'تشخيص: ' + (rec.name || 'بدون اسم') }),
        a.flags.length ? el('ul', { class: 'flags' }, a.flags.map(function (f) { return el('li', { class: 'sev-' + f.sev, text: f.text }); })) : el('p', { class: 'section-hint', text: 'مفيش إشارات واضحة.' })
      ]));
    }
  }

  function statCard(label, value) {
    return el('div', { class: 'stat' }, [el('div', { class: 'stat-val', text: value }), el('div', { class: 'stat-label', text: label })]);
  }

  /* ---------------- المرحلة التانية ---------------- */
  function renderStage2() {
    var main = viewEl;
    var rec = current();
    if (!rec) { main.appendChild(el('div', { class: 'empty-state' }, [el('h1', { text: 'اختار عميل الأول' })])); return; }
    var qs = RakzaEngine.designStage2(rec, template());
    var text = 'أسئلة المرحلة التانية (فويس نوت طويل) — ' + (rec.name || '') + '\n\n' + qs.map(function (q) { return q.n + '. ' + q.question; }).join('\n\n');
    main.appendChild(el('div', { class: 'record-head' }, [
      el('div', { class: 'record-title' }, [
        el('h1', { style: 'font-size:20px;margin:0', text: 'أسئلة المرحلة التانية' }),
        el('div', { class: 'record-sub', text: (rec.name || 'بدون اسم') + ' · ' + qs.length + ' سؤال فويس نوت طويل' })
      ]),
      el('div', { class: 'record-actions' }, [
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { copyText(text); }, text: 'نسخ' }),
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () { download('rakza-stage2-' + slug(rec.name) + '.txt', text, 'text/plain;charset=utf-8'); }, text: 'تنزيل' })
      ])
    ]));
    qs.forEach(function (q) {
      main.appendChild(el('div', { class: 'section' }, [
        el('h2', { style: 'font-size:15px', text: q.n + '. ' + q.question }),
        el('p', { class: 'section-hint', style: 'margin:4px 0 0', text: q.why })
      ]));
    });
  }

  function copyText(t) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { toast('اتنسخ'); }, function () { fallbackCopy(t); });
        return;
      }
    } catch (e) {}
    fallbackCopy(t);
  }
  function fallbackCopy(t) {
    var ta = el('textarea', { style: 'position:fixed;top:-1000px' });
    ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('اتنسخ'); } catch (e) { toast('حدد النص يدوي'); }
    ta.remove();
  }

  /* ---------------- المكتبة ---------------- */
  function renderLibrary() {
    var main = viewEl;
    main.appendChild(el('div', { class: 'record-head' }, [
      el('div', { class: 'record-title' }, [
        el('h1', { style: 'font-size:20px;margin:0', text: 'مكتبة الأسئلة' }),
        el('div', { class: 'record-sub', text: state.library.length + ' سؤال. المكتبة بتكبر مع كل سؤال بتضيفه، والأوزان بتتحدث بالاستخدام.' })
      ]),
      el('div', { class: 'record-actions' }, [
        el('button', { class: 'btn btn-sm', type: 'button', onclick: function () {
          download('rakza-library-' + nowISO().slice(0, 10) + '.json', JSON.stringify(state.library, null, 2)); toast('اتصدّرت');
        }, text: 'تصدير المكتبة' })
      ])
    ]));

    main.appendChild(el('div', { class: 'section' }, [
      el('h2', { text: 'ضيف سؤال' }),
      el('p', { class: 'section-hint', text: 'أي سؤال بتضيفه بيتحفظ في المكتبة وبيتوزن على كلام العميل في المرة الجاية.' }),
      (function () {
        var wrap = el('div', {});
        var qIn = el('input', { type: 'text', class: 'gen-q', placeholder: 'نص السؤال', style: 'width:100%;margin-bottom:8px' });
        var kwIn = el('input', { type: 'text', class: 'gen-q', placeholder: 'كلمات بتفعّله، مفصولة بفاصلة', style: 'width:100%;margin-bottom:8px' });
        var optIn = el('input', { type: 'text', class: 'gen-q', placeholder: 'الاختيارات مفصولة بـ | (اختياري)', style: 'width:100%;margin-bottom:8px' });
        var dimSel = el('select', { style: 'padding:8px;border:1px solid #e3e6ec;border-radius:8px;margin-inline-end:8px' });
        RakzaEngine.DIMENSIONS.forEach(function (d) { dimSel.appendChild(el('option', { value: d.id, text: d.name })); });
        var addBtn = el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'ضيف', onclick: function () {
          var q = qIn.value.trim();
          if (!q) { toast('اكتب السؤال'); return; }
          var opts = optIn.value.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
          state.library.push({
            id: uid('custom'), dim: dimSel.value, type: opts.length ? 'choice' : 'scale',
            q: q, options: opts, low: opts.length ? '' : 'قليل', high: opts.length ? '' : 'كثير',
            kw: kwIn.value.split(/[,،]/).map(function (s) { return s.trim(); }).filter(Boolean),
            why: 'سؤال من مكتبتك.', source: null, uses: 0, builtin: false
          });
          saveState(); render(); toast('اتضاف');
        } });
        wrap.appendChild(qIn); wrap.appendChild(kwIn); wrap.appendChild(optIn);
        wrap.appendChild(el('div', { style: 'display:flex;gap:8px;align-items:center' }, [dimSel, addBtn]));
        return wrap;
      })()
    ]));

    RakzaEngine.DIMENSIONS.forEach(function (d) {
      var items = state.library.filter(function (q) { return q.dim === d.id; });
      if (!items.length) return;
      var card = el('div', { class: 'section' }, [el('h2', { text: d.name + ' (' + items.length + ')' })]);
      items.forEach(function (q) {
        card.appendChild(el('div', { class: 'lib-row' }, [
          el('div', { class: 'lib-q', text: q.q }),
          el('span', { class: 'tag', text: q.type === 'scale' ? 'مقياس' : q.type === 'multi' ? 'متعدد' : 'اختيار' }),
          el('span', { class: 'tag', text: 'استُخدم ' + (q.uses || 0) }),
          el('button', { class: 'icon-btn danger', type: 'button', text: '✕', onclick: function () {
            state.library = state.library.filter(function (x) { return x.id !== q.id; }); saveState(); render();
          } })
        ]));
        if (q.why) card.appendChild(el('div', { class: 'q-help', text: q.why + (q.source ? ' — ' + RakzaLib.src(q.source) : '') }));
      });
      main.appendChild(card);
    });

    main.appendChild(el('div', { class: 'section' }, [
      el('h2', { text: 'المبادئ اللي الأوزان مبنية عليها' }),
      el('p', { class: 'section-hint', text: RakzaLib.CRAFT.length + ' قاعدة في صياغة السؤال + ' + RakzaLib.NEURO.length + ' مبدأ من علم الأعصاب والتسويق العصبي، كل واحد بمصدره.' }),
      el('div', { class: 'chips', style: 'margin-top:8px' }, RakzaLib.NEURO.slice(0, 12).map(function (n) {
        return el('span', { class: 'chip', text: n.name });
      }))
    ]));
  }

  /* ---------------- التشغيل ---------------- */
  function init() {
    document.getElementById('btn-new').addEventListener('click', newClient);
    document.getElementById('btn-export-all').addEventListener('click', exportAllCSV);
    document.getElementById('btn-backup').addEventListener('click', backupAll);
    document.getElementById('btn-restore').addEventListener('click', function () { document.getElementById('file-restore').click(); });
    document.getElementById('file-restore').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var data = JSON.parse(String(r.result));
          if (data && data.state && data.state.clients) {
            if (!window.confirm('الملف فيه ' + data.state.clients.length + ' عميل. يستبدل اللي على الجهاز؟')) return;
            state = normalise(data.state); saveState();
            currentId = state.clients.length ? state.clients[0].id : null; render(); toast('اتسترجع');
          } else if (data && data.answers) {
            var rec = { id: uid('client'), name: data.answers.client_name || '', phone: data.answers.client_phone || '', type: '', answers: data.answers, createdAt: nowISO(), updatedAt: nowISO() };
            state.clients.push(rec); currentId = rec.id; saveState(); view = 'form'; render(); toast('اتضاف العميل');
          } else toast('الملف مش معروف');
        } catch (err) { toast('الملف مش JSON صالح'); }
      };
      r.readAsText(f);
      e.target.value = '';
    });
    document.getElementById('search').addEventListener('input', function (e) { searchTerm = e.target.value; renderSidebar(); });
    window.addEventListener('beforeunload', function () { clearTimeout(saveTimer); saveState(); });
    if (state.clients.length) currentId = state.clients[0].id;
    if (!state.template) view = 'design';
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.__rakza = { state: function () { return state; }, summaryText: summaryText, progressOf: progressOf };
})();
