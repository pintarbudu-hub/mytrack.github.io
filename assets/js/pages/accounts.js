/* Rekening: kartu saldo, riwayat, tambah/edit, dan status aktif. */
(function (FT) {
  'use strict';

  var TYPES = { cash: 'Uang Tunai', bank: 'Rekening Bank', ewallet: 'E-Wallet', other: 'Lainnya' };
  var TYPE_KEYS = ['cash', 'bank', 'ewallet', 'other'];

  function field(f, name) { return f.elements.namedItem(name); }

  function parseInitial(v) {
    var s = String(v == null ? '' : v).trim().replace(/,/g, '.');
    if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return null;
    var f = Math.round(parseFloat(s) * 100) / 100;
    return Math.abs(f) <= 9999999999999 ? f : null;
  }

  FT.pages = FT.pages || {};
  FT.pages.accounts = {
    render: function (params) {
      var W = FT.ws(), wid = Number(W.id);
      var accounts = FT.accountBalances();
      var idParam = params.get('id') || '';
      var detail = null, hist = [];

      if (idParam !== '') {
        var d = FT.accountBalances(idParam);
        if (d.length) {
          detail = d[0];
          hist = FT.db.filter('transactions', function (t) {
            return Number(t.workspace_id) === wid &&
              (Number(t.account_id) === Number(detail.id) || Number(t.transfer_to_account_id) === Number(detail.id));
          }).sort(function (a, b) {
            if (a.transaction_date !== b.transaction_date) return a.transaction_date < b.transaction_date ? 1 : -1;
            return Number(b.id) - Number(a.id);
          }).slice(0, 100);
        }
      }

      var html = '<div class="row g-3 mb-3">';
      accounts.forEach(function (a) {
        html += '<div class="col-md-6 col-xl-4"><div class="card h-100' + (Number(a.is_active) === 1 ? '' : ' opacity-50') + '">' +
          '<div class="card-body"><div class="d-flex justify-content-between"><div>' +
          '<div class="fw-semibold">' + FT.esc(a.account_name) + '</div>' +
          '<span class="badge text-bg-secondary">' + FT.esc(TYPES[a.account_type] || '') + '</span>' +
          (Number(a.is_active) === 1 ? '' : '<span class="badge text-bg-dark">Nonaktif</span>') +
          '</div><div class="text-end"><div class="small text-secondary">Saldo</div>' +
          '<div class="fs-5 fw-bold' + (Number(a.balance) < 0 ? ' text-expense' : '') + '">' + FT.rupiah(a.balance) + '</div></div></div>';
        if (a.description) html += '<div class="small text-secondary mt-2">' + FT.esc(a.description) + '</div>';
        html += '<div class="d-flex gap-2 mt-3"><a class="btn btn-sm btn-outline-primary" href="' +
          FT.esc(FT.hashUrl('accounts', { id: a.id })) + '">Riwayat</a>';
        if (FT.can('admin')) {
          html += '<button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#accModal" ' +
            'data-title="Edit Rekening" data-fill=\'' + FT.jsonAttr({
              id: a.id, account_name: a.account_name, account_type: a.account_type,
              initial_balance: a.initial_balance, description: a.description
            }) + '\'>Edit</button>' +
            '<form method="post"><input type="hidden" name="action" value="toggle">' +
            '<input type="hidden" name="id" value="' + Number(a.id) + '">' +
            '<button class="btn btn-sm btn-outline-secondary">' +
            (Number(a.is_active) === 1 ? 'Nonaktifkan' : 'Aktifkan') + '</button></form>';
        }
        html += '</div></div></div></div>';
      });
      html += '</div>';

      if (detail) {
        html += '<div class="card"><div class="card-header">Riwayat: ' + FT.esc(detail.account_name) +
          ' &mdash; saldo ' + FT.rupiah(detail.balance) + '</div>' +
          '<div class="table-responsive"><table class="table table-cards align-middle mb-0">' +
          '<thead><tr><th>Tanggal</th><th>Jenis</th><th>Keterangan</th><th class="text-end">Mutasi</th></tr></thead><tbody>';
        hist.forEach(function (t) {
          var inTx = t.type === 'income' ||
            (t.type === 'transfer' && Number(t.transfer_to_account_id) === Number(detail.id));
          var label;
          if (t.type === 'transfer') {
            var from = FT.db.byId('accounts', t.account_id);
            var to = t.transfer_to_account_id ? FT.db.byId('accounts', t.transfer_to_account_id) : null;
            label = inTx
              ? 'Transfer masuk dari ' + (from ? from.account_name : '')
              : 'Transfer keluar ke ' + (to ? to.account_name : '');
          } else {
            var c = t.category_id ? FT.db.byId('categories', t.category_id) : null;
            label = c ? c.name : '';
          }
          html += '<tr><td data-label="Tanggal">' + FT.fmtDate(t.transaction_date) + '</td>' +
            '<td data-label="Jenis">' + FT.esc(label) + '</td>' +
            '<td data-label="Keterangan">' + FT.esc(t.description) + '</td>' +
            '<td data-label="Mutasi" class="text-end fw-semibold ' + (inTx ? 'text-income' : 'text-expense') + '">' +
            (inTx ? '+' : '-') + FT.rupiah(t.amount) + '</td></tr>';
        });
        if (!hist.length) html += '<tr><td colspan="4" class="text-secondary">Belum ada transaksi.</td></tr>';
        html += '</tbody></table></div></div>';
      }

      html += '<div class="modal fade" id="accModal" tabindex="-1"><div class="modal-dialog">' +
        '<form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">' +
        '<div class="modal-header"><h5 class="modal-title">Rekening</h5>' +
        '<button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body">' +
        '<div class="mb-3"><label class="form-label">Nama rekening</label>' +
        '<input name="account_name" class="form-control" maxlength="100" required></div>' +
        '<div class="mb-3"><label class="form-label">Jenis</label><select name="account_type" class="form-select">' +
        TYPE_KEYS.map(function (k) { return '<option value="' + k + '">' + TYPES[k] + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="mb-3"><label class="form-label">Saldo awal</label>' +
        '<input type="number" step="0.01" name="initial_balance" class="form-control" value="0"></div>' +
        '<div class="mb-3"><label class="form-label">Deskripsi</label>' +
        '<input name="description" class="form-control" maxlength="255"></div>' +
        '</div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div>' +
        '</form></div></div>';

      return {
        title: 'Rekening',
        actions: FT.can('admin')
          ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#accModal" data-title="Tambah Rekening">' +
            '<i class="bi bi-plus-lg me-1"></i>Tambah Rekening</button>'
          : '',
        content: html
      };
    },
    mount: function (root) {
      function save(f, id) {
        if (!FT.can('admin')) return;
        var wid = Number(FT.ws().id);
        var name = String(field(f, 'account_name').value || '').trim();
        var type = String(field(f, 'account_type').value || '');
        var init = parseInitial(field(f, 'initial_balance').value);
        var desc = String(field(f, 'description').value || '').trim();
        var err = null, old = null;

        if (name === '' || Array.from(name).length > 100 || TYPE_KEYS.indexOf(type) < 0 || init === null) {
          err = 'Data rekening tidak valid.';
        }
        if (!err && FT.db.find('accounts', function (a) {
          return Number(a.workspace_id) === wid && Number(a.id) !== id &&
            String(a.account_name || '').trim().toLowerCase() === name.toLowerCase();
        })) err = 'Nama rekening sudah ada.';
        if (!err && id) {
          old = FT.wsRow('accounts', id);
          if (!old) err = 'Rekening tidak ditemukan.';
        }
        if (err) { FT.flash('danger', err); FT.navigate('accounts'); return; }

        var data = { account_name: name, account_type: type, initial_balance: init, description: desc || null };
        if (id) {
          data.updated_at = FT.nowStamp();
          FT.db.update('accounts', id, data);
          FT.audit('account', id, 'update', old ? Object.assign({}, old) : null, data);
        } else {
          data.workspace_id = wid;
          data.is_active = 1;
          data.created_at = FT.nowStamp();
          data.updated_at = data.created_at;
          var row = FT.db.insert('accounts', data);
          FT.audit('account', row.id, 'create', null, data);
        }
        FT.flash('success', 'Rekening disimpan.');
        var modal = root.querySelector('#accModal');
        if (modal && window.bootstrap) {
          var inst = bootstrap.Modal.getInstance(modal);
          if (inst) inst.hide();
        }
        FT.navigate('accounts');
      }

      function toggle(id) {
        if (!FT.can('admin')) return;
        var old = FT.wsRow('accounts', id);
        if (old) {
          var patch = { is_active: Number(old.is_active) === 1 ? 0 : 1, updated_at: FT.nowStamp() };
          FT.db.update('accounts', id, patch);
          FT.audit('account', id, 'toggle', Object.assign({}, old), patch);
          FT.flash('success', 'Status rekening diperbarui.');
        }
        FT.navigate('accounts');
      }

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var actionEl = field(f, 'action'), idEl = field(f, 'id');
          var action = actionEl ? actionEl.value : '';
          var id = idEl ? Number(idEl.value) || 0 : 0;
          if (action === 'save') save(f, id);
          else if (action === 'toggle') toggle(id);
        });
      });
    }
  };
})(window.FT = window.FT || {});
