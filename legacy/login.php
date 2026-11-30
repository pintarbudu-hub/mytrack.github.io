<?php
require_once __DIR__ . '/includes/functions.php';
if (current_user()) redirect('modules/dashboard/index.php');
if (is_post()) {
    csrf_check();
    $email = strtolower(post('email')); $pw = $_POST['password'] ?? '';
    $u = q('SELECT id,password FROM users WHERE email=?', [$email])->fetch();
    // password_verify tetap dijalankan agar waktu respons seragam
    $hash = $u['password'] ?? password_hash('dummy', PASSWORD_DEFAULT);
    if ($u && is_string($pw) && password_verify($pw, $hash)) {
        login_user((int)$u['id']);
        redirect('modules/dashboard/index.php');
    }
    flash('danger', 'Email atau password salah.');
    redirect('login.php');
}
$pageTitle = 'Masuk';
include __DIR__ . '/includes/guest_header.php';
?>
<form method="post" autocomplete="on"><?= csrf_field() ?>
  <div class="mb-3"><label class="form-label">Email</label><input type="email" name="email" class="form-control" required autofocus></div>
  <div class="mb-3"><label class="form-label">Password</label><input type="password" name="password" class="form-control" required></div>
  <button class="btn btn-primary w-100">Masuk</button>
</form>
<p class="text-center small mt-3 mb-0">Belum punya akun? <a href="<?= url('register.php') ?>">Daftar</a></p>
<?php include __DIR__ . '/includes/guest_footer.php';
