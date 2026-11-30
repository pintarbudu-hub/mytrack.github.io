<?php
require_once __DIR__ . '/../../includes/functions.php';
require_once __DIR__ . '/../../includes/reports.php';
$W = require_workspace();
$type = in_array(get('type'), ['daily', 'monthly', 'yearly'], true) ? get('type') : 'monthly';
$d = report_data($type, $_GET);
$qs = http_build_query(array_merge($_GET, ['type' => $type]));
$pageTitle = 'Laporan Keuangan';
$pageActions = '<div class="d-flex gap-2"><a class="btn btn-outline-danger btn-sm" target="_blank" href="' . url('actions/export.php?' . e($qs) . '&format=pdf') . '"><i class="bi bi-file-earmark-pdf me-1"></i>Export PDF</a>'
             . '<a class="btn btn-outline-success btn-sm" href="' . url('actions/export.php?' . e($qs) . '&format=xlsx') . '"><i class="bi bi-file-earmark-excel me-1"></i>Export Excel</a></div>';
include __DIR__ . '/../../includes/header.php';
$tabs = ['daily' => 'Harian', 'monthly' => 'Bulanan', 'yearly' => 'Tahunan'];
?>
<ul class="nav nav-pills mb-3"><?php foreach ($tabs as $k => $l): ?><li class="nav-item"><a class="nav-link <?= $type === $k ? 'active' : '' ?>" href="?type=<?= $k ?>"><?= $l ?></a></li><?php endforeach; ?></ul>
<form class="d-flex flex-wrap gap-2 mb-3" method="get"><input type="hidden" name="type" value="<?= e($type) ?>">
<?php if ($type === 'daily'): ?>
  <input type="date" name="from" class="form-control w-auto" value="<?= e($d['from']) ?>"><span class="align-self-center text-secondary">s/d</span><input type="date" name="to" class="form-control w-auto" value="<?= e($d['to']) ?>">
<?php else: ?>
  <?php if ($type === 'monthly'): ?><select name="m" class="form-select w-auto"><?php foreach (MONTHS as $k => $l) echo "<option value=\"$k\"" . ($k === (int)date('n', strtotime($d['from'])) ? ' selected' : '') . ">$l</option>"; ?></select><?php endif; ?>
  <input type="number" name="y" class="form-control" style="width:100px" value="<?= (int)date('Y', strtotime($d['from'])) ?>" min="2000" max="2100">
<?php endif; ?>
  <button class="btn btn-primary">Tampilkan</button></form>

<div class="row g-3 mb-3">
  <div class="col-md-4"><div class="card stat-card"><div class="label">Pemasukan - <?= e($d['period']) ?></div><div class="value text-income"><?= rupiah($d['income']) ?></div></div></div>
  <div class="col-md-4"><div class="card stat-card"><div class="label">Pengeluaran</div><div class="value text-expense"><?= rupiah($d['expense']) ?></div></div></div>
  <div class="col-md-4"><div class="card stat-card"><div class="label"><?= $d['net'] >= 0 ? 'Surplus' : 'Defisit' ?> (saldo bersih)</div><div class="value <?= $d['net'] >= 0 ? 'text-income' : 'text-expense' ?>"><?= rupiah($d['net']) ?></div></div></div>
</div>
<?php if ($d['prev'] || $d['extra']): ?><div class="card card-body mb-3"><div class="row g-3">
  <?php if ($d['prev']): $pv = $d['prev']; $chg = fn($a, $b) => $b != 0 ? ($a - $b) / abs($b) * 100 : null; ?>
  <div class="col-lg-8"><div class="small text-secondary mb-1">Dibanding <?= e($pv['label']) ?></div>
    <?php foreach ([['Pemasukan', $d['income'], $pv['income']], ['Pengeluaran', $d['expense'], $pv['expense']], ['Saldo bersih', $d['net'], $pv['net']]] as [$l, $a, $b]): $c = $chg($a, $b); ?>
      <span class="me-3"><?= $l ?>: <strong><?= rupiah($b) ?></strong> &rarr; <strong><?= rupiah($a) ?></strong><?= $c !== null ? ' <span class="small ' . ($c >= 0 ? 'text-income' : 'text-expense') . '">(' . ($c >= 0 ? '+' : '') . number_format($c, 1, ',', '.') . '%)</span>' : '' ?></span>
    <?php endforeach; ?></div><?php endif; ?>
  <?php foreach ($d['extra'] as $x): ?><div class="col-lg-4"><div class="small text-secondary"><?= e($x[0]) ?></div><strong><?= e($x[1]) ?></strong></div><?php endforeach; ?>
</div></div><?php endif; ?>

<div class="card mb-3"><div class="card-header"><?= t($type === 'yearly' ? 'Grafik Januari - Desember' : 'Grafik Harian') ?></div><div class="card-body"><div class="chart-box"><canvas data-chart="bar" data-src="r-bar"></canvas></div></div></div>
<?= chart_json('r-bar', ['labels' => $d['series']['labels'], 'datasets' => [['label' => 'Pemasukan', 'data' => $d['series']['income'], 'color' => '#0A7A52'], ['label' => 'Pengeluaran', 'data' => $d['series']['expense'], 'color' => '#BE3B3B']]]) ?>

<div class="row g-3">
  <div class="col-lg-5"><div class="card h-100"><div class="card-header">Pengeluaran per Kategori</div><div class="card-body py-1">
    <?php foreach ($d['categories'] as $c): $pc = $d['expense'] > 0 ? $c['total'] / $d['expense'] * 100 : 0; ?>
      <div class="list-row"><span><?= e($c['name']) ?> <span class="small text-secondary"><?= number_format($pc, 1, ',', '.') ?>%</span></span><strong><?= rupiah($c['total']) ?></strong></div>
    <?php endforeach; if (!$d['categories']) echo '<p class="text-secondary py-3 mb-0">Tidak ada pengeluaran.</p>'; ?></div></div></div>
  <div class="col-lg-7"><div class="card h-100"><div class="card-header"><?= $type === 'daily' ? 'Rincian per Hari' : 'Detail Transaksi' ?></div>
  <div class="table-responsive" style="max-height:480px"><table class="table table-sm align-middle mb-0">
  <?php if ($type === 'daily'): ?>
    <thead><tr><th>Tanggal</th><th class="text-end">Pemasukan</th><th class="text-end">Pengeluaran</th><th class="text-end">Bersih</th></tr></thead><tbody>
    <?php foreach ($d['series']['labels'] as $i => $lb): $i1 = $d['series']['income'][$i]; $x1 = $d['series']['expense'][$i]; if (!$i1 && !$x1) continue; ?>
      <tr><td><?= e($lb) ?></td><td class="text-end text-income"><?= rupiah($i1) ?></td><td class="text-end text-expense"><?= rupiah($x1) ?></td><td class="text-end"><?= rupiah($i1 - $x1) ?></td></tr>
    <?php endforeach; ?></tbody>
  <?php else: ?>
    <thead><tr><th>Tanggal</th><th>Keterangan</th><th class="text-end">Nominal</th></tr></thead><tbody>
    <?php foreach (array_slice($d['transactions'], 0, 200) as $t): $cl = $t['type'] === 'income' ? 'text-income' : ($t['type'] === 'expense' ? 'text-expense' : 'text-secondary'); ?>
      <tr><td class="text-nowrap"><?= fmt_date($t['transaction_date']) ?></td><td><?= e($t['description'] ?: ($t['cat_name'] ?: 'Transfer')) ?> <span class="small text-secondary"><?= e(report_tx_label($t)) ?></span></td><td class="text-end <?= $cl ?>"><?= rupiah($t['amount']) ?></td></tr>
    <?php endforeach; ?></tbody>
  <?php endif; ?></table></div></div></div>
</div>
<?php if ($type === 'daily'): ?><div class="card mt-3"><div class="card-header">Detail Transaksi</div><div class="table-responsive" style="max-height:420px"><table class="table table-sm mb-0"><tbody>
  <?php foreach (array_slice($d['transactions'], 0, 300) as $t): ?><tr><td class="text-nowrap"><?= fmt_date($t['transaction_date']) ?></td><td><?= e($t['description'] ?: ($t['cat_name'] ?: 'Transfer')) ?></td><td><?= e(report_tx_label($t)) ?></td><td class="text-end"><?= rupiah($t['amount']) ?></td></tr><?php endforeach; ?></tbody></table></div></div><?php endif; ?>
<p class="small text-secondary mt-3">Transfer antar rekening ditampilkan pada detail tetapi tidak dihitung sebagai pemasukan/pengeluaran.</p>
<?php include __DIR__ . '/../../includes/footer.php';
