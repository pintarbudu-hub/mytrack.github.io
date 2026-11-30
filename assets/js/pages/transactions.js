/* Transaksi: daftar, filter, tambah/edit, dan transfer antar rekening. */
(function (FT) {
  'use strict';

  var TYPES = [['income', 'Pemasukan'], ['expense', 'Pengeluaran'], ['transfer', 'Transfer']];
  var MODAL_TYPES = [['expense', 'Pengeluaran'], ['income', 'Pemasukan'], ['transfer', 'Transfer']];
  var TYPE_KEYS = ['income', 'expense', 'transfer'];

  function field(f, name) { return f.elements.namedItem(name); }

  FT.pages = FT.pages || {};
  FT.pages.transactions = {
    render: function (params) {
      var W = FT.ws(), wid = Number(W.id);
      var s = params.get('s') || '', from = params.get('from') || '', to = params.get('to') || '';
      var cat = parseInt(params.get('category_id'), 10) || 0;
      var acc = parseInt(params.get('account_id'), 10) || 0;
      var type = params.get('type') || '';
      if (TYPE_KEYS.indexOf(type) < 0) type = '';

      var tx = FT.db.filter('transactions', function (t) { return Number(t.workspace_id) === wid; });
      tx = tx.filter(function (t) {
        if (s !== '' && String(t.description || '').toLowerCase().indexOf(s.toLowerCase()) < 0) return false;
        if (FT.validDate(from) && t.transaction_date < from) return false;
        if (FT.validDate(to) && t.transaction_date > to) return false;
        if (cat && Number(t.category_id) !== cat) return false;
        if (acc && Number(t.account_id) !== acc && Number(t.transfer_to_account_id) !== acc) return false;
        if (type && t.type !== type) return false;
        return true;
      });
      var total = tx.length;
      var pg = FT.paginate(total, params.get('page'), 15);
      var rows = tx.sort(function (a, b) {
        if (a.transaction_date !== b.transaction_date) return a.transaction_date < b.transaction_date ? 1 : -1;
        return Number(b.id) - Number(a.id);
      }).slice(pg.offset, pg.offset + pg.per);

      var accounts = FT.wsAccounts(false);
      var activeAcc = accounts.filter(function (a) { return Number(a.is_active) === 1; });
      var cats = FT.wsCategories();

      var html = '<form class="card card-body mb-3" method="get"><div class="row g-2">' +
        '<div class="col-12 col-md-4"><input name="s" class="form-control" placeholder="Cari keterangan..." value="' + FT.esc(s) + '"></div>' +
        '<div class="col-6 col-md-2"><input type="date" name="from" class="form-control" value="' + FT.esc(from) + '" title="Dari"></div>' +
        '<div class="col-6 col-md-2"><input type="date" name="to" class="form-control" value="' + FT.esc(to) + '" title="Sampai"></div>' +
        '<div class="col-6 col-md-2"><select name="type" class="form-select"><option value="">Semua jenis</option>' +
          TYPES.map(function (t) {
            return '<option value="' + t[0] + '"' + (type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
          }).join('') + '</select></div>' +
        '<div class="col-6 col-md-2"><select name="category_id" class="form-select"><option value="">Semua kategori</option>' +
          cats.map(function (c) {
            return '<option value="' + Number(c.id) + '"' + (cat === Number(c.id) ? ' selected' : '') + '>' +
              FT.esc(c.name) + ' (' + (c.type === 'income' ? 'masuk' : 'keluar') + ')</option>';
          }).join('') + '</select></div>' +
        '<div class="col-6 col-md-3"><select name="account_id" class="form-select"><option value="">Semua rekening</option>' +
          accounts.map(function (a) {
            return '<option value="' + Number(a.id) + '"' + (acc === Number(a.id) ? ' selected' : '') + '>' +
              FT.esc(a.account_name) + '</option>';
          }).join('') + '</select></div>' +
        '<div class="col-6 col-md-3 d-flex gap-2"><button class="btn btn-primary flex-fill">Filter</button>' +
          '<a class="btn btn-outline-secondary" href="#/transactions">Reset</a></div>' +
        '</div></form>';

      html += '<div class="card"><div class="table-responsive"><table class="table table-cards align-middle mb-0">' +
        '<thead><tr><th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th>Rekening</th><th>Oleh</th>' +
        '<th class="text-end">Nominal</th><th></th></tr></thead><tbody>';
      rows.forEach(function (t) {
        var cl = t.type === 'income' ? 'text-income' : (t.type === 'expense' ? 'text-expense' : 'text-secondary');
        var sign = t.type === 'income' ? '+' : (t.type === 'expense' ? '-' : '');
        var c = t.category_id ? FT.db.byId('categories', t.category_id) : null;
        var a = FT.db.byId('accounts', t.account_id);
        var a2 = t.transfer_to_account_id ? FT.db.byId('accounts', t.transfer_to_account_id) : null;
        var u = FT.db.byId('users', t.user_id);
        html += '<tr><td data-label="Tanggal">' + FT.fmtDate(t.transaction_date) + '</td>' +
          '<td data-label="Keterangan">' + FT.esc(t.description || '-') + '</td>' +
          '<td data-label="Kategori">' + (t.type === 'transfer'
            ? '<span class="badge text-bg-secondary">Transfer</span>' : FT.esc(c ? c.name : '')) + '</td>' +
          '<td data-label="Rekening">' + FT.esc(a ? a.account_name : '') + (t.type === 'transfer'
            ? ' &rarr; ' + FT.esc(a2 ? a2.account_name : '') : '') + '</td>' +
          '<td data-label="Oleh">' + FT.esc(u ? u.name : '') + '</td>' +
          '<td data-label="Nominal" class="text-end fw-semibold text-nowrap ' + cl + '">' + sign + FT.rupiah(t.amount) + '</td>' +
          '<td class="text-end text-nowrap">';
        if (FT.can('editor')) {
          html += '<button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#txModal" data-title="Edit Transaksi" ' +
            'data-fill=\'' + FT.jsonAttr({
              id: t.id, type: t.type, amount: t.amount, category_id: t.category_id, account_id: t.account_id,
              transfer_to_account_id: t.transfer_to_account_id, transaction_date: t.transaction_date, description: t.description
            }) + '\'><i class="bi bi-pencil"></i></button>';
        }
        if (FT.can('admin')) {
          html += '<form method="post" class="d-inline" data-confirm="Hapus transaksi ini?">' +
            '<input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="' + Number(t.id) + '">' +
            '<button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form>';
        }
        html += '</td></tr>';
      });
      if (!rows.length) html += '<tr><td colspan="7" class="text-secondary py-4 text-center">Tidak ada transaksi.</td></tr>';
      html += '</tbody></table></div><div class="card-footer d-flex flex-wrap justify-content-between align-items-center gap-2">' +
        '<span class="small text-secondary">' + total + ' transaksi</span>' + FT.pager(pg, 'transactions', params) + '</div></div>';

      if (FT.can('editor')) {
        html += '<div class="modal fade" id="txModal" tabindex="-1"><div class="modal-dialog">' +
          '<form class="modal-content" method="post" id="txForm">' +
          '<input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">' +
          '<div class="modal-header"><h5 class="modal-title">Transaksi</h5>' +
          '<button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
          '<div class="modal-body"><div class="row g-3">' +
          '<div class="col-6"><label class="form-label">Jenis</label><select name="type" class="form-select">' +
            MODAL_TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select></div>' +
          '<div class="col-6"><label class="form-label">Nominal</label>' +
            '<input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>' +
          '<div class="col-6"><label class="form-label">Rekening <span class="text-secondary small">(asal)</span></label>' +
            '<select name="account_id" class="form-select" required>' +
            accounts.map(function (a) {
              return '<option value="' + Number(a.id) + '"' + (Number(a.is_active) === 1 ? '' : ' disabled') + '>' +
                FT.esc(a.account_name) + '</option>';
            }).join('') + '</select></div>' +
          '<div class="col-6 tx-cat"><label class="form-label">Kategori</label>' +
            '<select name="category_id" id="txCategory" class="form-select"><option value="">Pilih...</option>' +
            cats.map(function (c) {
              return '<option value="' + Number(c.id) + '" data-type="' + FT.esc(c.type) + '">' + FT.esc(c.name) + '</option>';
            }).join('') + '</select></div>' +
          '<div class="col-6 tx-to" style="display:none"><label class="form-label">Rekening tujuan</label>' +
            '<select name="transfer_to_account_id" class="form-select"><option value="">Pilih...</option>' +
            activeAcc.map(function (a) {
              return '<option value="' + Number(a.id) + '">' + FT.esc(a.account_name) + '</option>';
            }).join('') + '</select></div>' +
          '<div class="col-12"><label class="form-label">Tanggal</label>' +
            '<input type="date" name="transaction_date" class="form-control" value="' + FT.todayISO() + '" required></div>' +
          '<div class="col-12"><label class="form-label">Keterangan</label>' +
            '<input name="description" class="form-control" maxlength="255"></div>' +
          '</div></div><div class="modal-footer"><button class="btn btn-primary">Simpan</button>' +
          '</div></form></div></div>';
      }

      return {
        title: 'Transaksi',
        actions: FT.can('editor')
          ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#txModal" data-title="Tambah Transaksi">' +
            '<i class="bi bi-plus-lg me-1"></i>Tambah</button>'
          : '',
        content: html
      };
    },
    mount: function (root, params) {
      var form = root.querySelector('#txForm');
      var typeSel = form ? field(form, 'type') : null;
      var catSel = form ? field(form, 'category_id') : null;
      var toSel = form ? field(form, 'transfer_to_account_id') : null;
      var catWrap = form ? form.querySelector('.tx-cat') : null;
      var toWrap = form ? form.querySelector('.tx-to') : null;

      function sync() {
        if (!form || !typeSel || !catSel || !toSel) return;
        var transfer = typeSel.value === 'transfer';
        if (catWrap) catWrap.style.display = transfer ? 'none' : '';
        if (toWrap) toWrap.style.display = transfer ? '' : 'none';
        catSel.required = !transfer;
        catSel.disabled = transfer;
        toSel.required = transfer;
        toSel.disabled = !transfer;
        Array.prototype.forEach.call(catSel.options, function (o) {
          var ok = !transfer && !!o.value && o.getAttribute('data-type') === typeSel.value;
          o.hidden = !!o.value && !ok;
          o.disabled = !!o.value && !ok;
        });
        if (!transfer && catSel.value) {
          var chosen = catSel.options[catSel.selectedIndex];
          if (!chosen || chosen.disabled) catSel.value = '';
        }
      }
      if (form) {
        form.addEventListener('ft:filled', sync);
        if (typeSel) typeSel.addEventListener('change', sync);
        sync();
      }

      function saveTx(f, id) {
        if (!FT.can('editor')) return;
        var W = FT.ws(), u = FT.currentUser();
        var type = String(field(f, 'type').value || '');
        var amount = FT.parseAmount(field(f, 'amount').value);
        var date = String(field(f, 'transaction_date').value || '');
        var accId = Number(field(f, 'account_id').value) || 0;
        var catId = Number(field(f, 'category_id').value) || 0;
        var toId = Number(field(f, 'transfer_to_account_id').value) || 0;
        var desc = String(field(f, 'description').value || '').trim();
        var err = null, acc = null, old = null;

        if (TYPE_KEYS.indexOf(type) < 0) err = 'Jenis transaksi tidak valid.';
        else if (amount === null) err = 'Nominal harus lebih besar dari nol.';
        else if (!FT.validDate(date)) err = 'Tanggal tidak valid.';
        else if (Array.from(desc).length > 255) err = 'Keterangan terlalu panjang.';
        else {
          acc = FT.wsRow('accounts', accId);
          if (!acc) err = 'Rekening tidak valid.';
        }
        if (!err && id) {
          old = FT.wsRow('transactions', id);
          if (!old) err = 'Transaksi tidak ditemukan.';
        }
        if (!err && Number(acc.is_active) !== 1 && (!old || Number(old.account_id) !== accId)) {
          err = 'Rekening nonaktif tidak dapat dipakai.';
        }
        if (!err) {
          if (type === 'transfer') {
            catId = null;
            var to = FT.wsRow('accounts', toId);
            if (!to) err = 'Rekening tujuan tidak valid.';
            else if (toId === accId) err = 'Rekening tujuan harus berbeda dari rekening asal.';
            else if (Number(to.is_active) !== 1 && (!old || Number(old.transfer_to_account_id) !== toId)) {
              err = 'Rekening tujuan nonaktif.';
            }
          } else {
            toId = null;
            var c = FT.wsRow('categories', catId);
            if (!c || c.type !== type) err = 'Kategori tidak sesuai dengan jenis transaksi.';
          }
        }
        if (err) { FT.flash('danger', err); FT.navigate('transactions'); return; }

        var data = {
          type: type, amount: amount, transaction_date: date, account_id: accId,
          category_id: catId, transfer_to_account_id: toId, description: desc || null,
          workspace_id: Number(W.id), user_id: Number(u.id)
        };
        if (id) {
          FT.db.update('transactions', id, data);
          FT.audit('transaction', id, 'update', old ? Object.assign({}, old) : null, data);
        } else {
          var row = FT.db.insert('transactions', data);
          FT.audit('transaction', row.id, 'create', null, data);
        }
        FT.flash('success', 'Transaksi disimpan.');
        var modal = root.querySelector('#txModal');
        if (modal && window.bootstrap) {
          var inst = bootstrap.Modal.getInstance(modal);
          if (inst) inst.hide();
        }
        FT.navigate('transactions');
      }

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var actionEl = field(f, 'action'), idEl = field(f, 'id');
          var action = actionEl ? actionEl.value : '';
          var id = idEl ? Number(idEl.value) || 0 : 0;
          if (action === 'save') { saveTx(f, id); return; }
          if (action === 'delete' && FT.can('admin')) {
            var old = FT.wsRow('transactions', id);
            if (old) {
              FT.db.remove('transactions', id);
              FT.audit('transaction', id, 'delete', Object.assign({}, old), null);
              FT.flash('success', 'Transaksi dihapus.');
            }
            FT.navigate('transactions');
          }
        });
      });

      if (params.get('new') === '1' && form && FT.can('editor')) {
        var modalEl = root.querySelector('#txModal');
        if (modalEl && window.bootstrap) {
          var trigger = document.createElement('button');
          trigger.type = 'button';
          trigger.setAttribute('data-bs-toggle', 'modal');
          trigger.setAttribute('data-bs-target', '#txModal');
          trigger.setAttribute('data-title', 'Tambah Transaksi');
          document.body.appendChild(trigger);
          bootstrap.Modal.getOrCreateInstance(modalEl).show(trigger);
          trigger.remove();
        }
      }
    }
  };
})(window.FT = window.FT || {});
