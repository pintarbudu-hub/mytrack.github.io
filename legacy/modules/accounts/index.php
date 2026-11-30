<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $wid = (int)$W['id'];
const TYPES = ['cash' => 'Uang Tunai', 'bank' => 'Rekening Bank', 'ewallet' => 'E-Wallet', 'other' => 'Lainnya'];
if (is_post()) {
    csrf_check(); require_role('admin');
    $act = post('action'); $id = (int)post('id');
    if ($act === 'save') {
        $name = post('account_name'); $type = post('account_type'); $desc = post('description');
        $init = is_numeric(str_replace(',', '.', post('initial_balance', '0'))) ? round((float)str_replace(',', '.', post('initial_balance', '0')), 2) : null;
        if ($name === '' || mb_strlen($name) > 100 || !isset(TYPES[$type]) || $init === null || abs($init) > 9999999999999) {
            flash('danger', 'Data rekening tidak valid.'); redirect('modules/accounts/index.php');
        }
        if ($id) {
            if (!ws_row('accounts', $id)) { flash('danger', 'Rekening tidak ditemukan.'); redirect('modules/accounts/index.php'); }
            q('UPDATE accounts SET account_name=?,account_type=?,initial_balance=?,description=? WHERE id=? AND workspace_id=?', [$name, $type, $init, $desc ?: null, $id, $wid]);
        } else {
            q('INSERT INTO accounts (workspace_id,account_name,account_type,initial_balance,description) VALUES (?,?,?,?,?)', [$wid, $name, $type, $init, $desc ?: null]);
        }
        flash('success', 'Rekening disimpan.');
    } elseif ($act === 'toggle' && ws_row('accounts', $id)) {
        q('UPDATE accounts SET is_active=1-is_active WHERE id=? AND workspace_id=?', [$id, $wid]);
        flash('success', 'Status rekening diperbarui.');
    }
    redirect('modules/accounts/index.php');
}
$detail = null;
if (get('id') !== '') {
    $d = account_balances((int)get('id'));
    if ($d) {
        $detail = $d[0];
        $hist = q("SELECT t.*, c.name cat_name, a2.account_name to_name, a1.account_name from_name FROM transactions t
                   JOIN accounts a1 ON a1.id=t.account_id LEFT JOIN accounts a2 ON a2.id=t.transfer_to_account_id LEFT JOIN categories c ON c.id=t.category_id
                   WHERE t.workspace_id=? AND (t.account_id=? OR t.transfer_to_account_id=?) ORDER BY t.transaction_date DESC, t.id DESC LIMIT 100", [$wid, $detail['id'], $detail['id']])->fetchAll();
    }
}
$accounts = account_balances();
$pageTitle = 'Rekening';
$pageActions = can('admin') ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#accModal" data-title="Tambah Rekening"><i class="bi bi-plus-lg me-1"></i>Tambah Rekening</button>' : '';
include __DIR__ . '/../../includes/header.php';
?>
<div class="row g-3 mb-3">
<?php foreach ($accounts as $a): ?>
  <div class="col-md-6 col-xl-4"><div class="card h-100 <?= $a['is_active'] ? '' : 'opacity-50' ?>"><div class="card-body">
    <div class="d-flex justify-content-between"><div><div class="fw-semibold"><?= e($a['account_name']) ?></div><span class="badge text-bg-secondary"><?= TYPES[$a['account_type']] ?></span>
      <?php if (!$a['is_active']): ?><span class="badge text-bg-dark">Nonaktif</span><?php endif; ?></div>
      <div class="text-end"><div class="small text-secondary">Saldo</div><div class="fs-5 fw-bold <?= $a['balance'] < 0 ? 'text-expense' : '' ?>"><?= rupiah($a['balance']) ?></div></div></div>
    <?php if ($a['description']): ?><div class="small text-secondary mt-2"><?= e($a['description']) ?></div><?php endif; ?>
    <div class="d-flex gap-2 mt-3"><a class="btn btn-sm btn-outline-primary" href="?id=<?= (int)$a['id'] ?>">Riwayat</a>
    <?php if (can('admin')): ?>
      <button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#accModal" data-title="Edit Rekening"
        data-fill='<?= json_attr(['id' => $a['id'], 'account_name' => $a['account_name'], 'account_type' => $a['account_type'], 'initial_balance' => $a['initial_balance'], 'description' => $a['description']]) ?>'>Edit</button>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="toggle"><input type="hidden" name="id" value="<?= (int)$a['id'] ?>">
        <button class="btn btn-sm btn-outline-secondary"><?= $a['is_active'] ? 'Nonaktifkan' : 'Aktifkan' ?></button></form>
    <?php endif; ?></div></div></div></div>
<?php endforeach; ?>
</div>
<?php if ($detail): ?>
<div class="card"><div class="card-header">Riwayat: <?= e($detail['account_name']) ?> &mdash; saldo <?= rupiah($detail['balance']) ?></div>
<div class="table-responsive"><table class="table table-cards align-middle mb-0"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Keterangan</th><th class="text-end">Mutasi</th></tr></thead><tbody>
<?php foreach ($hist as $t):
  $in = $t['type'] === 'income' || ($t['type'] === 'transfer' && (int)$t['transfer_to_account_id'] === (int)$detail['id']);
  $label = $t['type'] === 'transfer' ? ($in ? 'Transfer masuk dari ' . $t['from_name'] : 'Transfer keluar ke ' . $t['to_name']) : ($t['cat_name'] ?? ''); ?>
  <tr><td data-label="Tanggal"><?= fmt_date($t['transaction_date']) ?></td><td data-label="Jenis"><?= e($label) ?></td><td data-label="Keterangan"><?= e($t['description']) ?></td>
  <td data-label="Mutasi" class="text-end fw-semibold <?= $in ? 'text-income' : 'text-expense' ?>"><?= $in ? '+' : '-' ?><?= rupiah($t['amount']) ?></td></tr>
<?php endforeach; if (!$hist) echo '<tr><td colspan="4" class="text-secondary">Belum ada transaksi.</td></tr>'; ?>
</tbody></table></div></div>
<?php endif; ?>

<div class="modal fade" id="accModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">
  <div class="modal-header"><h5 class="modal-title">Rekening</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body">
    <div class="mb-3"><label class="form-label">Nama rekening</label><input name="account_name" class="form-control" maxlength="100" required></div>
    <div class="mb-3"><label class="form-label">Jenis</label><select name="account_type" class="form-select"><?php foreach (TYPES as $k => $l) echo "<option value=\"$k\">$l</option>"; ?></select></div>
    <div class="mb-3"><label class="form-label">Saldo awal</label><input type="number" step="0.01" name="initial_balance" class="form-control" value="0"></div>
    <div class="mb-3"><label class="form-label">Deskripsi</label><input name="description" class="form-control" maxlength="255"></div>
  </div>
  <div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
