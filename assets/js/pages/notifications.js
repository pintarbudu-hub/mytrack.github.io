/* Notifikasi pengguna: daftar notifikasi dan tandai dibaca (localStorage). */
(function (FT) {
  'use strict';

  FT.pages = FT.pages || {};
  FT.pages.notifications = {
    render: function () {
      var uid = FT.currentUser().id;
      var rows = FT.db.filter('notifications', function (n) {
        return Number(n.user_id) === Number(uid);
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); }).slice(0, 100);

      var actions = '<form method="post"><input type="hidden" name="action" value="read_all">' +
        '<button class="btn btn-outline-primary btn-sm">Tandai semua dibaca</button></form>';

      var html = '<div class="card"><div class="card-body py-1">';
      rows.forEach(function (n) {
        var w = FT.db.byId('workspaces', n.workspace_id);
        var type = ['danger', 'warning', 'info'].indexOf(n.type) >= 0 ? n.type : 'secondary';
        html += '<div class="list-row ' + (Number(n.is_read) ? 'opacity-75' : '') + '"><div>' +
          '<span class="badge text-bg-' + FT.esc(type) + ' me-1">' + FT.esc(n.title) + '</span>' +
          (Number(n.is_read) ? '' : '<span class="badge bg-primary">Baru</span> ') +
          FT.esc(n.message) +
          '<div class="small text-secondary">' + FT.esc(w ? w.name : '') + ' &middot; ' + FT.esc(n.created_at) + '</div></div>' +
          (Number(n.is_read) ? '' : '<form method="post"><input type="hidden" name="action" value="read">' +
            '<input type="hidden" name="id" value="' + Number(n.id) + '">' +
            '<button class="btn btn-sm btn-outline-secondary">Dibaca</button></form>') +
          '</div>';
      });
      if (!rows.length) html += '<p class="text-secondary py-3 mb-0">Belum ada notifikasi.</p>';
      html += '</div></div>';

      return { title: 'Notifikasi', actions: actions, content: html };
    },
    mount: function (root) {
      var uid = FT.currentUser().id;

      root.querySelectorAll('form[method="post"]').forEach(function (f) {
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var act = String(f.elements.action.value || '');

          if (act === 'read_all') {
            FT.db.filter('notifications', function (n) {
              return Number(n.user_id) === Number(uid) && Number(n.is_read) !== 1;
            }).forEach(function (n) { FT.db.update('notifications', n.id, { is_read: 1 }); });
            FT.render();
          } else if (act === 'read') {
            var id = Number(f.elements.id.value);
            var n = FT.db.byId('notifications', id);
            if (n && Number(n.user_id) === Number(uid)) {
              FT.db.update('notifications', id, { is_read: 1 });
            }
            FT.render();
          }
        });
      });
    }
  };
})(window.FT = window.FT || {});
