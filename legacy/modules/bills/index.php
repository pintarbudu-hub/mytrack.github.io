<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $wid = (int)$W['id']; $uid = (int)current_user()['id'];
const REC = ['none' => 'Sekali', 'weekly' => 'Mingguan', 'monthly' => 'Bulanan', 'yearly' => 'Tahunan'];
if (is_post()) {
    csrf_check(); $act = post('action'); $id = (int)post('id');
    if ($act === 'save') {
        require_role('admin');
        $name = post('bill_name'); $amt = parse_amount(post('amount')); $due = post('due_date'); $rec = post('recurrence'); $rem = (int)post('reminder_days_before');
        if ($name === '' || mb_strlen($name) > 100 || $amt === null || !valid_date($due) || !isset(REC[$rec]) || $rem < 0 || $rem > 3) flash('danger', 'Data tagihan tidak valid.');
        elseif ($id) { if (ws_row('bills', $id)) { q('UPDATE bills SET bill_name=?,amount=?,due_date=?,recurrence=?,reminder_days_before=? WHERE id=? AND workspace_id=?', [$name, $amt, $due, $rec, $rem, $id, $wid]); flash('success', 'Tagihan diperbarui.'); } }
        else { q('INSERT INTO bills (workspace_id,bill_name,amount,due_date,recurrence,reminder_days_before) VALUES (?,?,?,?,?,?)', [$wid, $name, $amt, $due, $rec, $rem]); flash('success', 'Tagihan ditambahkan.'); }
    } elseif ($act === 'delete' && ws_row('bills', $id)) {
        require_role('admin'); q('DELETE FROM bills WHERE id=? AND workspace_id=?', [$id, $wid]); flash('success', 'Tagihan dihapus.');
    } elseif ($act === 'pay') {
        require_role('editor');
        $b = ws_row('bills', $id); $acc = ws_row('accounts', (int)post('account_id')); $amt = parse_amount(post('amount'));
        $cat = q("SELECT id FROM categories WHERE workspace_id=? AND type='expense' ORDER BY (name='Tagihan') DESC, id LIMIT 1", [$wid])->fetch();
        if (!$b || !$b['is_active'] || !$acc || !$acc['is_active'] || $amt === null || !$cat) flash('danger', 'Pembayaran tidak valid.');
        else {
            $pdo = db(); $pdo->beginTransaction();
            try {
                q('INSERT INTO transactions (workspace_id,account_id,category_id,user_id,type,amount,transaction_date,description) VALUES (?,?,?,?,?,?,CURDATE(),?)',
                  [$wid, $acc['id'], $cat['id'], $uid, 'expense', $amt, 'Bayar tagihan: ' . $b['bill_name']]);
                $txId = (int)$pdo->lastInsertId();
                q('INSERT INTO bill_payments (bill_id,transaction_id,paid_amount,paid_at) VALUES (?,?,?,NOW())', [$b['id'], $txId, $amt]);
                if ($b['recurrence'] === 'none') q('UPDATE bills SET is_active=0 WHERE id=?', [$b['id']]);
                else {
                    $step = ['weekly' => '+1 week', 'monthly' => '+1 month', 'yearly' => '+1 year'][$b['recurrence']];
                    $next = new DateTime($b['due_date']); $next->modify($step);
                    q('UPDATE bills SET due_date=? WHERE id=?', [$next->format('Y-m-d'), $b['id']]);
                }
                audit('transaction', $txId, 'create', null, ['bill' => $b['bill_name'], 'amount' => $amt]);
                $pdo->commit(); flash('success', 'Tagihan dibayar dan dicatat sebagai pengeluaran.');
            } catch (Throwable $t) { $pdo->rollBack(); throw $t; }
        }
    }
    redirect('modules/bills/index.php');
}
$bills = q("SELECT b.*, (SELECT MAX(paid_at) FROM bill_payments p WHERE p.bill_id=b.id) last_paid FROM bills b WHERE workspace_id=? ORDER BY is_active DESC, due_date", [$wid])->fetchAll();
$accs = ws_accounts();
$pageTitle = 'Pengingat Tagihan';
$pageActions = can('admin') ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#billModal" data-title="Tambah Tagihan"><i class="bi bi-plus-lg me-1"></i>Tambah Tagihan</button>' : '';
include __DIR__ . '/../../includes/header.php';
?>
<div class="card"><div class="table-responsive"><table class="table table-cards align-middle mb-0">
<thead><tr><th>Tagihan</th><th>Jatuh tempo</th><th>Ulangi</th><th class="text-end">Nominal</th><th>Status</th><th></th></tr></thead><tbody>
<?php foreach ($bills as $b): $dd = (int)round((strtotime($b['due_date']) - strtotime(date('Y-m-d'))) / 86400); ?>
<tr class="<?= $b['is_active'] ? '' : 'opacity-50' ?>"><td data-label="Tagihan" class="fw-medium"><?= e($b['bill_name']) ?></td><td data-label="Jatuh tempo"><?= fmt_date($b['due_date']) ?></td>
  <td data-label="Ulangi"><?= REC[$b['recurrence']] ?></td><td data-label="Nominal" class="text-end"><?= rupiah($b['amount']) ?></td>
  <td data-label="Status"><?php if (!$b['is_active']): ?><span class="badge text-bg-success">Lunas</span>
    <?php elseif ($dd < 0): ?><span class="badge text-bg-danger">Terlambat <?= abs($dd) ?> hari</span>
    <?php elseif ($dd <= 3): ?><span class="badge text-bg-warning"><?= $dd === 0 ? 'Hari ini' : "$dd hari lagi" ?></span>
    <?php else: ?><span class="badge text-bg-secondary"><?= $dd ?> hari lagi</span><?php endif; ?>
    <?php if ($b['last_paid']): ?><div class="small text-secondary">Terakhir bayar <?= fmt_date($b['last_paid']) ?></div><?php endif; ?></td>
  <td class="text-end text-nowrap">
    <?php if (can('editor') && $b['is_active']): ?><button class="btn btn-sm btn-success" data-bs-toggle="modal" data-bs-target="#payModal" data-fill='<?= json_attr(['id' => $b['id'], 'amount' => $b['amount']]) ?>'>Bayar</button><?php endif; ?>
    <?php if (can('admin')): ?><button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#billModal" data-title="Edit Tagihan" data-fill='<?= json_attr(['id' => $b['id'], 'bill_name' => $b['bill_name'], 'amount' => $b['amount'], 'due_date' => $b['due_date'], 'recurrence' => $b['recurrence'], 'reminder_days_before' => $b['reminder_days_before']]) ?>'><i class="bi bi-pencil"></i></button>
    <form method="post" class="d-inline" data-confirm="Hapus tagihan ini?"><?= csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int)$b['id'] ?>"><button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form><?php endif; ?></td></tr>
<?php endforeach; if (!$bills) echo '<tr><td colspan="6" class="text-secondary text-center py-4">Belum ada tagihan.</td></tr>'; ?>
</tbody></table></div></div>
<p class="small text-secondary mt-3">Pengingat dibuat pada H-3, H-1, dan hari jatuh tempo (otomatis saat aplikasi dibuka, atau via <code>cron/reminders.php</code>).</p>
<div class="modal fade" id="billModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">
  <div class="modal-header"><h5 class="modal-title">Tagihan</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="row g-3">
    <div class="col-12"><label class="form-label">Nama tagihan</label><input name="bill_name" class="form-control" maxlength="100" placeholder="Internet, listrik, cicilan..." required></div>
    <div class="col-6"><label class="form-label">Nominal</label><input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>
    <div class="col-6"><label class="form-label">Jatuh tempo</label><input type="date" name="due_date" class="form-control" required></div>
    <div class="col-6"><label class="form-label">Pengulangan</label><select name="recurrence" class="form-select"><?php foreach (REC as $k => $l) echo "<option value=\"$k\"" . ($k === 'monthly' ? ' selected' : '') . ">$l</option>"; ?></select></div>
    <div class="col-6"><label class="form-label">Ingatkan (hari sebelum)</label><select name="reminder_days_before" class="form-select"><option value="3">3 hari</option><option value="1">1 hari</option><option value="0">Hari H saja</option></select></div>
  </div></div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>
<div class="modal fade" id="payModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="pay" data-keep><input type="hidden" name="id" value="">
  <div class="modal-header"><h5 class="modal-title">Bayar Tagihan</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="mb-3"><label class="form-label">Dibayar dari rekening</label><select name="account_id" class="form-select" required><?php foreach ($accs as $a) echo '<option value="' . (int)$a['id'] . '">' . e($a['account_name']) . '</option>'; ?></select></div>
    <div class="mb-3"><label class="form-label">Nominal dibayar</label><input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div></div>
  <div class="modal-footer"><button class="btn btn-success">Bayar</button></div></form></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
