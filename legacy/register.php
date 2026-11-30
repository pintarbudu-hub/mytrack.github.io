<?php
require_once __DIR__ . '/includes/functions.php';
if (current_user()) redirect('modules/dashboard/index.php');
if (is_post()) {
    csrf_check();
    $name = post('name'); $email = strtolower(post('email')); $pw = $_POST['password'] ?? ''; $pw2 = $_POST['password2'] ?? '';
    $err = [];
    if ($name === '' || mb_strlen($name) > 100) $err[] = 'Nama wajib diisi (maks. 100 karakter).';
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) $err[] = 'Email tidak valid.';
    if (!is_string($pw) || strlen($pw) < 8) $err[] = 'Password minimal 8 karakter.';
    if ($pw !== $pw2) $err[] = 'Konfirmasi password tidak cocok.';
    if (!$err && q('SELECT id FROM users WHERE email=?', [$email])->fetch()) $err[] = 'Email sudah terdaftar.';
    if ($err) { foreach ($err as $m) flash('danger', $m); redirect('register.php'); }
    q('INSERT INTO users (name,email,password) VALUES (?,?,?)', [$name, $email, password_hash($pw, PASSWORD_DEFAULT)]);
    $uid = (int)db()->lastInsertId();
    create_workspace($uid, 'Keuangan Pribadi', 'Workspace awal');
    login_user($uid);
    flash('success', 'Selamat datang di MyTrack! Workspace awal sudah dibuat.');
    redirect('modules/dashboard/index.php');
}
$pageTitle = 'Daftar';
include __DIR__ . '/includes/guest_header.php';
?>
<form method="post"><?= csrf_field() ?>
  <div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" maxlength="100" required></div>
  <div class="mb-3"><label class="form-label">Email</label><input type="email" name="email" class="form-control" maxlength="150" required></div>
  <div class="mb-3"><label class="form-label">Password (min. 8 karakter)</label><input type="password" name="password" class="form-control" minlength="8" required></div>
  <div class="mb-3"><label class="form-label">Ulangi password</label><input type="password" name="password2" class="form-control" minlength="8" required></div>
  <button class="btn btn-primary w-100">Daftar</button>
</form>
<p class="text-center small mt-3 mb-0">Sudah punya akun? <a href="<?= url('login.php') ?>">Masuk</a></p>
<?php include __DIR__ . '/includes/guest_footer.php';
