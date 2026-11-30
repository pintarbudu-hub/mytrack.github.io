<?php
require_once __DIR__ . '/../../includes/functions.php';
require_login();
$uid = (int)current_user()['id'];
$W = ws();
$self = 'modules/workspace/index.php';

if (is_post()) {
    csrf_check(); $act = post('action');
    if ($act === 'create') {
        $name = post('name');
        if ($name === '' || mb_strlen($name) > 100) flash('danger', 'Nama workspace wajib diisi (maks. 100 karakter).');
        else { $_SESSION['ws_id'] = create_workspace($uid, $name, mb_substr(post('description'), 0, 255)); flash('success', 'Workspace dibuat.'); }
        redirect($self);
    }
    if (!$W) redirect($self);
    $wid = (int)$W['id'];
    if ($act === 'update') {
        require_role('owner'); $name = post('name');
        if ($name === '' || mb_strlen($name) > 100) flash('danger', 'Nama tidak valid.');
        else { q('UPDATE workspaces SET name=?,description=? WHERE id=?', [$name, mb_substr(post('description'), 0, 255) ?: null, $wid]); flash('success', 'Workspace diperbarui.'); }
    } elseif ($act === 'add_member') {
        require_role('admin'); $role = post('role');
        $target = q('SELECT id FROM users WHERE email=?', [strtolower(post('email'))])->fetch();
        if (!in_array($role, ['admin', 'editor', 'viewer'], true)) flash('danger', 'Role tidak valid.');
        elseif (!$target) flash('danger', 'Pengguna dengan email tersebut belum terdaftar. Minta ia mendaftar terlebih dahulu.');
        elseif (q('SELECT 1 FROM workspace_members WHERE workspace_id=? AND user_id=?', [$wid, $target['id']])->fetch()) flash('warning', 'Pengguna sudah menjadi anggota.');
        else {
            q('INSERT INTO workspace_members (workspace_id,user_id,role) VALUES (?,?,?)', [$wid, $target['id'], $role]);
            q('INSERT INTO notifications (workspace_id,user_id,title,message,type) VALUES (?,?,?,?,?)', [$wid, $target['id'], 'Undangan workspace', 'Anda ditambahkan ke workspace "' . $W['name'] . '" sebagai ' . ROLE_LABEL[$role] . '.', 'info']);
            flash('success', 'Anggota ditambahkan.');
        }
    } elseif ($act === 'set_role' || $act === 'remove') {
        require_role('admin'); $target = (int)post('user_id');
        $m = q('SELECT * FROM workspace_members WHERE workspace_id=? AND user_id=?', [$wid, $target])->fetch();
        if (!$m || $m['role'] === 'owner') flash('danger', 'Anggota tidak valid atau merupakan Owner.');
        elseif ($act === 'remove') { q('DELETE FROM workspace_members WHERE workspace_id=? AND user_id=?', [$wid, $target]); flash('success', 'Anggota dihapus.'); }
        elseif (in_array(post('role'), ['admin', 'editor', 'viewer'], true)) { q('UPDATE workspace_members SET role=? WHERE workspace_id=? AND user_id=?', [post('role'), $wid, $target]); flash('success', 'Role diperbarui.'); }
    } elseif ($act === 'leave') {
        if ($W['role'] === 'owner') flash('danger', 'Owner tidak dapat keluar. Hapus workspace jika tidak diperlukan.');
        else { q('DELETE FROM workspace_members WHERE workspace_id=? AND user_id=?', [$wid, $uid]); unset($_SESSION['ws_id']); flash('success', 'Anda keluar dari workspace.'); }
    } elseif ($act === 'delete') {
        require_role('owner');
        if (post('confirm_name') !== $W['name']) flash('danger', 'Nama konfirmasi tidak cocok. Workspace tidak dihapus.');
        else {
            $pdo = db(); $pdo->beginTransaction();
            try {
                foreach (['transactions', 'budgets', 'accounts', 'categories'] as $tb) q("DELETE FROM $tb WHERE workspace_id=?", [$wid]);
                q('DELETE FROM workspaces WHERE id=? AND owner_id=?', [$wid, $uid]);
                $pdo->commit(); unset($_SESSION['ws_id']); flash('success', 'Workspace dihapus.');
            } catch (Throwable $t) { $pdo->rollBack(); throw $t; }
        }
    }
    redirect($self);
}

if (!$W) { // belum punya workspace
    $pageTitle = 'Buat Workspace';
    include __DIR__ . '/../../includes/guest_header.php'; ?>
    <p class="text-secondary">Anda belum tergabung di workspace mana pun. Buat satu untuk memulai.</p>
    <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="create">
      <div class="mb-3"><input name="name" class="form-control" placeholder="Nama workspace" maxlength="100" required></div>
      <button class="btn btn-primary w-100">Buat Workspace</button></form>
    <?php include __DIR__ . '/../../includes/guest_footer.php'; exit;
}
$wid = (int)$W['id'];
$members = q('SELECT u.id,u.name,u.email,m.role,m.joined_at FROM workspace_members m JOIN users u ON u.id=m.user_id WHERE m.workspace_id=? ORDER BY FIELD(m.role,"owner","admin","editor","viewer"), u.name', [$wid])->fetchAll();
$mine = user_workspaces();
$logs = can('admin') ? q('SELECT l.*, u.name FROM audit_logs l JOIN users u ON u.id=l.user_id WHERE l.workspace_id=? ORDER BY l.id DESC LIMIT 30', [$wid])->fetchAll() : [];
$pageTitle = 'Workspace';
$pageActions = '<button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#wsModal"><i class="bi bi-plus-lg me-1"></i>Workspace Baru</button>';
include __DIR__ . '/../../includes/header.php';
?>
<div class="row g-3">
  <div class="col-lg-4"><div class="card"><div class="card-header">Workspace Saya</div><div class="card-body py-1">
    <?php foreach ($mine as $w): ?><div class="list-row"><div><?= e($w['name']) ?> <span class="badge text-bg-secondary"><?= ROLE_LABEL[$w['role']] ?></span><?= (int)$w['id'] === $wid ? ' <span class="badge text-bg-primary">Aktif</span>' : '' ?></div>
      <?php if ((int)$w['id'] !== $wid): ?><form method="post" action="<?= url('actions/switch_workspace.php') ?>"><?= csrf_field() ?><input type="hidden" name="workspace_id" value="<?= (int)$w['id'] ?>"><button class="btn btn-sm btn-outline-primary">Buka</button></form><?php endif; ?></div>
    <?php endforeach; ?></div></div>
    <?php if (can('owner')): ?><div class="card mt-3"><div class="card-header">Pengaturan</div><div class="card-body"><form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="update">
      <div class="mb-2"><input name="name" class="form-control" value="<?= e($W['name']) ?>" maxlength="100" required></div>
      <div class="mb-2"><input name="description" class="form-control" value="<?= e($W['description']) ?>" maxlength="255" placeholder="Deskripsi"></div>
      <button class="btn btn-primary btn-sm">Simpan</button></form></div></div><?php endif; ?>
  </div>
  <div class="col-lg-8"><div class="card"><div class="card-header">Anggota &mdash; <?= e($W['name']) ?></div>
    <div class="table-responsive"><table class="table table-cards align-middle mb-0"><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th></th></tr></thead><tbody>
    <?php foreach ($members as $m): $isOwner = $m['role'] === 'owner'; ?>
      <tr><td data-label="Nama"><?= e($m['name']) ?></td><td data-label="Email"><?= e($m['email']) ?></td>
      <td data-label="Role"><?php if (can('admin') && !$isOwner): ?>
        <form method="post" class="d-flex gap-1"><?= csrf_field() ?><input type="hidden" name="action" value="set_role"><input type="hidden" name="user_id" value="<?= (int)$m['id'] ?>">
          <select name="role" class="form-select form-select-sm" onchange="this.form.submit()"><?php foreach (['admin', 'editor', 'viewer'] as $r) echo "<option value=\"$r\"" . ($m['role'] === $r ? ' selected' : '') . '>' . ROLE_LABEL[$r] . '</option>'; ?></select></form>
        <?php else: ?><span class="badge text-bg-secondary"><?= ROLE_LABEL[$m['role']] ?></span><?php endif; ?></td>
      <td class="text-end"><?php if (can('admin') && !$isOwner): ?><form method="post" data-confirm="Hapus anggota ini?"><?= csrf_field() ?><input type="hidden" name="action" value="remove"><input type="hidden" name="user_id" value="<?= (int)$m['id'] ?>"><button class="btn btn-sm btn-outline-danger"><i class="bi bi-person-x"></i></button></form><?php endif; ?></td></tr>
    <?php endforeach; ?></tbody></table></div>
    <?php if (can('admin')): ?><div class="card-body border-top"><form method="post" class="row g-2"><?= csrf_field() ?><input type="hidden" name="action" value="add_member">
      <div class="col-md-6"><input type="email" name="email" class="form-control" placeholder="Email pengguna terdaftar" required></div>
      <div class="col-6 col-md-3"><select name="role" class="form-select"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option></select></div>
      <div class="col-6 col-md-3"><button class="btn btn-primary w-100">Undang</button></div></form></div><?php endif; ?>
  </div>
  <div class="card mt-3"><div class="card-body d-flex flex-wrap gap-2 justify-content-between align-items-center">
    <?php if ($W['role'] !== 'owner'): ?><form method="post" data-confirm="Keluar dari workspace ini?"><?= csrf_field() ?><input type="hidden" name="action" value="leave"><button class="btn btn-outline-danger btn-sm">Keluar dari workspace</button></form><?php endif; ?>
    <?php if (can('owner')): ?><form method="post" class="d-flex gap-2 flex-wrap" data-confirm="Hapus workspace beserta SEMUA datanya secara permanen?"><?= csrf_field() ?><input type="hidden" name="action" value="delete">
      <input name="confirm_name" class="form-control form-control-sm w-auto" placeholder="Ketik nama workspace" required><button class="btn btn-danger btn-sm">Hapus workspace</button></form><?php endif; ?></div></div>
  </div>
</div>
<?php if ($logs): ?><div class="card mt-3"><div class="card-header">Audit Log (30 terakhir)</div><div class="table-responsive"><table class="table table-sm mb-0"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Perubahan</th></tr></thead><tbody>
<?php foreach ($logs as $l): ?><tr><td class="text-nowrap"><?= e($l['created_at']) ?></td><td><?= e($l['name']) ?></td><td><?= e($l['entity'] . ' #' . $l['entity_id'] . ' ' . $l['action']) ?></td>
  <td class="small text-secondary" style="max-width:420px;word-break:break-all"><?= e(mb_substr((string)($l['new_data'] ?? $l['old_data']), 0, 160)) ?></td></tr><?php endforeach; ?></tbody></table></div></div><?php endif; ?>
<div class="modal fade" id="wsModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" method="post"><?= csrf_field() ?><input type="hidden" name="action" value="create" data-keep>
  <div class="modal-header"><h5 class="modal-title">Workspace Baru</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
  <div class="modal-body"><div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" maxlength="100" placeholder="Keuangan Keluarga" required></div>
    <div class="mb-3"><label class="form-label">Deskripsi</label><input name="description" class="form-control" maxlength="255"></div></div>
  <div class="modal-footer"><button class="btn btn-primary">Buat</button></div></form></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
