(function () {
  function apply(t) {
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-bs-theme', t);
    try { localStorage.setItem('ft-theme', t); } catch (e) {}
    var i = document.getElementById('ftThemeIcon');
    if (i) i.className = 'bi ' + (t === 'dark' ? 'bi-sun' : 'bi-moon-stars');
    if (window.ftRenderCharts) window.ftRenderCharts();
  }
  var cur = document.documentElement.getAttribute('data-theme') || 'light';
  var i = document.getElementById('ftThemeIcon');
  if (i) i.className = 'bi ' + (cur === 'dark' ? 'bi-sun' : 'bi-moon-stars');
  var b = document.getElementById('ftTheme');
  if (b) b.addEventListener('click', function () {
    apply(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
})();
