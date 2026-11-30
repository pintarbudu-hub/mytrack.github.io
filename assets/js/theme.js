(function () {
  var KEY = 'ft-theme';

  function syncIcon() {
    var cur = document.documentElement.getAttribute('data-theme') || 'light';
    var i = document.getElementById('ftThemeIcon');
    if (i) i.className = 'bi ' + (cur === 'dark' ? 'bi-sun' : 'bi-moon-stars');
  }

  function apply(t) {
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-bs-theme', t);
    try { localStorage.setItem(KEY, t); } catch (e) {}
    syncIcon();
    if (window.ftRenderCharts) window.ftRenderCharts();
  }

  window.ftApplyTheme = apply;
  window.ftSyncThemeIcon = syncIcon;

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#ftTheme');
    if (!b) return;
    e.preventDefault();
    apply(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  syncIcon();
  document.addEventListener('DOMContentLoaded', syncIcon);
})();
