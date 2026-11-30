<?php
/** Data laporan (dipakai halaman laporan dan export). Transfer TIDAK dihitung sebagai pemasukan/pengeluaran. */
function report_totals(int $wid, string $from, string $to): array {
    $r = q("SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount END),0) i, COALESCE(SUM(CASE WHEN type='expense' THEN amount END),0) x
            FROM transactions WHERE workspace_id=? AND transaction_date BETWEEN ? AND ?", [$wid, $from, $to])->fetch();
    return ['income' => (float)$r['i'], 'expense' => (float)$r['x'], 'net' => (float)$r['i'] - (float)$r['x']];
}
function report_data(string $type, array $in): array {
    $wid = (int)ws()['id'];
    $prev = null;
    if ($type === 'daily') {
        $from = $in['from'] ?? date('Y-m-01'); $to = $in['to'] ?? date('Y-m-d');
        if (!valid_date($from) || !valid_date($to) || $from > $to || (strtotime($to) - strtotime($from)) / 86400 > 366) { $from = date('Y-m-01'); $to = date('Y-m-d'); }
        $label = t('Harian') . ': ' . fmt_date($from) . ' - ' . fmt_date($to); $title = t('Laporan Harian');
    } elseif ($type === 'monthly') {
        $m = (int)($in['m'] ?? date('n')); $y = (int)($in['y'] ?? date('Y'));
        if ($m < 1 || $m > 12) $m = (int)date('n'); if ($y < 2000 || $y > 2100) $y = (int)date('Y');
        $from = sprintf('%04d-%02d-01', $y, $m); $to = date('Y-m-t', strtotime($from));
        $label = t(MONTHS[$m]) . ' ' . $y; $title = t('Laporan Bulanan');
        $pf = date('Y-m-01', strtotime("$from -1 month")); $pt = date('Y-m-t', strtotime($pf));
        $prev = ['label' => t(MONTHS[(int)date('n', strtotime($pf))]) . ' ' . date('Y', strtotime($pf))] + report_totals($wid, $pf, $pt);
    } else {
        $type = 'yearly'; $y = (int)($in['y'] ?? date('Y')); if ($y < 2000 || $y > 2100) $y = (int)date('Y');
        $from = "$y-01-01"; $to = "$y-12-31"; $label = lang() === 'en' ? (string)$y : 'Tahun ' . $y; $title = t('Laporan Tahunan');
        $prev = ['label' => lang() === 'en' ? (string)($y - 1) : 'Tahun ' . ($y - 1)] + report_totals($wid, ($y - 1) . '-01-01', ($y - 1) . '-12-31');
    }
    $t = report_totals($wid, $from, $to);
    // Seri grafik
    $labels = $inc = $exp = [];
    if ($type === 'yearly') {
        $rows = array_column(q("SELECT MONTH(transaction_date) k, SUM(CASE WHEN type='income' THEN amount ELSE 0 END) i, SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) x
              FROM transactions WHERE workspace_id=? AND type<>'transfer' AND transaction_date BETWEEN ? AND ? GROUP BY k", [$wid, $from, $to])->fetchAll(), null, 'k');
        for ($k = 1; $k <= 12; $k++) { $labels[] = substr(MONTHS[$k], 0, 3); $inc[] = (float)($rows[$k]['i'] ?? 0); $exp[] = (float)($rows[$k]['x'] ?? 0); }
    } else {
        $rows = array_column(q("SELECT transaction_date k, SUM(CASE WHEN type='income' THEN amount ELSE 0 END) i, SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) x
              FROM transactions WHERE workspace_id=? AND type<>'transfer' AND transaction_date BETWEEN ? AND ? GROUP BY k", [$wid, $from, $to])->fetchAll(), null, 'k');
        for ($d = new DateTime($from), $e = new DateTime($to); $d <= $e; $d->modify('+1 day')) {
            $k = $d->format('Y-m-d'); $labels[] = $d->format('d/m'); $inc[] = (float)($rows[$k]['i'] ?? 0); $exp[] = (float)($rows[$k]['x'] ?? 0);
        }
    }
    $cats = q("SELECT COALESCE(c.name,'Tanpa kategori') name, SUM(t.amount) total FROM transactions t LEFT JOIN categories c ON c.id=t.category_id
               WHERE t.workspace_id=? AND t.type='expense' AND t.transaction_date BETWEEN ? AND ? GROUP BY c.id,c.name ORDER BY total DESC", [$wid, $from, $to])->fetchAll();
    $txs = q("SELECT t.*, a.account_name, a2.account_name to_name, c.name cat_name FROM transactions t JOIN accounts a ON a.id=t.account_id
              LEFT JOIN accounts a2 ON a2.id=t.transfer_to_account_id LEFT JOIN categories c ON c.id=t.category_id
              WHERE t.workspace_id=? AND t.transaction_date BETWEEN ? AND ? ORDER BY t.transaction_date, t.id LIMIT 5000", [$wid, $from, $to])->fetchAll();
    $extra = [];
    if ($type === 'yearly') {
        if ($cats) $extra[] = [t('Kategori pengeluaran terbesar'), t($cats[0]['name']) . ' (' . rupiah($cats[0]['total']) . ')'];
        if (array_sum($exp) > 0) { $mi = array_search(max($exp), $exp); $extra[] = [t('Bulan pengeluaran terbesar'), t(MONTHS[$mi + 1]) . ' (' . rupiah($exp[$mi]) . ')']; }
    }
    return ['type' => $type, 'title' => $title, 'workspace' => ws()['name'], 'period' => $label, 'from' => $from, 'to' => $to,
            'income' => $t['income'], 'expense' => $t['expense'], 'net' => $t['net'], 'prev' => $prev,
            'series' => ['labels' => $labels, 'income' => $inc, 'expense' => $exp], 'categories' => $cats, 'transactions' => $txs, 'extra' => $extra];
}
function report_tx_label(array $t): string {
    return t(['income' => 'Pemasukan', 'expense' => 'Pengeluaran', 'transfer' => 'Transfer'][$t['type']]);
}
/** Baris generik untuk Excel. */
function report_rows(array $d): array {
    $r = [['MyTrack - ' . $d['title']], [t('Workspace'), $d['workspace']], [t('Periode'), $d['period']], [],
          [t('Total Pemasukan'), $d['income']], [t('Total Pengeluaran'), $d['expense']], [t($d['net'] >= 0 ? 'Surplus' : 'Defisit'), $d['net']]];
    if ($d['prev']) $r[] = [t('Pembanding') . ': ' . $d['prev']['label'], t('Pemasukan') . ' ' . $d['prev']['income'] . ' | ' . t('Pengeluaran') . ' ' . $d['prev']['expense'] . ' | ' . t('Saldo bersih') . ' ' . $d['prev']['net']];
    foreach ($d['extra'] as $x) $r[] = $x;
    $r[] = []; $r[] = [t('Ringkasan Kategori Pengeluaran')]; $r[] = [t('Kategori'), t('Total')];
    foreach ($d['categories'] as $c) $r[] = [t($c['name']), (float)$c['total']];
    $r[] = []; $r[] = [t('Detail Transaksi')]; $r[] = [t('Tanggal'), t('Jenis'), t('Kategori'), t('Rekening'), t('Keterangan'), t('Nominal')];
    foreach ($d['transactions'] as $t)
        $r[] = [fmt_date($t['transaction_date']), report_tx_label($t), t((string)$t['cat_name']), $t['account_name'] . ($t['type'] === 'transfer' ? ' -> ' . $t['to_name'] : ''), (string)$t['description'], (float)$t['amount']];
    return $r;
}
function report_html(array $d): string {
    $h = '<html><head><meta charset="utf-8"><style>body{font-family:DejaVu Sans,Arial,sans-serif;font-size:11px;color:#1B2A41}h1{color:#003B70;font-size:18px;margin:0}
    table{border-collapse:collapse;width:100%;margin:8px 0}th{background:#0066AE;color:#fff;text-align:left}th,td{border:1px solid #C9D6E4;padding:4px 6px}.r{text-align:right}</style></head><body>';
    $h .= '<h1>MyTrack - ' . e($d['title']) . '</h1><p>' . t('Workspace') . ': <b>' . e($d['workspace']) . '</b><br>' . t('Periode') . ': ' . e($d['period']) . '</p>';
    $h .= '<table><tr><th>' . t('Total Pemasukan') . '</th><th>' . t('Total Pengeluaran') . '</th><th>' . t($d['net'] >= 0 ? 'Surplus' : 'Defisit') . '</th></tr><tr><td>' . rupiah($d['income']) . '</td><td>' . rupiah($d['expense']) . '</td><td>' . rupiah($d['net']) . '</td></tr></table>';
    if ($d['prev']) $h .= '<p>' . t('Pembanding') . ' (' . e($d['prev']['label']) . '): ' . t('Pemasukan') . ' ' . rupiah($d['prev']['income']) . ', ' . t('Pengeluaran') . ' ' . rupiah($d['prev']['expense']) . ', ' . t('Saldo bersih') . ' ' . rupiah($d['prev']['net']) . '</p>';
    foreach ($d['extra'] as $x) $h .= '<p>' . e($x[0]) . ': <b>' . e($x[1]) . '</b></p>';
    $h .= '<h3>' . t('Ringkasan Kategori Pengeluaran') . '</h3><table><tr><th>' . t('Kategori') . '</th><th class="r">' . t('Total') . '</th></tr>';
    foreach ($d['categories'] as $c) $h .= '<tr><td>' . e(t($c['name'])) . '</td><td class="r">' . rupiah($c['total']) . '</td></tr>';
    $h .= '</table><h3>' . t('Detail Transaksi') . '</h3><table><tr><th>' . t('Tanggal') . '</th><th>' . t('Jenis') . '</th><th>' . t('Kategori') . '</th><th>' . t('Rekening') . '</th><th>' . t('Keterangan') . '</th><th class="r">' . t('Nominal') . '</th></tr>';
    foreach ($d['transactions'] as $t) $h .= '<tr><td>' . fmt_date($t['transaction_date']) . '</td><td>' . report_tx_label($t) . '</td><td>' . e(t((string)$t['cat_name'])) . '</td><td>' . e($t['account_name'] . ($t['type'] === 'transfer' ? ' -> ' . $t['to_name'] : '')) . '</td><td>' . e($t['description']) . '</td><td class="r">' . rupiah($t['amount']) . '</td></tr>';
    return $h . '</table><p style="color:#5B6B80">' . t('Dibuat') . ' ' . date('d/m/Y H:i') . '. ' . t('Transfer antar rekening tidak dihitung sebagai pemasukan/pengeluaran.') . '</p></body></html>';
}
