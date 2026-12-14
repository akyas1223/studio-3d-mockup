// =========================================================
// js/database.js - AI Integration, Storage & QA Helpers
// =========================================================

const DB_KEYS = {
  THEME: 'studio-theme', // Sinkron dengan js/theme.js
  HISTORY: 'studio3d_catalog_history_v1'
};

try {
  localStorage.removeItem('studio_gemini_api_key_v1');
} catch (err) {
  console.warn('Gagal menghapus Gemini API Key lama dari localStorage:', err);
}

const MAX_STL_SIZE_MB = 50; // Batas aman ukuran file .stl di browser

const PRESET_PROMPTS = {
  'cozy-wood': '45-degree tabletop product photography on warm oak wood surface, soft knit fabric and golden bokeh lights in background, bright diffused studio lighting, empty center surface',
  'festive-gift': '45-degree flat-lay product photography on soft cream knit fabric and warm wood table, festive bokeh lights in background, bright commercial lighting, empty center surface',
  'minimal-pastel': 'Minimalist pastel tabletop surface photography, soft natural window sunlight and gentle shadows, clean bright e-commerce studio background, empty center space',
  'desk-setup': '45-degree modern clean desk surface photography with blurred mechanical keyboard in background, soft ambient daylight, commercial product shot, empty center surface'
};

// ---------------------------------------------------------
// 1. PREFERENSI TEMA & RIWAYAT PROYEK (LocalStorage)
// ---------------------------------------------------------
export function getSavedTheme() {
  try {
    return localStorage.getItem(DB_KEYS.THEME) || 'light';
  } catch (err) {
    return 'light';
  }
}

export function getCatalogHistory() {
  try {
    const raw = localStorage.getItem(DB_KEYS.HISTORY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Gagal membaca riwayat dari localStorage:', err);
    return [];
  }
}

export function saveCatalogHistory(item) {
  try {
    const current = getCatalogHistory();
    const newEntry = {
      id: `proj_${Date.now()}`,
      createdAt: new Date().toISOString(),
      fileName: item.fileName || 'Model 3D',
      title: item.title || 'Produk 3D',
      subtitle: item.subtitle || '',
      badges: Array.isArray(item.badges) ? item.badges : [],
      prompt: item.prompt || '',
      preset: item.preset || 'custom',
      style: item.style || 'playful',
      ratio: item.ratio || '1:1',
      backgroundUrl: item.backgroundUrl || ''
    };

    const updated = [newEntry, ...current].slice(0, 25); // Simpan maksimal 25 riwayat
    localStorage.setItem(DB_KEYS.HISTORY, JSON.stringify(updated));
    return newEntry;
  } catch (err) {
    console.error('Gagal menyimpan riwayat katalog:', err);
    return null;
  }
}

export function clearCatalogHistory() {
  try {
    localStorage.removeItem(DB_KEYS.HISTORY);
  } catch (err) {
    console.error('Gagal menghapus riwayat katalog:', err);
  }
}

// ---------------------------------------------------------
// 2. VALIDASI INPUT (QA Helper)
// ---------------------------------------------------------
export function validateStlFile(file) {
  if (!file) {
    return { valid: false, message: 'Silakan unggah file model 3D (.stl) terlebih dahulu.' };
  }

  const fileName = (file.name || '').toLowerCase();
  if (!fileName.endsWith('.stl')) {
    return { valid: false, message: 'Format file tidak didukung. Harap unggah file berekstensi .stl.' };
  }

  const maxBytes = MAX_STL_SIZE_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      message: `Ukuran file terlalu besar (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maksimal ${MAX_STL_SIZE_MB} MB.`
    };
  }

  return { valid: true, message: '' };
}

function formatModelLabel(rawName) {
  if (!rawName) return 'Produk Cetak 3D';
  return rawName
    .replace(/\.stl$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------
// 3. INTEGRASI TEKS AI (#ai-suggest-btn & #ai-copywrite-btn)
// ---------------------------------------------------------
export async function generateSceneSuggestion(fileName, presetValue = 'custom') {
  const cleanName = formatModelLabel(fileName);
  const presetHint = PRESET_PROMPTS[presetValue] ? `Gaya acuan: ${PRESET_PROMPTS[presetValue]}.` : '';

  const prompt = `Kamu adalah art director foto produk e-commerce. Buat 1 deskripsi prompt latar belakang foto produk 3D untuk objek "${cleanName}". ${presetHint} Gunakan sudut pandang 45-degree tabletop atau flat-lay surface (bukan pedestal kecil) dengan pencahayaan studio cerah-hangat dan area tengah kosong untuk meletakkan produk. Tulis ringkas dalam bahasa Inggris (maksimal 28 kata), tanpa teks di gambar.`;

  try {
    const res = await fetch(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = (await res.text()).trim();
    if (!text) throw new Error('Respons AI kosong');
    return text;
  } catch (err) {
    console.warn('Fallback Saran AI aktif:', err.message);
    return PRESET_PROMPTS[presetValue] || `${cleanName} displayed on a clean studio pedestal, soft studio lighting, realistic shadows, no text`;
  }
}

export async function generateProductCopywriting(fileName, existingPrompt = '') {
  const cleanName = formatModelLabel(fileName);
  const contextLine = existingPrompt ? `Suasana foto: ${existingPrompt}.` : '';

  const prompt = `Buatkan konsep katalog produk cetak 3D dalam Bahasa Indonesia untuk objek "${cleanName}". ${contextLine}
Balas HANYA dengan format persis 6 baris berikut tanpa nomor atau tanda kutip:
JUDUL: <maksimal 4 kata menarik>
SUBJUDUL: <1 kalimat singkat menarik>
BADGE1: <maksimal 2 kata keunggulan>
BADGE2: <maksimal 2 kata keunggulan>
BADGE3: <maksimal 2 kata keunggulan>
GAYA: <pilih tepat satu kata: playful atau clean>`;

  const inferStyleFromText = (text) =>
    /\b(minimal|clean|modern|desk|meja kerja|monochrome|elegan|profesional)\b/i.test(text) ? 'clean' : 'playful';

  try {
    const res = await fetch(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.text();

    const extractField = (label, fallback) => {
      const match = raw.match(new RegExp(`${label}\\s*:\\s*(.+)`, 'i'));
      return match && match[1].trim() ? match[1].trim() : fallback;
    };

    const rawStyle = extractField('GAYA', '').toLowerCase();
    const style = rawStyle.includes('clean')
      ? 'clean'
      : rawStyle.includes('playful')
        ? 'playful'
        : inferStyleFromText(existingPrompt);

    return {
      title: extractField('JUDUL', cleanName),
      subtitle: extractField('SUBJUDUL', 'Desain presisi untuk kebutuhan harian & koleksi'),
      badges: [
        extractField('BADGE1', 'Presisi 3D'),
        extractField('BADGE2', 'Siap Pakai'),
        extractField('BADGE3', 'Desain Unik')
      ],
      style
    };
  } catch (err) {
    console.warn('Fallback Copywriting AI aktif:', err.message);
    return {
      title: cleanName,
      subtitle: 'Produk 3D custom dengan detail rapi dan tampilan modern',
      badges: ['Presisi 3D', 'Kualitas Rapi', 'Siap Kirim'],
      style: inferStyleFromText(existingPrompt)
    };
  }
}

// ---------------------------------------------------------
// 4. GENERATOR GAMBAR LATAR AI (Untuk js/poster-maker.js)
// ---------------------------------------------------------
export function buildAIBackgroundURL(scenePrompt, ratio = '1:1') {
  const basePrompt = (scenePrompt || '').trim() || 'Minimalist studio product display, soft lighting, clean background';
  const isStory = ratio === '9:16';
  const width = isStory ? 1080 : 1024;
  const height = isStory ? 1920 : 1024;
  const seed = Math.floor(Math.random() * 100000);

  const fullPrompt = `${basePrompt}, 45-degree tabletop commercial photography, empty clear surface in center for product placement, clean upper area, soft diffused lighting, no text, no watermark, no logo`;
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true`;
}

export function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // Penting agar canvas poster tidak tainted saat export .PNG
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar latar AI'));
    img.src = url;
  });
}

// ---------------------------------------------------------
// 5. BINDING OTOMATIS KE ELEMEN studio.html
// ---------------------------------------------------------
function initStudioDatabaseBindings() {
  // Jika main.js sudah mengelola event tombol AI & validasi file, hindari listener ganda
  if (window.__studioMainHandlesAI) return;

  const stlInput = document.getElementById('stl-upload');
  const fileNameEl = document.getElementById('file-name');
  const suggestBtn = document.getElementById('ai-suggest-btn');
  const presetSelect = document.getElementById('scene-preset');
  const promptTextarea = document.getElementById('ai-prompt');

  const copywriteBtn = document.getElementById('ai-copywrite-btn');
  const titleInput = document.getElementById('product-title');
  const subtitleInput = document.getElementById('product-subtitle');
  const badge1Input = document.getElementById('badge-1');
  const badge2Input = document.getElementById('badge-2');
  const badge3Input = document.getElementById('badge-3');

  // Validasi saat file dipilih di #stl-upload
  if (stlInput) {
    stlInput.addEventListener('change', () => {
      const file = stlInput.files && stlInput.files[0];
      if (!file) return;

      const check = validateStlFile(file);
      if (!check.valid) {
        alert(check.message);
        stlInput.value = '';
        if (fileNameEl) fileNameEl.textContent = 'Belum ada model diunggah';
      }
    });
  }

  // Isi otomatis prompt dasar saat memilih preset di #scene-preset
  if (presetSelect && promptTextarea) {
    presetSelect.addEventListener('change', () => {
      const val = presetSelect.value;
      if (PRESET_PROMPTS[val] && !promptTextarea.value.trim()) {
        promptTextarea.value = PRESET_PROMPTS[val];
      }
    });
  }

  // Tombol "Saran AI" (#ai-suggest-btn)
  if (suggestBtn && promptTextarea) {
    suggestBtn.addEventListener('click', async () => {
      const file = stlInput && stlInput.files && stlInput.files[0];
      const validation = validateStlFile(file);
      if (!validation.valid) {
        alert(validation.message);
        return;
      }

      const originalLabel = suggestBtn.textContent;
      suggestBtn.disabled = true;
      suggestBtn.textContent = 'Memproses...';

      const presetVal = presetSelect ? presetSelect.value : 'custom';
      const suggestion = await generateSceneSuggestion(file.name, presetVal);
      promptTextarea.value = suggestion;

      suggestBtn.disabled = false;
      suggestBtn.textContent = originalLabel;
    });
  }

  // Tombol "Buat Teks AI" (#ai-copywrite-btn)
  if (copywriteBtn) {
    copywriteBtn.addEventListener('click', async () => {
      const file = stlInput && stlInput.files && stlInput.files[0];
      const currentTitle = titleInput ? titleInput.value.trim() : '';
      const currentPrompt = promptTextarea ? promptTextarea.value.trim() : '';

      // Cek jika belum ada file .stl maupun judul/prompt
      if (!file && !currentTitle && !currentPrompt) {
        alert('Unggah file .stl atau isi nama/prompt produk terlebih dahulu sebelum memakai Buat Teks AI.');
        return;
      }

      const sourceName = (file && file.name) || currentTitle || currentPrompt.slice(0, 40);
      const originalLabel = copywriteBtn.textContent;
      copywriteBtn.disabled = true;
      copywriteBtn.textContent = 'Menyusun...';

      const copy = await generateProductCopywriting(sourceName, currentPrompt);

      if (titleInput) titleInput.value = copy.title;
      if (subtitleInput) subtitleInput.value = copy.subtitle;
      if (badge1Input) badge1Input.value = copy.badges[0] || '';
      if (badge2Input) badge2Input.value = copy.badges[1] || '';
      if (badge3Input) badge3Input.value = copy.badges[2] || '';

      copywriteBtn.disabled = false;
      copywriteBtn.textContent = originalLabel;
    });
  }
}

// Ekspos ke window agar mudah dipanggil oleh script non-module atau poster-maker.js
window.StudioDB = {
  getSavedTheme,
  getCatalogHistory,
  saveCatalogHistory,
  clearCatalogHistory,
  validateStlFile,
  generateSceneSuggestion,
  generateProductCopywriting,
  buildAIBackgroundURL,
  loadImageElement
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initStudioDatabaseBindings);
} else {
  initStudioDatabaseBindings();
}