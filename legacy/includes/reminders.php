<?php
/** Buat notifikasi tagihan (H-3, H-1, hari H, terlambat). Dedupe lewat UNIQUE(user_id, ref_key). */
function run_bill_reminders(?int $wsId = null): int {
    $sql = 'SELECT * FROM bills WHERE is_active=1' . ($wsId ? ' AND workspace_id=?' : '');
    $bills = q($sql, $wsId ? [$wsId] : [])->fetchAll();
    $today = strtotime(date('Y-m-d')); $n = 0;
    foreach ($bills as $b) {
        $days = (int)round((strtotime($b['due_date']) - $today) / 86400);
        if ($days < 0) { $kind = 'late'; $type = 'danger'; $txt = 'sudah lewat jatuh tempo'; }
        elseif (in_array($days, [3, 1, 0], true) && $days <= (int)$b['reminder_days_before']) {
            $kind = 'd' . $days; $type = $days === 0 ? 'danger' : 'warning';
            $txt = $days === 0 ? 'jatuh tempo hari ini' : "jatuh tempo $days hari lagi";
        } else continue;
        $members = q('SELECT user_id FROM workspace_members WHERE workspace_id=?', [$b['workspace_id']])->fetchAll();
        foreach ($members as $m) {
            $ref = 'bill' . $b['id'] . '_' . $b['due_date'] . '_' . $kind;
            $st = q('INSERT IGNORE INTO notifications (workspace_id,user_id,title,message,type,ref_key) VALUES (?,?,?,?,?,?)',
                [$b['workspace_id'], $m['user_id'], 'Pengingat tagihan', $b['bill_name'] . ' (' . rupiah($b['amount']) . ') ' . $txt . ' - ' . fmt_date($b['due_date']), $type, $ref]);
            $n += $st->rowCount();
        }
    }
    return $n;
}
