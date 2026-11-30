<aside class="ft-sidebar" id="ftSidebar">
  <a class="ft-brand" href="<?= url('modules/dashboard/index.php') ?>"><i class="bi bi-bank2"></i> <?= APP_NAME ?></a>
  <nav class="ft-nav">
    <?php foreach ($_navItems as $dir => [$label, $icon]): ?>
      <a class="<?= $nav === $dir ? 'active' : '' ?>" href="<?= url("modules/$dir/index.php") ?>"><i class="bi <?= $icon ?>"></i><span><?= $label ?></span></a>
    <?php endforeach; ?>
    <a href="<?= e(lang_switch_url()) ?>"><i class="bi bi-translate"></i><span><?= lang() === 'en' ? 'Bahasa Indonesia' : 'English' ?></span></a>
  </nav>
  <div class="ft-side-foot small">Workspace aktif<br><strong><?= e($W['name']) ?></strong></div>
</aside>
