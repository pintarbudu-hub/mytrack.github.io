/* Halaman masuk & daftar (akun lokal di localStorage). */
(function (FT) {
  'use strict';

  function loginPage() {
    return {
      title: 'Masuk',
      render: function () {
        return {
          content: '' +
            '<form method="post" id="loginForm" autocomplete="on">' +
              '<div class="mb-3"><label class="form-label">Email</label><input type="email" name="email" class="form-control" required autofocus></div>' +
              '<div class="mb-3"><label class="form-label">Password</label><input type="password" name="password" class="form-control" required></div>' +
              '<button class="btn btn-primary w-100">Masuk</button>' +
            '</form>' +
            '<p class="text-center small mt-3 mb-0">Belum punya akun? <a href="#/register">Daftar</a></p>'
        };
      },
      mount: function (root) {
        var f = root.querySelector('#loginForm');
        if (!f) return;
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var email = String(f.elements.email.value || '').trim().toLowerCase();
          var pw = f.elements.password.value;
          var user = FT.db.find('users', function (u) { return u.email === email; });
          var btn = f.querySelector('button');
          btn.disabled = true;
          FT.verifyPassword(user, pw).then(function (ok) {
            if (ok) {
              FT.loginUser(user.id);
              FT.navigate('dashboard');
            } else {
              FT.flash('danger', 'Email atau password salah.');
              FT.navigate('login');
            }
          }).catch(function () {
            FT.flash('danger', 'Email atau password salah.');
            FT.navigate('login');
          });
        });
      }
    };
  }

  function registerPage() {
    return {
      title: 'Daftar',
      render: function () {
        return {
          content: '' +
            '<form method="post" id="registerForm">' +
              '<div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" maxlength="100" required></div>' +
              '<div class="mb-3"><label class="form-label">Email</label><input type="email" name="email" class="form-control" maxlength="150" required></div>' +
              '<div class="mb-3"><label class="form-label">Password (min. 8 karakter)</label><input type="password" name="password" class="form-control" minlength="8" required></div>' +
              '<div class="mb-3"><label class="form-label">Ulangi password</label><input type="password" name="password2" class="form-control" minlength="8" required></div>' +
              '<button class="btn btn-primary w-100">Daftar</button>' +
            '</form>' +
            '<p class="text-center small mt-3 mb-0">Sudah punya akun? <a href="#/login">Masuk</a></p>'
        };
      },
      mount: function (root) {
        var f = root.querySelector('#registerForm');
        if (!f) return;
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          var name = String(f.elements.name.value || '').trim();
          var email = String(f.elements.email.value || '').trim().toLowerCase();
          var pw = f.elements.password.value;
          var pw2 = f.elements.password2.value;
          var err = [];
          if (name === '' || Array.from(name).length > 100) err.push('Nama wajib diisi (maks. 100 karakter).');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) err.push('Email tidak valid.');
          if (pw.length < 8) err.push('Password minimal 8 karakter.');
          if (pw !== pw2) err.push('Konfirmasi password tidak cocok.');
          if (!err.length && FT.db.find('users', function (u) { return u.email === email; })) err.push('Email sudah terdaftar.');
          if (err.length) {
            err.forEach(function (m) { FT.flash('danger', m); });
            FT.navigate('register');
            return;
          }
          var btn = f.querySelector('button');
          btn.disabled = true;
          var salt = FT.randomSalt();
          FT.hashPassword(pw, salt).then(function (hash) {
            var now = FT.nowStamp();
            var u = FT.db.insert('users', {
              name: name, email: email, password_hash: hash, password_salt: salt,
              avatarData: null, created_at: now, updated_at: now
            });
            var wid = FT.createWorkspace(u.id, 'Keuangan Pribadi', 'Workspace awal');
            FT.loginUser(u.id);
            FT.setWs(wid);
            FT.flash('success', 'Selamat datang di MyTrack! Workspace awal sudah dibuat.');
            FT.navigate('dashboard');
          });
        });
      }
    };
  }

  FT.pages = FT.pages || {};
  FT.pages.login = loginPage();
  FT.pages.register = registerPage();
})(window.FT = window.FT || {});

