/* Laporan keuangan + export PDF/Excel (client-side). */
(function (FT) {
  'use strict';

  var one = function (n) { return (Math.round(Number(n) * 10) / 10).toFixed(1).replace('.', ','); };

  function reportTotals(from, to) {
    var W = FT.ws();
    var tx = FT.db.all('transactions').filter(function (t) {
      return Number(t.workspace_id) === Number(W.id) && t.transaction_date >= from && t.transaction_date <= to;
    });
    var income = FT.sum(tx.filter(function (t) { return t.type === 'income'; }), function (t) { return t.amount; });
    var expense = FT.sum(tx.filter(function (t) { return t.type === 'expense'; }), function (t) { return t.amount; });
    return { income: income, expense: expense, net: income - expense };
  }

  function txLabel(t) {
    return FT.i18n.t({ income: 'Pemasukan', expense: 'Pengeluaran', transfer: 'Transfer' }[t.type]);
  }

  function reportData(type, params) {
    var W = FT.ws(), wid = Number(W.id);
    var prev = null, from, to, label, title;

    if (type === 'daily') {
      from = params.get('from') || (FT.todayISO().slice(0, 8) + '01');
      to = params.get('to') || FT.todayISO();
      var span = Math.round((FT.isoToDate(to) - FT.isoToDate(from)) / 86400000);
      if (!FT.validDate(from) || !FT.validDate(to) || from > to || span > 366) {
        from = FT.todayISO().slice(0, 8) + '01';
        to = FT.todayISO();
      }
      label = FT.i18n.t('Harian') + ': ' + FT.fmtDate(from) + ' - ' + FT.fmtDate(to);
      title = FT.i18n.t('Laporan Harian');
    } else if (type === 'monthly') {
      var m = parseInt(params.get('m'), 10) || (new Date().getMonth() + 1);
      var y = parseInt(params.get('y'), 10) || new Date().getFullYear();
      if (m < 1 || m > 12) m = new Date().getMonth() + 1;
      if (y < 2000 || y > 2100) y = new Date().getFullYear();
      from = y + '-' + (m < 10 ? '0' : '') + m + '-01';
      to = FT.monthEnd(y, m);
      label = FT.i18n.t(FT.MONTHS[m]) + ' ' + y;
      title = FT.i18n.t('Laporan Bulanan');
      var pf = FT.addMonths(from, -1);
      var pfd = FT.isoToDate(pf);
      var pm = pfd.getMonth() + 1, py = pfd.getFullYear();
      prev = { label: FT.i18n.t(FT.MONTHS[pm]) + ' ' + py };
      prev = Object.assign(prev, reportTotals(py + '-' + (pm < 10 ? '0' : '') + pm + '-01', FT.monthEnd(py, pm)));
    } else {
      type = 'yearly';
      var yy = parseInt(params.get('y'), 10) || new Date().getFullYear();
      if (yy < 2000 || yy > 2100) yy = new Date().getFullYear();
      from = yy + '-01-01';
      to = yy + '-12-31';
      label = FT.i18n.lang() === 'en' ? String(yy) : 'Tahun ' + yy;
      title = FT.i18n.t('Laporan Tahunan');
      prev = { label: FT.i18n.lang() === 'en' ? String(yy - 1) : 'Tahun ' + (yy - 1) };
      prev = Object.assign(prev, reportTotals((yy - 1) + '-01-01', (yy - 1) + '-12-31'));
    }

    var totals = reportTotals(from, to);
    var tx = FT.db.all('transactions').filter(function (t) {
      return Number(t.workspace_id) === wid && t.transaction_date >= from && t.transaction_date <= to;
    });

    var labels = [], inc = [], exp = [];
    if (type === 'yearly') {
      var mm = [];
      for (var k = 1; k <= 12; k++) mm.push({ i: 0, x: 0 });
      tx.forEach(function (t) {
        if (t.type === 'transfer') return;
        var mi = Number(t.transaction_date.slice(5, 7)) - 1;
        if (t.type === 'income') mm[mi].i += Number(t.amount); else mm[mi].x += Number(t.amount);
      });
      for (var k2 = 1; k2 <= 12; k2++) {
        labels.push(FT.MONTHS[k2].slice(0, 3));
        inc.push(mm[k2 - 1].i);
        exp.push(mm[k2 - 1].x);
      }
    } else {
      var byDay = {};
      tx.forEach(function (t) {
        if (t.type === 'transfer') return;
        if (!byDay[t.transaction_date]) byDay[t.transaction_date] = { i: 0, x: 0 };
        if (t.type === 'income') byDay[t.transaction_date].i += Number(t.amount);
        else byDay[t.transaction_date].x += Number(t.amount);
      });
      for (var d = FT.isoToDate(from); FT.isoDate(d) <= to; d.setDate(d.getDate() + 1)) {
        var iso = FT.isoDate(d);
        labels.push(iso.slice(8, 10) + '/' + iso.slice(5, 7));
        inc.push(byDay[iso] ? byDay[iso].i : 0);
        exp.push(byDay[iso] ? byDay[iso].x : 0);
      }
    }

    var catMap = {};
    tx.forEach(function (t) {
      if (t.type !== 'expense') return;
      var c = t.category_id ? FT.db.byId('categories', t.category_id) : null;
      var key = c ? c.id : 'x';
      if (!catMap[key]) catMap[key] = { name: c ? c.name : 'Tanpa kategori', total: 0 };
      catMap[key].total += Number(t.amount);
    });
    var categories = Object.keys(catMap).map(function (k) { return catMap[k]; })
      .sort(function (a, b) { return b.total - a.total; });

    var txs = tx.slice().sort(function (a, b) {
      if (a.transaction_date !== b.transaction_date) return a.transaction_date < b.transaction_date ? -1 : 1;
      return Number(a.id) - Number(b.id);
    }).slice(0, 5000).map(function (t) {
      var acc = FT.db.byId('accounts', t.account_id);
      var to2 = t.transfer_to_account_id ? FT.db.byId('accounts', t.transfer_to_account_id) : null;
      var cat = t.category_id ? FT.db.byId('categories', t.category_id) : null;
      return Object.assign({}, t, {
        account_name: acc ? acc.account_name : '',
        to_name: to2 ? to2.account_name : '',
        cat_name: cat ? cat.name : ''
      });
    });

    var extra = [];
    if (type === 'yearly') {
      if (categories.length) extra.push([FT.i18n.t('Kategori pengeluaran terbesar'),
        FT.i18n.t(categories[0].name) + ' (' + FT.rupiah(categories[0].total) + ')']);
      var maxExp = exp.length ? Math.max.apply(null, exp) : 0;
      if (maxExp > 0) {
        var idx = exp.indexOf(maxExp);
        extra.push([FT.i18n.t('Bulan pengeluaran terbesar'), FT.i18n.t(FT.MONTHS[idx + 1]) + ' (' + FT.rupiah(maxExp) + ')']);
      }
    }

    return {
      type: type, title: title, workspace: W.name, period: label, from: from, to: to,
      income: totals.income, expense: totals.expense, net: totals.net, prev: prev,
      series: { labels: labels, income: inc, expense: exp },
      categories: categories, transactions: txs, extra: extra
    };
  }

  function reportRows(d) {
    var rows = [
      ['MyTrack - ' + d.title],
      [FT.i18n.t('Workspace'), d.workspace],
      [FT.i18n.t('Periode'), d.period],
      [],
      [FT.i18n.t('Total Pemasukan'), d.income],
      [FT.i18n.t('Total Pengeluaran'), d.expense],
      [FT.i18n.t(d.net >= 0 ? 'Surplus' : 'Defisit'), d.net]
    ];
    if (d.prev) {
      rows.push([FT.i18n.t('Pembanding') + ': ' + d.prev.label,
        FT.i18n.t('Pemasukan') + ' ' + d.prev.income + ' | ' + FT.i18n.t('Pengeluaran') + ' ' +
        d.prev.expense + ' | ' + FT.i18n.t('Saldo bersih') + ' ' + d.prev.net]);
    }
    d.extra.forEach(function (x) { rows.push(x); });
    rows.push([], [FT.i18n.t('Ringkasan Kategori Pengeluaran')], [FT.i18n.t('Kategori'), FT.i18n.t('Total')]);
    d.categories.forEach(function (c) { rows.push([FT.i18n.t(c.name), Number(c.total)]); });
    rows.push([], [FT.i18n.t('Detail Transaksi')],
      [FT.i18n.t('Tanggal'), FT.i18n.t('Jenis'), FT.i18n.t('Kategori'), FT.i18n.t('Rekening'), FT.i18n.t('Keterangan'), FT.i18n.t('Nominal')]);
    d.transactions.forEach(function (t) {
      rows.push([
        FT.fmtDate(t.transaction_date), txLabel(t), FT.i18n.t(String(t.cat_name)),
        t.account_name + (t.type === 'transfer' ? ' -> ' + t.to_name : ''),
        String(t.description || ''), Number(t.amount)
      ]);
    });
    return rows;
  }

  function reportHtml(d) {
    var h = '<html><head><meta charset="utf-8"><style>body{font-family:DejaVu Sans,Arial,sans-serif;font-size:11px;color:#1B2A41}h1{color:#003B70;font-size:18px;margin:0}' +
      'table{border-collapse:collapse;width:100%;margin:8px 0}th{background:#0066AE;color:#fff;text-align:left}th,td{border:1px solid #C9D6E4;padding:4px 6px}.r{text-align:right}</style></head><body>';
    h += '<h1>MyTrack - ' + FT.esc(d.title) + '</h1><p>' + FT.i18n.t('Workspace') + ': <b>' + FT.esc(d.workspace) +
      '</b><br>' + FT.i18n.t('Periode') + ': ' + FT.esc(d.period) + '</p>';
    h += '<table><tr><th>' + FT.i18n.t('Total Pemasukan') + '</th><th>' + FT.i18n.t('Total Pengeluaran') + '</th><th>' +
      FT.i18n.t(d.net >= 0 ? 'Surplus' : 'Defisit') + '</th></tr><tr><td>' + FT.rupiah(d.income) + '</td><td>' +
      FT.rupiah(d.expense) + '</td><td>' + FT.rupiah(d.net) + '</td></tr></table>';
    if (d.prev) {
      h += '<p>' + FT.i18n.t('Pembanding') + ' (' + FT.esc(d.prev.label) + '): ' + FT.i18n.t('Pemasukan') + ' ' +
        FT.rupiah(d.prev.income) + ', ' + FT.i18n.t('Pengeluaran') + ' ' + FT.rupiah(d.prev.expense) + ', ' +
        FT.i18n.t('Saldo bersih') + ' ' + FT.rupiah(d.prev.net) + '</p>';
    }
    d.extra.forEach(function (x) { h += '<p>' + FT.esc(x[0]) + ': <b>' + FT.esc(x[1]) + '</b></p>'; });
    h += '<h3>' + FT.i18n.t('Ringkasan Kategori Pengeluaran') + '</h3><table><tr><th>' + FT.i18n.t('Kategori') +
      '</th><th class="r">' + FT.i18n.t('Total') + '</th></tr>';
    d.categories.forEach(function (c) {
      h += '<tr><td>' + FT.esc(FT.i18n.t(c.name)) + '</td><td class="r">' + FT.rupiah(c.total) + '</td></tr>';
    });
    h += '</table><h3>' + FT.i18n.t('Detail Transaksi') + '</h3><table><tr><th>' + FT.i18n.t('Tanggal') + '</th><th>' +
      FT.i18n.t('Jenis') + '</th><th>' + FT.i18n.t('Kategori') + '</th><th>' + FT.i18n.t('Rekening') + '</th><th>' +
      FT.i18n.t('Keterangan') + '</th><th class="r">' + FT.i18n.t('Nominal') + '</th></tr>';
    d.transactions.forEach(function (t) {
      h += '<tr><td>' + FT.fmtDate(t.transaction_date) + '</td><td>' + txLabel(t) + '</td><td>' +
        FT.esc(FT.i18n.t(String(t.cat_name))) + '</td><td>' +
        FT.esc(t.account_name + (t.type === 'transfer' ? ' -> ' + t.to_name : '')) + '</td><td>' +
        FT.esc(t.description || '') + '</td><td class="r">' + FT.rupiah(t.amount) + '</td></tr>';
    });
    var now = new Date();
    function z(n) { return n < 10 ? '0' + n : '' + n; }
    var generated = z(now.getDate()) + '/' + z(now.getMonth() + 1) + '/' + now.getFullYear() + ' ' + z(now.getHours()) + ':' + z(now.getMinutes());
    return h + '</table><p style="color:#5B6B80">' + FT.i18n.t('Dibuat') + ' ' + generated + '. ' +
      FT.i18n.t('Transfer antar rekening tidak dihitung sebagai pemasukan/pengeluaran.') + '</p></body></html>';
  }

  function fileBase(d) {
    return 'mytrack-' + d.type + '-' + d.period.replace(/[^a-z0-9]+/gi, '-');
  }

  function exportPdf(d) {
    var w = window.open('', '_blank');
    if (!w) { window.alert('Izinkan pop-up untuk export PDF.'); return; }
    var html = reportHtml(d).replace('</body>', '<script>window.print()<\/script></body>');
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  function exportExcel(d) {
    var rows = reportRows(d);
    var xml = '<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Worksheet ss:Name="' + FT.esc(FT.i18n.lang() === 'en' ? 'Report' : 'Laporan') + '"><Table>';
    rows.forEach(function (row) {
      xml += '<Row>';
      row.forEach(function (c) {
        if (typeof c === 'number') xml += '<Cell><Data ss:Type="Number">' + c + '</Data></Cell>';
        else xml += '<Cell><Data ss:Type="String">' + FT.esc(String(c == null ? '' : c)) + '</Data></Cell>';
      });
      xml += '</Row>';
    });
    xml += '</Table></Worksheet></Workbook>';
    var blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileBase(d) + '.xls';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  FT.pages = FT.pages || {};
  FT.pages.reports = {
    render: function (params) {
      var type = ['daily', 'monthly', 'yearly'].indexOf(params.get('type')) >= 0 ? params.get('type') : 'monthly';
      var d = reportData(type, params);
      var now = new Date();
      var fromDate = FT.isoToDate(d.from);
      var curM = fromDate.getMonth() + 1;
      var shownY = fromDate.getFullYear();

      var actions = '<div class="d-flex gap-2">' +
        '<a class="btn btn-outline-danger btn-sm" href="#" data-export="pdf"><i class="bi bi-file-earmark-pdf me-1"></i>Export PDF</a>' +
        '<a class="btn btn-outline-success btn-sm" href="#" data-export="excel"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</a></div>';

      var html = '<ul class="nav nav-pills mb-3">' +
        [['daily', 'Harian'], ['monthly', 'Bulanan'], ['yearly', 'Tahunan']].map(function (tab) {
          return '<li class="nav-item"><a class="nav-link ' + (type === tab[0] ? 'active' : '') +
            '" href="' + FT.esc(FT.hashUrl('reports', { type: tab[0] })) + '">' + tab[1] + '</a></li>';
        }).join('') + '</ul>';

      html += '<form class="d-flex flex-wrap gap-2 mb-3" method="get"><input type="hidden" name="type" value="' + FT.esc(type) + '">';
      if (type === 'daily') {
        html += '<input type="date" name="from" class="form-control w-auto" value="' + FT.esc(d.from) + '">' +
          '<span class="align-self-center text-secondary">s/d</span>' +
          '<input type="date" name="to" class="form-control w-auto" value="' + FT.esc(d.to) + '">';
      } else {
        if (type === 'monthly') {
          html += '<select name="m" class="form-select w-auto">' + FT.MONTHS.slice(1).map(function (name, i) {
            return '<option value="' + (i + 1) + '"' + ((i + 1) === curM ? ' selected' : '') + '>' + name + '</option>';
          }).join('') + '</select>';
        }
        html += '<input type="number" name="y" class="form-control" style="width:100px" value="' + shownY + '" min="2000" max="2100">';
      }
      html += '<button class="btn btn-primary">Tampilkan</button></form>';

      html += '<div class="row g-3 mb-3">' +
        '<div class="col-md-4"><div class="card stat-card"><div class="label">Pemasukan - ' + FT.esc(d.period) +
        '</div><div class="value text-income">' + FT.rupiah(d.income) + '</div></div></div>' +
        '<div class="col-md-4"><div class="card stat-card"><div class="label">Pengeluaran</div><div class="value text-expense">' +
        FT.rupiah(d.expense) + '</div></div></div>' +
        '<div class="col-md-4"><div class="card stat-card"><div class="label">' + (d.net >= 0 ? 'Surplus' : 'Defisit') +
        ' (saldo bersih)</div><div class="value ' + (d.net >= 0 ? 'text-income' : 'text-expense') + '">' +
        FT.rupiah(d.net) + '</div></div></div></div>';

      if (d.prev || d.extra.length) {
        html += '<div class="card card-body mb-3"><div class="row g-3">';
        if (d.prev) {
          var chg = function (a, b) { return b !== 0 ? (a - b) / Math.abs(b) * 100 : null; };
          html += '<div class="col-lg-8"><div class="small text-secondary mb-1">Dibanding ' + FT.esc(d.prev.label) + '</div>';
          [['Pemasukan', d.income, d.prev.income], ['Pengeluaran', d.expense, d.prev.expense], ['Saldo bersih', d.net, d.prev.net]].forEach(function (it) {
            var c = chg(it[1], it[2]);
            html += '<span class="me-3">' + it[0] + ': <strong>' + FT.rupiah(it[2]) + '</strong> &rarr; <strong>' + FT.rupiah(it[1]) +
              '</strong>' + (c !== null ? ' <span class="small ' + (c >= 0 ? 'text-income' : 'text-expense') + '">(' +
                (c >= 0 ? '+' : '') + one(c) + '%)</span>' : '') + '</span>';
          });
          html += '</div>';
        }
        d.extra.forEach(function (x) {
          html += '<div class="col-lg-4"><div class="small text-secondary">' + FT.esc(x[0]) + '</div><strong>' + FT.esc(x[1]) + '</strong></div>';
        });
        html += '</div></div>';
      }

      html += '<div class="card mb-3"><div class="card-header">' +
        (type === 'yearly' ? 'Grafik Januari - Desember' : 'Grafik Harian') +
        '</div><div class="card-body"><div class="chart-box"><canvas data-chart="bar" data-src="r-bar"></canvas></div></div></div>';
      html += FT.jsonScript('r-bar', FT.i18n.translateData({
        labels: d.series.labels,
        datasets: [
          { label: 'Pemasukan', data: d.series.income, color: '#0A7A52' },
          { label: 'Pengeluaran', data: d.series.expense, color: '#BE3B3B' }
        ]
      }));

      html += '<div class="row g-3"><div class="col-lg-5"><div class="card h-100"><div class="card-header">Pengeluaran per Kategori</div><div class="card-body py-1">';
      d.categories.forEach(function (c) {
        var pc = d.expense > 0 ? c.total / d.expense * 100 : 0;
        html += '<div class="list-row"><span>' + FT.esc(c.name) + ' <span class="small text-secondary">' + one(pc) +
          '%</span></span><strong>' + FT.rupiah(c.total) + '</strong></div>';
      });
      if (!d.categories.length) html += '<p class="text-secondary py-3 mb-0">Tidak ada pengeluaran.</p>';
      html += '</div></div></div>';

      html += '<div class="col-lg-7"><div class="card h-100"><div class="card-header">' +
        (type === 'daily' ? 'Rincian per Hari' : 'Detail Transaksi') + '</div>' +
        '<div class="table-responsive" style="max-height:480px"><table class="table table-sm align-middle mb-0">';
      if (type === 'daily') {
        html += '<thead><tr><th>Tanggal</th><th class="text-end">Pemasukan</th><th class="text-end">Pengeluaran</th><th class="text-end">Bersih</th></tr></thead><tbody>';
        d.series.labels.forEach(function (lb, i) {
          var i1 = d.series.income[i], x1 = d.series.expense[i];
          if (!i1 && !x1) return;
          html += '<tr><td>' + FT.esc(lb) + '</td><td class="text-end text-income">' + FT.rupiah(i1) +
            '</td><td class="text-end text-expense">' + FT.rupiah(x1) + '</td><td class="text-end">' + FT.rupiah(i1 - x1) + '</td></tr>';
        });
      } else {
        html += '<thead><tr><th>Tanggal</th><th>Keterangan</th><th class="text-end">Nominal</th></tr></thead><tbody>';
        d.transactions.slice(0, 200).forEach(function (t) {
          var cl = t.type === 'income' ? 'text-income' : (t.type === 'expense' ? 'text-expense' : 'text-secondary');
          html += '<tr><td class="text-nowrap">' + FT.fmtDate(t.transaction_date) + '</td><td>' +
            FT.esc(t.description || (t.cat_name || 'Transfer')) + ' <span class="small text-secondary">' +
            FT.esc(txLabel(t)) + '</span></td><td class="text-end ' + cl + '">' + FT.rupiah(t.amount) + '</td></tr>';
        });
      }
      html += '</tbody></table></div></div></div></div>';

      if (type === 'daily') {
        html += '<div class="card mt-3"><div class="card-header">Detail Transaksi</div><div class="table-responsive" style="max-height:420px"><table class="table table-sm mb-0"><tbody>';
        d.transactions.slice(0, 300).forEach(function (t) {
          html += '<tr><td class="text-nowrap">' + FT.fmtDate(t.transaction_date) + '</td><td>' +
            FT.esc(t.description || (t.cat_name || 'Transfer')) + '</td><td>' + FT.esc(txLabel(t)) +
            '</td><td class="text-end">' + FT.rupiah(t.amount) + '</td></tr>';
        });
        html += '</tbody></table></div></div>';
      }

      html += '<p class="small text-secondary mt-3">Transfer antar rekening ditampilkan pada detail tetapi tidak dihitung sebagai pemasukan/pengeluaran.</p>';

      return { title: 'Laporan Keuangan', actions: actions, content: html, data: d };
    },
    mount: function (root, params) {
      root.querySelectorAll('[data-export]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          var type = ['daily', 'monthly', 'yearly'].indexOf(params.get('type')) >= 0 ? params.get('type') : 'monthly';
          var d = reportData(type, params);
          if (btn.getAttribute('data-export') === 'pdf') exportPdf(d);
          else exportExcel(d);
        });
      });
    }
  };
})(window.FT = window.FT || {});
