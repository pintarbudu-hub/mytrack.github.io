# MyTrack — Manajemen Keuangan Multi-User

PHP 8.2+ (PDO) · MySQL/MariaDB · Bootstrap 5 · Chart.js · Light/Dark mode (palet biru ala MyBCA).

## Instalasi di XAMPP (Windows)
1. Salin folder `fintrack` ke `C:\xampp\htdocs\fintrack`.
2. Jalankan **Apache** dan **MySQL** di XAMPP Control Panel. Pastikan PHP ≥ 8.2 (`C:\xampp\php\php.exe -v`).
3. Buka `http://localhost/phpmyadmin` → tab **Import** → pilih `database/fintrack.sql` → Go
   (membuat database `fintrack_db`; aman diimpor ulang).
4. Jika kredensial MySQL berbeda, ubah `config/database.php`. Jika folder bukan `fintrack`, ubah `BASE_URL` di `config/app.php`.
5. (Disarankan) Aktifkan Export PDF/Excel penuh:
   ```
   cd C:\xampp\htdocs\fintrack
   composer install
   ```
   Tanpa Composer aplikasi tetap jalan: Export Excel menghasilkan `.xls` (XML), Export PDF membuka halaman siap-cetak (Simpan sebagai PDF).
6. Buka `http://localhost/fintrack`, daftar akun. Workspace awal, kategori default, dan rekening "Kas" dibuat otomatis.
   Aplikasi memuat Bootstrap, Chart.js, dan font Manrope dari CDN, jadi butuh koneksi internet saat dipakai.

## Pengingat tagihan (cron)
Notifikasi dibuat otomatis saat dashboard dibuka. Untuk berjalan di latar belakang, jadwalkan di **Windows Task Scheduler** (harian):
`C:\xampp\php\php.exe C:\xampp\htdocs\fintrack\cron\reminders.php`
Notifikasi dicegah ganda lewat unique key (user, tagihan, tanggal jatuh tempo, jenis pengingat).

## Role
| Role | Hak akses |
|---|---|
| Owner | Semua; ubah/hapus workspace |
| Admin | Rekening, kategori, anggaran, target, tagihan, hapus transaksi, kelola anggota (selain Owner) |
| Editor | Tambah/ubah transaksi, setor tabungan, bayar tagihan, lihat laporan |
| Viewer | Hanya melihat dan mengekspor laporan |

Seluruh query memfilter `workspace_id` dari keanggotaan sesi (bukan dari input klien); role diperiksa di server.

## Asumsi desain
- Saldo rekening **dihitung** (saldo awal + transaksi), tidak disimpan. Transfer tidak dihitung sebagai pemasukan/pengeluaran.
- Setoran tabungan dicatat di `savings_contributions` dan **bukan** transaksi, sehingga tidak mengubah saldo rekening dan tidak terhitung ganda.
- "Undang anggota" = menambahkan pengguna yang sudah terdaftar via email (tidak ada pengiriman email di localhost).
- Membayar tagihan membuat transaksi pengeluaran + `bill_payments` dalam satu transaksi database; jatuh tempo maju sesuai pengulangan.
- Audit trail transaksi tersimpan di `audit_logs` (terlihat oleh Admin/Owner di halaman Workspace).
- Kategori/rekening yang dipakai transaksi tidak dapat dihapus (rekening hanya dinonaktifkan).

## Struktur
`assets/` `config/` `includes/` `modules/` `actions/` `cron/` `database/` `storage/` — halaman modul menangani form POST-nya sendiri (pola POST → redirect), `actions/` berisi endpoint lintas modul (ganti workspace, export).
