/* Router hash + bootstrap aplikasi. */
(function (FT) {
  'use strict';

  function renderGuest(page) {
    var app = document.getElementById('ftApp');
    var out = page.render();
    app.innerHTML = FT.guestShell({ content: out.content });
    if (page.mount) page.mount(app);
    FT.afterRender(out.title);
  }

  function noWorkspace() {
    var app = document.getElementById('ftApp');
    app.innerHTML = FT.guestShell({
      content: '' +
        '<p class="text-secondary">Anda belum tergabung di workspace mana pun. Buat satu untuk memulai.</p>' +
        '<form method="post" id="wsCreateOnly">' +
          '<div class="mb-3"><input name="name" class="form-control" placeholder="Nama workspace" maxlength="100" required></div>' +
          '<button class="btn btn-primary w-100">Buat Workspace</button>' +
        '</form>'
    });
    var f = app.querySelector('#wsCreateOnly');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = String(f.elements.name.value || '').trim();
      if (name === '' || Array.from(name).length > 100) {
        FT.flash('danger', 'Nama workspace wajib diisi (maks. 100 karakter).');
        FT.render();
        return;
      }
      var u = FT.currentUser();
      var wid = FT.createWorkspace(u.id, name, '');
      FT.setWs(wid);
      FT.flash('success', 'Workspace dibuat.');
      FT.navigate('workspace');
    });
    FT.afterRender('Buat Workspace');
  }

  function fatal(err) {
    console.error(err);
    var app = document.getElementById('ftApp');
    var msg = '<div class="alert alert-danger mb-0">Terjadi kesalahan pada aplikasi.</div>' +
      '<pre class="small text-danger mt-2">' + FT.esc(err && err.stack ? err.stack : String(err)) + '</pre>';
    app.innerHTML = FT.currentUser() && FT.ws()
      ? FT.shell({ title: 'Kesalahan', content: msg })
      : FT.guestShell({ content: msg });
  }

  FT.render = function () {
    try {
      FT.cleanupModals();
      var user = FT.currentUser();
      var path = FT.currentPath();
      var params = FT.currentParams();

      if (!user) {
        renderGuest(path === 'register' ? FT.pages.register : FT.pages.login);
        return;
      }
      if (path === 'login' || path === 'register') {
        FT.navigate('dashboard');
        return;
      }
      if (!FT.ws()) { noWorkspace(); return; }

      var page = FT.pages[path];
      if (!page) {
        if (path !== 'dashboard' && FT.pages.dashboard) { FT.navigate('dashboard'); return; }
        fatal(new Error('Halaman tidak ditemukan: ' + path));
        return;
      }

      var out = page.render(params) || {};
      var app = document.getElementById('ftApp');
      app.innerHTML = FT.shell({ title: out.title, actions: out.actions, content: out.content, path: path });
      if (page.mount) page.mount(app, params);
      FT.afterRender(out.title);
      window.scrollTo(0, 0);
    } catch (err) {
      fatal(err);
    }
  };

  document.documentElement.lang = FT.i18n.lang();
  window.addEventListener('hashchange', FT.render);

  if (!location.hash) {
    history.replaceState(null, '', FT.hashUrl(FT.currentUser() ? 'dashboard' : 'login'));
  }
  FT.render();
})(window.FT = window.FT || {});
