/* Workspace: kelola workspace, anggota, dan jejak audit (localStorage). */
(function (FT) {
  'use strict';

  function badge(role) {
    return '<span class="badge text-bg-secondary">' + FT.esc(FT.ROLE_LABEL[role] || role) + '</span>';
  }

  FT.pages = FT.pages || {};
  FT.pages.workspace = {
    render: function () {
      var W = FT.ws();
      var uid = FT.currentUser().id;
      var wid = Number(W.id);
      var mine = FT.userWorkspaces(uid);
      var members = FT.workspaceMembers(wid);
      var logs = FT.can('admin') ? FT.db.filter('audit', function (l) {
        return Number(l.workspace_id) === wid;
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); }).slice(0, 30) : [];

      var html = '<div class="row g-3">' +
        '<div class="col-lg-4"><div class="card"><div class="card-header">Workspace Saya</div><div class="card-body py-1">';
      mine.forEach(function (w) {
        html += '<div class="list-row"><div>' + FT.esc(w.name) + ' ' + badge(w.role) +
          (Number(w.id) === wid ? ' <span class="badge text-bg-primary">Aktif</span>' : '') + '</div>' +
          (Number(w.id) !== wid
            ? '<button class="btn btn-sm btn-outline-primary" data-ws-switch="' + Number(w.id) + '">Buka</button>' : '') +
          '</div>';
      });
      html += '</div></div>';

      if (FT.can('owner')) {
        html += '<div class="card mt-3"><div class="card-header">Pengaturan</div><div class="card-body">' +
          '<form method="post"><input type="hidden" name="action" value="update">' +
            '<div class="mb-2"><input name="name" class="form-control" value="' + FT.esc(W.name) + '" maxlength="100" required></div>' +
            '<div class="mb-2"><input name="description" class="form-control" value="' + FT.esc(W.description) + '" maxlength="255" placeholder="Deskripsi"></div>' +
            '<button class="btn btn-primary btn-sm">Simpan</button></form></div></div>';
      }
      html += '</div>';

      html += '<div class="col-lg-8"><div class="card"><div class="card-header">Anggota &mdash; ' + FT.esc(W.name) + '</div>' +
        '<div class="table-responsive"><table class="table table-cards align-middle mb-0"><thead><tr>' +
        '<th>Nama</th><th>Email</th><th>Role</th><th></th></tr></thead><tbody>';
      members.forEach(function (m) {
        var isOwner = m.role === 'owner';
        html += '<tr><td data-label="Nama">' + FT.esc(m.name) + '</td><td data-label="Email">' + FT.esc(m.email) + '</td>' +
          '<td data-label="Role">';
        if (FT.can('admin') && !isOwner) {
          html += '<form method="post" class="d-flex gap-1"><input type="hidden" name="action" value="set_role">' +
            '<input type="hidden" name="user_id" value="' + Number(m.id) + '">' +
            '<select name="role" class="form-select form-select-sm">' + ['admin', 'editor', 'viewer'].map(function (r) {
              return '<option value="' + r + '"' + (m.role === r ? ' selected' : '') + '>' + FT.esc(FT.ROLE_LABEL[r]) + '</option>';
            }).join('') + '</select></form>';
        } else {
          html += badge(m.role);
        }
        html += '</td><td class="text-end">';
        if (FT.can('admin') && !isOwner) {
          html += '<form method="post" data-confirm="Hapus anggota ini?"><input type="hidden" name="action" value="remove">' +
            '<input type="hidden" name="user_id" value="' + Number(m.id) + '">' +
            '<button class="btn btn-sm btn-outline-danger"><i class="bi bi-person-x"></i></button></form>';
        }
        html += '</td></tr>';
      });
      html += '</tbody></table></div>';

      if (FT.can('admin')) {
        html += '<div class="card-body border-top"><form method="post" class="row g-2">' +
          '<input type="hidden" name="action" value="add_member">' +
          '<div class="col-md-6"><input type="email" name="email" class="form-control" placeholder="Email pengguna terdaftar" required></div>' +
          '<div class="col-6 col-md-3"><select name="role" class="form-select">' +
            '<option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option>' +
          '</select></div>' +
          '<div class="col-6 col-md-3"><button class="btn btn-primary w-100">Undang</button></div></form></div>';
      }
      html += '</div>';

      html += '<div class="card mt-3"><div class="card-body d-flex flex-wrap gap-2 justify-content-between align-items-center">';
      if (W.role !== 'owner') {
        html += '<form method="post" data-confirm="Keluar dari workspace ini?"><input type="hidden" name="action" value="leave">' +
          '<button class="btn btn-outline-danger btn-sm">Keluar dari workspace</button></form>';
      }
      if (FT.can('owner')) {
        html += '<form method="post" class="d-flex gap-2 flex-wrap" data-confirm="Hapus workspace beserta SEMUA datanya secara permanen?">' +
          '<input type="hidden" name="action" value="delete">' +
          '<input name="confirm_name" class="form-control form-control-sm w-auto" placeholder="Ketik nama workspace" required>' +
          '<button class="btn btn-danger btn-sm">Hapus workspace</button></form>';
      }
      html += '</div></div></div></div>';

      if (logs.length) {
        html += '<div class="card mt-3"><div class="card-header">Audit Log (30 terakhir)</div>' +
          '<div class="table-responsive"><table class="table table-sm mb-0"><thead><tr>' +
          '<th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Perubahan</th></tr></thead><tbody>';
        logs.forEach(function (l) {
          var u = FT.db.byId('users', l.user_id);
          var raw = l.new_data || l.old_data || '';
          var text = typeof raw === 'string' ? raw : JSON.stringify(raw);
          html += '<tr><td class="text-nowrap">' + FT.esc(l.created_at) + '</td><td>' + FT.esc(u ? u.name : '') + '</td>' +
            '<td>' + FT.esc(l.entity + ' #' + l.entity_id + ' ' + l.action) + '</td>' +
            '<td class="small text-secondary" style="max-width:420px;word-break:break-all">' +
            FT.esc(String(text).slice(0, 160)) + '</td></tr>';
        });
        html += '</tbody></table></div></div>';
      }

      html += '<div class="modal fade" id="wsModal" tabindex="-1"><div class="modal-dialog">' +
        '<form class="modal-content" method="post"><input type="hidden" name="action" value="create" data-keep>' +
          '<div class="modal-header"><h5 class="modal-title">Workspace Baru</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
          '<div class="modal-body">' +
            '<div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" maxlength="100" placeholder="Keuangan Keluarga" required></div>' +
            '<div class="mb-3"><label class="form-label">Deskripsi</label><input name="description" class="form-control" maxlength="255"></div>' +
          '</div>' +
          '<div class="modal-footer"><button class="btn btn-primary">Buat</button></div></form></div></div>';

      return {
        title: 'Workspace',
        actions: '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#wsModal">' +
          '<i class="bi bi-plus-lg me-1"></i>Workspace Baru</button>',
        content: html
      };
    },
    mount: function (root) {
      var W = FT.ws();
      if (!W) return;
      var uid = FT.currentUser().id;
      var wid = Number(W.id);
      var modal = root.querySelector('#wsModal');

      function finish(msg) {
        if (modal && window.bootstrap && window.bootstrap.Modal) {
          window.bootstrap.Modal.getOrCreateInstance(modal).hide();
        }
        FT.flash('success', msg);
        FT.render();
      }

      /* Select role di tabel mengirim form seperti onchange="this.form.submit()" di versi lama. */
      root.querySelectorAll('form select[name="role"]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          var f = sel.form;
          if (f.requestSubmit) f.requestSubmit();
          else f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        });
      });

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var act = String(f.elements.action.value || '');

          if (act === 'create') {
            var name = String(f.elements.name.value || '').trim();
            var desc = String(f.elements.description.value || '').trim().slice(0, 255);
            if (name === '' || Array.from(name).length > 100) {
              FT.flash('danger', 'Nama workspace wajib diisi (maks. 100 karakter).');
              FT.render();
              return;
            }
            var newId = FT.createWorkspace(uid, name, desc);
            FT.setWs(newId);
            FT.audit('workspace', newId, 'create', null, { name: name, description: desc });
            finish('Workspace dibuat.');
            return;
          }

          if (act === 'update') {
            if (!FT.can('owner')) return;
            var n = String(f.elements.name.value || '').trim();
            var d = String(f.elements.description.value || '').trim().slice(0, 255) || null;
            if (n === '' || Array.from(n).length > 100) {
              FT.flash('danger', 'Nama tidak valid.');
              FT.render();
              return;
            }
            var oldData = { name: W.name, description: W.description };
            var newData = { name: n, description: d };
            FT.audit('workspace', wid, 'update', oldData, newData);
            FT.db.update('workspaces', wid, { name: n, description: d, updated_at: FT.nowStamp() });
            FT.flash('success', 'Workspace diperbarui.');
            FT.render();
            return;
          }

          if (act === 'add_member') {
            if (!FT.can('admin')) return;
            var role = String(f.elements.role.value || '');
            var email = String(f.elements.email.value || '').trim().toLowerCase();
            var target = FT.db.find('users', function (u) { return u.email === email; });
            if (['admin', 'editor', 'viewer'].indexOf(role) < 0) {
              FT.flash('danger', 'Role tidak valid.');
            } else if (!target) {
              FT.flash('danger', 'Pengguna dengan email tersebut belum terdaftar. Minta ia mendaftar terlebih dahulu.');
            } else if (FT.memberFor(wid, target.id)) {
              FT.flash('warning', 'Pengguna sudah menjadi anggota.');
            } else {
              FT.db.insert('members', { workspace_id: wid, user_id: target.id, role: role, joined_at: FT.nowStamp() });
              FT.notify(wid, target.id, 'Undangan workspace',
                'Anda ditambahkan ke workspace "' + W.name + '" sebagai ' + FT.ROLE_LABEL[role] + '.', 'info');
              FT.audit('member', target.id, 'add', null, { workspace_id: wid, role: role });
              FT.flash('success', 'Anggota ditambahkan.');
            }
            FT.render();
            return;
          }

          if (act === 'set_role' || act === 'remove') {
            if (!FT.can('admin')) return;
            var targetId = Number(f.elements.user_id.value);
            var mem = FT.memberFor(wid, targetId);
            if (!mem || mem.role === 'owner') {
              FT.flash('danger', 'Anggota tidak valid atau merupakan Owner.');
            } else if (act === 'remove') {
              FT.audit('member', targetId, 'remove', { workspace_id: wid, role: mem.role }, null);
              FT.db.removeWhere('members', function (m) {
                return Number(m.workspace_id) === wid && Number(m.user_id) === targetId;
              });
              FT.flash('success', 'Anggota dihapus.');
            } else {
              var newRole = String(f.elements.role.value || '');
              if (['admin', 'editor', 'viewer'].indexOf(newRole) < 0) {
                FT.flash('danger', 'Role tidak valid.');
              } else {
                FT.audit('member', targetId, 'update_role', { role: mem.role }, { role: newRole });
                FT.db.update('members', mem.id, { role: newRole });
                FT.flash('success', 'Role diperbarui.');
              }
            }
            FT.render();
            return;
          }

          if (act === 'leave') {
            if (W.role === 'owner') {
              FT.flash('danger', 'Owner tidak dapat keluar. Hapus workspace jika tidak diperlukan.');
              FT.render();
              return;
            }
            var mine = FT.memberFor(wid, uid);
            if (mine) {
              FT.audit('member', uid, 'leave', { workspace_id: wid, role: mine.role }, null);
              FT.db.remove('members', mine.id);
            }
            FT.flash('success', 'Anda keluar dari workspace.');
            FT.render();
            return;
          }

          if (act === 'delete') {
            if (!FT.can('owner')) return;
            var confirmName = String(f.elements.confirm_name.value || '').trim();
            if (confirmName !== W.name) {
              FT.flash('danger', 'Nama konfirmasi tidak cocok. Workspace tidak dihapus.');
              FT.render();
              return;
            }
            FT.audit('workspace', wid, 'delete', { name: W.name, description: W.description }, null);
            ['transactions', 'budgets', 'accounts', 'categories', 'goals', 'contributions',
              'bills', 'payments', 'members', 'notifications'].forEach(function (coll) {
              FT.db.removeWhere(coll, function (r) { return Number(r.workspace_id) === wid; });
            });
            FT.db.remove('workspaces', wid);
            FT.flash('success', 'Workspace dihapus.');
            FT.render();
          }
        });
      });
    }
  };
})(window.FT = window.FT || {});
