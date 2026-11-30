/* Dashboard: ringkasan, grafik, transaksi terbaru, anggaran, target, tagihan. */
(function (FT) {
  'use strict';

  function one(n) { return (Math.round(Number(n) * 10) / 10).toFixed(1).replace('.', ','); }

  FT.pages = FT.pages || {};
  FT.pages.dashboard = {
    render: function (params) {
      var W = FT.ws();
      FT.runBillReminders(W.id);

      var f = params.get('f') || 'month';
      var from = params.get('from') || '', to = params.get('to') || '';
      var range = FT.periodRange(f, from, to);
      var start = range[0], end = range[1];
      if (['today', 'week', 'month', 'year', 'custom'].indexOf(f) < 0) f = 'month';

      var tx = FT.db.all('transactions').filter(function (t) { return Number(t.workspace_id) === Number(W.id); });
      var inRange = tx.filter(function (t) { return t.transaction_date >= start && t.transaction_date <= end; });
      var income = FT.sum(inRange.filter(function (t) { return t.type === 'income'; }), function (t) { return t.amount; });
      var expense = FT.sum(inRange.filter(function (t) { return t.type === 'expense'; }), function (t) { return t.amount; });
      var balance = FT.sum(FT.accountBalances().filter(function (a) { return Number(a.is_active) === 1; }), function (a) { return a.balance; });

      var daily = {};
      inRange.forEach(function (t) {
        if (t.type === 'transfer') return;
        if (!daily[t.transaction_date]) daily[t.transaction_date] = { i: 0, x: 0 };
        if (t.type === 'income') daily[t.transaction_date].i += Number(t.amount);
        else daily[t.transaction_date].x += Number(t.amount);
      });
      var labels = [], inc = [], exp = [];
      var days = Math.round((FT.isoToDate(end) - FT.isoToDate(start)) / 86400000);
      if (days > 92) {
        var monthly = {};
        inRange.forEach(function (t) {
          if (t.type === 'transfer') return;
          var k = t.transaction_date.slice(0, 7);
          if (!monthly[k]) monthly[k] = { i: 0, x: 0 };
          if (t.type === 'income') monthly[k].i += Number(t.amount);
          else monthly[k].x += Number(t.amount);
        });
        Object.keys(monthly).sort().forEach(function (k) {
          labels.push(k); inc.push(monthly[k].i); exp.push(monthly[k].x);
        });
      } else {
        for (var d = FT.isoToDate(start); FT.isoDate(d) <= end; d.setDate(d.getDate() + 1)) {
          var k = FT.isoDate(d);
          labels.push(k.slice(8, 10) + '/' + k.slice(5, 7));
          inc.push(daily[k] ? daily[k].i : 0);
          exp.push(daily[k] ? daily[k].x : 0);
        }
      }

      var year = new Date().getFullYear();
      var cash = [];
      for (var m = 1; m <= 12; m++) cash.push(0);
      tx.forEach(function (t) {
        if (t.type === 'transfer') return;
        if (Number(t.transaction_date.slice(0, 4)) !== year) return;
        var mi = Number(t.transaction_date.slice(5, 7)) - 1;
        cash[mi] += t.type === 'income' ? Number(t.amount) : -Number(t.amount);
      });

      var catMap = {};
      inRange.forEach(function (t) {
        if (t.type !== 'expense') return;
        var c = t.category_id ? FT.db.byId('categories', t.category_id) : null;
        var key = c ? c.id : 'x';
        if (!catMap[key]) catMap[key] = { n: c ? c.name : 'Tanpa kategori', col: c ? (c.color || '#5B6B80') : '#5B6B80', s: 0 };
        catMap[key].s += Number(t.amount);
      });
      var cats = Object.keys(catMap).map(function (k) { return catMap[k]; })
        .sort(function (a, b) { return b.s - a.s; });

      var recent = tx.slice().sort(function (a, b) {
        if (a.transaction_date !== b.transaction_date) return a.transaction_date < b.transaction_date ? 1 : -1;
        return Number(b.id) - Number(a.id);
      }).slice(0, 8);

      var now = new Date();
      var month = now.getMonth() + 1;
      var budgets = FT.db.all('budgets').filter(function (b) {
        return Number(b.workspace_id) === Number(W.id) && Number(b.month) === month && Number(b.year) === year;
      }).map(function (b) {
        var c = FT.db.byId('categories', b.category_id);
        var used = FT.sum(tx.filter(function (t) {
          return t.type === 'expense' && Number(t.category_id) === Number(b.category_id) &&
            Number(t.transaction_date.slice(5, 7)) === Number(b.month) &&
            Number(t.transaction_date.slice(0, 4)) === Number(b.year);
        }), function (t) { return t.amount; });
        return {
          amount: Number(b.amount), used: used,
          name: c ? c.name : 'Tanpa kategori',
          ratio: Number(b.amount) > 0 ? used / Number(b.amount) : null
        };
      }).sort(function (a, b) {
        if (a.ratio == null && b.ratio == null) return 0;
        if (a.ratio == null) return 1;
        if (b.ratio == null) return -1;
        return b.ratio - a.ratio;
      }).slice(0, 5);

      var goals = FT.db.all('goals').filter(function (g) {
        return Number(g.workspace_id) === Number(W.id) && g.status === 'active';
      }).map(function (g) {
        var saved = FT.sum(FT.db.all('contributions').filter(function (c) { return Number(c.goal_id) === Number(g.id); }), function (c) { return c.amount; });
        return Object.assign({}, g, { saved: saved });
      }).sort(function (a, b) {
        var ad = a.deadline ? 1 : 0, bd = b.deadline ? 1 : 0;
        if (ad !== bd) return ad - bd;
        return String(a.deadline || '') < String(b.deadline || '') ? -1 : 1;
      }).slice(0, 4);

      var limit = FT.addDays(FT.todayISO(), 7);
      var bills = FT.db.all('bills').filter(function (b) {
        return Number(b.workspace_id) === Number(W.id) && Number(b.is_active) === 1 && b.due_date <= limit;
      }).sort(function (a, b) { return String(a.due_date) < String(b.due_date) ? -1 : 1; }).slice(0, 5);

      var pills = [['today', 'Hari ini'], ['week', 'Minggu ini'], ['month', 'Bulan ini'], ['year', 'Tahun ini']];
      var html = '' +
        '<form class="d-flex flex-wrap gap-2 align-items-center mb-3 filter-pills" method="get" data-local>' +
          pills.map(function (p) {
            return '<a class="btn btn-sm ' + (f === p[0] ? 'btn-primary' : 'btn-outline-primary') +
              '" href="' + FT.esc(FT.hashUrl('dashboard', { f: p[0] })) + '">' + p[1] + '</a>';
          }).join('') +
          '<input type="hidden" name="f" value="custom">' +
          '<input type="date" name="from" class="form-control form-control-sm w-auto" value="' + FT.esc(start) + '" required>' +
          '<span class="text-secondary">s/d</span>' +
          '<input type="date" name="to" class="form-control form-control-sm w-auto" value="' + FT.esc(end) + '" required>' +
          '<button class="btn btn-sm ' + (f === 'custom' ? 'btn-primary' : 'btn-outline-primary') + '">Terapkan</button>' +
          '<span class="text-secondary small ms-lg-2">' + FT.fmtDate(start) + ' - ' + FT.fmtDate(end) + '</span>' +
        '</form>';

      var cards = [
        ['Total Saldo', balance, 'bi-wallet2', '', ''],
        ['Total Pemasukan', income, 'bi-arrow-down-circle', 'green', 'text-income'],
        ['Total Pengeluaran', expense, 'bi-arrow-up-circle', 'red', 'text-expense'],
        [(income - expense) >= 0 ? 'Surplus' : 'Defisit', income - expense, 'bi-graph-up', '', (income - expense) >= 0 ? 'text-income' : 'text-expense']
      ];
      html += '<div class="row g-3 mb-3">' + cards.map(function (c) {
        return '<div class="col-6 col-xl-3"><div class="card stat-card"><div class="d-flex justify-content-between gap-2">' +
          '<div><div class="label">' + c[0] + '</div><div class="value ' + c[4] + '">' + FT.rupiah(c[1]) + '</div></div>' +
          '<div class="stat-icon ' + c[3] + '"><i class="bi ' + c[2] + '"></i></div></div></div></div>';
      }).join('') + '</div>';

      html += '<div class="row g-3 mb-3">' +
        '<div class="col-lg-8"><div class="card h-100"><div class="card-header">Pemasukan &amp; Pengeluaran</div><div class="card-body"><div class="chart-box"><canvas data-chart="bar" data-src="d-flow"></canvas></div></div></div></div>' +
        '<div class="col-lg-4"><div class="card h-100"><div class="card-header">Pengeluaran per Kategori</div><div class="card-body">' +
          (cats.length ? '<div class="chart-box"><canvas data-chart="doughnut" data-src="d-cat"></canvas></div>'
            : '<p class="text-secondary mb-0">Belum ada pengeluaran pada periode ini.</p>') +
        '</div></div></div></div>';

      html += '<div class="card mb-3"><div class="card-header">Cash Flow Bulanan ' + year + ' (pemasukan - pengeluaran)</div><div class="card-body">' +
        '<div class="chart-box sm"><canvas data-chart="line" data-src="d-cash"></canvas></div></div></div>';

      html += '<div class="row g-3">';

      html += '<div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Transaksi Terbaru ' +
        '<a href="#/transactions" class="small">Semua</a></div><div class="card-body py-1">';
      recent.forEach(function (t) {
        var c = t.type === 'income' ? 'text-income' : (t.type === 'expense' ? 'text-expense' : 'text-secondary');
        var cat = t.category_id ? FT.db.byId('categories', t.category_id) : null;
        var acc = FT.db.byId('accounts', t.account_id);
        var title = t.description || (cat ? cat.name : 'Transfer');
        html += '<div class="list-row"><div><div class="fw-medium">' + FT.esc(title) + '</div>' +
          '<div class="small text-secondary">' + FT.fmtDate(t.transaction_date) + ' &middot; ' + FT.esc(acc ? acc.account_name : '') +
          (cat ? ' &middot; ' + FT.esc(cat.name) : '') + '</div></div>' +
          '<div class="fw-semibold ' + c + ' text-nowrap">' + (t.type === 'income' ? '+' : (t.type === 'expense' ? '-' : '')) +
          FT.rupiah(t.amount) + '</div></div>';
      });
      if (!recent.length) html += '<p class="text-secondary py-3 mb-0">Belum ada transaksi.</p>';
      html += '</div></div></div>';

      html += '<div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Anggaran ' +
        FT.MONTHS[month] + ' <a href="#/budgets" class="small">Kelola</a></div><div class="card-body">';
      budgets.forEach(function (b) {
        var p = b.amount > 0 ? b.used / b.amount * 100 : 0;
        var cl = p >= 100 ? 'bg-danger' : (p >= 80 ? 'bg-warning' : '');
        html += '<div class="mb-3"><div class="d-flex justify-content-between small"><span>' + FT.esc(b.name) + '</span>' +
          '<span>' + FT.rupiah(b.used) + ' / ' + FT.rupiah(b.amount) + '</span></div>' +
          '<div class="progress"><div class="progress-bar ' + cl + '" style="width:' + Math.min(100, p) + '%"></div></div></div>';
      });
      if (!budgets.length) html += '<p class="text-secondary mb-0">Belum ada anggaran bulan ini.</p>';
      html += '</div></div></div>';

      html += '<div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Target Tabungan ' +
        '<a href="#/savings" class="small">Kelola</a></div><div class="card-body">';
      goals.forEach(function (g) {
        var p = Number(g.target_amount) > 0 ? Math.min(100, g.saved / Number(g.target_amount) * 100) : 0;
        html += '<div class="mb-3"><div class="d-flex justify-content-between small"><span>' + FT.esc(g.goal_name) + '</span>' +
          '<span>' + one(p) + '%</span></div>' +
          '<div class="progress"><div class="progress-bar bg-success" style="width:' + p + '%"></div></div>' +
          '<div class="small text-secondary">' + FT.rupiah(g.saved) + ' dari ' + FT.rupiah(g.target_amount) + '</div></div>';
      });
      if (!goals.length) html += '<p class="text-secondary mb-0">Belum ada target tabungan aktif.</p>';
      html += '</div></div></div>';

      html += '<div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Tagihan Mendekati Jatuh Tempo ' +
        '<a href="#/bills" class="small">Kelola</a></div><div class="card-body py-1">';
      bills.forEach(function (b) {
        var dd = FT.daysFromToday(b.due_date);
        var badge = dd < 0 ? 'text-bg-danger">Terlambat ' + Math.abs(dd) + ' hari'
          : (dd <= 1 ? 'text-bg-warning">' + (dd === 0 ? 'Hari ini' : dd + ' hari lagi')
            : 'text-bg-secondary">' + dd + ' hari lagi');
        html += '<div class="list-row"><div><div class="fw-medium">' + FT.esc(b.bill_name) + '</div>' +
          '<div class="small text-secondary">' + FT.fmtDate(b.due_date) + '</div></div>' +
          '<div class="text-end"><div class="fw-semibold">' + FT.rupiah(b.amount) + '</div>' +
          '<span class="badge ' + badge + '</span></div></div>';
      });
      if (!bills.length) html += '<p class="text-secondary py-3 mb-0">Tidak ada tagihan dalam 7 hari ke depan.</p>';
      html += '</div></div></div>';

      html += '</div>';

      html += FT.jsonScript('d-flow', FT.i18n.translateData({
        labels: labels,
        datasets: [
          { label: 'Pemasukan', data: inc, color: '#0A7A52' },
          { label: 'Pengeluaran', data: exp, color: '#BE3B3B' }
        ]
      }));
      if (cats.length) {
        html += FT.jsonScript('d-cat', FT.i18n.translateData({
          labels: cats.map(function (c) { return c.n; }),
          data: cats.map(function (c) { return c.s; }),
          colors: cats.map(function (c) { return c.col; })
        }));
      }
      html += FT.jsonScript('d-cash', FT.i18n.translateData({
        labels: FT.MONTHS.slice(1),
        datasets: [{ label: 'Cash flow', data: cash, color: '#0066AE', fill: true }]
      }));

      return { title: 'Dashboard', content: html };
    }
  };
})(window.FT = window.FT || {});
