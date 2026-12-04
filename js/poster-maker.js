// Ambil prompt latar & rasio dari form studio.html
const promptEl = document.getElementById('ai-prompt');
const scenePrompt = promptEl ? promptEl.value.trim() : '';

const activeRatioBtn = document.querySelector('#ratio-options .option-btn.active');
const ratio = activeRatioBtn ? activeRatioBtn.dataset.ratio : '1:1';

// 1. Jika ada prompt/preset latar AI, muat gambar latar dari StudioDB
let bgImage = null;
let bgUrl = '';
if (window.StudioDB && scenePrompt) {
  bgUrl = window.StudioDB.buildAIBackgroundURL(scenePrompt, ratio);
  try {
    bgImage = await window.StudioDB.loadImageElement(bgUrl);
    // Gambar bgImage ke canvas sebelum menggambar objek 3D & teks poster:
    // ctx.drawImage(bgImage, 0, 0, canvas.width, canvas.height);
  } catch (err) {
    console.warn('Gambar latar AI gagal dimuat, pakai latar bawaan poster:', err);
  }
}

// ... [proses menggambar model 3D, judul, sub-judul, badge, dan export .PNG tetap jalan] ...

// 2. Simpan riwayat proyek ke localStorage setelah poster berhasil dibuat
if (window.StudioDB) {
  const stlInput = document.getElementById('stl-upload');
  const fileName = stlInput?.files?.[0]?.name || 'Model 3D';
  const title = document.getElementById('product-title')?.value.trim() || 'Produk 3D';
  const subtitle = document.getElementById('product-subtitle')?.value.trim() || '';
  const badges = [
    document.getElementById('badge-1')?.value.trim() || '',
    document.getElementById('badge-2')?.value.trim() || '',
    document.getElementById('badge-3')?.value.trim() || ''
  ].filter(Boolean);
  const preset = document.getElementById('scene-preset')?.value || 'custom';
  const activeStyleBtn = document.querySelector('#style-options .option-btn.active');
  const style = activeStyleBtn ? activeStyleBtn.dataset.style : 'playful';

  window.StudioDB.saveCatalogHistory({
    fileName,
    title,
    subtitle,
    badges,
    prompt: scenePrompt,
    preset,
    style,
    ratio,
    backgroundUrl: bgUrl
  });
}