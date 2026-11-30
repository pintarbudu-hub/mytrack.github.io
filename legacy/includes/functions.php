<?php
require_once __DIR__ . '/../config/app.php';
if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
    session_start();
}
set_exception_handler(function ($ex) {
    @error_log(date('[Y-m-d H:i:s] ') . get_class($ex) . ': ' . $ex->getMessage() . ' @ ' . $ex->getFile() . ':' . $ex->getLine() . "\n", 3, ROOT_PATH . '/storage/logs/app.log');
    http_response_code(500);
    echo '<h3>Terjadi kesalahan pada server.</h3><p>Detail dicatat di storage/logs/app.log.</p>';
    if (APP_DEBUG) echo '<pre>' . htmlspecialchars((string)$ex) . '</pre>';
});
require_once __DIR__ . '/csrf.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/i18n.php';

function db(): PDO {
    static $pdo = null;
    if (!$pdo) {
        $c = require ROOT_PATH . '/config/database.php';
        $pdo = new PDO("mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset=utf8mb4", $c['user'], $c['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
    return $pdo;
}
function q(string $sql, array $p = []): PDOStatement { $s = db()->prepare($sql); $s->execute($p); return $s; }
function e($v): string { return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8'); }
function url(string $p = ''): string { return BASE_URL . '/' . ltrim($p, '/'); }
function redirect(string $p): never { header('Location: ' . url($p)); exit; }
function is_post(): bool { return $_SERVER['REQUEST_METHOD'] === 'POST'; }
function post(string $k, string $d = ''): string { $v = $_POST[$k] ?? $d; return is_string($v) ? trim($v) : $d; }
function get(string $k, string $d = ''): string { $v = $_GET[$k] ?? $d; return is_string($v) ? trim($v) : $d; }
function flash(?string $type = null, ?string $msg = null): ?array {
    if ($type !== null) { $_SESSION['flash'][] = [$type, $msg]; return null; }
    $f = $_SESSION['flash'] ?? []; unset($_SESSION['flash']); return $f;
}
function rupiah($n): string {
    $n = (float)$n;
    return ($n < 0 ? '-' : '') . 'Rp ' . number_format(abs($n), abs($n - round($n)) > 0.004 ? 2 : 0, ',', '.');
}
function parse_amount($v): ?float {
    $v = str_replace(',', '.', trim((string)$v));
    if (!is_numeric($v)) return null;
    $f = round((float)$v, 2);
    return ($f > 0 && $f <= 9999999999999.99) ? $f : null;
}
function valid_date(string $d): bool {
    $x = DateTime::createFromFormat('Y-m-d', $d);
    return $x && $x->format('Y-m-d') === $d;
}
function fmt_date(string $d): string { return date('d/m/Y', strtotime($d)); }
const MONTHS = [1=>'Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function audit(string $entity, ?int $id, string $action, $old = null, $new = null): void {
    q('INSERT INTO audit_logs (workspace_id,user_id,entity,entity_id,action,old_data,new_data) VALUES (?,?,?,?,?,?,?)',
      [ws()['id'], current_user()['id'], $entity, $id, $action,
       $old ? json_encode($old, JSON_UNESCAPED_UNICODE) : null, $new ? json_encode($new, JSON_UNESCAPED_UNICODE) : null]);
}
/** Ambil satu baris yang dipastikan milik workspace aktif. $table hanya dari kode (whitelist). */
function ws_row(string $table, int $id): ?array {
    if (!in_array($table, ['accounts','categories','transactions','budgets','savings_goals','bills'], true)) return null;
    return q("SELECT * FROM $table WHERE id=? AND workspace_id=?", [$id, ws()['id']])->fetch() ?: null;
}
function ws_accounts(bool $activeOnly = true): array {
    return q('SELECT * FROM accounts WHERE workspace_id=?' . ($activeOnly ? ' AND is_active=1' : '') . ' ORDER BY account_name', [ws()['id']])->fetchAll();
}
function ws_categories(?string $type = null): array {
    $sql = 'SELECT * FROM categories WHERE workspace_id=?'; $p = [ws()['id']];
    if ($type) { $sql .= ' AND type=?'; $p[] = $type; }
    return q($sql . ' ORDER BY type, name', $p)->fetchAll();
}
/** Saldo = saldo awal + pemasukan - pengeluaran - transfer keluar + transfer masuk (dihitung, tidak disimpan). */
function account_balances(?int $onlyId = null): array {
    $sql = "SELECT a.*, a.initial_balance
      + COALESCE((SELECT SUM(CASE t.type WHEN 'income' THEN t.amount ELSE -t.amount END) FROM transactions t WHERE t.account_id=a.id),0)
      + COALESCE((SELECT SUM(t2.amount) FROM transactions t2 WHERE t2.transfer_to_account_id=a.id AND t2.type='transfer'),0) AS balance
      FROM accounts a WHERE a.workspace_id=?";
    $p = [ws()['id']];
    if ($onlyId) { $sql .= ' AND a.id=?'; $p[] = $onlyId; }
    return q($sql . ' ORDER BY a.is_active DESC, a.account_name', $p)->fetchAll();
}
function create_workspace(int $uid, string $name, string $desc = ''): int {
    $pdo = db(); $pdo->beginTransaction();
    try {
        q('INSERT INTO workspaces (name,description,owner_id) VALUES (?,?,?)', [$name, $desc ?: null, $uid]);
        $id = (int)$pdo->lastInsertId();
        q('INSERT INTO workspace_members (workspace_id,user_id,role) VALUES (?,?,?)', [$id, $uid, 'owner']);
        $inc = ['Gaji'=>'#0A7A52','Bonus'=>'#0066AE','Bisnis'=>'#0E7490','Investasi'=>'#4F63D2','Hadiah'=>'#8B5CF6','Lainnya'=>'#5B6B80'];
        $exp = ['Makanan'=>'#BE3B3B','Transportasi'=>'#D97706','Pendidikan'=>'#0066AE','Kesehatan'=>'#0F8A7E','Tagihan'=>'#9B3D5E',
                'Belanja'=>'#C2417A','Hiburan'=>'#A855F7','Cicilan'=>'#A16207','Lainnya'=>'#5B6B80'];
        foreach ($inc as $n => $c) q('INSERT INTO categories (workspace_id,name,type,color) VALUES (?,?,?,?)', [$id, $n, 'income', $c]);
        foreach ($exp as $n => $c) q('INSERT INTO categories (workspace_id,name,type,color) VALUES (?,?,?,?)', [$id, $n, 'expense', $c]);
        q("INSERT INTO accounts (workspace_id,account_name,account_type,initial_balance) VALUES (?,'Kas','cash',0)", [$id]);
        $pdo->commit();
        return $id;
    } catch (Throwable $t) { $pdo->rollBack(); throw $t; }
}
/** Rentang periode untuk filter dashboard. */
function period_range(string $f, string $from = '', string $to = ''): array {
    $today = date('Y-m-d');
    switch ($f) {
        case 'today': return [$today, $today];
        case 'week':  return [date('Y-m-d', strtotime('monday this week')), date('Y-m-d', strtotime('sunday this week'))];
        case 'year':  return [date('Y-01-01'), date('Y-12-31')];
        case 'custom':
            if (valid_date($from) && valid_date($to) && $from <= $to) return [$from, $to];
        default:      return [date('Y-m-01'), date('Y-m-t')];
    }
}
function paginate(int $total, int $page, int $per = 15): array {
    $pages = max(1, (int)ceil($total / $per));
    $page = min(max(1, $page), $pages);
    return ['page' => $page, 'pages' => $pages, 'per' => $per, 'offset' => ($page - 1) * $per];
}
function pager(array $pg): string {
    if ($pg['pages'] <= 1) return '';
    $h = '<nav><ul class="pagination pagination-sm justify-content-center mb-0">';
    for ($i = 1; $i <= $pg['pages']; $i++) {
        if ($i != 1 && $i != $pg['pages'] && abs($i - $pg['page']) > 2) continue;
        $qs = http_build_query(array_merge($_GET, ['page' => $i]));
        $h .= '<li class="page-item' . ($i == $pg['page'] ? ' active' : '') . '"><a class="page-link" href="?' . e($qs) . '">' . $i . '</a></li>';
    }
    return $h . '</ul></nav>';
}
function json_attr($v): string { return e(json_encode($v, JSON_UNESCAPED_UNICODE)); }
function chart_json(string $id, array $data): string {
    $data = ft_translate_data($data);
    return '<script type="application/json" id="' . e($id) . '">' . json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) . '</script>';
}
