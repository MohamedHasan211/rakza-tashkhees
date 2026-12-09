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
      design: { text: '', type: '', learner: true, last: null }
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
    if (Array.isArray(s.library) && s.library.length) out.library = s.library;
    if (Array.isArray(s.clients)) {
      out.clients = s.clients.map(function (c) {
        return {
          id: c.id || uid('client'), name: c.name || '', phone: c.phone || '',
          type: c.type || '', answers: c.answers || {}, google: c.google || null,
          createdAt: c.createdAt || nowISO(), updatedAt: c.updatedAt || nowISO()
        };
      });
    }
    if (s.template && s.template.sections) out.template = cleanTemplate(s.template);
    if (s.planPrice) out.planPrice = Number(s.planPrice) || null;
    if (s.book && Array.isArray(s.book.chapters)) out.book = s.book;
    if (s.design && typeof s.design === 'object') {
      out.design = {
        text: s.design.text || '', type: s.design.type || '',
        learner: s.design.learner !== false, last: s.design.last || null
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
      }, [el('span', { class: 'num', text: s.n }), document.createTextNode(s.label)]));
    });
  }

  function render() {
    mainEl.textContent = '';
    var steps = [
      { n: '١', label: 'الفويس نوت', state: view === 'voice' ? 'on' : (state.design && state.design.last ? 'done' : ''), onClick: function () { view = 'voice'; render(); } },
      { n: '٢', label: 'الفورم', state: view === 'design' ? 'on' : (state.template ? 'done' : ''), onClick: function () { view = 'design'; render(); } },
      { n: '٣', label: 'الإجابات', state: view === 'answers' ? 'on' : '', onClick: function () { if (current()) { view = 'answers'; render(); } else toast('اختار عميل الأول'); } },
      { n: '٤', label: 'التحليل', state: view === 'result' ? 'on' : '', onClick: function () { if (current()) { view = 'result'; render(); } else toast('اختار عميل الأول'); } }
    ];
    setSteps(steps);
    document.getElementById('btn-home').className = 'tbtn' + (view === 'home' ? ' on' : '');
    document.getElementById('btn-settings').className = 'tbtn' + (view === 'settings' ? ' on' : '');

    if (view === 'voice') return screenVoice();
    if (view === 'design') return screenDesign();
    if (view === 'answers') return screenAnswers();
    if (view === 'result') return screenResult();
    if (view === 'report') return screenReport();
    if (view === 'settings') return screenSettings();
    return screenHome();
  }

  /* ---------------- ١. العملاء ---------------- */
  function screenHome() {
    var s = el('div', { class: 'screen' });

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
          onclick: function () { if (recorder) stopRecording(); else startRecording(); }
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

    mainEl.appendChild(s);
  }

  /* ---------- تسجيل من المايك / record from the microphone ---------- */
  function recElapsed() { return Math.round((Date.now() - recT0) / 1000); }
  function stopRecording() {
    if (!recorder) return;
    try { recorder.stop(); } catch (e) {}
  }
  function startRecording() {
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
        transcribe();
      };
      recorder.start();
      render();
      recTimer = setInterval(function () {
        var box = document.getElementById('rec-time');
        if (box) box.textContent = recElapsed() + 's';
      }, 500);
    }).catch(function (e) {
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

  /* ---------------- ٣. تصميم الفورم ---------------- */
  function runDesign() {
    var d = state.design;
    var text = (d.text || '').trim();
    if (text.length < 30) { toast('النص قصير، محتاج كلام أكتر عن العميل'); return; }
    var typeId = d.type || Lib.classifyClient(text, null).type;
    var out = Engine.designForm(text, {
      clientType: typeId, learner: d.learner !== false, library: state.library, perDimension: 2
    });
    d.last = out;
    d.type = typeId;
    save();
    view = 'design';
    render();
  }

  function screenDesign() {
    var d = state.design;
    var s = el('div', { class: 'screen' });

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
        el('p', { class: 'hint', text: 'ارجع للخطوة ١ وحط نص كلامك عن العميل.' })
      ]));
      var b0 = el('div', { class: 'stepbar' });
      b0.appendChild(el('button', { class: 'big-btn', type: 'button', onclick: function () { view = 'voice'; render(); } }, [document.createTextNode('روح للفويس نوت')]));
      s.appendChild(b0);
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
          ])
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

  /* ---------------- ٤. الإجابات ---------------- */
  function questionControl(rec, q, secHint) {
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
    if (!rec) {
      s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' }), el('p', { class: 'hint', text: 'اختار عميل من قايمة العملاء.' })]));
      mainEl.appendChild(s);
      return;
    }
    var p = progressOf(rec);
    var pct = p.req ? Math.round(p.done / p.req * 100) : 0;

    var head = el('div', { class: 'card' });
    var nameInp = el('input', { type: 'text', placeholder: 'اسم العميل', style: 'width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:10px;font-size:18px;font-weight:700' });
    nameInp.value = rec.name || '';
    nameInp.addEventListener('input', function () {
      rec.name = nameInp.value;
      rec.answers['client_name'] = nameInp.value;
      rec.updatedAt = nowISO();
      save();
      refreshProgress(rec);
    });
    var phoneInp = el('input', { type: 'tel', placeholder: 'تليفون العميل', style: 'width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:10px;margin-top:10px' });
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

    mainEl.appendChild(s);
  }

  /* ---------------- ٥. التحليل ---------------- */
  function screenResult() {
    var rec = current();
    var s = el('div', { class: 'screen' });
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
          if (v.source) box.appendChild(el('div', { class: 'rv-src', text: 'المصدر: ' + v.source }));
          rcard.appendChild(box);
        });
      } else {
        rcard.appendChild(el('p', { class: 'hint', text: 'مفيش قاعدة اشتغلت على الإجابات دي، فالتحليل مش بيطلع حكم.' }));
      }
      if (R.conflicts.length) {
        rcard.appendChild(el('h3', { class: 'rv-h3', text: 'تناقضات بتوقف الحكم' }));
        rcard.appendChild(el('ul', { class: 'flags' }, R.conflicts.map(function (c) {
          return el('li', { class: 'sev-3', text: c.id + ' — ' + c.text });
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
        var plan = RakzaTraining.buildPlan(R, rec.answers || {}, { pricePerSession: state.planPrice || null });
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
          if (ps.source) box.appendChild(el('div', { class: 'rv-src', text: 'المصدر: ' + ps.source }));
          pcard.appendChild(box);
        });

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
      var planR = window.RakzaTraining ? RakzaTraining.buildPlan(R, rec.answers || {}, { pricePerSession: state.planPrice || null }) : null;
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

    mainEl.appendChild(s);
  }

  /* ---------------- التقرير ---------------- */
  function screenReport() {
    var rec = current();
    var s = el('div', { class: 'screen' });
    if (!rec) { s.appendChild(el('div', { class: 'card' }, [el('h2', { text: 'مفيش عميل مفتوح' })])); mainEl.appendChild(s); return; }
    var R = window.RakzaRules ? RakzaRules.analyze(rec.answers, { at: nowISO() }) : null;
    var plan = (window.RakzaTraining && R) ? RakzaTraining.buildPlan(R, rec.answers || {}, { pricePerSession: state.planPrice || null }) : null;
    var otherNames = (state.clients || []).filter(function (c) { return c.id !== rec.id; }).map(function (c) { return c.name; }).filter(Boolean);

    var text = '';
    var repObj = null;
    if (window.RakzaReports && R) {
      if (reportKind === 'client') {
        repObj = RakzaReports.buildClient(rec, R, plan, {});
        var leak = RakzaReports.leakTest(repObj, { otherNames: otherNames });
        text = RakzaReports.clientText(repObj);
        s.appendChild(el('div', { class: 'card', 'data-no-i18n': '1' }, [
          el('p', { class: 'hint', text: leak.ok ? 'فحص التسريب: سليم.' : 'فحص التسريب: ' + ar(leak.hits.length) + ' ملاحظة — متبعتش التقرير ده قبل ما تصلحها.' })
        ]));
        if (!leak.ok) repObj = null;   /* مفيش PDF لتقرير فاشل في الفحص */
      } else {
        repObj = RakzaReports.buildInternal(rec, R, plan, {});
        text = RakzaReports.internalText(repObj);
      }
    }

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

    var bar = el('div', { class: 'stepbar' });
    bar.appendChild(el('button', { class: 'big-btn', type: 'button', onclick: function () {
      if (!repObj || !window.RakzaReports) { toast('التقرير مش جاهز'); return; }
      var html = RakzaReports.toHtml(repObj);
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

  function screenSettings() {
    var s = el('div', { class: 'screen' });
    s.appendChild(el('div', { class: 'title-row' }, [
      el('div', { class: 'grow' }, [
        el('h1', { text: 'الإعدادات' }),
        el('div', { class: 'sub', text: 'البرنامج محلي بالكامل. مفيش بيانات بتطلع من الجهاز، إلا لما تحوّل فورم لجوجل بنفسك.' })
      ])
    ]));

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
    var packCard = el('div', { class: 'card', 'data-no-i18n': '1' }, [
      el('h2', { text: 'حزمة القواعد الموقّعة' }),
      el('p', { class: 'hint', text: 'المكتبة اللي التحليل بيشتغل بيها معاها بصمة وتوقيع. لو أي حد عدّل فيها، البرنامج بيمنع التحليل ويقول السبب.' })
    ]);
    if (!pk) {
      packCard.appendChild(el('p', { class: 'hint', text: 'مفيش حزمة مقروءة: ملف ui/pack.json مش موجود أو مش مقروء.' }));
    } else {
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
    }
    var savedPacks = (packInfo && packInfo.packs) || [];
    var savedBox = el('div', { style: 'margin-top:12px' }, [
      el('div', { class: 'name', text: 'النسخ المحفوظة على الجهاز' })
    ]);
    if (savedPacks.length) {
      var chipsBox = el('div', { class: 'chips', style: 'margin-top:8px' });
      savedPacks.forEach(function (sp) {
        var isCur = !!(pk && sp.version === pk.version);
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
  function resolveFormMap(items) {
    var qs = [];
    ((template().sections) || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) { qs.push(q); });
    });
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

  function applyResponse(rec, resp, items) {
    var map = resolveFormMap(items || (resp && resp.items) || []);
    var filled = 0;
    var missed = [];
    (resp.answers || []).forEach(function (a) {
      var q = map.byQuestionId[a.questionId] || map.byItemId[a.itemId] || null;
      if (!q && a.title) {
        var direct = templateByTitle()[normTitle(a.title)];
        if (direct) q = direct;
      }
      if (!q) { missed.push(a.title || 'سؤال من غير عنوان'); return; }
      var v = a.value;
      /* فلتر أمان: القيمة لازم تكون من اختيارات السؤال نفسه.
         لو الربط بالترتيب زحزح سؤال، الإجابة دي بتترمي بدل ما تتحط في السؤال الغلط. */
      var opts = (q.options || []).map(function (o) { return normTitle(String(o)); });
      var okChoice = function (x) {
        if (!opts.length) return true;
        return opts.indexOf(normTitle(String(x))) !== -1;
      };
      if (q.type === 'multi') {
        var picked = String(v).split(' · ').map(function (x) { return x.trim(); }).filter(Boolean);
        var kept = opts.length ? picked.filter(okChoice) : picked;
        if (!kept.length) { missed.push(a.title || 'متعدد'); return; }
        rec.answers[q.id] = kept;
      } else if (q.type === 'scale') {
        var n = Number(digitsToAscii(v).trim());
        if (!isFinite(n) || n < 1 || n > 5) { missed.push(a.title || 'مقياس'); return; }
        rec.answers[q.id] = n;
      } else if (q.type === 'choice') {
        if (!okChoice(v)) { missed.push(a.title || 'اختيار'); return; }
        rec.answers[q.id] = String(v == null ? '' : v);
      } else {
        rec.answers[q.id] = String(v == null ? '' : v);
      }
      if (q.id === 'client_name') rec.name = String(v == null ? '' : v);
      if (q.id === 'client_phone') rec.phone = String(v == null ? '' : v);
      filled++;
    });
    rec.google = Object.assign({}, rec.google || {}, {
      lastResponseId: resp.responseId,
      lastResponseAt: resp.submittedAt,
      pulledAt: nowISO(),
      lastPull: {
        filled: filled,
        missed: missed.length,
        matched: map.matched,
        byOrder: map.byOrder || 0,
        missedTitles: missed.slice(0, 8)
      }
    });
    rec.updatedAt = nowISO();
    saveNow();
    view = 'answers';
    render();
    modalClose();
    toast('اتجابت ' + ar(filled) + ' إجابة من جوجل' + (missed.length ? ' · ' + ar(missed.length) + ' سؤال مالهمش مقابل' : ''));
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
        var errText = (res && res.error) || 'حصل خطأ';
        if (/scope|PERMISSION_DENIED|insufficient/i.test(errText)) {
          errText = 'جوجل محتاج إذن جديد لقراءة ردود الفورم. افتح الإعدادات، اعمل «خروج» من جوجل، وبعدها «دخول» تاني — الإذن الجديد بيطلب مرة واحدة بس.';
        }
        modalOpen({
          title: 'مش قادر أجيب الإجابات',
          text: errText,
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
      if (list.length === 1) { applyResponse(rec, list[0], res.items); return; }
      modalOpen({
        title: 'فيه ' + ar(list.length) + ' ردود',
        text: 'اختار الرد اللي عايز تملا بيه إجابات العميل.',
        bar: false,
        actions: list.slice(0, 6).map(function (r, i) {
          return {
            label: fmtDate(r.submittedAt) || ('رد ' + ar(i + 1)),
            primary: i === 0,
            onClick: function () { applyResponse(rec, r, res.items); }
          };
        }).concat([{ label: 'إلغاء', onClick: modalClose }])
      });
    });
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
        card.appendChild(el('p', { class: 'hint', 'data-no-i18n': '1', text: 'آخر سحب: ' + ar(lp.filled) + ' إجابة اتسجلت من ' + ar(lp.matched) + ' سؤال في الفورم' + ((lp.byOrder ? ' (منهم ' + ar(lp.byOrder) + ' اتطابقوا بترتيب الفورم لأن عنوانهم اتغيّر)' : '') + (lp.missed ? ' · ' + ar(lp.missed) + ' سؤال لسه من غير مقابل' : ' · كله اتطابق')) + (rec.google.pulledAt ? ' · ' + fmtDate(rec.google.pulledAt) : '') }));
      }
      card.appendChild(el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, [
        el('button', { class: 'btn btn-primary', type: 'button', onclick: function () { pullGoogleAnswers(rec); } }, [document.createTextNode('هات الإجابات من جوجل')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { api.gform.openLink(rec.google.editUrl); } }, [document.createTextNode('افتح الفورم في جوجل')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { toast(copyText(rec.google.responderUrl) ? 'اتنسخ اللينك' : 'مش قادر أنسخ'); } }, [document.createTextNode('انسخ لينك الإرسال')]),
        el('button', { class: 'btn', type: 'button', onclick: function () { makeGoogleForm(rec); } }, [document.createTextNode('اعمل نسخة جديدة')])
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
      var payload = JSON.stringify(state, null, 2);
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
      plan: (window.RakzaTraining && R) ? RakzaTraining.buildPlan(R, rec.answers || {}, { pricePerSession: state.planPrice || null }) : null,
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
    render();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
