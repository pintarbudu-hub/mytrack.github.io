<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $wid = (int)$W['id'];
$m = (int)get('m', date('n')); $y = (int)get('y', date('Y'));
if ($m < 1 || $m > 12) $m = (int)date('n');
if ($y < 2000 || $y > 2100) $y = (int)date('Y');
if (is_post()) {
    csrf_check(); require_role('admin');
    $act = post('action'); $id = (int)post('id'); $bm = (int)post('month'); $by = (int)post('year');
    if ($act === 'save') {
        $amount = parse_amount(post('amount')); $cat = ws_row('categories', (int)post('category_id'));
        if ($amount === null || !$cat || $cat['type'] !== 'expense' || $bm < 1 || $bm > 12 || $by < 2000 || $by > 2100) flash('danger', 'Data anggaran tidak valid (kategori harus pengeluaran, nominal > 0).');
        else {
            // Upsert: satu anggaran per kategori per bulan/tahun
            q('INSERT INTO budgets (workspace_id,category_id,amount,month,year) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE amount=VALUES(amount)', [$wid, $cat['id'], $amount, $bm, $by]);
            flash('success', 'Anggaran disimpan.'); $m = $bm; $y = $by;
        }
    } elseif ($act === 'delete' && ws_row('budgets', $id)) {
        q('DELETE FROM budgets WHERE id=? AND workspace_id=?', [$id, $wid]); flash('success', 'Anggaran dihapus.');
    }
    redirect("modules/budgets/index.php?m=$m&y=$y");
}
$rows = q("SELECT b.*, c.name, c.color, COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.workspace_id=b.workspace_id AND t.category_id=b.category_id AND t.type='expense'
           AND MONTH(t.transaction_date)=b.month AND YEAR(t.transaction_date)=b.year),0) used
           FROM budgets b JOIN categories c ON c.id=b.category_id WHERE b.workspace_id=? AND b.month=? AND b.year=? ORDER BY c.name", [$wid, $m, $y])->fetchAll();
$expCats = ws_categories('expense');
$pageTitle = 'Anggaran Bulanan';
$pageActions = can('admin') ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#budModal"><i class="bi bi-plus-lg me-1"></i>Atur Anggaran</button>' : '';
include __DIR__ . '/../../includes/header.php';
?>
<form class="d-flex gap-2 mb-3" method="get">
  <select name="m" class="form-select w-auto"><?php foreach (MONTHS as $k => $l) echo "<option value=\"$k\"" . ($k === $m ? ' selected' : '') . ">$l</option>"; ?></select>
  <input type="number" name="y" class="form-control w-auto" value="<?= $y ?>" min="2000" max="2100" style="width:100px">
  <button class="btn btn-outline-primary">Tampilkan</button>
</form>
<?php $totB = array_sum(array_column($rows, 'amount')); $totU = array_sum(array_column($rows, 'used')); ?>
<?php if ($rows): ?><div class="card card-body mb-3"><div class="d-flex flex-wrap justify-content-between gap-2">
  <div><div class="small text-secondary">Total anggaran</div><div class="fw-bold"><?= rupiah($totB) ?></div></div>
  <div><div class="small text-secondary">Terpakai</div><div class="fw-bold text-expense"><?= rupiah($totU) ?></div></div>
  <div><div class="small text-secondary">Sisa</div><div class="fw-bold <?= $totB - $totU < 0 ? 'text-expense' : 'text-income' ?>"><?= rupiah($totB - $totU) ?></div></div></div></div><?php endif; ?>
<div class="row g-3">
<?php foreach ($rows as $b):
  $remaining = $b['amount'] - $b['used']; $p = $b['amount'] > 0 ? $b['used'] / $b['amount'] * 100 : 0;
  $cl = $p > 100 ? 'bg-danger' : ($p >= 80 ? 'bg-warning' : 'bg-success'); ?>
  <div class="col-md-6 col-xl-4"><div class="card h-100"><div class="card-body">
    <div class="d-flex justify-content-between"><div class="fw-semibold"><span class="dot" style="background:<?= e($b['color'] ?: '#5B6B80') ?>"></span><?= e($b['name']) ?></div>
      <?php if ($p > 100): ?><span class="badge text-bg-danger">Terlampaui</span><?php elseif ($p >= 80): ?><span class="badge text-bg-warning">&ge; 80%</span><?php endif; ?></div>
    <div class="progress my-2"><div class="progress-bar <?= $cl ?>" style="width:<?= min(100, $p) ?>%"></div></div>
    <div class="d-flex justify-content-between small"><span>Terpakai <?= rupiah($b['used']) ?> (<?= number_format($p, 1, ',', '.') ?>%)</span><span>Batas <?= rupiah($b['amount']) ?></span></div>
    <div class="mt-1 fw-medium <?= $remaining < 0 ? 'text-expense' : '' ?>">Sisa: <?= rupiah($remaining) ?></div>
    <?php if (can('admin')): ?><div class="d-flex gap-2 mt-3">
      <button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#budModal" data-fill='<?= json_attr(['category_id' => $b['category_id'], 'amount' => $b['amount'], 'month' => $b['month'], 'year' => $b['year']]) ?>'>Ubah</button>
      <form method="post" data-confirm="Hapus anggaran ini?"><?= csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int)$b['id'] ?>"><button class="btn btn-sm btn-outline-danger">Hapus</button></form></div><?php endif; ?>
  </div></div></div>
<?php endforeach; if (!$rows) echo '<div class="col-12"><div class="card card-body text-secondary">Belum ada anggaran untuk periode ini.</div></div>'; ?>
</div>
<div class="modal fade" id="budModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="save" data-keep>
  <div class="modal-header"><h5 class="modal-title">Atur Anggaran</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="row g-3">
    <div class="col-12"><label class="form-label">Kategori pengeluaran</label><select name="category_id" class="form-select" required><?php foreach ($expCats as $c) echo '<option value="' . (int)$c['id'] . '">' . e($c['name']) . '</option>'; ?></select></div>
    <div class="col-12"><label class="form-label">Batas anggaran</label><input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>
    <div class="col-6"><label class="form-label">Bulan</label><select name="month" class="form-select"><?php foreach (MONTHS as $k => $l) echo "<option value=\"$k\"" . ($k === $m ? ' selected' : '') . ">$l</option>"; ?></select></div>
    <div class="col-6"><label class="form-label">Tahun</label><input type="number" name="year" class="form-control" value="<?= $y ?>" min="2000" max="2100"></div>
  </div></div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
