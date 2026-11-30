<?php
// Variabel: $pageTitle. Dipanggil setelah require_workspace().
$u = current_user(); $W = ws();
$nav = basename(dirname($_SERVER['SCRIPT_NAME']));
$unread = (int)q('SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0', [$u['id']])->fetchColumn();
$_navItems = [
  'dashboard' => ['Dashboard', 'bi-speedometer2'], 'transactions' => ['Transaksi', 'bi-arrow-left-right'],
  'accounts' => ['Rekening', 'bi-wallet2'], 'categories' => ['Kategori', 'bi-tags'],
  'budgets' => ['Anggaran', 'bi-pie-chart'], 'savings' => ['Target Tabungan', 'bi-piggy-bank'],
  'bills' => ['Tagihan', 'bi-receipt'], 'reports' => ['Laporan', 'bi-graph-up-arrow'],
  'workspace' => ['Workspace', 'bi-people'],
];
?><!DOCTYPE html>
<html lang="<?= lang() ?>" data-theme="light" data-bs-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e(t($pageTitle ?? '')) ?> | <?= APP_NAME ?></title>
<script>try{var t=localStorage.getItem('ft-theme')||'light';document.documentElement.setAttribute('data-theme',t);document.documentElement.setAttribute('data-bs-theme',t);}catch(e){}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
<link href="<?= url('assets/css/style.css') ?>" rel="stylesheet">
<link href="<?= url('assets/css/dashboard.css') ?>" rel="stylesheet">
<link href="<?= url('assets/css/responsive.css') ?>" rel="stylesheet">
</head>
<body>
<div class="ft-backdrop" id="ftBackdrop"></div>
<?php include __DIR__ . '/sidebar.php'; ?>
<div class="ft-main">
  <header class="ft-topbar">
    <button class="btn btn-icon d-lg-none" id="ftMenu" aria-label="Menu"><i class="bi bi-list fs-4"></i></button>
    <div class="dropdown">
      <button class="btn ft-ws-btn dropdown-toggle" data-bs-toggle="dropdown"><i class="bi bi-people-fill me-1"></i><span class="text-truncate"><?= e($W['name']) ?></span></button>
      <ul class="dropdown-menu">
        <?php foreach (user_workspaces() as $w): ?>
        <li><form method="post" action="<?= url('actions/switch_workspace.php') ?>"><?= csrf_field() ?>
          <input type="hidden" name="workspace_id" value="<?= (int)$w['id'] ?>">
          <button class="dropdown-item d-flex justify-content-between gap-3"><span><?= e($w['name']) ?></span>
          <span class="badge text-bg-secondary"><?= e(ROLE_LABEL[$w['role']]) ?></span></button></form></li>
        <?php endforeach; ?>
        <li><hr class="dropdown-divider"></li>
        <li><a class="dropdown-item" href="<?= url('modules/workspace/index.php') ?>"><i class="bi bi-gear me-1"></i>Kelola workspace</a></li>
      </ul>
    </div>
    <div class="ms-auto d-flex align-items-center gap-2">
      <?php if (can('editor')): ?>
      <a class="btn btn-primary btn-sm d-none d-sm-inline-flex" href="<?= url('modules/transactions/index.php?new=1') ?>"><i class="bi bi-plus-lg me-1"></i>Tambah Transaksi</a>
      <a class="btn btn-primary btn-sm d-sm-none" href="<?= url('modules/transactions/index.php?new=1') ?>" aria-label="Tambah"><i class="bi bi-plus-lg"></i></a>
      <?php endif; ?>
      <a class="ft-lang-btn" href="<?= e(lang_switch_url()) ?>" title="<?= lang() === 'en' ? 'Bahasa Indonesia' : 'English' ?>" aria-label="<?= lang() === 'en' ? 'Bahasa Indonesia' : 'English' ?>">
        <i class="bi bi-translate"></i><span class="d-none d-sm-inline"><?= lang() === 'en' ? 'ID' : 'EN' ?></span>
      </a>
      <button class="btn btn-icon" id="ftTheme" aria-label="Ganti tema"><i class="bi bi-moon-stars" id="ftThemeIcon"></i></button>
      <a class="btn btn-icon position-relative" href="<?= url('modules/notifications/index.php') ?>" aria-label="Notifikasi">
        <i class="bi bi-bell"></i>
        <?php if ($unread): ?><span class="badge rounded-pill bg-danger ft-badge"><?= $unread > 9 ? '9+' : $unread ?></span><?php endif; ?>
      </a>
      <div class="dropdown">
        <button class="btn ft-user dropdown-toggle" data-bs-toggle="dropdown">
          <?php if ($u['avatar']): ?><img src="<?= url('assets/images/avatars/' . e($u['avatar'])) ?>" class="ft-avatar" alt="">
          <?php else: ?><span class="ft-avatar"><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></span><?php endif; ?>
          <span class="d-none d-md-inline"><?= e($u['name']) ?></span>
        </button>
        <ul class="dropdown-menu dropdown-menu-end">
          <li><span class="dropdown-item-text small text-secondary"><?= e($u['email']) ?><br>Role: <?= e(ROLE_LABEL[$W['role']]) ?></span></li>
          <li><a class="dropdown-item" href="<?= url('modules/profile/index.php') ?>"><i class="bi bi-person me-1"></i>Profil</a></li>
          <li><form method="post" action="<?= url('logout.php') ?>"><?= csrf_field() ?><button class="dropdown-item text-danger"><i class="bi bi-box-arrow-right me-1"></i>Keluar</button></form></li>
        </ul>
      </div>
    </div>
  </header>
  <main class="ft-content">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <h1 class="ft-title"><?= e($pageTitle ?? '') ?></h1>
      <?= $pageActions ?? '' ?>
    </div>
    <?php foreach (flash() as [$_ft, $_fm]): ?>
      <div class="alert alert-<?= e($_ft) ?> alert-dismissible fade show"><?= e($_fm) ?><button class="btn-close" data-bs-dismiss="alert"></button></div>
    <?php endforeach; ?>
