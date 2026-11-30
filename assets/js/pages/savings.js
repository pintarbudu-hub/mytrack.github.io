/* Target tabungan: setoran dicatat sebagai kontribusi, bukan transaksi (localStorage). */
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

  var SB = { active: 'text-bg-primary', completed: 'text-bg-success', cancelled: 'text-bg-secondary' };
  var SL = { active: 'Aktif', completed: 'Tercapai', cancelled: 'Dibatalkan' };
  var ORDER = { active: 0, completed: 1, cancelled: 2 };

  FT.pages = FT.pages || {};
  FT.pages.savings = {
    render: function () {
      var W = FT.ws();
      var wid = Number(W.id);

      var actions = FT.can('admin')
        ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#goalModal" data-title="Target Baru"><i class="bi bi-plus-lg me-1"></i>Target Baru</button>'
        : '';

      var goals = FT.db.all('goals').filter(function (g) {
        return Number(g.workspace_id) === wid;
      }).map(function (g) {
        var contribs = FT.db.all('contributions').filter(function (c) {
          return Number(c.goal_id) === Number(g.id) && Number(c.workspace_id) === wid;
        });
        var saved = FT.sum(contribs, function (c) { return c.amount; });
        var hist = contribs.slice().sort(function (a, b) {
          var da = String(a.contributed_at || ''), db = String(b.contributed_at || '');
          if (da !== db) return da < db ? 1 : -1;
          return Number(b.id) - Number(a.id);
        }).slice(0, 20);
        return Object.assign({}, g, {
          status: g.status || 'active', saved: saved, hist: hist
        });
      }).sort(function (a, b) {
        var oa = ORDER[a.status] == null ? 3 : ORDER[a.status];
        var ob = ORDER[b.status] == null ? 3 : ORDER[b.status];
        if (oa !== ob) return oa - ob;
        var da = a.deadline ? 0 : 1, db = b.deadline ? 0 : 1;
        if (da !== db) return da - db;
        var sa = String(a.deadline || ''), sb = String(b.deadline || '');
        return sa < sb ? -1 : (sa > sb ? 1 : 0);
      });

      var html = '<div class="row g-3">';
      goals.forEach(function (g) {
        var p = Number(g.target_amount) > 0 ? Math.min(100, g.saved / Number(g.target_amount) * 100) : 0;
        html += '<div class="col-md-6 col-xl-4"><div class="card h-100"><div class="card-body">' +
          '<div class="d-flex justify-content-between"><div class="fw-semibold">' + FT.esc(g.goal_name) + '</div>' +
          '<span class="badge ' + (SB[g.status] || SB.active) + '">' + (SL[g.status] || SL.active) + '</span></div>' +
          '<div class="fs-4 fw-bold mt-1">' + one(p) + '%</div>' +
          '<div class="progress my-2"><div class="progress-bar bg-success" style="width:' + p + '%"></div></div>' +
          '<div class="small">' + FT.rupiah(g.saved) + ' dari ' + FT.rupiah(g.target_amount) + '</div>' +
          '<div class="small text-secondary">Kurang ' + FT.rupiah(Math.max(0, Number(g.target_amount) - g.saved)) +
          (g.deadline ? ' &middot; Deadline ' + FT.fmtDate(g.deadline) : '') + '</div>' +
          '<div class="d-flex flex-wrap gap-2 mt-3">';
        if (FT.can('editor') && g.status !== 'cancelled') {
          html += '<button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#contribModal" data-fill=\'' +
            FT.jsonAttr({ goal_id: g.id }) + '\'>Setor</button>';
        }
        html += '<button class="btn btn-sm btn-outline-secondary" data-bs-toggle="collapse" data-bs-target="#h' +
          FT.esc(g.id) + '">Riwayat</button>';
        if (FT.can('admin')) {
          html += '<button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#goalModal" data-title="Edit Target" data-fill=\'' +
            FT.jsonAttr({
              id: g.id, goal_name: g.goal_name, target_amount: g.target_amount, deadline: g.deadline
            }) + '\'><i class="bi bi-pencil"></i></button>';
          if (g.status !== 'completed') {
            html += '<form method="post"><input type="hidden" name="action" value="status">' +
              '<input type="hidden" name="id" value="' + FT.esc(g.id) + '">' +
              '<input type="hidden" name="status" value="' + (g.status === 'active' ? 'cancelled' : 'active') + '">' +
              '<button class="btn btn-sm btn-outline-secondary">' + (g.status === 'active' ? 'Batalkan' : 'Aktifkan') + '</button></form>';
          }
          html += '<form method="post" data-confirm="Hapus target beserta riwayat setoran?">' +
            '<input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="' + FT.esc(g.id) + '">' +
            '<button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form>';
        }
        html += '</div><div class="collapse mt-3" id="h' + FT.esc(g.id) + '">';
        g.hist.forEach(function (h) {
          html += '<div class="list-row small"><span>' + FT.fmtDate(h.contributed_at) + ' ' + FT.esc(h.note || '') +
            '</span><strong>' + FT.rupiah(h.amount) + '</strong></div>';
        });
        if (!g.hist.length) html += '<div class="small text-secondary">Belum ada setoran.</div>';
        html += '</div></div></div></div>';
      });
      if (!goals.length) html += '<div class="col-12"><div class="card card-body text-secondary">Belum ada target tabungan.</div></div>';
      html += '</div>';

      html += '<div class="modal fade" id="goalModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">' +
        '<div class="modal-header"><h5 class="modal-title">Target</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body"><div class="mb-3"><label class="form-label">Nama target</label>' +
        '<input name="goal_name" class="form-control" maxlength="100" placeholder="Dana darurat, Beli laptop..." required></div>' +
        '<div class="mb-3"><label class="form-label">Nominal target</label>' +
        '<input type="number" name="target_amount" class="form-control" min="0.01" step="0.01" required></div>' +
        '<div class="mb-3"><label class="form-label">Deadline (opsional)</label>' +
        '<input type="date" name="deadline" class="form-control"></div></div>' +
        '<div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>';

      html += '<div class="modal fade" id="contribModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="contribute" data-keep><input type="hidden" name="goal_id" value="">' +
        '<div class="modal-header"><h5 class="modal-title">Setor Tabungan</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body"><div class="mb-3"><label class="form-label">Nominal</label>' +
        '<input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>' +
        '<div class="mb-3"><label class="form-label">Tanggal</label>' +
        '<input type="date" name="contribution_date" class="form-control" value="' + FT.todayISO() + '" required></div>' +
        '<div class="mb-3"><label class="form-label">Catatan</label>' +
        '<input name="note" class="form-control" maxlength="255"></div></div>' +
        '<div class="modal-footer"><button class="btn btn-primary">Simpan Setoran</button></div></form></div></div>';

      return { title: 'Target Tabungan', actions: actions, content: html };
    },
    mount: function (root) {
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
          var id = Number(val(f, 'id')) || 0;

          if (act === 'save') {
            if (!FT.can('admin')) { deny(f); return; }
            var name = val(f, 'goal_name').trim();
            var target = FT.parseAmount(val(f, 'target_amount'));
            var dl = val(f, 'deadline').trim();
            if (name === '' || Array.from(name).length > 100 || target === null || (dl !== '' && !FT.validDate(dl))) {
              closeModal(f);
              FT.flash('danger', 'Data target tidak valid.');
              FT.navigate('savings');
              return;
            }
            var now = FT.nowStamp();
            if (id) {
              var g = FT.db.byId('goals', id);
              if (g && Number(g.workspace_id) === wid) {
                FT.db.update('goals', id, {
                  goal_name: name, target_amount: target, deadline: dl || null, updated_at: now
                });
                FT.audit('goal', id, 'update',
                  { goal_name: g.goal_name, target_amount: g.target_amount, deadline: g.deadline },
                  { goal_name: name, target_amount: target, deadline: dl || null });
                FT.flash('success', 'Target diperbarui.');
              }
            } else {
              var ng = FT.db.insert('goals', {
                workspace_id: wid, goal_name: name, target_amount: target, deadline: dl || null,
                status: 'active', created_at: now, updated_at: now
              });
              FT.audit('goal', ng.id, 'create', null,
                { goal_name: name, target_amount: target, deadline: dl || null });
              FT.flash('success', 'Target dibuat.');
            }
            closeModal(f);
            FT.navigate('savings');
          } else if (act === 'contribute') {
            if (!FT.can('editor')) { deny(f); return; }
            var gid = Number(val(f, 'goal_id')) || 0;
            var goal = FT.db.byId('goals', gid);
            var amt = FT.parseAmount(val(f, 'amount'));
            var date = val(f, 'contribution_date').trim();
            var note = val(f, 'note').trim();
            if (!goal || Number(goal.workspace_id) !== wid || goal.status === 'cancelled' ||
                amt === null || !FT.validDate(date) || Array.from(note).length > 255) {
              closeModal(f);
              FT.flash('danger', 'Data setoran tidak valid.');
              FT.navigate('savings');
              return;
            }
            var c = FT.db.insert('contributions', {
              workspace_id: wid, goal_id: gid, amount: amt, contributed_at: date,
              note: note || null, user_id: Number(FT.currentUser().id), created_at: FT.nowStamp()
            });
            var saved = FT.sum(FT.db.all('contributions').filter(function (x) {
              return Number(x.goal_id) === gid && Number(x.workspace_id) === wid;
            }), function (x) { return x.amount; });
            if (saved >= Number(goal.target_amount) && goal.status !== 'completed') {
              FT.db.update('goals', gid, { status: 'completed', updated_at: FT.nowStamp() });
            }
            FT.audit('contribution', c.id, 'create', null,
              { goal_id: gid, amount: amt, contributed_at: date });
            FT.flash('success', 'Setoran dicatat.');
            closeModal(f);
            FT.navigate('savings');
          } else if (act === 'status') {
            if (!FT.can('admin')) { deny(f); return; }
            var st = val(f, 'status');
            var sg = FT.db.byId('goals', id);
            if (sg && Number(sg.workspace_id) === wid && ['active', 'cancelled'].indexOf(st) >= 0) {
              FT.db.update('goals', id, { status: st, updated_at: FT.nowStamp() });
              FT.audit('goal', id, 'update', { status: sg.status }, { status: st });
              FT.flash('success', 'Status diperbarui.');
            }
            FT.navigate('savings');
          } else if (act === 'delete') {
            if (!FT.can('admin')) { deny(f); return; }
            var dg = FT.db.byId('goals', id);
            if (dg && Number(dg.workspace_id) === wid) {
              FT.db.removeWhere('contributions', function (c) {
                return Number(c.goal_id) === id && Number(c.workspace_id) === wid;
              });
              FT.db.remove('goals', id);
              FT.audit('goal', id, 'delete', dg, null);
              FT.flash('success', 'Target dihapus.');
            }
            FT.navigate('savings');
          }
        });
      });
    }
  };
})(window.FT = window.FT || {});
