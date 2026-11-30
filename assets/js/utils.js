/* Utilitas umum: escaping, uang, tanggal, pagination, URL hash. */
(function (FT) {
  'use strict';

  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  FT.esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; });
  };

  FT.rupiah = function (n) {
    n = Number(n) || 0;
    var abs = Math.abs(n);
    var dec = Math.abs(abs - Math.round(abs)) > 0.004 ? 2 : 0;
    var parts = abs.toFixed(dec).split('.');
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-' : '') + 'Rp ' + int + (parts[1] ? ',' + parts[1] : '');
  };

  FT.parseAmount = function (v) {
    var s = String(v == null ? '' : v).trim().replace(/,/g, '.');
    if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return null;
    var f = Math.round(parseFloat(s) * 100) / 100;
    return (f > 0 && f <= 9999999999999.99) ? f : null;
  };

  FT.validDate = function (s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.getFullYear() === +p[0] && d.getMonth() === +p[1] - 1 && d.getDate() === +p[2];
  };

  FT.isoDate = function (d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  };
  FT.todayISO = function () { return FT.isoDate(new Date()); };
  FT.isoToDate = function (s) {
    var p = String(s).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  };
  FT.fmtDate = function (s) {
    if (!s) return '';
    var p = String(s).slice(0, 10).split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  };
  FT.fmtDateTime = function (s) {
    if (!s) return '';
    var d = new Date(String(s).replace(' ', 'T'));
    if (isNaN(d)) return s;
    function z(n) { return n < 10 ? '0' + n : '' + n; }
    return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
  };
  FT.addDays = function (iso, n) {
    var d = FT.isoToDate(iso);
    d.setDate(d.getDate() + n);
    return FT.isoDate(d);
  };
  FT.addMonths = function (iso, n) {
    var d = FT.isoToDate(iso);
    d.setMonth(d.getMonth() + n);
    return FT.isoDate(d);
  };
  FT.daysFromToday = function (iso) {
    var a = FT.isoToDate(FT.todayISO()).getTime();
    var b = FT.isoToDate(iso).getTime();
    return Math.round((b - a) / 86400000);
  };
  FT.nowStamp = function () {
    var d = new Date();
    function z(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' +
      z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds());
  };
  FT.monthEnd = function (y, m) {
    return FT.isoDate(new Date(y, m, 0));
  };

  FT.MONTHS = [null, 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli',
    'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  FT.ROLE_LEVEL = { viewer: 1, editor: 2, admin: 3, owner: 4 };
  FT.ROLE_LABEL = { owner: 'Owner', admin: 'Admin', editor: 'Editor', viewer: 'Viewer' };

  FT.periodRange = function (f, from, to) {
    var today = FT.todayISO();
    var now = FT.isoToDate(today);
    if (f === 'today') return [today, today];
    if (f === 'week') {
      var off = (now.getDay() + 6) % 7;
      var mon = new Date(now); mon.setDate(now.getDate() - off);
      var sun = new Date(mon); sun.setDate(mon.getDate() + 6);
      return [FT.isoDate(mon), FT.isoDate(sun)];
    }
    if (f === 'year') return [now.getFullYear() + '-01-01', now.getFullYear() + '-12-31'];
    if (f === 'custom' && FT.validDate(from) && FT.validDate(to) && from <= to) return [from, to];
    return [now.getFullYear() + '-' + (now.getMonth() + 1 < 10 ? '0' : '') + (now.getMonth() + 1) + '-01',
      FT.monthEnd(now.getFullYear(), now.getMonth() + 1)];
  };

  FT.paginate = function (total, page, per) {
    per = per || 15;
    var pages = Math.max(1, Math.ceil(total / per));
    page = Math.min(Math.max(1, parseInt(page, 10) || 1), pages);
    return { page: page, pages: pages, per: per, offset: (page - 1) * per };
  };

  FT.hashUrl = function (path, params) {
    var q = params instanceof URLSearchParams ? params.toString() : new URLSearchParams(params || {}).toString();
    return '#/' + String(path || '').replace(/^\/+/, '') + (q ? '?' + q : '');
  };

  FT.pager = function (pg, route, params) {
    if (pg.pages <= 1) return '';
    var h = '<nav><ul class="pagination pagination-sm justify-content-center mb-0">';
    for (var i = 1; i <= pg.pages; i++) {
      if (i !== 1 && i !== pg.pages && Math.abs(i - pg.page) > 2) continue;
      var q = new URLSearchParams(params instanceof URLSearchParams ? params.toString() : (params || {}));
      q.set('page', i);
      h += '<li class="page-item' + (i === pg.page ? ' active' : '') + '"><a class="page-link" href="' +
        FT.esc(FT.hashUrl(route, q)) + '">' + i + '</a></li>';
    }
    return h + '</ul></nav>';
  };

  FT.jsonAttr = function (v) { return FT.esc(JSON.stringify(v)); };

  FT.jsonScript = function (id, data) {
    var json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/&/g, '\\u0026');
    return '<script type="application/json" id="' + FT.esc(id) + '">' + json + '<\/script>';
  };

  FT.sum = function (arr, fn) {
    return (arr || []).reduce(function (s, x) { return s + Number(fn ? fn(x) : x); }, 0);
  };

  FT.sortByName = function (arr, key) {
    return arr.slice().sort(function (a, b) {
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { sensitivity: 'base' });
    });
  };
})(window.FT = window.FT || {});
