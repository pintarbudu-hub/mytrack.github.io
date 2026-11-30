<?php
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/reports.php';
require_workspace(); // semua role (termasuk Viewer) boleh mengekspor data workspace aktif
if (file_exists(ROOT_PATH . '/vendor/autoload.php')) require_once ROOT_PATH . '/vendor/autoload.php';

$d = report_data(get('type', 'monthly'), $_GET);
$format = get('format', 'pdf');
$name = 'mytrack-' . $d['type'] . '-' . preg_replace('/[^a-z0-9]+/i', '-', $d['period']);
while (ob_get_level()) ob_end_clean();

if ($format === 'xlsx') {
    $rows = report_rows($d);
    $sheet = lang() === 'en' ? 'Report' : 'Laporan';
    if (class_exists('\PhpOffice\PhpSpreadsheet\Spreadsheet')) {
        $ss = new \PhpOffice\PhpSpreadsheet\Spreadsheet();
        $sh = $ss->getActiveSheet(); $sh->setTitle($sheet);
        foreach ($rows as $i => $row) if ($row) $sh->fromArray($row, null, 'A' . ($i + 1));
        foreach (range('A', 'F') as $col) $sh->getColumnDimension($col)->setAutoSize(true);
        header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        header('Content-Disposition: attachment; filename="' . $name . '.xlsx"');
        (new \PhpOffice\PhpSpreadsheet\Writer\Xlsx($ss))->save('php://output');
    } else {
        // Fallback tanpa Composer: Excel XML 2003 (dapat dibuka di Excel/LibreOffice). Jalankan "composer install" untuk .xlsx asli.
        header('Content-Type: application/vnd.ms-excel; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $name . '.xls"');
        echo '<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="' . e($sheet) . '"><Table>';
        foreach ($rows as $row) {
            echo '<Row>';
            foreach ($row as $c) echo is_float($c) || is_int($c) ? '<Cell><Data ss:Type="Number">' . $c . '</Data></Cell>' : '<Cell><Data ss:Type="String">' . htmlspecialchars((string)$c, ENT_XML1) . '</Data></Cell>';
            echo '</Row>';
        }
        echo '</Table></Worksheet></Workbook>';
    }
    exit;
}
$html = report_html($d);
if (class_exists('\Dompdf\Dompdf')) {
    $pdf = new \Dompdf\Dompdf(['isRemoteEnabled' => false]);
    $pdf->loadHtml($html); $pdf->setPaper('A4', 'portrait'); $pdf->render();
    $pdf->stream($name . '.pdf', ['Attachment' => true]);
} else {
    // Fallback tanpa Composer: halaman siap cetak (Ctrl+P > Simpan sebagai PDF)
    echo str_replace('</body>', '<script>window.print()</script></body>', $html);
}
