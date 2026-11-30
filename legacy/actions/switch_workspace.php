<?php
require_once __DIR__ . '/../includes/functions.php';
require_login();
if (!is_post()) redirect('index.php');
csrf_check();
$id = (int)post('workspace_id');
// Validasi keanggotaan di backend
if (q('SELECT 1 FROM workspace_members WHERE workspace_id=? AND user_id=?', [$id, current_user()['id']])->fetch()) {
    $_SESSION['ws_id'] = $id;
} else {
    flash('danger', 'Workspace tidak ditemukan.');
}
redirect('modules/dashboard/index.php');
