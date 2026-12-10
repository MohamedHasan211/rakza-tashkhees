/* راكزا — الألوان: مفتاح واحد.
   كل الألوان في ui/theme.css. الملف ده بيختار النسخة وبيحفظها على الجهاز،
   وبيحوّل الاختيار لتغيير سمة واحدة على <html> اسمها data-theme.
   مفيش أي كود تاني في البرنامج بيعرف ألوان. */
'use strict';
(function () {
  var KEY = 'rakza.theme';
  var IDS = ['1', '2', '3', '4'];
  var DEF = '1';
  var NAMES = { '1': 'زعفران وعسل', '2': 'طيني وقرميدي', '3': 'توتي ووردي', '4': 'بنفسجي ويرجواني' };

  function get() {
    var v = DEF;
    try {
      var s = localStorage.getItem(KEY);
      if (s && IDS.indexOf(s) >= 0) v = s;
    } catch (e) {}
    return v;
  }

  function apply(id) {
    if (!document || !document.documentElement) return;
    document.documentElement.setAttribute('data-theme', IDS.indexOf(id) >= 0 ? id : DEF);
  }

  function set(id) {
    if (IDS.indexOf(id) < 0) return get();
    try { localStorage.setItem(KEY, id); } catch (e) {}
    apply(id);
    return id;
  }

  function ids() { return IDS.slice(); }
  function name(id) { return NAMES[id] || ''; }

  /* الألوان اللي مستندات الطبع/الـPDF محتاجاها. نفس المتغيّرات، مفيش ألوان هنا */
  var PRINT_TOKENS = ['--ink', '--ink-soft', '--muted', '--line', '--accent', '--on-accent'];

  function vars() {
    var out = {};
    try {
      var cs = getComputedStyle(document.documentElement);
      PRINT_TOKENS.forEach(function (k) {
        var v = (cs.getPropertyValue(k) || '').trim();
        if (v) out[k] = v;
      });
    } catch (e) {}
    return out;
  }

  /* بلوك :root جاهز يتحط جوّه مستند مستقل (طبع أو PDF) — القيم من الثيم الحالي */
  function rootBlock() {
    var v = vars(), ks = Object.keys(v);
    if (!ks.length) return '';
    return ':root{' + ks.map(function (k) { return k + ':' + v[k] + ';'; }).join('') + '}';
  }

  window.RakzaTheme = { get: get, set: set, apply: apply, ids: ids, name: name, vars: vars, rootBlock: rootBlock, PRINT_TOKENS: PRINT_TOKENS, KEY: KEY, DEFAULT: DEF };
  apply(get());
})();
