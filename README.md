# 3D Product Studio & AI Catalog Maker

Aplikasi web interaktif untuk menampilkan model 3D berformat `.stl`, mengatur tampilan filamen, pencahayaan, dan sudut kamera, serta membuat foto katalog produk berbalut teks dan suasana AI.

## Fitur Utama
- **3D Model Viewer (Three.js):** mempratinjau file `.stl` langsung di browser dengan kontrol putar dan zoom.
- **Kustomisasi Tampilan:** pengaturan warna filamen, jenis material (`Matte`, `Glossy`, `Metallic`), pencahayaan studio, dan sudut kamera.
- **AI Scene & Copywriting:** bantuan saran prompt suasana foto dan teks promosi produk (`#ai-suggest-btn` dan `#ai-copywrite-btn`) serta integrasi pembuatan poster (`js/poster-maker.js`).
- **Preferensi & Penyimpanan Lokal:** menyimpan tema (`Light` / `Dark`) melalui `localStorage` (`studio-theme`) agar tetap bertahan saat halaman di-refresh.

## Cara Menjalankan Proyek
1. Clone repository `studio-3d-mockup` ke komputer lokal.
2. Jalankan proyek menggunakan server lokal (misalnya **Live Server** di VS Code pada `http://127.0.0.1:5500`).
3. Buka `index.html` atau `studio.html` di browser.

## Pembagian Peran Tim
- **Anggota 1:** struktur antarmuka (`index.html`, `studio.html`, styling CSS) dan viewer 3D `.stl`.
- **Anggota 2:** modul pembuat poster/katalog (`js/poster-maker.js`) dan tata letak ekspor gambar.
- **Anggota 3:** integrasi fitur AI, penyimpanan preferensi/data, pengujian menyeluruh (QA), dokumentasi `README.md`, serta deployment dan pengelolaan alur Git/Trello.
    
## Ringkasan Pengujian (QA)
- Alur utama (unggah `.stl`, pengaturan tampilan, fitur AI, dan generate poster) telah diuji.
- Skenario error/edge case (file non-`.stl`, file berukuran besar, kolom kosong saat generate, dan tampilan responsif di berbagai ukuran layar) telah diperiksa.