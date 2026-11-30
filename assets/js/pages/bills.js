/* Pengingat tagihan: pembayaran jadi transaksi pengeluaran + pembayaran (localStorage). */
(function (FT) {
  'use strict';

  var REC = { none: 'Sekali', weekly: 'Mingguan', monthly: 'Bulanan', yearly: 'Tahunan' };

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

  FT.pages = FT.pages || {};
  FT.pages.bills = {
    render: function () {
      var W = FT.ws();
      var wid = Number(W.id);
      FT.runBillReminders(W.id);

      var actions = FT.can('admin')
        ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#billModal" data-title="Tambah Tagihan"><i class="bi bi-plus-lg me-1"></i>Tambah Tagihan</button>'
        : '';

      var payments = FT.db.all('payments').filter(function (p) { return Number(p.workspace_id) === wid; });
      var bills = FT.db.all('bills').filter(function (b) {
        return Number(b.workspace_id) === wid;
      }).map(function (b) {
        var paid = payments.filter(function (p) {
          return Number(p.bill_id) === Number(b.id) && p.paid_at;
        }).map(function (p) { return String(p.paid_at); }).sort();
        return Object.assign({}, b, {
          is_active: Number(b.is_active) === 0 ? 0 : 1,
          repeat_interval: b.repeat_interval || 'monthly',
          last_paid: paid.length ? paid[paid.length - 1] : null
        });
      }).sort(function (a, b) {
        if (Number(a.is_active) !== Number(b.is_active)) return Number(b.is_active) - Number(a.is_active);
        return String(a.due_date) < String(b.due_date) ? -1 : (String(a.due_date) > String(b.due_date) ? 1 : 0);
      });

      var html = '<div class="card"><div class="table-responsive"><table class="table table-cards align-middle mb-0">' +
        '<thead><tr><th>Tagihan</th><th>Jatuh tempo</th><th>Ulangi</th><th class="text-end">Nominal</th><th>Status</th><th></th></tr></thead><tbody>';
      bills.forEach(function (b) {
        var dd = FT.daysFromToday(b.due_date);
        var badge;
        if (!b.is_active) badge = '<span class="badge text-bg-success">Lunas</span>';
        else if (dd < 0) badge = '<span class="badge text-bg-danger">Terlambat ' + Math.abs(dd) + ' hari</span>';
        else if (dd <= 3) badge = '<span class="badge text-bg-warning">' + (dd === 0 ? 'Hari ini' : dd + ' hari lagi') + '</span>';
        else badge = '<span class="badge text-bg-secondary">' + dd + ' hari lagi</span>';
        if (b.last_paid) badge += '<div class="small text-secondary">Terakhir bayar ' + FT.fmtDate(b.last_paid) + '</div>';

        html += '<tr class="' + (b.is_active ? '' : 'opacity-50') + '">' +
          '<td data-label="Tagihan" class="fw-medium">' + FT.esc(b.bill_name) + '</td>' +
          '<td data-label="Jatuh tempo">' + FT.fmtDate(b.due_date) + '</td>' +
          '<td data-label="Ulangi">' + FT.esc(REC[b.repeat_interval] || '') + '</td>' +
          '<td data-label="Nominal" class="text-end">' + FT.rupiah(b.amount) + '</td>' +
          '<td data-label="Status">' + badge + '</td>' +
          '<td class="text-end text-nowrap">';
        if (FT.can('editor') && b.is_active) {
          html += '<button class="btn btn-sm btn-success" data-bs-toggle="modal" data-bs-target="#payModal" data-fill=\'' +
            FT.jsonAttr({ id: b.id, amount: b.amount }) + '\'>Bayar</button> ';
        }
        if (FT.can('admin')) {
          html += '<button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#billModal" data-title="Edit Tagihan" data-fill=\'' +
            FT.jsonAttr({
              id: b.id, bill_name: b.bill_name, amount: b.amount, due_date: b.due_date,
              recurrence: b.repeat_interval, reminder_days_before: b.reminder_days_before
            }) + '\'><i class="bi bi-pencil"></i></button>' +
            '<form method="post" class="d-inline" data-confirm="Hapus tagihan ini?">' +
            '<input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="' + FT.esc(b.id) + '">' +
            '<button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form>';
        }
        html += '</td></tr>';
      });
      if (!bills.length) html += '<tr><td colspan="6" class="text-secondary text-center py-4">Belum ada tagihan.</td></tr>';
      html += '</tbody></table></div></div>';
      html += '<p class="small text-secondary mt-3">Pengingat dibuat pada H-3, H-1, dan hari jatuh tempo (otomatis saat aplikasi dibuka, atau via <code>cron/reminders.php</code>).</p>';

      html += '<div class="modal fade" id="billModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">' +
        '<div class="modal-header"><h5 class="modal-title">Tagihan</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body"><div class="row g-3">' +
        '<div class="col-12"><label class="form-label">Nama tagihan</label>' +
        '<input name="bill_name" class="form-control" maxlength="100" placeholder="Internet, listrik, cicilan..." required></div>' +
        '<div class="col-6"><label class="form-label">Nominal</label>' +
        '<input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>' +
        '<div class="col-6"><label class="form-label">Jatuh tempo</label>' +
        '<input type="date" name="due_date" class="form-control" required></div>' +
        '<div class="col-6"><label class="form-label">Pengulangan</label><select name="recurrence" class="form-select">' +
        Object.keys(REC).map(function (k) {
          return '<option value="' + k + '"' + (k === 'monthly' ? ' selected' : '') + '>' + REC[k] + '</option>';
        }).join('') + '</select></div>' +
        '<div class="col-6"><label class="form-label">Ingatkan (hari sebelum)</label>' +
        '<select name="reminder_days_before" class="form-select"><option value="3">3 hari</option>' +
        '<option value="1">1 hari</option><option value="0">Hari H saja</option></select></div>' +
        '</div></div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>';

      var accs = FT.wsAccounts();
      html += '<div class="modal fade" id="payModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="pay" data-keep><input type="hidden" name="id" value="">' +
        '<div class="modal-header"><h5 class="modal-title">Bayar Tagihan</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body"><div class="mb-3"><label class="form-label">Dibayar dari rekening</label>' +
        '<select name="account_id" class="form-select" required>' + accs.map(function (a) {
          return '<option value="' + FT.esc(a.id) + '">' + FT.esc(a.account_name) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="mb-3"><label class="form-label">Nominal dibayar</label>' +
        '<input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div></div>' +
        '<div class="modal-footer"><button class="btn btn-success">Bayar</button></div></form></div></div>';

      return { title: 'Pengingat Tagihan', actions: actions, content: html };
    },
    mount: function (root) {
      var W = FT.ws();
      var wid = Number(W.id);
      var uid = Number(FT.currentUser().id);

      function deny(f) {
        closeModal(f);
        FT.flash('danger', 'Anda tidak memiliki izin untuk tindakan ini.');
        FT.navigate('dashboard');
      }

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var act = val(f, 'action');
          var id = Number(val(f, 'id')) || 0;

          if (act === 'save') {
            if (!FT.can('admin')) { deny(f); return; }
            var name = val(f, 'bill_name').trim();
            var amt = FT.parseAmount(val(f, 'amount'));
            var due = val(f, 'due_date').trim();
            var rec = val(f, 'recurrence').trim();
            var rem = parseInt(val(f, 'reminder_days_before'), 10);
            if (isNaN(rem)) rem = 0;
            if (name === '' || Array.from(name).length > 100 || amt === null || !FT.validDate(due) ||
                !REC[rec] || rem < 0 || rem > 3) {
              closeModal(f);
              FT.flash('danger', 'Data tagihan tidak valid.');
              FT.navigate('bills');
              return;
            }
            var now = FT.nowStamp();
            if (id) {
              var b = FT.db.byId('bills', id);
              if (b && Number(b.workspace_id) === wid) {
                FT.db.update('bills', id, {
                  bill_name: name, amount: amt, due_date: due, repeat_interval: rec,
                  reminder_days_before: rem, updated_at: now
                });
                FT.audit('bill', id, 'update',
                  {
                    bill_name: b.bill_name, amount: b.amount, due_date: b.due_date,
                    repeat_interval: b.repeat_interval, reminder_days_before: b.reminder_days_before
                  },
                  { bill_name: name, amount: amt, due_date: due, repeat_interval: rec, reminder_days_before: rem });
                FT.flash('success', 'Tagihan diperbarui.');
              }
            } else {
              var nb = FT.db.insert('bills', {
                workspace_id: wid, bill_name: name, amount: amt, due_date: due,
                repeat_interval: rec, reminder_days_before: rem, is_active: 1,
                category_id: null, account_id: null, created_at: now, updated_at: now
              });
              FT.audit('bill', nb.id, 'create', null,
                { bill_name: name, amount: amt, due_date: due, repeat_interval: rec });
              FT.flash('success', 'Tagihan ditambahkan.');
            }
            closeModal(f);
            FT.navigate('bills');
          } else if (act === 'pay') {
            if (!FT.can('editor')) { deny(f); return; }
            var bill = FT.db.byId('bills', id);
            var acc = FT.db.byId('accounts', val(f, 'account_id'));
            var paid = FT.parseAmount(val(f, 'amount'));
            var cats = FT.db.all('categories').filter(function (c) {
              return Number(c.workspace_id) === wid && c.type === 'expense';
            }).sort(function (a, b) {
              var an = String(a.name) === 'Tagihan' ? 0 : 1;
              var bn = String(b.name) === 'Tagihan' ? 0 : 1;
              if (an !== bn) return an - bn;
              return Number(a.id) - Number(b.id);
            });
            var cat = cats.length ? cats[0] : null;
            if (!bill || Number(bill.workspace_id) !== wid || Number(bill.is_active) === 0 ||
                !acc || Number(acc.workspace_id) !== wid || Number(acc.is_active) === 0 ||
                paid === null || !cat) {
              closeModal(f);
              FT.flash('danger', 'Pembayaran tidak valid.');
              FT.navigate('bills');
              return;
            }
            var tx = FT.db.insert('transactions', {
              workspace_id: wid, account_id: Number(acc.id), category_id: Number(cat.id),
              user_id: uid, type: 'expense', amount: paid, transaction_date: FT.todayISO(),
              description: 'Bayar tagihan: ' + bill.bill_name,
              created_at: FT.nowStamp(), updated_at: FT.nowStamp()
            });
            FT.db.insert('payments', {
              workspace_id: wid, bill_id: Number(bill.id), transaction_id: tx.id,
              user_id: uid, amount: paid, paid_at: FT.nowStamp()
            });
            var repeat = bill.repeat_interval || 'monthly';
            if (repeat === 'none') {
              FT.db.update('bills', bill.id, { is_active: 0, updated_at: FT.nowStamp() });
            } else {
              var next = repeat === 'weekly' ? FT.addDays(bill.due_date, 7)
                : (repeat === 'yearly' ? FT.addMonths(bill.due_date, 12) : FT.addMonths(bill.due_date, 1));
              FT.db.update('bills', bill.id, { due_date: next, updated_at: FT.nowStamp() });
            }
            FT.audit('transaction', tx.id, 'create', null, { bill: bill.bill_name, amount: paid });
            FT.flash('success', 'Tagihan dibayar dan dicatat sebagai pengeluaran.');
            closeModal(f);
            FT.navigate('bills');
          } else if (act === 'delete') {
            if (!FT.can('admin')) { deny(f); return; }
            var del = FT.db.byId('bills', id);
            if (del && Number(del.workspace_id) === wid) {
              FT.db.removeWhere('payments', function (p) { return Number(p.bill_id) === id; });
              FT.db.remove('bills', id);
              FT.audit('bill', id, 'delete', del, null);
              FT.flash('success', 'Tagihan dihapus.');
            }
            FT.navigate('bills');
          }
        });
      });
    }
  };
})(window.FT = window.FT || {});
