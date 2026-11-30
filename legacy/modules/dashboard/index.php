<?php
require_once __DIR__ . '/../../includes/functions.php';
require_once __DIR__ . '/../../includes/reminders.php';
$W = require_workspace(); $wid = (int)$W['id'];
run_bill_reminders($wid); // pengingat otomatis (tanpa cron) untuk workspace aktif

$f = get('f', 'month');
[$from, $to] = period_range($f, get('from'), get('to'));
if (!in_array($f, ['today','week','month','year','custom'], true)) $f = 'month';

$tot = q("SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount END),0) inc, COALESCE(SUM(CASE WHEN type='expense' THEN amount END),0) exp_
          FROM transactions WHERE workspace_id=? AND transaction_date BETWEEN ? AND ?", [$wid, $from, $to])->fetch();
$income = (float)$tot['inc']; $expense = (float)$tot['exp_'];
$balance = array_sum(array_column(array_filter(account_balances(), fn($a) => $a['is_active']), 'balance'));

// Grafik harian pada periode terpilih (maks 92 hari agar tetap terbaca)
$rows = q("SELECT transaction_date d, SUM(CASE WHEN type='income' THEN amount ELSE 0 END) i, SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) x
           FROM transactions WHERE workspace_id=? AND type<>'transfer' AND transaction_date BETWEEN ? AND ? GROUP BY d ORDER BY d", [$wid, $from, $to])->fetchAll();
$map = array_column($rows, null, 'd'); $labels = $inc = $exp = [];
$start = new DateTime($from); $end = new DateTime($to);
if ($start->diff($end)->days > 92) { $rows2 = q("SELECT DATE_FORMAT(transaction_date,'%Y-%m') d, SUM(CASE WHEN type='income' THEN amount ELSE 0 END) i, SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) x
           FROM transactions WHERE workspace_id=? AND type<>'transfer' AND transaction_date BETWEEN ? AND ? GROUP BY d ORDER BY d", [$wid, $from, $to])->fetchAll();
  foreach ($rows2 as $r) { $labels[] = $r['d']; $inc[] = (float)$r['i']; $exp[] = (float)$r['x']; } }
else for ($d = clone $start; $d <= $end; $d->modify('+1 day')) {
  $k = $d->format('Y-m-d'); $labels[] = $d->format('d/m'); $inc[] = (float)($map[$k]['i'] ?? 0); $exp[] = (float)($map[$k]['x'] ?? 0);
}
// Cash flow bulanan tahun berjalan
$yr = (int)date('Y');
$mm = array_column(q("SELECT MONTH(transaction_date) m, SUM(CASE WHEN type='income' THEN amount ELSE -amount END) n FROM transactions
        WHERE workspace_id=? AND type<>'transfer' AND YEAR(transaction_date)=? GROUP BY m", [$wid, $yr])->fetchAll(), 'n', 'm');
$cash = []; for ($m = 1; $m <= 12; $m++) $cash[] = (float)($mm[$m] ?? 0);
// Kategori pengeluaran
$cats = q("SELECT COALESCE(c.name,'Tanpa kategori') n, COALESCE(c.color,'#5B6B80') col, SUM(t.amount) s FROM transactions t LEFT JOIN categories c ON c.id=t.category_id
           WHERE t.workspace_id=? AND t.type='expense' AND t.transaction_date BETWEEN ? AND ? GROUP BY c.id,c.name,c.color ORDER BY s DESC", [$wid, $from, $to])->fetchAll();
$recent = q("SELECT t.*, a.account_name, c.name cat_name FROM transactions t JOIN accounts a ON a.id=t.account_id LEFT JOIN categories c ON c.id=t.category_id
             WHERE t.workspace_id=? ORDER BY t.transaction_date DESC, t.id DESC LIMIT 8", [$wid])->fetchAll();
$budgets = q("SELECT b.amount, c.name, COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.workspace_id=b.workspace_id AND t.category_id=b.category_id AND t.type='expense'
                AND MONTH(t.transaction_date)=b.month AND YEAR(t.transaction_date)=b.year),0) used
              FROM budgets b JOIN categories c ON c.id=b.category_id WHERE b.workspace_id=? AND b.month=? AND b.year=? ORDER BY used/NULLIF(b.amount,0) DESC LIMIT 5",
              [$wid, (int)date('n'), $yr])->fetchAll();
$goals = q("SELECT g.*, COALESCE((SELECT SUM(amount) FROM savings_contributions WHERE goal_id=g.id),0) saved FROM savings_goals g WHERE g.workspace_id=? AND g.status='active' ORDER BY g.deadline IS NULL, g.deadline LIMIT 4", [$wid])->fetchAll();
$bills = q("SELECT * FROM bills WHERE workspace_id=? AND is_active=1 AND due_date<=DATE_ADD(CURDATE(), INTERVAL 7 DAY) ORDER BY due_date LIMIT 5", [$wid])->fetchAll();

$pageTitle = 'Dashboard';
include __DIR__ . '/../../includes/header.php';
$pills = ['today'=>'Hari ini','week'=>'Minggu ini','month'=>'Bulan ini','year'=>'Tahun ini'];
?>
<form class="d-flex flex-wrap gap-2 align-items-center mb-3 filter-pills" method="get">
  <?php foreach ($pills as $k => $l): ?><a class="btn btn-sm <?= $f === $k ? 'btn-primary' : 'btn-outline-primary' ?>" href="?f=<?= $k ?>"><?= $l ?></a><?php endforeach; ?>
  <input type="hidden" name="f" value="custom">
  <input type="date" name="from" class="form-control form-control-sm w-auto" value="<?= e($from) ?>" required>
  <span class="text-secondary">s/d</span>
  <input type="date" name="to" class="form-control form-control-sm w-auto" value="<?= e($to) ?>" required>
  <button class="btn btn-sm <?= $f === 'custom' ? 'btn-primary' : 'btn-outline-primary' ?>">Terapkan</button>
  <span class="text-secondary small ms-lg-2"><?= fmt_date($from) ?> - <?= fmt_date($to) ?></span>
</form>

<div class="row g-3 mb-3">
  <?php $cards = [['Total Saldo', $balance, 'bi-wallet2', '', ''], ['Total Pemasukan', $income, 'bi-arrow-down-circle', 'green', 'text-income'],
    ['Total Pengeluaran', $expense, 'bi-arrow-up-circle', 'red', 'text-expense'], [($income - $expense) >= 0 ? 'Surplus' : 'Defisit', $income - $expense, 'bi-graph-up', '', ($income - $expense) >= 0 ? 'text-income' : 'text-expense']];
  foreach ($cards as [$l, $v, $ic, $cl, $tc]): ?>
  <div class="col-6 col-xl-3"><div class="card stat-card"><div class="d-flex justify-content-between gap-2">
    <div><div class="label"><?= $l ?></div><div class="value <?= $tc ?>"><?= rupiah($v) ?></div></div>
    <div class="stat-icon <?= $cl ?>"><i class="bi <?= $ic ?>"></i></div></div></div></div>
  <?php endforeach; ?>
</div>

<div class="row g-3 mb-3">
  <div class="col-lg-8"><div class="card h-100"><div class="card-header">Pemasukan &amp; Pengeluaran</div><div class="card-body"><div class="chart-box"><canvas data-chart="bar" data-src="d-flow"></canvas></div></div></div></div>
  <div class="col-lg-4"><div class="card h-100"><div class="card-header">Pengeluaran per Kategori</div><div class="card-body">
    <?php if ($cats): ?><div class="chart-box"><canvas data-chart="doughnut" data-src="d-cat"></canvas></div><?php else: ?><p class="text-secondary mb-0">Belum ada pengeluaran pada periode ini.</p><?php endif; ?></div></div></div>
</div>
<div class="card mb-3"><div class="card-header">Cash Flow Bulanan <?= $yr ?> (pemasukan - pengeluaran)</div><div class="card-body"><div class="chart-box sm"><canvas data-chart="line" data-src="d-cash"></canvas></div></div></div>

<div class="row g-3">
  <div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Transaksi Terbaru <a href="<?= url('modules/transactions/index.php') ?>" class="small">Semua</a></div><div class="card-body py-1">
    <?php foreach ($recent as $t): $c = $t['type'] === 'income' ? 'text-income' : ($t['type'] === 'expense' ? 'text-expense' : 'text-secondary'); ?>
      <div class="list-row"><div><div class="fw-medium"><?= e($t['description'] ?: ($t['cat_name'] ?: 'Transfer')) ?></div>
        <div class="small text-secondary"><?= fmt_date($t['transaction_date']) ?> &middot; <?= e($t['account_name']) ?><?= $t['cat_name'] ? ' &middot; ' . e($t['cat_name']) : '' ?></div></div>
        <div class="fw-semibold <?= $c ?> text-nowrap"><?= $t['type'] === 'income' ? '+' : ($t['type'] === 'expense' ? '-' : '') ?><?= rupiah($t['amount']) ?></div></div>
    <?php endforeach; if (!$recent) echo '<p class="text-secondary py-3 mb-0">Belum ada transaksi.</p>'; ?></div></div></div>
  <div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Anggaran <?= MONTHS[(int)date('n')] ?> <a href="<?= url('modules/budgets/index.php') ?>" class="small">Kelola</a></div><div class="card-body">
    <?php foreach ($budgets as $b): $p = $b['amount'] > 0 ? $b['used'] / $b['amount'] * 100 : 0; $cl = $p >= 100 ? 'bg-danger' : ($p >= 80 ? 'bg-warning' : ''); ?>
      <div class="mb-3"><div class="d-flex justify-content-between small"><span><?= e($b['name']) ?></span><span><?= rupiah($b['used']) ?> / <?= rupiah($b['amount']) ?></span></div>
      <div class="progress"><div class="progress-bar <?= $cl ?>" style="width:<?= min(100, $p) ?>%"></div></div></div>
    <?php endforeach; if (!$budgets) echo '<p class="text-secondary mb-0">Belum ada anggaran bulan ini.</p>'; ?></div></div></div>
  <div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Target Tabungan <a href="<?= url('modules/savings/index.php') ?>" class="small">Kelola</a></div><div class="card-body">
    <?php foreach ($goals as $g): $p = (float)$g['target_amount'] > 0 ? min(100, $g['saved'] / $g['target_amount'] * 100) : 0; ?>
      <div class="mb-3"><div class="d-flex justify-content-between small"><span><?= e($g['goal_name']) ?></span><span><?= number_format($p, 1, ',', '.') ?>%</span></div>
      <div class="progress"><div class="progress-bar bg-success" style="width:<?= $p ?>%"></div></div>
      <div class="small text-secondary"><?= rupiah($g['saved']) ?> dari <?= rupiah($g['target_amount']) ?></div></div>
    <?php endforeach; if (!$goals) echo '<p class="text-secondary mb-0">Belum ada target tabungan aktif.</p>'; ?></div></div></div>
  <div class="col-lg-6"><div class="card h-100"><div class="card-header d-flex justify-content-between">Tagihan Mendekati Jatuh Tempo <a href="<?= url('modules/bills/index.php') ?>" class="small">Kelola</a></div><div class="card-body py-1">
    <?php foreach ($bills as $b): $dd = (int)round((strtotime($b['due_date']) - strtotime(date('Y-m-d'))) / 86400); ?>
      <div class="list-row"><div><div class="fw-medium"><?= e($b['bill_name']) ?></div><div class="small text-secondary"><?= fmt_date($b['due_date']) ?></div></div>
        <div class="text-end"><div class="fw-semibold"><?= rupiah($b['amount']) ?></div>
        <span class="badge <?= $dd < 0 ? 'text-bg-danger' : ($dd <= 1 ? 'text-bg-warning' : 'text-bg-secondary') ?>"><?= $dd < 0 ? 'Terlambat ' . abs($dd) . ' hari' : ($dd === 0 ? 'Hari ini' : "$dd hari lagi") ?></span></div></div>
    <?php endforeach; if (!$bills) echo '<p class="text-secondary py-3 mb-0">Tidak ada tagihan dalam 7 hari ke depan.</p>'; ?></div></div></div>
</div>
<?= chart_json('d-flow', ['labels' => $labels, 'datasets' => [['label' => 'Pemasukan', 'data' => $inc, 'color' => '#0A7A52'], ['label' => 'Pengeluaran', 'data' => $exp, 'color' => '#BE3B3B']]]) ?>
<?= chart_json('d-cat', ['labels' => array_column($cats, 'n'), 'data' => array_map('floatval', array_column($cats, 's')), 'colors' => array_column($cats, 'col')]) ?>
<?= chart_json('d-cash', ['labels' => array_slice(array_values(MONTHS), 0, 12), 'datasets' => [['label' => 'Cash flow', 'data' => $cash, 'color' => '#0066AE', 'fill' => true]]]) ?>
<?php include __DIR__ . '/../../includes/footer.php';
