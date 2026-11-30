<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $wid = (int)$W['id']; $uid = (int)current_user()['id'];

if (is_post()) {
    csrf_check();
    $act = post('action'); $id = (int)post('id');
    if ($act === 'delete') {
        require_role('admin');
        $old = ws_row('transactions', $id);
        if ($old) { q('DELETE FROM transactions WHERE id=? AND workspace_id=?', [$id, $wid]); audit('transaction', $id, 'delete', $old); flash('success', 'Transaksi dihapus.'); }
        redirect('modules/transactions/index.php');
    }
    if ($act === 'save') {
        require_role('editor');
        $type = post('type'); $amount = parse_amount(post('amount')); $date = post('transaction_date');
        $accId = (int)post('account_id'); $catId = (int)post('category_id'); $toId = (int)post('transfer_to_account_id'); $desc = post('description');
        $err = null;
        if (!in_array($type, ['income', 'expense', 'transfer'], true)) $err = 'Jenis transaksi tidak valid.';
        elseif ($amount === null) $err = 'Nominal harus lebih besar dari nol.';
        elseif (!valid_date($date)) $err = 'Tanggal tidak valid.';
        elseif (mb_strlen($desc) > 255) $err = 'Keterangan terlalu panjang.';
        elseif (!($acc = ws_row('accounts', $accId))) $err = 'Rekening tidak valid.';
        $old = null;
        if (!$err && $id) { $old = ws_row('transactions', $id); if (!$old) $err = 'Transaksi tidak ditemukan.'; }
        if (!$err && !$acc['is_active'] && (!$old || (int)$old['account_id'] !== $accId)) $err = 'Rekening nonaktif tidak dapat dipakai.';
        if (!$err) {
            if ($type === 'transfer') {
                $catId = null;
                $to = ws_row('accounts', $toId);
                if (!$to) $err = 'Rekening tujuan tidak valid.';
                elseif ($toId === $accId) $err = 'Rekening tujuan harus berbeda dari rekening asal.';
                elseif (!$to['is_active'] && (!$old || (int)$old['transfer_to_account_id'] !== $toId)) $err = 'Rekening tujuan nonaktif.';
            } else {
                $toId = null;
                $cat = ws_row('categories', $catId);
                if (!$cat || $cat['type'] !== $type) $err = 'Kategori tidak sesuai dengan jenis transaksi.';
            }
        }
        if ($err) { flash('danger', $err); redirect('modules/transactions/index.php'); }
        $new = ['type' => $type, 'amount' => $amount, 'date' => $date, 'account_id' => $accId, 'category_id' => $catId, 'to' => $toId, 'description' => $desc];
        if ($id) {
            q('UPDATE transactions SET account_id=?,category_id=?,type=?,amount=?,transaction_date=?,description=?,transfer_to_account_id=? WHERE id=? AND workspace_id=?',
              [$accId, $catId, $type, $amount, $date, $desc ?: null, $toId, $id, $wid]);
            audit('transaction', $id, 'update', $old, $new);
        } else {
            q('INSERT INTO transactions (workspace_id,account_id,category_id,user_id,type,amount,transaction_date,description,transfer_to_account_id) VALUES (?,?,?,?,?,?,?,?,?)',
              [$wid, $accId, $catId, $uid, $type, $amount, $date, $desc ?: null, $toId]);
            audit('transaction', (int)db()->lastInsertId(), 'create', null, $new);
        }
        flash('success', 'Transaksi disimpan.');
    }
    redirect('modules/transactions/index.php');
}

// Filter + pencarian + pagination
$where = ['t.workspace_id=?']; $p = [$wid];
$s = get('s'); $from = get('from'); $to = get('to'); $cat = (int)get('category_id'); $acc = (int)get('account_id'); $type = get('type');
if ($s !== '') { $where[] = 't.description LIKE ?'; $p[] = '%' . addcslashes($s, '%_\\') . '%'; }
if (valid_date($from)) { $where[] = 't.transaction_date>=?'; $p[] = $from; }
if (valid_date($to)) { $where[] = 't.transaction_date<=?'; $p[] = $to; }
if ($cat) { $where[] = 't.category_id=?'; $p[] = $cat; }
if ($acc) { $where[] = '(t.account_id=? OR t.transfer_to_account_id=?)'; $p[] = $acc; $p[] = $acc; }
if (in_array($type, ['income', 'expense', 'transfer'], true)) { $where[] = 't.type=?'; $p[] = $type; }
$W_SQL = implode(' AND ', $where);
$total = (int)q("SELECT COUNT(*) FROM transactions t WHERE $W_SQL", $p)->fetchColumn();
$pg = paginate($total, (int)get('page', '1'), 15);
$rows = q("SELECT t.*, a.account_name, a2.account_name to_name, c.name cat_name, u.name user_name FROM transactions t
           JOIN accounts a ON a.id=t.account_id LEFT JOIN accounts a2 ON a2.id=t.transfer_to_account_id LEFT JOIN categories c ON c.id=t.category_id JOIN users u ON u.id=t.user_id
           WHERE $W_SQL ORDER BY t.transaction_date DESC, t.id DESC LIMIT " . (int)$pg['per'] . ' OFFSET ' . (int)$pg['offset'], $p)->fetchAll();
$accounts = ws_accounts(false); $activeAcc = array_filter($accounts, fn($a) => $a['is_active']); $cats = ws_categories();

$pageTitle = 'Transaksi';
$pageActions = can('editor') ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#txModal" data-title="Tambah Transaksi"><i class="bi bi-plus-lg me-1"></i>Tambah</button>' : '';
include __DIR__ . '/../../includes/header.php';
?>
<form class="card card-body mb-3" method="get"><div class="row g-2">
  <div class="col-12 col-md-4"><input name="s" class="form-control" placeholder="Cari keterangan..." value="<?= e($s) ?>"></div>
  <div class="col-6 col-md-2"><input type="date" name="from" class="form-control" value="<?= e($from) ?>" title="Dari"></div>
  <div class="col-6 col-md-2"><input type="date" name="to" class="form-control" value="<?= e($to) ?>" title="Sampai"></div>
  <div class="col-6 col-md-2"><select name="type" class="form-select"><option value="">Semua jenis</option>
    <?php foreach (['income' => 'Pemasukan', 'expense' => 'Pengeluaran', 'transfer' => 'Transfer'] as $k => $l) echo '<option value="' . $k . '"' . ($type === $k ? ' selected' : '') . '>' . $l . '</option>'; ?></select></div>
  <div class="col-6 col-md-2"><select name="category_id" class="form-select"><option value="">Semua kategori</option>
    <?php foreach ($cats as $c) echo '<option value="' . (int)$c['id'] . '"' . ($cat === (int)$c['id'] ? ' selected' : '') . '>' . e($c['name']) . ' (' . ($c['type'] === 'income' ? 'masuk' : 'keluar') . ')</option>'; ?></select></div>
  <div class="col-6 col-md-3"><select name="account_id" class="form-select"><option value="">Semua rekening</option>
    <?php foreach ($accounts as $a) echo '<option value="' . (int)$a['id'] . '"' . ($acc === (int)$a['id'] ? ' selected' : '') . '>' . e($a['account_name']) . '</option>'; ?></select></div>
  <div class="col-6 col-md-3 d-flex gap-2"><button class="btn btn-primary flex-fill">Filter</button><a class="btn btn-outline-secondary" href="?">Reset</a></div>
</div></form>

<div class="card"><div class="table-responsive"><table class="table table-cards align-middle mb-0">
<thead><tr><th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th>Rekening</th><th>Oleh</th><th class="text-end">Nominal</th><th></th></tr></thead><tbody>
<?php foreach ($rows as $t):
  $cl = $t['type'] === 'income' ? 'text-income' : ($t['type'] === 'expense' ? 'text-expense' : 'text-secondary'); ?>
<tr><td data-label="Tanggal"><?= fmt_date($t['transaction_date']) ?></td>
  <td data-label="Keterangan"><?= e($t['description'] ?: '-') ?></td>
  <td data-label="Kategori"><?= $t['type'] === 'transfer' ? '<span class="badge text-bg-secondary">Transfer</span>' : e($t['cat_name']) ?></td>
  <td data-label="Rekening"><?= e($t['account_name']) ?><?= $t['type'] === 'transfer' ? ' &rarr; ' . e($t['to_name']) : '' ?></td>
  <td data-label="Oleh"><?= e($t['user_name']) ?></td>
  <td data-label="Nominal" class="text-end fw-semibold text-nowrap <?= $cl ?>"><?= $t['type'] === 'income' ? '+' : ($t['type'] === 'expense' ? '-' : '') ?><?= rupiah($t['amount']) ?></td>
  <td class="text-end text-nowrap">
    <?php if (can('editor')): ?><button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#txModal" data-title="Edit Transaksi"
      data-fill='<?= json_attr(['id' => $t['id'], 'type' => $t['type'], 'amount' => $t['amount'], 'category_id' => $t['category_id'], 'account_id' => $t['account_id'],
        'transfer_to_account_id' => $t['transfer_to_account_id'], 'transaction_date' => $t['transaction_date'], 'description' => $t['description']]) ?>'><i class="bi bi-pencil"></i></button><?php endif; ?>
    <?php if (can('admin')): ?><form method="post" class="d-inline" data-confirm="Hapus transaksi ini?"><?= csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int)$t['id'] ?>">
      <button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form><?php endif; ?></td></tr>
<?php endforeach; if (!$rows) echo '<tr><td colspan="7" class="text-secondary py-4 text-center">Tidak ada transaksi.</td></tr>'; ?>
</tbody></table></div>
<div class="card-footer d-flex flex-wrap justify-content-between align-items-center gap-2"><span class="small text-secondary"><?= $total ?> transaksi</span><?= pager($pg) ?></div></div>

<?php if (can('editor')): ?>
<div class="modal fade" id="txModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post" id="txForm"><?= csrf_field() ?>
  <input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">
  <div class="modal-header"><h5 class="modal-title">Transaksi</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="row g-3">
    <div class="col-6"><label class="form-label">Jenis</label><select name="type" class="form-select"><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option><option value="transfer">Transfer</option></select></div>
    <div class="col-6"><label class="form-label">Nominal</label><input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>
    <div class="col-6"><label class="form-label">Rekening <span class="text-secondary small">(asal)</span></label><select name="account_id" class="form-select" required>
      <?php foreach ($accounts as $a) echo '<option value="' . (int)$a['id'] . '"' . ($a['is_active'] ? '' : ' disabled') . '>' . e($a['account_name']) . '</option>'; ?></select></div>
    <div class="col-6 tx-cat"><label class="form-label">Kategori</label><select name="category_id" id="txCategory" class="form-select"><option value="">Pilih...</option>
      <?php foreach ($cats as $c) echo '<option value="' . (int)$c['id'] . '" data-type="' . e($c['type']) . '">' . e($c['name']) . '</option>'; ?></select></div>
    <div class="col-6 tx-to" style="display:none"><label class="form-label">Rekening tujuan</label><select name="transfer_to_account_id" class="form-select"><option value="">Pilih...</option>
      <?php foreach ($activeAcc as $a) echo '<option value="' . (int)$a['id'] . '">' . e($a['account_name']) . '</option>'; ?></select></div>
    <div class="col-12"><label class="form-label">Tanggal</label><input type="date" name="transaction_date" class="form-control" value="<?= date('Y-m-d') ?>" required></div>
    <div class="col-12"><label class="form-label">Keterangan</label><input name="description" class="form-control" maxlength="255"></div>
  </div></div>
  <div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>
<?php endif; ?>
<?php include __DIR__ . '/../../includes/footer.php';
