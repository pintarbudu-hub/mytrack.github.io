<!DOCTYPE html>
<html lang="<?= lang() ?>" data-theme="light" data-bs-theme="light">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e(t($pageTitle ?? '')) ?> | <?= APP_NAME ?></title>
<script>try{var t=localStorage.getItem('ft-theme')||'light';document.documentElement.setAttribute('data-theme',t);document.documentElement.setAttribute('data-bs-theme',t);}catch(e){}</script>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
<link href="<?= url('assets/css/style.css') ?>" rel="stylesheet">
</head>
<body class="ft-guest">
<div class="ft-auth-card">
  <div class="text-center mb-4"><div class="ft-logo"><i class="bi bi-bank2"></i></div><h1 class="h4 mt-2 mb-0"><?= APP_NAME ?></h1>
  <div class="text-secondary small">Manajemen keuangan pribadi &amp; bersama</div></div>
  <?php foreach (flash() as [$t, $m]): ?><div class="alert alert-<?= e($t) ?>"><?= e($m) ?></div><?php endforeach; ?>
