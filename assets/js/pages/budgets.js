/* Anggaran bulanan: batas per kategori, pemakaian, dan sisa anggaran (localStorage). */
(function (FT) {
  'use strict';

  function one(n) { return (Math.round(Number(n) * 10) / 10).toFixed(1).replace('.', ','); }

  function val(f, name) {
    var el = f.elements[name];
    return el ? String(el.value == null ? '' : el.value) : '';
  }

  function closeModal(f) {
    var m = f && f.closest && f.closest('.modal');
    if (m && window.bootstrap && window.bootstrap.Modal) {
      var inst = window.bootstrap.Modal.getInstance(m);
      if (inst) inst.hide();
    }
  }

  function period(params) {
    var now = new Date();
    var m = parseInt(params.get('m'), 10) || (now.getMonth() + 1);
    var y = parseInt(params.get('y'), 10) || now.getFullYear();
    if (m < 1 || m > 12) m = now.getMonth() + 1;
    if (y < 2000 || y > 2100) y = now.getFullYear();
    return { m: m, y: y };
  }

  FT.pages = FT.pages || {};
  FT.pages.budgets = {
    render: function (params) {
      var W = FT.ws();
      var wid = Number(W.id);
      var p = period(params);
      var m = p.m, y = p.y;

      var actions = FT.can('admin')
        ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#budModal"><i class="bi bi-plus-lg me-1"></i>Atur Anggaran</button>'
        : '';

      var tx = FT.db.all('transactions').filter(function (t) { return Number(t.workspace_id) === wid; });
      var rows = FT.db.all('budgets').filter(function (b) {
        return Number(b.workspace_id) === wid && Number(b.month) === m && Number(b.year) === y;
      }).map(function (b) {
        var c = FT.db.byId('categories', b.category_id);
        if (!c || Number(c.workspace_id) !== wid || c.type !== 'expense') return null;
        var used = FT.sum(tx.filter(function (t) {
          return t.type === 'expense' && Number(t.category_id) === Number(b.category_id) &&
            Number(String(t.transaction_date).slice(5, 7)) === Number(b.month) &&
            Number(String(t.transaction_date).slice(0, 4)) === Number(b.year);
        }), function (t) { return t.amount; });
        return Object.assign({}, b, { name: c.name, color: c.color, used: used });
      }).filter(Boolean).sort(function (a, b) {
        return String(a.name).localeCompare(String(b.name), 'id', { sensitivity: 'base' });
      });

      var totB = FT.sum(rows, function (b) { return b.amount; });
      var totU = FT.sum(rows, function (b) { return b.used; });

      var html = '<form class="d-flex gap-2 mb-3" method="get">' +
        '<select name="m" class="form-select w-auto">' + FT.MONTHS.slice(1).map(function (name, i) {
          return '<option value="' + (i + 1) + '"' + ((i + 1) === m ? ' selected' : '') + '>' + name + '</option>';
        }).join('') + '</select>' +
        '<input type="number" name="y" class="form-control w-auto" value="' + FT.esc(y) + '" min="2000" max="2100" style="width:100px">' +
        '<button class="btn btn-outline-primary">Tampilkan</button></form>';

      if (rows.length) {
        html += '<div class="card card-body mb-3"><div class="d-flex flex-wrap justify-content-between gap-2">' +
          '<div><div class="small text-secondary">Total anggaran</div><div class="fw-bold">' + FT.rupiah(totB) + '</div></div>' +
          '<div><div class="small text-secondary">Terpakai</div><div class="fw-bold text-expense">' + FT.rupiah(totU) + '</div></div>' +
          '<div><div class="small text-secondary">Sisa</div><div class="fw-bold ' + (totB - totU < 0 ? 'text-expense' : 'text-income') + '">' +
          FT.rupiah(totB - totU) + '</div></div></div></div>';
      }

      html += '<div class="row g-3">';
      rows.forEach(function (b) {
        var remaining = Number(b.amount) - Number(b.used);
        var pc = Number(b.amount) > 0 ? Number(b.used) / Number(b.amount) * 100 : 0;
        var cl = pc > 100 ? 'bg-danger' : (pc >= 80 ? 'bg-warning' : 'bg-success');
        html += '<div class="col-md-6 col-xl-4"><div class="card h-100"><div class="card-body">' +
          '<div class="d-flex justify-content-between"><div class="fw-semibold"><span class="dot" style="background:' +
          FT.esc(b.color || '#5B6B80') + '"></span>' + FT.esc(b.name) + '</div>' +
          (pc > 100 ? '<span class="badge text-bg-danger">Terlampaui</span>'
            : (pc >= 80 ? '<span class="badge text-bg-warning">&ge; 80%</span>' : '')) + '</div>' +
          '<div class="progress my-2"><div class="progress-bar ' + cl + '" style="width:' + Math.min(100, pc) + '%"></div></div>' +
          '<div class="d-flex justify-content-between small"><span>Terpakai ' + FT.rupiah(b.used) + ' (' + one(pc) + '%)</span>' +
          '<span>Batas ' + FT.rupiah(b.amount) + '</span></div>' +
          '<div class="mt-1 fw-medium ' + (remaining < 0 ? 'text-expense' : '') + '">Sisa: ' + FT.rupiah(remaining) + '</div>';
        if (FT.can('admin')) {
          html += '<div class="d-flex gap-2 mt-3">' +
            '<button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#budModal" data-fill=\'' +
            FT.jsonAttr({ category_id: b.category_id, amount: b.amount, month: b.month, year: b.year }) +
            '\'>Ubah</button>' +
            '<form method="post" data-confirm="Hapus anggaran ini?"><input type="hidden" name="action" value="delete">' +
            '<input type="hidden" name="id" value="' + FT.esc(b.id) + '"><button class="btn btn-sm btn-outline-danger">Hapus</button></form></div>';
        }
        html += '</div></div></div>';
      });
      if (!rows.length) html += '<div class="col-12"><div class="card card-body text-secondary">Belum ada anggaran untuk periode ini.</div></div>';
      html += '</div>';

      html += '<div class="modal fade" id="budModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="save" data-keep>' +
        '<div class="modal-header"><h5 class="modal-title">Atur Anggaran</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body"><div class="row g-3">' +
        '<div class="col-12"><label class="form-label">Kategori pengeluaran</label><select name="category_id" class="form-select" required>' +
        FT.wsCategories('expense').map(function (c) {
          return '<option value="' + FT.esc(c.id) + '">' + FT.esc(c.name) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="col-12"><label class="form-label">Batas anggaran</label><input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>' +
        '<div class="col-6"><label class="form-label">Bulan</label><select name="month" class="form-select">' +
        FT.MONTHS.slice(1).map(function (name, i) {
          return '<option value="' + (i + 1) + '"' + ((i + 1) === m ? ' selected' : '') + '>' + name + '</option>';
        }).join('') + '</select></div>' +
        '<div class="col-6"><label class="form-label">Tahun</label><input type="number" name="year" class="form-control" value="' +
        FT.esc(y) + '" min="2000" max="2100"></div>' +
        '</div></div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>';

      return { title: 'Anggaran Bulanan', actions: actions, content: html };
    },
    mount: function (root, params) {
      var W = FT.ws();
      var wid = Number(W.id);

      function deny(f) {
        closeModal(f);
        FT.flash('danger', 'Anda tidak memiliki izin untuk tindakan ini.');
        FT.navigate('dashboard');
      }

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var act = val(f, 'action');
          var per = period(params);

          if (act === 'save') {
            if (!FT.can('admin')) { deny(f); return; }
            var amount = FT.parseAmount(val(f, 'amount'));
            var cat = FT.db.byId('categories', val(f, 'category_id'));
            var bm = parseInt(val(f, 'month'), 10) || 0;
            var by = parseInt(val(f, 'year'), 10) || 0;
            if (amount === null || !cat || Number(cat.workspace_id) !== wid || cat.type !== 'expense' ||
                bm < 1 || bm > 12 || by < 2000 || by > 2100) {
              closeModal(f);
              FT.flash('danger', 'Data anggaran tidak valid (kategori harus pengeluaran, nominal > 0).');
              FT.navigate('budgets', { m: per.m, y: per.y });
              return;
            }
            var old = FT.db.find('budgets', function (b) {
              return Number(b.workspace_id) === wid && Number(b.category_id) === Number(cat.id) &&
                Number(b.month) === bm && Number(b.year) === by;
            });
            var now = FT.nowStamp();
            if (old) {
              FT.db.update('budgets', old.id, { amount: amount, updated_at: now });
              FT.audit('budget', old.id, 'update', { amount: old.amount }, { amount: amount, month: bm, year: by });
            } else {
              var created = FT.db.insert('budgets', {
                workspace_id: wid, category_id: Number(cat.id), amount: amount, month: bm, year: by,
                created_at: now, updated_at: now
              });
              FT.audit('budget', created.id, 'create', null,
                { category_id: Number(cat.id), amount: amount, month: bm, year: by });
            }
            closeModal(f);
            FT.flash('success', 'Anggaran disimpan.');
            FT.navigate('budgets', { m: bm, y: by });
          } else if (act === 'delete') {
            if (!FT.can('admin')) { deny(f); return; }
            var id = Number(val(f, 'id')) || 0;
            var row = FT.db.byId('budgets', id);
            if (row && Number(row.workspace_id) === wid) {
              FT.db.remove('budgets', id);
              FT.audit('budget', id, 'delete', row, null);
              FT.flash('success', 'Anggaran dihapus.');
            }
            FT.navigate('budgets', { m: per.m, y: per.y });
          }
        });
      });
    }
  };
})(window.FT = window.FT || {});
