<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $wid = (int)$W['id'];
if (is_post()) {
    csrf_check(); $act = post('action'); $id = (int)post('id');
    if ($act === 'save') {
        require_role('admin');
        $name = post('goal_name'); $target = parse_amount(post('target_amount')); $dl = post('deadline');
        if ($name === '' || mb_strlen($name) > 100 || $target === null || ($dl !== '' && !valid_date($dl))) flash('danger', 'Data target tidak valid.');
        elseif ($id) {
            if (ws_row('savings_goals', $id)) { q('UPDATE savings_goals SET goal_name=?,target_amount=?,deadline=? WHERE id=? AND workspace_id=?', [$name, $target, $dl ?: null, $id, $wid]); flash('success', 'Target diperbarui.'); }
        } else { q('INSERT INTO savings_goals (workspace_id,goal_name,target_amount,deadline) VALUES (?,?,?,?)', [$wid, $name, $target, $dl ?: null]); flash('success', 'Target dibuat.'); }
    } elseif ($act === 'contribute') {
        require_role('editor');
        $g = ws_row('savings_goals', (int)post('goal_id')); $amt = parse_amount(post('amount')); $date = post('contribution_date'); $note = post('note');
        if (!$g || $g['status'] === 'cancelled' || $amt === null || !valid_date($date) || mb_strlen($note) > 255) flash('danger', 'Data setoran tidak valid.');
        else {
            // Setoran dicatat khusus di savings_contributions (bukan transaksi expense) agar tidak terhitung ganda.
            $pdo = db(); $pdo->beginTransaction();
            try {
                q('INSERT INTO savings_contributions (goal_id,amount,contribution_date,note) VALUES (?,?,?,?)', [$g['id'], $amt, $date, $note ?: null]);
                $saved = (float)q('SELECT SUM(amount) FROM savings_contributions WHERE goal_id=?', [$g['id']])->fetchColumn();
                if ($saved >= (float)$g['target_amount']) q("UPDATE savings_goals SET status='completed' WHERE id=?", [$g['id']]);
                $pdo->commit(); flash('success', 'Setoran dicatat.');
            } catch (Throwable $t) { $pdo->rollBack(); throw $t; }
        }
    } elseif ($act === 'status' && ws_row('savings_goals', $id)) {
        require_role('admin'); $s = post('status');
        if (in_array($s, ['active', 'cancelled'], true)) { q('UPDATE savings_goals SET status=? WHERE id=? AND workspace_id=?', [$s, $id, $wid]); flash('success', 'Status diperbarui.'); }
    } elseif ($act === 'delete' && ws_row('savings_goals', $id)) {
        require_role('admin'); q('DELETE FROM savings_goals WHERE id=? AND workspace_id=?', [$id, $wid]); flash('success', 'Target dihapus.');
    }
    redirect('modules/savings/index.php');
}
$goals = q("SELECT g.*, COALESCE((SELECT SUM(amount) FROM savings_contributions WHERE goal_id=g.id),0) saved FROM savings_goals g WHERE workspace_id=? ORDER BY FIELD(status,'active','completed','cancelled'), deadline IS NULL, deadline", [$wid])->fetchAll();
$pageTitle = 'Target Tabungan';
$pageActions = can('admin') ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#goalModal" data-title="Target Baru"><i class="bi bi-plus-lg me-1"></i>Target Baru</button>' : '';
include __DIR__ . '/../../includes/header.php';
$sb = ['active' => 'text-bg-primary', 'completed' => 'text-bg-success', 'cancelled' => 'text-bg-secondary']; $sl = ['active' => 'Aktif', 'completed' => 'Tercapai', 'cancelled' => 'Dibatalkan'];
?>
<div class="row g-3">
<?php foreach ($goals as $g): $p = (float)$g['target_amount'] > 0 ? min(100, $g['saved'] / $g['target_amount'] * 100) : 0;
  $hist = q('SELECT * FROM savings_contributions WHERE goal_id=? ORDER BY contribution_date DESC, id DESC LIMIT 20', [$g['id']])->fetchAll(); ?>
  <div class="col-md-6 col-xl-4"><div class="card h-100"><div class="card-body">
    <div class="d-flex justify-content-between"><div class="fw-semibold"><?= e($g['goal_name']) ?></div><span class="badge <?= $sb[$g['status']] ?>"><?= $sl[$g['status']] ?></span></div>
    <div class="fs-4 fw-bold mt-1"><?= number_format($p, 1, ',', '.') ?>%</div>
    <div class="progress my-2"><div class="progress-bar bg-success" style="width:<?= $p ?>%"></div></div>
    <div class="small"><?= rupiah($g['saved']) ?> dari <?= rupiah($g['target_amount']) ?></div>
    <div class="small text-secondary">Kurang <?= rupiah(max(0, $g['target_amount'] - $g['saved'])) ?><?= $g['deadline'] ? ' &middot; Deadline ' . fmt_date($g['deadline']) : '' ?></div>
    <div class="d-flex flex-wrap gap-2 mt-3">
      <?php if (can('editor') && $g['status'] !== 'cancelled'): ?><button class="btn btn-sm btn-primary" data-bs-toggle="modal" data-bs-target="#contribModal" data-fill='<?= json_attr(['goal_id' => $g['id']]) ?>'>Setor</button><?php endif; ?>
      <button class="btn btn-sm btn-outline-secondary" data-bs-toggle="collapse" data-bs-target="#h<?= (int)$g['id'] ?>">Riwayat</button>
      <?php if (can('admin')): ?>
        <button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#goalModal" data-title="Edit Target" data-fill='<?= json_attr(['id' => $g['id'], 'goal_name' => $g['goal_name'], 'target_amount' => $g['target_amount'], 'deadline' => $g['deadline']]) ?>'><i class="bi bi-pencil"></i></button>
        <?php if ($g['status'] !== 'completed'): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="status"><input type="hidden" name="id" value="<?= (int)$g['id'] ?>"><input type="hidden" name="status" value="<?= $g['status'] === 'active' ? 'cancelled' : 'active' ?>"><button class="btn btn-sm btn-outline-secondary"><?= $g['status'] === 'active' ? 'Batalkan' : 'Aktifkan' ?></button></form><?php endif; ?>
        <form method="post" data-confirm="Hapus target beserta riwayat setoran?"><?= csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int)$g['id'] ?>"><button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form>
      <?php endif; ?></div>
    <div class="collapse mt-3" id="h<?= (int)$g['id'] ?>"><?php foreach ($hist as $h): ?>
      <div class="list-row small"><span><?= fmt_date($h['contribution_date']) ?> <?= e($h['note']) ?></span><strong><?= rupiah($h['amount']) ?></strong></div>
    <?php endforeach; if (!$hist) echo '<div class="small text-secondary">Belum ada setoran.</div>'; ?></div>
  </div></div></div>
<?php endforeach; if (!$goals) echo '<div class="col-12"><div class="card card-body text-secondary">Belum ada target tabungan.</div></div>'; ?>
</div>
<div class="modal fade" id="goalModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">
  <div class="modal-header"><h5 class="modal-title">Target</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="mb-3"><label class="form-label">Nama target</label><input name="goal_name" class="form-control" maxlength="100" placeholder="Dana darurat, Beli laptop..." required></div>
    <div class="mb-3"><label class="form-label">Nominal target</label><input type="number" name="target_amount" class="form-control" min="0.01" step="0.01" required></div>
    <div class="mb-3"><label class="form-label">Deadline (opsional)</label><input type="date" name="deadline" class="form-control"></div></div>
  <div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>
<div class="modal fade" id="contribModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="contribute" data-keep><input type="hidden" name="goal_id" value="">
  <div class="modal-header"><h5 class="modal-title">Setor Tabungan</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="mb-3"><label class="form-label">Nominal</label><input type="number" name="amount" class="form-control" min="0.01" step="0.01" required></div>
    <div class="mb-3"><label class="form-label">Tanggal</label><input type="date" name="contribution_date" class="form-control" value="<?= date('Y-m-d') ?>" required></div>
    <div class="mb-3"><label class="form-label">Catatan</label><input name="note" class="form-control" maxlength="255"></div></div>
  <div class="modal-footer"><button class="btn btn-primary">Simpan Setoran</button></div></form></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
