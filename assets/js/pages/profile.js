/* Profil pengguna: data diri, avatar Data URL, dan password lokal (localStorage). */
(function (FT) {
  'use strict';

  var AVATAR_MIME = { 'image/jpeg': true, 'image/png': true, 'image/webp': true };
  var AVATAR_ERROR = 'Avatar harus JPG/PNG/WEBP valid maksimal 2 MB.';

  function readAvatar(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.name) { resolve(null); return; }
      var ext = String(file.name).split('.').pop().toLowerCase();
      var mime = file.type || { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext];
      if (!AVATAR_MIME[mime] || file.size > 2 * 1024 * 1024) { reject(new Error(AVATAR_ERROR)); return; }
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error(AVATAR_ERROR)); };
      fr.onload = function () {
        var url = String(fr.result || '');
        var img = new Image();
        img.onload = function () { resolve(url); };
        img.onerror = function () { reject(new Error(AVATAR_ERROR)); };
        img.src = url;
      };
      fr.readAsDataURL(mime === file.type ? file : new Blob([file], { type: mime }));
    });
  }

  FT.pages = FT.pages || {};
  FT.pages.profile = {
    render: function () {
      var u = FT.currentUser();
      var html = '<div class="row g-3">' +
        '<div class="col-lg-6"><div class="card"><div class="card-header">Data Profil</div><div class="card-body">' +
          '<form method="post" id="profileForm" enctype="multipart/form-data"><input type="hidden" name="action" value="profile">' +
            '<div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" value="' +
              FT.esc(u.name) + '" maxlength="100" required></div>' +
            '<div class="mb-3"><label class="form-label">Email</label><input class="form-control" value="' +
              FT.esc(u.email) + '" disabled></div>' +
            '<div class="mb-3"><label class="form-label">Avatar (JPG/PNG/WEBP, maks. 2 MB)</label>' +
              '<input type="file" name="avatar" class="form-control" accept="image/jpeg,image/png,image/webp"></div>' +
            '<button class="btn btn-primary">Simpan</button></form></div></div></div>' +
        '<div class="col-lg-6"><div class="card"><div class="card-header">Ubah Password</div><div class="card-body">' +
          '<form method="post" id="passwordForm"><input type="hidden" name="action" value="password">' +
            '<div class="mb-3"><label class="form-label">Password saat ini</label>' +
              '<input type="password" name="current_password" class="form-control" required></div>' +
            '<div class="mb-3"><label class="form-label">Password baru</label>' +
              '<input type="password" name="new_password" class="form-control" minlength="8" required></div>' +
            '<div class="mb-3"><label class="form-label">Ulangi password baru</label>' +
              '<input type="password" name="new_password2" class="form-control" minlength="8" required></div>' +
            '<button class="btn btn-primary">Ubah Password</button></form></div></div></div>' +
        '</div>';

      return { title: 'Profil Pengguna', content: html };
    },
    mount: function (root) {
      var u = FT.currentUser();
      var uid = Number(u.id);

      var pf = root.querySelector('#profileForm');
      if (pf) {
        pf.addEventListener('submit', function (e) {
          e.preventDefault();
          var name = String(pf.elements.name.value || '').trim();
          var file = pf.elements.avatar && pf.elements.avatar.files ? pf.elements.avatar.files[0] : null;
          if (name === '' || Array.from(name).length > 100) {
            FT.flash('danger', 'Nama tidak valid.');
            FT.render();
            return;
          }
          readAvatar(file).then(function (dataUrl) {
            var oldData = { name: u.name, avatarData: u.avatarData || null };
            var patch = { name: name, updated_at: FT.nowStamp() };
            if (dataUrl) patch.avatarData = dataUrl;
            FT.db.update('users', uid, patch);
            FT.audit('user', uid, 'update', oldData, patch);
            FT.flash('success', 'Profil diperbarui.');
            FT.render();
          }).catch(function (err) {
            FT.flash('danger', err && err.message ? err.message : AVATAR_ERROR);
            FT.render();
          });
        });
      }

      var pwf = root.querySelector('#passwordForm');
      if (pwf) {
        pwf.addEventListener('submit', function (e) {
          e.preventDefault();
          var current = String(pwf.elements.current_password.value || '');
          var next = String(pwf.elements.new_password.value || '');
          var again = String(pwf.elements.new_password2.value || '');
          FT.verifyPassword(u, current).then(function (ok) {
            if (!ok) {
              FT.flash('danger', 'Password saat ini salah.');
              FT.render();
              return;
            }
            if (next.length < 8 || next !== again) {
              FT.flash('danger', 'Password baru minimal 8 karakter dan harus sama dengan konfirmasi.');
              FT.render();
              return;
            }
            var salt = FT.randomSalt();
            FT.hashPassword(next, salt).then(function (hash) {
              FT.db.update('users', uid, { password_hash: hash, password_salt: salt, updated_at: FT.nowStamp() });
              FT.audit('user', uid, 'password', null, null);
              FT.flash('success', 'Password diubah.');
              FT.render();
            });
          });
        });
      }
    }
  };
})(window.FT = window.FT || {});
