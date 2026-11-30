<?php
// Jalankan: C:\xampp\php\php.exe C:\xampp\htdocs\fintrack\cron\reminders.php
// Jadwalkan harian lewat Windows Task Scheduler (lihat README).
if (PHP_SAPI !== 'cli') { http_response_code(403); exit('CLI only'); }
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/reminders.php';
echo 'Notifikasi baru dibuat: ' . run_bill_reminders() . PHP_EOL;
