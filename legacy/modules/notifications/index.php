<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $uid = (int)current_user()['id'];
if (is_post()) {
    csrf_check();
    if (post('action') === 'read_all') q('UPDATE notifications SET is_read=1 WHERE user_id=?', [$uid]);
    elseif (post('action') === 'read') q('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [(int)post('id'), $uid]);
    redirect('modules/notifications/index.php');
}
$rows = q('SELECT n.*, w.name wname FROM notifications n JOIN workspaces w ON w.id=n.workspace_id WHERE n.user_id=? ORDER BY n.id DESC LIMIT 100', [$uid])->fetchAll();
$pageTitle = 'Notifikasi';
$pageActions = '<form method="post">' . csrf_field() . '<input type="hidden" name="action" value="read_all"><button class="btn btn-outline-primary btn-sm">Tandai semua dibaca</button></form>';
include __DIR__ . '/../../includes/header.php';
?>
<div class="card"><div class="card-body py-1">
<?php foreach ($rows as $n): ?>
  <div class="list-row <?= $n['is_read'] ? 'opacity-75' : '' ?>"><div><span class="badge text-bg-<?= e(in_array($n['type'], ['danger', 'warning', 'info'], true) ? $n['type'] : 'secondary') ?> me-1"><?= e($n['title']) ?></span>
    <?= $n['is_read'] ? '' : '<span class="badge bg-primary">Baru</span> ' ?><?= e($n['message']) ?><div class="small text-secondary"><?= e($n['wname']) ?> &middot; <?= e($n['created_at']) ?></div></div>
    <?php if (!$n['is_read']): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="read"><input type="hidden" name="id" value="<?= (int)$n['id'] ?>"><button class="btn btn-sm btn-outline-secondary">Dibaca</button></form><?php endif; ?></div>
<?php endforeach; if (!$rows) echo '<p class="text-secondary py-3 mb-0">Belum ada notifikasi.</p>'; ?></div></div>
<?php include __DIR__ . '/../../includes/footer.php';
