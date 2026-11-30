/* i18n: kamus ID→EN + penerjemah teks/atribut, parity dengan includes/i18n.php. */
(function (FT) {
  'use strict';

  var LANG_KEY = 'ft-lang';

  function lang() {
    try {
      var v = localStorage.getItem(LANG_KEY);
      return v === 'en' ? 'en' : 'id';
    } catch (e) { return 'id'; }
  }

  function dict() { return window.FT_DICT || {}; }

  function t(s) {
    if (lang() !== 'en') return s;
    var d = dict();
    return Object.prototype.hasOwnProperty.call(d, s) ? d[s] : s;
  }

  function monthPhrase(s) {
    s = String(s == null ? '' : s).trim();
    var tr = t(s);
    if (tr !== s) return tr;
    var m = /^([A-Za-z]+)\s+(\d{4})$/.exec(s);
    if (m) {
      var mo = t(m[1]);
      if (mo !== m[1]) return mo + ' ' + m[2];
    }
    return s;
  }

  function plural(n) { return String(n) === '1' ? '' : 's'; }

  var RULES = [
    [/^(\d+) transaksi$/, function (m) { return m[1] + ' transaction' + plural(m[1]); }],
    [/^\((\d+) transaksi\)$/, function (m) { return '(' + m[1] + ' transaction' + plural(m[1]) + ')'; }],
    [/^Terlambat (\d+) hari$/, function (m) { return 'Overdue by ' + m[1] + ' day' + plural(m[1]); }],
    [/^(\d+) hari lagi$/, function (m) { return m[1] + ' day' + plural(m[1]) + ' left'; }],
    [/^(\d+) hari$/, function (m) { return m[1] + ' day' + plural(m[1]); }],
    [/^Anggaran (.+)$/, function (m) { return 'Budget ' + monthPhrase(m[1]); }],
    [/^Cash Flow Bulanan (\d{4}) \(pemasukan - pengeluaran\)$/, function (m) { return 'Monthly Cash Flow ' + m[1] + ' (income - expenses)'; }],
    [/^Pemasukan - (.+)$/, function (m) { return 'Income - ' + monthPhrase(m[1]); }],
    [/^Dibanding (.+)$/, function (m) { return 'Compared to ' + monthPhrase(m[1]); }],
    [/^Grafik (.+)$/, function (m) { return 'Chart ' + monthPhrase(m[1]); }],
    [/^(Surplus|Defisit) \(saldo bersih\)$/, function (m) { return t(m[1]) + ' (net balance)'; }],
    [/^Anggota — (.+)$/, function (m) { return 'Members — ' + m[1]; }],
    [/^Riwayat: (.+) — saldo (.+)$/, function (m) { return 'History: ' + t(m[1]) + ' — balance ' + m[2]; }],
    [/^Transfer masuk dari (.+)$/, function (m) { return 'Transfer in from ' + t(m[1]); }],
    [/^Transfer keluar ke (.+)$/, function (m) { return 'Transfer out to ' + t(m[1]); }],
    [/^Terpakai (.+) \((.+)\)$/, function (m) { return 'Used ' + m[1] + ' (' + m[2] + ')'; }],
    [/^Batas (.+)$/, function (m) { return 'Limit ' + m[1]; }],
    [/^Sisa: (.+)$/, function (m) { return 'Remaining: ' + m[1]; }],
    [/^Kurang (.+)$/, function (m) { return 'Remaining ' + m[1]; }],
    [/^(Rp [\d.,]+) dari (Rp [\d.,]+)$/, function (m) { return m[1] + ' of ' + m[2]; }],
    [/^(.+) \((masuk|keluar)\)$/, function (m) { return t(m[1]) + ' (' + t(m[2]) + ')'; }],
    [/^Terakhir bayar (.+)$/, function (m) { return 'Last paid ' + m[1]; }],
    [/^(.+) \((Rp [\d.,]+)\) sudah lewat jatuh tempo - (.+)$/, function (m) { return m[1] + ' (' + m[2] + ') is overdue - ' + m[3]; }],
    [/^(.+) \((Rp [\d.,]+)\) jatuh tempo hari ini - (.+)$/, function (m) { return m[1] + ' (' + m[2] + ') is due today - ' + m[3]; }],
    [/^(.+) \((Rp [\d.,]+)\) jatuh tempo (\d+) hari lagi - (.+)$/, function (m) { return m[1] + ' (' + m[2] + ') is due in ' + m[3] + ' days - ' + m[4]; }],
    [/^Anda ditambahkan ke workspace "(.+)" sebagai (.+)\.$/, function (m) { return 'You were added to workspace "' + m[1] + '" as ' + m[2] + '.'; }]
  ];

  function pattern(s) {
    for (var i = 0; i < RULES.length; i++) {
      var m = RULES[i][0].exec(s);
      if (m) return RULES[i][1](m);
    }
    return null;
  }

  function translateText(text) {
    if (lang() !== 'en' || text === '') return text;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    if (!m) return text;
    var lead = m[1], core = m[2], trail = m[3];
    if (core === '') return text;
    var tr = t(core);
    if (tr === core) tr = pattern(core);
    if (tr == null || tr === core) return text;
    return lead + tr + trail;
  }

  function translateAttr(value) {
    if (lang() !== 'en' || !value) return value;
    var tr = t(value);
    if (tr === value) tr = pattern(value);
    return tr == null ? value : tr;
  }

  function translateData(v) {
    if (typeof v === 'string') return t(v);
    if (Array.isArray(v)) return v.map(translateData);
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) { o[k] = translateData(v[k]); });
      return o;
    }
    return v;
  }

  function apply(root) {
    document.documentElement.lang = lang();
    if (lang() !== 'en' || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p) return NodeFilter.FILTER_REJECT;
        var tag = p.nodeName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'noscript') return NodeFilter.FILTER_REJECT;
        return n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) { n.nodeValue = translateText(n.nodeValue); });

    var sel = '[placeholder],[title],[aria-label],[data-confirm],[data-title],[data-label],[alt]';
    var els = [];
    if (root.nodeType === 1 && root.matches && root.matches(sel)) els.push(root);
    root.querySelectorAll(sel).forEach(function (el) { els.push(el); });
    els.forEach(function (el) {
      ['placeholder', 'title', 'aria-label', 'data-confirm', 'data-title', 'data-label', 'alt'].forEach(function (name) {
        if (el.hasAttribute(name)) {
          var val = el.getAttribute(name);
          var tr = translateAttr(val);
          if (tr !== val) el.setAttribute(name, tr);
        }
      });
    });
  }

  function toggle() {
    var next = lang() === 'en' ? 'id' : 'en';
    try { localStorage.setItem(LANG_KEY, next); } catch (e) {}
    document.documentElement.lang = next;
    return next;
  }

  FT.i18n = {
    lang: lang,
    t: t,
    toggle: toggle,
    apply: apply,
    translateText: translateText,
    translateData: translateData,
    monthPhrase: monthPhrase
  };
})(window.FT = window.FT || {});
