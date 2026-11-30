/* Kategori: daftar pemasukan/pengeluaran dan pengelolaan kategori (admin). */
(function (FT) {
  'use strict';

  var LABELS = [['income', 'Pemasukan'], ['expense', 'Pengeluaran']];

  function field(f, name) { return f.elements.namedItem(name); }
  function usedByTransactions(id) {
    return !!FT.db.find('transactions', function (t) { return Number(t.category_id) === Number(id); });
  }

  FT.pages = FT.pages || {};
  FT.pages.categories = {
    render: function () {
      var W = FT.ws(), wid = Number(W.id);
      var cats = FT.wsCategories();

      var html = '<div class="row g-3">';
      LABELS.forEach(function (tp) {
        html += '<div class="col-lg-6"><div class="card"><div class="card-header">' + tp[1] + '</div>' +
          '<div class="card-body py-1">';
        cats.forEach(function (c) {
          if (c.type !== tp[0]) return;
          var n = FT.db.all('transactions').filter(function (t) { return Number(t.category_id) === Number(c.id); }).length;
          html += '<div class="list-row"><div><span class="dot" style="background:' +
            FT.esc(c.color || '#5B6B80') + '"></span>' + FT.esc(c.name) +
            ' <span class="small text-secondary">(' + n + ' transaksi)</span></div>';
          if (FT.can('admin')) {
            html += '<div class="d-flex gap-1">' +
              '<button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#catModal" ' +
              'data-title="Edit Kategori" data-fill=\'' + FT.jsonAttr({
                id: c.id, name: c.name, type: c.type, color: c.color || '#5B6B80'
              }) + '\'><i class="bi bi-pencil"></i></button>' +
              '<form method="post" data-confirm="Hapus kategori ini?">' +
              '<input type="hidden" name="action" value="delete">' +
              '<input type="hidden" name="id" value="' + Number(c.id) + '">' +
              '<button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form></div>';
          }
          html += '</div>';
        });
        html += '</div></div></div>';
      });
      html += '</div>';

      html += '<div class="modal fade" id="catModal" tabindex="-1"><div class="modal-dialog">' +
        '<form class="modal-content" method="post">' +
        '<input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">' +
        '<div class="modal-header"><h5 class="modal-title">Kategori</h5>' +
        '<button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>' +
        '<div class="modal-body">' +
        '<div class="mb-3"><label class="form-label">Nama</label>' +
        '<input name="name" class="form-control" maxlength="80" required></div>' +
        '<div class="mb-3"><label class="form-label">Jenis</label><select name="type" class="form-select">' +
        '<option value="expense">Pengeluaran</option><option value="income">Pemasukan</option>' +
        '</select></div>' +
        '<div class="mb-3"><label class="form-label">Warna</label>' +
        '<input type="color" name="color" class="form-control form-control-color" value="#0066ae"></div>' +
        '</div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div>' +
        '</form></div></div>';

      return {
        title: 'Kategori',
        actions: FT.can('admin')
          ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#catModal" data-title="Tambah Kategori">' +
            '<i class="bi bi-plus-lg me-1"></i>Tambah</button>'
          : '',
        content: html
      };
    },
    mount: function (root) {
      function save(f, id) {
        if (!FT.can('admin')) return;
        var wid = Number(FT.ws().id);
        var name = String(field(f, 'name').value || '').trim();
        var type = String(field(f, 'type').value || '');
        var color = String(field(f, 'color').value || '');
        if (!/^#[0-9A-Fa-f]{6}$/.test(color)) color = '#5B6B80';
        var err = null, old = null;

        if (name === '' || Array.from(name).length > 80 || ['income', 'expense'].indexOf(type) < 0) {
          err = 'Data kategori tidak valid.';
        }
        if (!err && FT.db.find('categories', function (c) {
          return Number(c.workspace_id) === wid && c.type === type && Number(c.id) !== id &&
            String(c.name || '').trim().toLowerCase() === name.toLowerCase();
        })) err = 'Nama kategori sudah ada untuk jenis ini.';
        if (!err && id) {
          old = FT.wsRow('categories', id);
          if (!old) err = 'Kategori tidak ditemukan.';
          else if (old.type !== type && usedByTransactions(id)) {
            err = 'Jenis kategori tidak dapat diubah karena sudah dipakai transaksi.';
          }
        }
        if (err) { FT.flash('danger', err); FT.navigate('categories'); return; }

        var data = { name: name, type: type, color: color };
        if (id) {
          FT.db.update('categories', id, data);
          FT.audit('category', id, 'update', old ? Object.assign({}, old) : null, data);
        } else {
          data.workspace_id = wid;
          data.icon = null;
          data.created_at = FT.nowStamp();
          var row = FT.db.insert('categories', data);
          FT.audit('category', row.id, 'create', null, data);
        }
        FT.flash('success', 'Kategori disimpan.');
        var modal = root.querySelector('#catModal');
        if (modal && window.bootstrap) {
          var inst = bootstrap.Modal.getInstance(modal);
          if (inst) inst.hide();
        }
        FT.navigate('categories');
      }

      function remove(id) {
        if (!FT.can('admin')) return;
        var old = FT.wsRow('categories', id);
        if (old) {
          var used = usedByTransactions(id) || !!FT.db.find('budgets', function (b) {
            return Number(b.category_id) === Number(id);
          });
          if (used) {
            FT.flash('danger', 'Kategori dipakai oleh transaksi/anggaran sehingga tidak dapat dihapus (menjaga data historis).');
          } else {
            FT.db.remove('categories', id);
            FT.audit('category', id, 'delete', Object.assign({}, old), null);
            FT.flash('success', 'Kategori dihapus.');
          }
        }
        FT.navigate('categories');
      }

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var actionEl = field(f, 'action'), idEl = field(f, 'id');
          var action = actionEl ? actionEl.value : '';
          var id = idEl ? Number(idEl.value) || 0 : 0;
          if (action === 'save') save(f, id);
          else if (action === 'delete') remove(id);
        });
      });
    }
  };
})(window.FT = window.FT || {});
