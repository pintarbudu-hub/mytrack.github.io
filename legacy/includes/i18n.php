<?php
/**
 * i18n ringan: kamus Indonesia -> Inggris + penerjemah HTML saat output.
 * Bahasa disimpan di cookie/session (ft_lang), diubah lewat ?lang=en|id.
 */

// Ganti bahasa: set cookie/session lalu redirect ke URL yang sama tanpa ?lang.
if (isset($_GET['lang']) && in_array($_GET['lang'], ['id', 'en'], true)) {
    $ftLang = $_GET['lang'];
    $_SESSION['ft_lang'] = $ftLang;
    setcookie('ft_lang', $ftLang, [
        'expires' => time() + 31536000,
        'path' => defined('BASE_URL') ? BASE_URL . '/' : '/',
        'samesite' => 'Lax',
    ]);
    $qs = $_GET;
    unset($qs['lang']);
    $path = strtok($_SERVER['REQUEST_URI'] ?? '', '?');
    if ($path === false || $path === '') $path = '/';
    header('Location: ' . $path . ($qs ? '?' . http_build_query($qs) : ''));
    exit;
}

function lang(): string {
    static $lang = null;
    if ($lang === null) {
        $v = $_SESSION['ft_lang'] ?? $_COOKIE['ft_lang'] ?? 'id';
        $lang = $v === 'en' ? 'en' : 'id';
    }
    return $lang;
}

function lang_switch_url(): string {
    $qs = $_GET;
    $qs['lang'] = lang() === 'en' ? 'id' : 'en';
    $path = strtok($_SERVER['REQUEST_URI'] ?? '', '?');
    if ($path === false || $path === '') $path = url('index.php');
    return $path . '?' . http_build_query($qs);
}

function t(string $s): string {
    if (lang() === 'id') return $s;
    static $dict = null;
    if ($dict === null) $dict = require ROOT_PATH . '/lang/en.php';
    return $dict[$s] ?? $s;
}

/** Terjemahkan nama bulan, termasuk bentuk "November 2026". */
function ft_translate_month_phrase(string $s): string {
    $s = trim($s);
    $tr = t($s);
    if ($tr !== $s) return $tr;
    if (preg_match('/^([A-Za-z]+)\s+(\d{4})$/u', $s, $m)) {
        $mo = t($m[1]);
        if ($mo !== $m[1]) return $mo . ' ' . $m[2];
    }
    return $s;
}

/** Pola untuk teks dinamis (angka, nama, nominal). */
function ft_translate_pattern(string $s): ?string {
    $rules = [
        '/^(\d+) transaksi$/u' => fn($m) => $m[1] . ' transaction' . ($m[1] === '1' ? '' : 's'),
        '/^\((\d+) transaksi\)$/u' => fn($m) => '(' . $m[1] . ' transaction' . ($m[1] === '1' ? '' : 's') . ')',
        '/^Terlambat (\d+) hari$/u' => fn($m) => 'Overdue by ' . $m[1] . ' day' . ($m[1] === '1' ? '' : 's'),
        '/^(\d+) hari lagi$/u' => fn($m) => $m[1] . ' day' . ($m[1] === '1' ? '' : 's') . ' left',
        '/^(\d+) hari$/u' => fn($m) => $m[1] . ' day' . ($m[1] === '1' ? '' : 's'),
        '/^Anggaran (.+)$/u' => fn($m) => 'Budget ' . ft_translate_month_phrase($m[1]),
        '/^Cash Flow Bulanan (\d{4}) \(pemasukan - pengeluaran\)$/u' => fn($m) => 'Monthly Cash Flow ' . $m[1] . ' (income - expenses)',
        '/^Pemasukan - (.+)$/u' => fn($m) => 'Income - ' . ft_translate_month_phrase($m[1]),
        '/^Dibanding (.+)$/u' => fn($m) => 'Compared to ' . ft_translate_month_phrase($m[1]),
        '/^Grafik (.+)$/u' => fn($m) => 'Chart ' . ft_translate_month_phrase($m[1]),
        '/^(Surplus|Defisit) \(saldo bersih\)$/u' => fn($m) => t($m[1]) . ' (net balance)',
        '/^Anggota — (.+)$/u' => fn($m) => 'Members — ' . $m[1],
        '/^Riwayat: (.+) — saldo (.+)$/u' => fn($m) => 'History: ' . t($m[1]) . ' — balance ' . $m[2],
        '/^Transfer masuk dari (.+)$/u' => fn($m) => 'Transfer in from ' . t($m[1]),
        '/^Transfer keluar ke (.+)$/u' => fn($m) => 'Transfer out to ' . t($m[1]),
        '/^Terpakai (.+) \((.+)\)$/u' => fn($m) => 'Used ' . $m[1] . ' (' . $m[2] . ')',
        '/^Batas (.+)$/u' => fn($m) => 'Limit ' . $m[1],
        '/^Sisa: (.+)$/u' => fn($m) => 'Remaining: ' . $m[1],
        '/^Kurang (.+)$/u' => fn($m) => 'Remaining ' . $m[1],
        '/^(Rp [\d.,]+) dari (Rp [\d.,]+)$/u' => fn($m) => $m[1] . ' of ' . $m[2],
        '/^(.+) \((masuk|keluar)\)$/u' => fn($m) => t($m[1]) . ' (' . t($m[2]) . ')',
        '/^Terakhir bayar (.+)$/u' => fn($m) => 'Last paid ' . $m[1],
        '/^(.+) \((Rp [\d.,]+)\) sudah lewat jatuh tempo - (.+)$/u' => fn($m) => $m[1] . ' (' . $m[2] . ') is overdue - ' . $m[3],
        '/^(.+) \((Rp [\d.,]+)\) jatuh tempo hari ini - (.+)$/u' => fn($m) => $m[1] . ' (' . $m[2] . ') is due today - ' . $m[3],
        '/^(.+) \((Rp [\d.,]+)\) jatuh tempo (\d+) hari lagi - (.+)$/u' => fn($m) => $m[1] . ' (' . $m[2] . ') is due in ' . $m[3] . ' days - ' . $m[4],
        '/^Anda ditambahkan ke workspace "(.+)" sebagai (.+)\.$/u' => fn($m) => 'You were added to workspace "' . $m[1] . '" as ' . $m[2] . '.',
    ];
    foreach ($rules as $re => $fn) {
        if (preg_match($re, $s, $m)) return $fn($m);
    }
    return null;
}

/** Terjemahkan satu text node, mempertahankan spasi di tepi. */
function ft_translate_text(string $text): string {
    if (lang() !== 'en' || $text === '') return $text;
    $lead = $trail = '';
    $core = $text;
    if (preg_match('/^(\s*)(.*?)(\s*)$/su', $text, $m)) {
        $lead = $m[1]; $core = $m[2]; $trail = $m[3];
    }
    if ($core === '') return $text;
    $decoded = html_entity_decode($core, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $trimmed = trim($decoded);
    if ($trimmed === '') return $text;
    $tr = t($trimmed);
    if ($tr === $trimmed) $tr = ft_translate_pattern($trimmed);
    if ($tr === null || $tr === $trimmed) return $text;
    return $lead . htmlspecialchars($tr, ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8') . $trail;
}

/** Terjemahkan atribut yang tampil ke pengguna (placeholder, title, dsb.). */
function ft_translate_tag(string $tag): string {
    if (!preg_match('/^<[a-z]/i', $tag)) return $tag;
    return preg_replace_callback(
        '/(\s(?:placeholder|title|aria-label|data-confirm|data-title|data-label|alt)=")([^"]*)(")/i',
        function ($m) {
            $decoded = html_entity_decode($m[2], ENT_QUOTES | ENT_HTML5, 'UTF-8');
            $tr = t($decoded);
            if ($tr === $decoded) $tr = ft_translate_pattern($decoded);
            if ($tr === null || $tr === $decoded) return $m[0];
            return $m[1] . htmlspecialchars($tr, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . $m[3];
        },
        $tag
    ) ?? $tag;
}

/** Buffer output: terjemahkan text node & atribut, lewati script/style/comment. */
function ft_translate_html(string $html): string {
    if (lang() !== 'en' || $html === '') return $html;
    $parts = preg_split('/(<script\b[^>]*>.*?<\/script>|<style\b[^>]*>.*?<\/style>|<!--.*?-->|<[^>]+>)/is', $html, -1, PREG_SPLIT_DELIM_CAPTURE);
    if ($parts === false) return $html;
    foreach ($parts as $i => $part) {
        if ($part === '') continue;
        if ($part[0] === '<') {
            if (preg_match('/^<(script|style|!--)/i', $part)) continue;
            $parts[$i] = ft_translate_tag($part);
        } else {
            $parts[$i] = ft_translate_text($part);
        }
    }
    return implode('', $parts);
}

/** Terjemahkan nilai string di dalam data grafik (label, bukan angka). */
function ft_translate_data($v) {
    if (is_string($v)) return t($v);
    if (is_array($v)) {
        foreach ($v as $k => $x) $v[$k] = ft_translate_data($x);
    }
    return $v;
}

if (lang() === 'en') ob_start('ft_translate_html');
