<?php
require_once __DIR__ . '/../../includes/functions.php';
$W = require_workspace(); $u = current_user(); $uid = (int)$u['id'];
if (is_post()) {
    csrf_check(); $act = post('action');
    if ($act === 'profile') {
        $name = post('name');
        if ($name === '' || mb_strlen($name) > 100) flash('danger', 'Nama tidak valid.');
        else {
            q('UPDATE users SET name=? WHERE id=?', [$name, $uid]);
            $ok = true;
            if (!empty($_FILES['avatar']['name'])) {
                $f = $_FILES['avatar'];
                $mime = ($f['error'] === UPLOAD_ERR_OK && is_uploaded_file($f['tmp_name'])) ? (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) : '';
                $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime] ?? null;
                $dir = ROOT_PATH . '/assets/images/avatars';
                if (!$ext || $f['size'] > 2 * 1024 * 1024 || !@getimagesize($f['tmp_name'])) { flash('danger', 'Avatar harus JPG/PNG/WEBP valid maksimal 2 MB.'); $ok = false; }
                elseif (!is_dir($dir) && !@mkdir($dir, 0775, true)) { flash('danger', 'Folder avatar tidak dapat dibuat.'); $ok = false; }
                else {
                    $fn = bin2hex(random_bytes(12)) . '.' . $ext;
                    if (move_uploaded_file($f['tmp_name'], $dir . '/' . $fn)) {
                        if ($u['avatar']) @unlink($dir . '/' . basename($u['avatar']));
                        q('UPDATE users SET avatar=? WHERE id=?', [$fn, $uid]);
                    } else { flash('danger', 'Avatar gagal disimpan (folder tidak dapat ditulis).'); $ok = false; }
                }
            }
            if ($ok) flash('success', 'Profil diperbarui.');
        }
    } elseif ($act === 'password') {
        $row = q('SELECT password FROM users WHERE id=?', [$uid])->fetch(); $new = $_POST['new_password'] ?? '';
        if (!password_verify($_POST['current_password'] ?? '', $row['password'])) flash('danger', 'Password saat ini salah.');
        elseif (!is_string($new) || strlen($new) < 8 || $new !== ($_POST['new_password2'] ?? null)) flash('danger', 'Password baru minimal 8 karakter dan harus sama dengan konfirmasi.');
        else { q('UPDATE users SET password=? WHERE id=?', [password_hash($new, PASSWORD_DEFAULT), $uid]); session_regenerate_id(true); flash('success', 'Password diubah.'); }
    }
    redirect('modules/profile/index.php');
}
$pageTitle = 'Profil Pengguna';
include __DIR__ . '/../../includes/header.php';
?>
<div class="row g-3">
  <div class="col-lg-6"><div class="card"><div class="card-header">Data Profil</div><div class="card-body">
    <form method="post" enctype="multipart/form-data"><?= csrf_field() ?><input type="hidden" name="action" value="profile">
      <div class="mb-3"><label class="form-label">Nama</label><input name="name" class="form-control" value="<?= e($u['name']) ?>" maxlength="100" required></div>
      <div class="mb-3"><label class="form-label">Email</label><input class="form-control" value="<?= e($u['email']) ?>" disabled></div>
      <div class="mb-3"><label class="form-label">Avatar (JPG/PNG/WEBP, maks. 2 MB)</label><input type="file" name="avatar" class="form-control" accept="image/jpeg,image/png,image/webp"></div>
      <button class="btn btn-primary">Simpan</button></form></div></div></div>
  <div class="col-lg-6"><div class="card"><div class="card-header">Ubah Password</div><div class="card-body">
    <form method="post"><?= csrf_field() ?><input type="hidden" name="action" value="password">
      <div class="mb-3"><label class="form-label">Password saat ini</label><input type="password" name="current_password" class="form-control" required></div>
      <div class="mb-3"><label class="form-label">Password baru</label><input type="password" name="new_password" class="form-control" minlength="8" required></div>
      <div class="mb-3"><label class="form-label">Ulangi password baru</label><input type="password" name="new_password2" class="form-control" minlength="8" required></div>
      <button class="btn btn-primary">Ubah Password</button></form></div></div></div>
</div>
<?php include __DIR__ . '/../../includes/footer.php';
