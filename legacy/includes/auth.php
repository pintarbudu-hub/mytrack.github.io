<?php
const ROLE_LEVEL = ['viewer' => 1, 'editor' => 2, 'admin' => 3, 'owner' => 4];
const ROLE_LABEL = ['owner' => 'Owner', 'admin' => 'Admin', 'editor' => 'Editor', 'viewer' => 'Viewer'];

function current_user(): ?array {
    static $u = false;
    if ($u === false) {
        $u = empty($_SESSION['uid']) ? null
            : (q('SELECT id,name,email,avatar FROM users WHERE id=?', [$_SESSION['uid']])->fetch() ?: null);
    }
    return $u;
}
function require_login(): void {
    if (!current_user()) redirect('login.php');
}
function login_user(int $id): void {
    session_regenerate_id(true);
    $_SESSION['uid'] = $id;
    unset($_SESSION['ws_id']);
}
function user_workspaces(): array {
    return q('SELECT w.*, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id
              WHERE m.user_id=? ORDER BY w.name', [current_user()['id']])->fetchAll();
}
/** Workspace aktif; SELALU divalidasi lewat keanggotaan di database. */
function ws(): ?array {
    static $w = false;
    if ($w !== false) return $w;
    $uid = current_user()['id'] ?? 0;
    $row = null;
    $id = (int)($_SESSION['ws_id'] ?? 0);
    $sql = 'SELECT w.*, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id WHERE m.user_id=?';
    if ($id) $row = q($sql . ' AND w.id=?', [$uid, $id])->fetch();
    if (!$row) {
        $row = q($sql . ' ORDER BY m.joined_at, w.id LIMIT 1', [$uid])->fetch();
        if ($row) $_SESSION['ws_id'] = (int)$row['id'];
    }
    return $w = ($row ?: null);
}
function require_workspace(): array {
    require_login();
    $w = ws();
    if (!$w) redirect('modules/workspace/index.php');
    return $w;
}
function role_level(?string $r = null): int {
    return ROLE_LEVEL[$r ?? (ws()['role'] ?? '')] ?? 0;
}
function can(string $min): bool {
    return role_level() >= ROLE_LEVEL[$min];
}
function require_role(string $min): void {
    if (!can($min)) {
        flash('danger', 'Anda tidak memiliki izin untuk tindakan ini.');
        redirect('modules/dashboard/index.php');
    }
}
