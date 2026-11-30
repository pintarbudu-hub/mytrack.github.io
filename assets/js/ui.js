/* Shell UI, flash, navigasi hash, dan binding global. */
(function (FT) {
  'use strict';

  var flashes = [];

  FT.flash = function (type, msg) {
    flashes.push([type, msg]);
  };

  FT.takeFlash = function () {
    var f = flashes;
    flashes = [];
    return f;
  };

  FT.currentPath = function () {
    var raw = String(location.hash || '').replace(/^#\/?/, '');
    var q = raw.indexOf('?');
    var path = (q >= 0 ? raw.slice(0, q) : raw) || 'dashboard';
    return path.replace(/\/+$/, '') || 'dashboard';
  };

  FT.currentParams = function () {
    var raw = String(location.hash || '').replace(/^#\/?/, '');
    var q = raw.indexOf('?');
    return new URLSearchParams(q >= 0 ? raw.slice(q + 1) : '');
  };

  FT.navigate = function (path, params) {
    var target = FT.hashUrl(path, params);
    if (location.hash === target) FT.render();
    else location.hash = target;
  };

  FT.cleanupModals = function () {
    document.querySelectorAll('.modal-backdrop').forEach(function (n) { n.remove(); });
    document.body.classList.remove('modal-open');
    document.body.style.removeProperty('overflow');
    document.body.style.removeProperty('padding-right');
  };

  function flashHtml() {
    return FT.takeFlash().map(function (f) {
      return '<div class="alert alert-' + FT.esc(f[0]) + ' alert-dismissible fade show">' +
        FT.esc(f[1]) + '<button class="btn-close" data-bs-dismiss="alert"></button></div>';
    }).join('');
  }

  var NAV = [
    ['dashboard', 'Dashboard', 'bi-speedometer2'],
    ['transactions', 'Transaksi', 'bi-arrow-left-right'],
    ['accounts', 'Rekening', 'bi-wallet2'],
    ['categories', 'Kategori', 'bi-tags'],
    ['budgets', 'Anggaran', 'bi-pie-chart'],
    ['savings', 'Target Tabungan', 'bi-piggy-bank'],
    ['bills', 'Tagihan', 'bi-receipt'],
    ['reports', 'Laporan', 'bi-graph-up-arrow'],
    ['workspace', 'Workspace', 'bi-people']
  ];

  FT.shell = function (opts) {
    document.body.classList.remove('ft-guest');
    var u = FT.currentUser();
    var W = FT.ws();
    if (!u || !W) return '';
    var unread = FT.unreadCount(u.id);
    var path = opts.path || FT.currentPath();

    var nav = NAV.map(function (n) {
      return '<a class="' + (path === n[0] ? 'active' : '') + '" href="#/' + n[0] + '"><i class="bi ' +
        n[2] + '"></i><span>' + n[1] + '</span></a>';
    }).join('');

    var wsItems = FT.userWorkspaces(u.id).map(function (w) {
      return '<li><button class="dropdown-item d-flex justify-content-between gap-3" type="button" data-ws-switch="' +
        Number(w.id) + '"><span>' + FT.esc(w.name) + '</span>' +
        '<span class="badge text-bg-secondary">' + FT.esc(FT.ROLE_LABEL[w.role]) + '</span></button></li>';
    }).join('');

    var avatar = u.avatarData
      ? '<img src="' + FT.esc(u.avatarData) + '" class="ft-avatar" alt="">'
      : '<span class="ft-avatar">' + FT.esc(String(u.name || '?').charAt(0).toUpperCase()) + '</span>';

    var addTx = FT.can('editor')
      ? '<a class="btn btn-primary btn-sm d-none d-sm-inline-flex" href="#/transactions?new=1"><i class="bi bi-plus-lg me-1"></i>Tambah Transaksi</a>' +
        '<a class="btn btn-primary btn-sm d-sm-none" href="#/transactions?new=1" aria-label="Tambah"><i class="bi bi-plus-lg"></i></a>'
      : '';

    return '' +
      '<div class="ft-backdrop" id="ftBackdrop"></div>' +
      '<aside class="ft-sidebar" id="ftSidebar">' +
        '<a class="ft-brand" href="#/dashboard"><i class="bi bi-bank2"></i> MyTrack</a>' +
        '<nav class="ft-nav">' + nav +
          '<a href="#" data-lang-switch><i class="bi bi-translate"></i><span>' +
          (FT.i18n.lang() === 'en' ? 'Bahasa Indonesia' : 'English') + '</span></a>' +
        '</nav>' +
        '<div class="ft-side-foot small">Workspace aktif<br><strong>' + FT.esc(W.name) + '</strong></div>' +
      '</aside>' +
      '<div class="ft-main">' +
        '<header class="ft-topbar">' +
          '<button class="btn btn-icon d-lg-none" id="ftMenu" aria-label="Menu"><i class="bi bi-list fs-4"></i></button>' +
          '<div class="dropdown">' +
            '<button class="btn ft-ws-btn dropdown-toggle" data-bs-toggle="dropdown"><i class="bi bi-people-fill me-1"></i>' +
            '<span class="text-truncate">' + FT.esc(W.name) + '</span></button>' +
            '<ul class="dropdown-menu">' + wsItems +
              '<li><hr class="dropdown-divider"></li>' +
              '<li><a class="dropdown-item" href="#/workspace"><i class="bi bi-gear me-1"></i>Kelola workspace</a></li>' +
            '</ul>' +
          '</div>' +
          '<div class="ms-auto d-flex align-items-center gap-2">' + addTx +
            '<a class="ft-lang-btn" href="#" data-lang-switch title="' +
            (FT.i18n.lang() === 'en' ? 'Bahasa Indonesia' : 'English') + '" aria-label="' +
            (FT.i18n.lang() === 'en' ? 'Bahasa Indonesia' : 'English') + '">' +
            '<i class="bi bi-translate"></i><span class="d-none d-sm-inline">' +
            (FT.i18n.lang() === 'en' ? 'ID' : 'EN') + '</span></a>' +
            '<button class="btn btn-icon" id="ftTheme" aria-label="Ganti tema"><i class="bi bi-moon-stars" id="ftThemeIcon"></i></button>' +
            '<a class="btn btn-icon position-relative" href="#/notifications" aria-label="Notifikasi">' +
              '<i class="bi bi-bell"></i>' +
              (unread ? '<span class="badge rounded-pill bg-danger ft-badge">' + (unread > 9 ? '9+' : unread) + '</span>' : '') +
            '</a>' +
            '<div class="dropdown">' +
              '<button class="btn ft-user dropdown-toggle" data-bs-toggle="dropdown">' + avatar +
              '<span class="d-none d-md-inline">' + FT.esc(u.name) + '</span></button>' +
              '<ul class="dropdown-menu dropdown-menu-end">' +
                '<li><span class="dropdown-item-text small text-secondary">' + FT.esc(u.email) +
                '<br>Role: ' + FT.esc(FT.ROLE_LABEL[W.role]) + '</span></li>' +
                '<li><a class="dropdown-item" href="#/profile"><i class="bi bi-person me-1"></i>Profil</a></li>' +
                '<li><button class="dropdown-item text-danger" type="button" data-logout><i class="bi bi-box-arrow-right me-1"></i>Keluar</button></li>' +
              '</ul>' +
            '</div>' +
          '</div>' +
        '</header>' +
        '<main class="ft-content">' +
          '<div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">' +
            '<h1 class="ft-title">' + FT.esc(opts.title || '') + '</h1>' +
            (opts.actions || '') +
          '</div>' +
          flashHtml() +
          (opts.content || '') +
        '</main>' +
      '</div>';
  };

  FT.guestShell = function (opts) {
    document.body.classList.add('ft-guest');
    var langLabel = FT.i18n.lang() === 'en' ? 'Bahasa Indonesia' : 'English';
    return '' +
      '<div class="ft-auth-card">' +
        '<div class="text-center mb-4"><div class="ft-logo"><i class="bi bi-bank2"></i></div>' +
          '<h1 class="h4 mt-2 mb-0">MyTrack</h1>' +
          '<div class="text-secondary small">Manajemen keuangan pribadi &amp; bersama</div></div>' +
        flashHtml() +
        (opts.content || '') +
      '</div>' +
      '<a class="btn btn-icon ft-guest-lang" href="#" data-lang-switch title="' + langLabel + '" aria-label="' + langLabel + '"><i class="bi bi-translate"></i></a>' +
      '<button class="btn btn-icon ft-guest-theme" id="ftTheme" aria-label="Ganti tema"><i class="bi bi-moon-stars" id="ftThemeIcon"></i></button>';
  };

  FT.afterRender = function (title) {
    FT.i18n.apply(document.body);
    document.title = FT.i18n.translateText(String(title || '')) + ' | MyTrack';
    if (window.ftSyncThemeIcon) window.ftSyncThemeIcon();
    if (window.ftRenderCharts) window.ftRenderCharts();
  };

  /* Binding global (delegasi, aman untuk re-render). */
  document.addEventListener('click', function (e) {
    var langBtn = e.target.closest && e.target.closest('[data-lang-switch]');
    if (langBtn) {
      e.preventDefault();
      FT.i18n.toggle();
      FT.render();
      return;
    }
    var wsBtn = e.target.closest && e.target.closest('[data-ws-switch]');
    if (wsBtn) {
      e.preventDefault();
      if (FT.setWs(Number(wsBtn.getAttribute('data-ws-switch')))) FT.navigate('dashboard');
      else { FT.flash('danger', 'Workspace tidak ditemukan.'); FT.render(); }
      return;
    }
    var logout = e.target.closest && e.target.closest('[data-logout]');
    if (logout) {
      e.preventDefault();
      FT.logoutUser();
      FT.navigate('login');
      return;
    }
    if (e.target.closest && e.target.closest('#ftMenu')) {
      var sb = document.getElementById('ftSidebar'), bd = document.getElementById('ftBackdrop');
      if (sb && bd) { sb.classList.toggle('open'); bd.classList.toggle('show'); }
      return;
    }
    if (e.target.closest && e.target.closest('#ftBackdrop')) {
      var sb2 = document.getElementById('ftSidebar'), bd2 = document.getElementById('ftBackdrop');
      if (sb2 && bd2) { sb2.classList.remove('open'); bd2.classList.remove('show'); }
    }
  });

  /* Isi modal dari data-fill / reset saat tambah. */
  document.addEventListener('show.bs.modal', function (ev) {
    var m = ev.target;
    var f = m.querySelector('form');
    if (!f) return;
    f.reset();
    f.querySelectorAll('input[type=hidden]:not([data-keep])').forEach(function (h) { h.value = ''; });
    var d = ev.relatedTarget && ev.relatedTarget.getAttribute('data-fill');
    if (d) {
      try {
        var o = JSON.parse(d);
        Object.keys(o).forEach(function (k) {
          var el = f.elements[k];
          if (el && o[k] !== null) el.value = o[k];
        });
      } catch (err) { console.error('data-fill tidak valid', err); }
    }
    var t = m.querySelector('.modal-title');
    var tt = ev.relatedTarget && ev.relatedTarget.getAttribute('data-title');
    if (t && tt) t.textContent = tt;
    f.dispatchEvent(new Event('ft:filled'));
  });

  /* Konfirmasi sebelum submit (fase capture agar handler halaman tidak jalan). */
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('form[data-confirm]');
    if (f && !window.confirm(f.getAttribute('data-confirm'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  /* Form GET = filter; ubah ke navigasi hash. */
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || String(f.method || '').toLowerCase() !== 'get') return;
    e.preventDefault();
    var q = new URLSearchParams();
    new FormData(f).forEach(function (v, k) { q.append(k, v); });
    q.delete('page');
    FT.navigate(FT.currentPath(), q);
  });
})(window.FT = window.FT || {});
