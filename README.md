# 3D Product Studio & AI Catalog Maker

Aplikasi web interaktif untuk menampilkan model 3D berformat `.stl`, mengatur tampilan filamen, pencahayaan, dan sudut kamera, serta membuat foto katalog produk berbalut teks dan suasana AI.

## Fitur Utama
- **3D Model Viewer (Three.js):** mempratinjau file `.stl` langsung di browser dengan kontrol putar dan zoom.
- **Kustomisasi Tampilan:** pengaturan warna filamen, jenis material (`Matte`, `Glossy`, `Metallic`), pencahayaan studio, dan sudut kamera.
- **AI Scene & Copywriting:** bantuan saran prompt suasana foto dan teks promosi produk (`#ai-suggest-btn` dan `#ai-copywrite-btn`) serta integrasi pembuatan poster (`js/poster-maker.js`).
- **Akun & Riwayat Proyek:** akun dan proyek pengguna disimpan di MySQL melalui API PHP; preferensi tema dan riwayat perangkat tetap lokal di browser.

## Cara Menjalankan Proyek
1. Clone repository `studio-3d-mockup` ke komputer lokal.
2. Jalankan MySQL melalui XAMPP atau layanan MySQL lokal, lalu impor `database.sql` melalui phpMyAdmin.
3. Salin `private/database.example.php` menjadi `private/database.php`, lalu sesuaikan host, port, nama database, username, dan password MySQL. File `database.php` tidak masuk Git.
4. Pastikan PHP memiliki ekstensi `pdo_mysql`, lalu jalankan dari folder proyek:
   ```sh
   php -S localhost:8000 router.php
   ```
5. Buka `http://localhost:8000`. Jangan gunakan Live Server karena autentikasi dan penyimpanan akun memerlukan API PHP.

Data akun dan riwayat proyek akun disimpan di MySQL. Preferensi tampilan serta riwayat perangkat yang belum masuk tetap disimpan di browser. Akun dan proyek lama yang sebelumnya hanya tersimpan di browser tidak dipindahkan otomatis ke MySQL.

## Pembagian Peran Tim
- **Anggota 1:** struktur antarmuka (`index.html`, `studio.html`, styling CSS) dan viewer 3D `.stl`.
- **Anggota 2:** modul pembuat poster/katalog (`js/poster-maker.js`) dan tata letak ekspor gambar.
- **Anggota 3:** integrasi fitur AI, penyimpanan preferensi/data, pengujian menyeluruh (QA), dokumentasi `README.md`, serta deployment dan pengelolaan alur Git/Trello.
    
## Ringkasan Pengujian (QA)
- Alur utama (unggah `.stl`, pengaturan tampilan, fitur AI, dan generate poster) telah diuji.
- Skenario error/edge case (file non-`.stl`, file berukuran besar, kolom kosong saat generate, dan tampilan responsif di berbagai ukuran layar) telah diperiksa.