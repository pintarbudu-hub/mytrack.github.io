<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $wid = (int)$W['id'];
if (is_post()) {
    csrf_check(); require_role('admin');
    $act = post('action'); $id = (int)post('id');
    if ($act === 'save') {
        $name = post('name'); $type = post('type'); $color = post('color');
        if (!preg_match('/^#[0-9A-Fa-f]{6}$/', $color)) $color = '#5B6B80';
        if ($name === '' || mb_strlen($name) > 80 || !in_array($type, ['income', 'expense'], true)) { flash('danger', 'Data kategori tidak valid.'); redirect('modules/categories/index.php'); }
        try {
            if ($id) {
                $old = ws_row('categories', $id);
                if (!$old) { flash('danger', 'Kategori tidak ditemukan.'); redirect('modules/categories/index.php'); }
                if ($old['type'] !== $type && q('SELECT 1 FROM transactions WHERE category_id=? LIMIT 1', [$id])->fetch()) {
                    flash('danger', 'Jenis kategori tidak dapat diubah karena sudah dipakai transaksi.'); redirect('modules/categories/index.php');
                }
                q('UPDATE categories SET name=?,type=?,color=? WHERE id=? AND workspace_id=?', [$name, $type, $color, $id, $wid]);
            } else {
                q('INSERT INTO categories (workspace_id,name,type,color) VALUES (?,?,?,?)', [$wid, $name, $type, $color]);
            }
            flash('success', 'Kategori disimpan.');
        } catch (PDOException $ex) {
            if ($ex->getCode() === '23000') flash('danger', 'Nama kategori sudah ada untuk jenis ini.'); else throw $ex;
        }
    } elseif ($act === 'delete' && ws_row('categories', $id)) {
        $used = q('SELECT (SELECT COUNT(*) FROM transactions WHERE category_id=?) + (SELECT COUNT(*) FROM budgets WHERE category_id=?)', [$id, $id])->fetchColumn();
        if ($used > 0) flash('danger', 'Kategori dipakai oleh transaksi/anggaran sehingga tidak dapat dihapus (menjaga data historis).');
        else { q('DELETE FROM categories WHERE id=? AND workspace_id=?', [$id, $wid]); flash('success', 'Kategori dihapus.'); }
    }
    redirect('modules/categories/index.php');
}
$cats = q("SELECT c.*, (SELECT COUNT(*) FROM transactions t WHERE t.category_id=c.id) n FROM categories c WHERE workspace_id=? ORDER BY type, name", [$wid])->fetchAll();
$pageTitle = 'Kategori';
$pageActions = can('admin') ? '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#catModal" data-title="Tambah Kategori"><i class="bi bi-plus-lg me-1"></i>Tambah</button>' : '';
include __DIR__ . '/../../includes/header.php';
?>
<div class="row g-3">
<?php foreach (['income' => 'Pemasukan', 'expense' => 'Pengeluaran'] as $tp => $lbl): ?>
  <div class="col-lg-6"><div class="card"><div class="card-header"><?= $lbl ?></div><div class="card-body py-1">
  <?php foreach ($cats as $c): if ($c['type'] !== $tp) continue; ?>
    <div class="list-row"><div><span class="dot" style="background:<?= e($c['color'] ?: '#5B6B80') ?>"></span><?= e($c['name']) ?> <span class="small text-secondary">(<?= (int)$c['n'] ?> transaksi)</span></div>
    <?php if (can('admin')): ?><div class="d-flex gap-1">
      <button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#catModal" data-title="Edit Kategori" data-fill='<?= json_attr(['id' => $c['id'], 'name' => $c['name'], 'type' => $c['type'], 'color' => $c['color'] ?: '#5B6B80']) ?>'><i class="bi bi-pencil"></i></button>
      <form method="post" data-confirm="Hapus kategori ini?"><?= csrf_field() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="<?= (int)$c['id'] ?>"><button class="btn btn-sm btn-outline-danger"><i class="bi bi-trash"></i></button></form></div><?php endif; ?></div>
  <?php endforeach; ?></div></div></div>
<?php endforeach; ?>
</div>
<div class="modal fade" id="catModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?>
  <input type="hidden" name="action" value="save" data-keep><input type="hidden" name="id" value="">
  <div class="modal-header"><h5 class="modal-title">Kategori</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body">
    <div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" maxlength="80" required></div>
    <div class="mb-3"><label class="form-label">Jenis</label><select name="type" class="form-select"><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select></div>
    <div class="mb-3"><label class="form-label">Warna</label><input type="color" name="color" class="form-control form-control-color" value="#0066ae"></div>
  </div><div class="modal-footer"><button class="btn btn-primary">Simpan</button></div></form></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
