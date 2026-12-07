// =========================================================
// js/database.js - AI Integration, Storage & QA Helpers
// =========================================================

const DB_KEYS = {
  THEME: 'studio-theme', // Sinkron dengan js/theme.js
<<<<<<< Updated upstream
  HISTORY: 'studio3d_catalog_history_v1',
  GEMINI_KEY: 'studio_gemini_api_key_v1'
};

export function getGeminiApiKey() {
  try {
    return (localStorage.getItem(DB_KEYS.GEMINI_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setGeminiApiKey(key) {
  const clean = String(key || '').trim();
  if (clean) localStorage.setItem(DB_KEYS.GEMINI_KEY, clean);
  else localStorage.removeItem(DB_KEYS.GEMINI_KEY);
}

export function clearGeminiApiKey() {
  localStorage.removeItem(DB_KEYS.GEMINI_KEY);
}

const MAX_STL_SIZE_MB = 50; // Batas aman ukuran file .stl di browser

const PRESET_PROMPTS = {
  'cozy-wood': '45-degree tabletop product photography on warm oak wood surface, soft knit fabric and golden bokeh lights in background, bright diffused studio lighting, empty center surface',
  'festive-gift': '45-degree flat-lay product photography on soft cream knit fabric and warm wood table, festive bokeh lights in background, bright commercial lighting, empty center surface',
  'minimal-pastel': 'Minimalist pastel tabletop surface photography, soft natural window sunlight and gentle shadows, clean bright e-commerce studio background, empty center space',
  'desk-setup': '45-degree modern clean desk surface photography with blurred mechanical keyboard in background, soft ambient daylight, commercial product shot, empty center surface'
=======
  HISTORY: 'studio3d_catalog_history_v1'
};

const MAX_STL_SIZE_MB = 50; // Batas aman ukuran file .stl di browser

const PRESET_PROMPTS = {
  'cozy-wood': 'Warm wooden tabletop, soft bokeh lights, cozy studio ambiance, natural shadows',
  'festive-gift': 'Soft pastel fabric backdrop, subtle gift box accents, warm studio lighting, clean composition',
  'minimal-pastel': 'Minimalist pastel studio pedestal, soft diffused lighting, clean modern product aesthetic',
  'desk-setup': 'Modern clean desk setup, soft ambient lighting, subtle depth of field, commercial product shot'
>>>>>>> Stashed changes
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

<<<<<<< Updated upstream
  const prompt = `Kamu adalah art director foto produk e-commerce. Buat 1 deskripsi prompt latar belakang foto produk 3D untuk objek "${cleanName}". ${presetHint} Gunakan sudut pandang 45-degree tabletop atau flat-lay surface (bukan pedestal kecil) dengan pencahayaan studio cerah-hangat dan area tengah kosong untuk meletakkan produk. Tulis ringkas dalam bahasa Inggris (maksimal 28 kata), tanpa teks di gambar.`;
=======
  const prompt = `Kamu adalah art director foto produk e-commerce. Buat 1 deskripsi prompt suasana latar belakang foto produk 3D untuk objek "${cleanName}". ${presetHint} Tulis ringkas dalam bahasa Inggris (maksimal 25 kata), fokus pada pencahayaan, permukaan, dan suasana tanpa teks di gambar. Jangan beri penjelasan tambahan.`;
>>>>>>> Stashed changes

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

<<<<<<< Updated upstream
  const prompt = `Buatkan konsep katalog produk cetak 3D dalam Bahasa Indonesia untuk objek "${cleanName}". ${contextLine}
Balas HANYA dengan format persis 6 baris berikut tanpa nomor atau tanda kutip:
=======
  const prompt = `Buatkan copywriting katalog produk cetak 3D dalam Bahasa Indonesia untuk objek "${cleanName}". ${contextLine}
Balas HANYA dengan format persis 5 baris berikut tanpa nomor atau tanda kutip:
>>>>>>> Stashed changes
JUDUL: <maksimal 4 kata menarik>
SUBJUDUL: <1 kalimat singkat menarik>
BADGE1: <maksimal 2 kata keunggulan>
BADGE2: <maksimal 2 kata keunggulan>
<<<<<<< Updated upstream
BADGE3: <maksimal 2 kata keunggulan>
GAYA: <pilih tepat satu kata: playful atau clean>`;

  const inferStyleFromText = (text) =>
    /\b(minimal|clean|modern|desk|meja kerja|monochrome|elegan|profesional)\b/i.test(text) ? 'clean' : 'playful';
=======
BADGE3: <maksimal 2 kata keunggulan>`;
>>>>>>> Stashed changes

  try {
    const res = await fetch(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.text();

    const extractField = (label, fallback) => {
      const match = raw.match(new RegExp(`${label}\\s*:\\s*(.+)`, 'i'));
      return match && match[1].trim() ? match[1].trim() : fallback;
    };

<<<<<<< Updated upstream
    const rawStyle = extractField('GAYA', '').toLowerCase();
    const style = rawStyle.includes('clean')
      ? 'clean'
      : rawStyle.includes('playful')
        ? 'playful'
        : inferStyleFromText(existingPrompt);

=======
>>>>>>> Stashed changes
    return {
      title: extractField('JUDUL', cleanName),
      subtitle: extractField('SUBJUDUL', 'Desain presisi untuk kebutuhan harian & koleksi'),
      badges: [
        extractField('BADGE1', 'Presisi 3D'),
        extractField('BADGE2', 'Siap Pakai'),
        extractField('BADGE3', 'Desain Unik')
<<<<<<< Updated upstream
      ],
      style
=======
      ]
>>>>>>> Stashed changes
    };
  } catch (err) {
    console.warn('Fallback Copywriting AI aktif:', err.message);
    return {
      title: cleanName,
      subtitle: 'Produk 3D custom dengan detail rapi dan tampilan modern',
<<<<<<< Updated upstream
      badges: ['Presisi 3D', 'Kualitas Rapi', 'Siap Kirim'],
      style: inferStyleFromText(existingPrompt)
=======
      badges: ['Presisi 3D', 'Kualitas Rapi', 'Siap Kirim']
>>>>>>> Stashed changes
    };
  }
}

// ---------------------------------------------------------
<<<<<<< Updated upstream
// 4. ANALISIS PROMPT GRATIS DENGAN GEMINI 2.5 FLASH (Free Tier)
// ---------------------------------------------------------
export function inferCatalogFromPrompt(prompt = '', fileName = '') {
  const text = `${prompt} ${fileName}`.toLowerCase();
  const cleanTitle = formatModelLabel(fileName) || 'Produk 3D';

  let sceneType = 'minimal-pastel';
  if (/\b(kayu|wood|hangat|warm|coklat|sore|cozy|meja makan)\b/.test(text)) {
    sceneType = 'warm-wood';
  } else if (/\b(natal|christmas|kado|gift|bokeh|lampu|festive|meriah|hadiah)\b/.test(text)) {
    sceneType = 'festive-bokeh';
  } else if (/\b(kerja|desk|setup|keyboard|tech|gaming|modern|kantor)\b/.test(text)) {
    sceneType = 'modern-desk';
  } else if (/\b(gelap|dark|dramatis|dramatic|hitam|neon|mewah|luxury)\b/.test(text)) {
    sceneType = 'studio-dark';
  }

  const style = /\b(minimal|clean|modern|elegan|profesional|desk|meja kerja)\b/.test(text)
    ? 'clean'
    : 'playful';

  return {
    title: cleanTitle,
    subtitle: 'Cetak 3D Presisi • Siap Pajang & Hadiah',
    sceneType,
    style
  };
}

export async function analyzePromptWithGemini({ apiKey, prompt = '', fileName = '' }) {
  const fallback = inferCatalogFromPrompt(prompt, fileName);
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) return fallback;

  const instruction = [
    `Nama file model 3D: "${formatModelLabel(fileName)}"`,
    `Prompt pengguna: "${(prompt || '').trim() || 'Foto produk studio elegan'}"`,
    '',
    'Tugas: Buat metadata poster katalog produk e-commerce dalam Bahasa Indonesia.',
    'Pilih sceneType yang paling cocok dari daftar persis ini:',
    '- "warm-wood" (meja kayu hangat & cahaya lembut)',
    '- "festive-bokeh" (suasana kado/hangat dengan lampu bokeh)',
    '- "minimal-pastel" (studio minimalis cerah & bersih)',
    '- "modern-desk" (meja kerja modern & rapi)',
    '- "studio-dark" (studio gelap elegan & dramatis)',
    '',
    'Balas HANYA JSON valid dengan format:',
    '{"title":"maksimal 4 kata","subtitle":"1 kalimat singkat maksimal 8 kata","sceneType":"...","style":"playful atau clean"}'
  ].join('\n');

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: instruction }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.5
        }
      })
    });

    if (!res.ok) return fallback;
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText);

    const allowedScenes = ['warm-wood', 'festive-bokeh', 'minimal-pastel', 'modern-desk', 'studio-dark'];
    return {
      title: String(parsed.title || fallback.title).trim().slice(0, 48),
      subtitle: String(parsed.subtitle || fallback.subtitle).trim().slice(0, 80),
      sceneType: allowedScenes.includes(parsed.sceneType) ? parsed.sceneType : fallback.sceneType,
      style: parsed.style === 'clean' ? 'clean' : 'playful'
    };
  } catch (err) {
    console.warn('[Gemini Text] Menggunakan fallback lokal:', err.message);
    return fallback;
  }
}

export async function generateProductPhotoWithGemini({
  apiKey,
  snapshotDataUrl,
  prompt = '',
  ratio = '1:1',
  fileName = ''
}) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) throw new Error('Gemini API Key belum diatur.');
  if (!snapshotDataUrl) throw new Error('Snapshot model 3D tidak tersedia.');

  const base64Match = snapshotDataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!base64Match) throw new Error('Format snapshot 3D tidak valid.');
  const mimeType = base64Match[1] || 'image/png';
  const base64Data = base64Match[2];

  const productHint = formatModelLabel(fileName);
  const userInstruction = (prompt || '').trim()
    || `Place this 3D printed ${productHint} on a clean warm wooden studio table with soft natural lighting and realistic shadows.`;

  const fullPrompt = [
    'You are a professional e-commerce product photographer.',
    'Use the attached image of a 3D printed object as the exact hero product (preserve its geometry, proportions, and color).',
    `User instruction: "${userInstruction}"`,
    'Requirements:',
    '- Integrate the 3D object naturally into the requested scene with matching camera perspective, realistic contact shadows, and cohesive studio lighting.',
    '- If the user asks to place or add another object (e.g., placing a Rubik\'s cube on a holder) or props, compose them realistically interacting with the 3D object.',
    '- Commercial product photography quality, crisp focus, no watermark.'
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: fullPrompt },
            { inlineData: { mimeType, data: base64Data } }
          ]
        }
      ],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: {
          aspectRatio: ratio === '9:16' ? '9:16' : '1:1'
        }
      }
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const apiMsg = data?.error?.message || `HTTP ${response.status}`;
    if (/limit:\s*0|quota/i.test(apiMsg)) {
      throw new Error('Kuota gambar Gemini API tidak tersedia pada Free Tier (limit: 0). Aktifkan Billing di Google AI Studio untuk generate gambar.');
    }
    throw new Error(`Gemini API gagal: ${apiMsg.split('\n')[0]}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((p) => p.inlineData?.data);
  if (!imagePart) {
    const textReply = parts.find((p) => p.text)?.text;
    throw new Error(textReply || 'Gemini tidak mengembalikan gambar. Coba ubah prompt Anda.');
  }

  const outMime = imagePart.inlineData.mimeType || 'image/png';
  return `data:${outMime};base64,${imagePart.inlineData.data}`;
}

=======
// 4. GENERATOR GAMBAR LATAR AI (Untuk js/poster-maker.js)
// ---------------------------------------------------------
>>>>>>> Stashed changes
export function buildAIBackgroundURL(scenePrompt, ratio = '1:1') {
  const basePrompt = (scenePrompt || '').trim() || 'Minimalist studio product display, soft lighting, clean background';
  const isStory = ratio === '9:16';
  const width = isStory ? 1080 : 1024;
  const height = isStory ? 1920 : 1024;
  const seed = Math.floor(Math.random() * 100000);

<<<<<<< Updated upstream
  const fullPrompt = `${basePrompt}, 45-degree tabletop commercial photography, empty clear surface in center for product placement, clean upper area, soft diffused lighting, no text, no watermark, no logo`;
=======
  const fullPrompt = `${basePrompt}, empty center space for product mockup, high resolution commercial photography, no text, no watermark`;
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
  // Jika main.js sudah mengelola event tombol AI & validasi file, hindari listener ganda
  if (window.__studioMainHandlesAI) return;

=======
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
  getGeminiApiKey,
  setGeminiApiKey,
  clearGeminiApiKey,
  inferCatalogFromPrompt,
  analyzePromptWithGemini,
  generateProductPhotoWithGemini,
=======
>>>>>>> Stashed changes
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