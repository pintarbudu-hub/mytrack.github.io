(function () {
  var charts = [];
  var PALETTE = ['#0066AE','#BE3B3B','#0A7A52','#D97706','#8B5CF6','#0E7490','#C2417A','#0F8A7E','#A16207','#5B6B80'];
  function css(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  window.ftRenderCharts = function () {
    charts.forEach(function (c) { c.destroy(); }); charts = [];
    if (typeof Chart === 'undefined') return;
    var EN = document.documentElement.lang === 'en', LOCALE = 'id-ID';
    var text = css('--ft-muted'), grid = css('--ft-border');
    Chart.defaults.color = text; Chart.defaults.font.family = "'Manrope', system-ui, sans-serif"; Chart.defaults.font.weight = 500;
    document.querySelectorAll('canvas[data-chart]').forEach(function (cv) {
      var src = document.getElementById(cv.getAttribute('data-src')); if (!src) return;
      var d = JSON.parse(src.textContent), kind = cv.getAttribute('data-chart');
      var cfg;
      if (kind === 'doughnut') {
        cfg = { type: 'doughnut', data: { labels: d.labels, datasets: [{ data: d.data, backgroundColor: d.colors || PALETTE, borderColor: css('--ft-surface'), borderWidth: 2 }] },
                options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom' } } } };
      } else {
        cfg = { type: kind, data: { labels: d.labels, datasets: d.datasets.map(function (s) {
                  return { label: s.label, data: s.data, backgroundColor: s.color + (kind === 'bar' ? 'cc' : '33'), borderColor: s.color, borderWidth: 2, tension: .3, fill: kind === 'line' && !!s.fill, borderRadius: 4 };
                }) },
                options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
                  scales: { x: { grid: { display: false } }, y: { grid: { color: grid }, ticks: { callback: function (v) { return Math.abs(v) >= 1e6 ? (v / 1e6) + (EN ? 'M' : ' jt') : (Math.abs(v) >= 1e3 ? (v / 1e3) + (EN ? 'K' : ' rb') : v); } } } },
                  plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': Rp ' + Number(c.parsed.y).toLocaleString(LOCALE); } } } } } };
      }
      if (kind === 'doughnut') cfg.options.plugins.tooltip = { callbacks: { label: function (c) { return c.label + ': Rp ' + Number(c.parsed).toLocaleString(LOCALE); } } };
      charts.push(new Chart(cv, cfg));
    });
  };
  window.addEventListener('load', window.ftRenderCharts);
})();
