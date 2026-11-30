(function () {
  // Sidebar off-canvas
  var sb = document.getElementById('ftSidebar'), bd = document.getElementById('ftBackdrop'), mb = document.getElementById('ftMenu');
  function toggle(open) { sb.classList.toggle('open', open); bd.classList.toggle('show', open); }
  if (mb) mb.addEventListener('click', function () { toggle(!sb.classList.contains('open')); });
  if (bd) bd.addEventListener('click', function () { toggle(false); });

  // Modal generik: isi form dari data-fill (edit) atau reset (tambah)
  document.querySelectorAll('.modal').forEach(function (m) {
    m.addEventListener('show.bs.modal', function (ev) {
      var f = m.querySelector('form'); if (!f) return;
      f.reset();
      f.querySelectorAll('input[type=hidden]:not([data-keep])').forEach(function (h) { h.value = ''; });
      var d = ev.relatedTarget && ev.relatedTarget.getAttribute('data-fill');
      if (d) {
        var o = JSON.parse(d);
        Object.keys(o).forEach(function (k) {
          var el = f.elements[k]; if (el && o[k] !== null) el.value = o[k];
        });
      }
      var t = m.querySelector('.modal-title'); var tt = ev.relatedTarget && ev.relatedTarget.getAttribute('data-title');
      if (t && tt) t.textContent = tt;
      f.dispatchEvent(new Event('ft:filled'));
    });
  });

  // Konfirmasi hapus
  document.querySelectorAll('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) { if (!confirm(f.getAttribute('data-confirm'))) e.preventDefault(); });
  });

  // Form transaksi: kategori mengikuti jenis, transfer menampilkan rekening tujuan
  var tf = document.getElementById('txForm');
  if (tf) {
    var sync = function () {
      var type = tf.elements['type'].value;
      tf.querySelectorAll('#txCategory option[data-type]').forEach(function (o) {
        var ok = o.getAttribute('data-type') === type; o.hidden = !ok; o.disabled = !ok;
      });
      var cs = tf.elements['category_id'];
      if (cs.selectedOptions[0] && cs.selectedOptions[0].disabled) cs.value = '';
      tf.querySelector('.tx-cat').style.display = type === 'transfer' ? 'none' : '';
      tf.querySelector('.tx-to').style.display = type === 'transfer' ? '' : 'none';
      cs.required = type !== 'transfer';
      tf.elements['transfer_to_account_id'].required = type === 'transfer';
    };
    tf.elements['type'].addEventListener('change', sync);
    tf.addEventListener('ft:filled', sync);
    sync();
    if (location.search.indexOf('new=1') > -1) {
      var m = document.getElementById('txModal');
      if (m) new bootstrap.Modal(m).show();
    }
  }
})();
