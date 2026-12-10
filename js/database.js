// =========================================================
// js/database.js - AI Integration, Storage & QA Helpers
// =========================================================

const DB_KEYS = {
  THEME: 'studio-theme', // Sinkron dengan js/theme.js
  HISTORY: 'studio3d_catalog_history_v1',
  GEMINI_KEY: 'studio_gemini_api_key_v1'
};

export const HERMES_CONFIG = {
  baseUrl: 'http://127.0.0.1:8642/v1',
  apiKey: 'hermes-studio3d-key',
  model: 'hermes-agent'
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
      advice: item.advice || '',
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

  const systemPrompt = 'Kamu adalah art director foto produk e-commerce. Balas hanya 1 kalimat prompt latar belakang dalam bahasa Inggris (maksimal 28 kata), tanpa tanda kutip dan tanpa teks di gambar.';
  const userContent = `Buat deskripsi latar foto produk 3D untuk objek "${cleanName}". ${presetHint} Gunakan sudut pandang 45-degree tabletop atau flat-lay surface dengan pencahayaan studio yang rapi dan area tengah kosong untuk objek.`;

  try {
    const res = await fetch(`${HERMES_CONFIG.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${HERMES_CONFIG.apiKey}`
      },
      body: JSON.stringify({
        model: HERMES_CONFIG.model,
        temperature: 0.6,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent }
        ]
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const text = (data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('Respons AI kosong');
    return text;
  } catch (err) {
    console.warn('Fallback Saran AI aktif:', err.message);
    return PRESET_PROMPTS[presetValue] || `${cleanName} displayed on a clean studio tabletop, soft studio lighting, realistic shadows, no text`;
  }
}

export async function generateProductCopywriting(fileName, existingPrompt = '') {
  const cleanName = formatModelLabel(fileName);
  const contextLine = existingPrompt ? `Permintaan / suasana: ${existingPrompt}.` : '';

  const systemPrompt = [
    'Kamu adalah asisten katalog produk cetak 3D dalam Bahasa Indonesia.',
    'Balas HANYA dengan format persis 7 baris berikut tanpa markdown atau nomor:',
    'SARAN: <2 kalimat saran praktis gaya visual & cara memasarkan produk ini untuk pemula>',
    'JUDUL: <maksimal 4 kata menarik>',
    'SUBJUDUL: <1 kalimat singkat maksimal 8 kata>',
    'BADGE1: <maksimal 2 kata keunggulan>',
    'BADGE2: <maksimal 2 kata keunggulan>',
    'BADGE3: <maksimal 2 kata keunggulan>',
    'GAYA: <pilih tepat satu kata: playful atau clean>'
  ].join('\n');

  const inferStyleFromText = (text) =>
    /\b(minimal|clean|modern|desk|meja kerja|monochrome|elegan|profesional)\b/i.test(text) ? 'clean' : 'playful';

  try {
    const res = await fetch(`${HERMES_CONFIG.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${HERMES_CONFIG.apiKey}`
      },
      body: JSON.stringify({
        model: HERMES_CONFIG.model,
        temperature: 0.5,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Buatkan konsep katalog produk cetak 3D untuk objek "${cleanName}". ${contextLine}` }
        ]
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || '';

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
      advice: extractField('SARAN', 'Gunakan pencahayaan lembut dan sudut pandang jelas agar bentuk produk mudah dikenali pembeli.'),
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
      advice: 'Gunakan pencahayaan terang dan latar yang tidak ramai agar detail produk menonjol.',
      title: cleanName,
      subtitle: 'Produk 3D custom dengan detail rapi dan tampilan modern',
      badges: ['Presisi 3D', 'Kualitas Rapi', 'Siap Kirim'],
      style: inferStyleFromText(existingPrompt)
    };
  }
}

// ---------------------------------------------------------
// 4. ASISTEN AWAM & ANALISIS KATALOG DENGAN HERMES AGENT
// ---------------------------------------------------------
export async function askHermesAssistant(userQuestion, chatHistory = []) {
  const cleanQuestion = String(userQuestion || '').trim();
  if (!cleanQuestion) return 'Silakan tulis pertanyaan kamu terlebih dahulu.';

  const systemPrompt = [
    'Kamu adalah asisten ramah di aplikasi "3D Product Studio".',
    'Pengguna bisa saja pemula yang belum paham istilah 3D, desain, atau jualan online.',
    'Panduan aplikasi: (1) Pilih/unggah file 3D (.stl) di tab Model, (2) Atur posisi/kamera di tab Studio, (3) Tulis permintaan di tab Katalog AI lalu klik Generate Foto Produk (.PNG) untuk mendapat saran sekaligus poster siap edar.',
    'Jawab dengan bahasa Indonesia yang hangat, jelas, singkat, dan mudah dipahami tanpa istilah teknis berlebih.'
  ].join(' ');

  const safeHistory = Array.isArray(chatHistory)
    ? chatHistory
        .slice(-6)
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .map((m) => ({ role: m.role, content: m.content.slice(0, 800) }))
    : [];

  try {
    const res = await fetch(`${HERMES_CONFIG.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${HERMES_CONFIG.apiKey}`
      },
      body: JSON.stringify({
        model: HERMES_CONFIG.model,
        temperature: 0.6,
        messages: [
          { role: 'system', content: systemPrompt },
          ...safeHistory,
          { role: 'user', content: cleanQuestion }
        ]
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data?.choices?.[0]?.message?.content || '').trim() || 'AI Agent belum memberikan balasan.';
  } catch (err) {
    console.warn('[Hermes Assistant]', err.message);
    return 'AI Agent lokal sedang tidak merespons. Pastikan layanan hermes-gateway aktif di mesin lokal, atau langsung gunakan menu Katalog AI.';
  }
}

export function inferCatalogFromPrompt(prompt = '', fileName = '') {
  const text = `${prompt} ${fileName}`.toLowerCase();
  const cleanTitle = formatModelLabel(fileName) || 'Produk 3D';

  let sceneType = 'minimal-pastel';
  let advice = 'Konsep latar bersih dipilih agar bentuk utama produk terlihat jelas dan siap dipasang di katalog.';

  if (/\b(kayu|wood|hangat|warm|coklat|sore|cozy|meja makan)\b/.test(text)) {
    sceneType = 'warm-wood';
    advice = 'Nuansa kayu hangat dipilih agar produk terasa akrab, natural, dan cocok untuk pajangan rumah.';
  } else if (/\b(natal|christmas|kado|gift|bokeh|lampu|festive|meriah|hadiah)\b/.test(text)) {
    sceneType = 'festive-bokeh';
    advice = 'Suasana lampu bokeh dipilih agar produk tampak menarik sebagai ide kado atau edisi spesial.';
  } else if (/\b(kerja|desk|setup|keyboard|tech|gaming|modern|kantor)\b/.test(text)) {
    sceneType = 'modern-desk';
    advice = 'Gaya meja kerja modern dipilih agar produk terlihat rapi dan fungsional untuk kebutuhan sehari-hari.';
  } else if (/\b(gelap|dark|dramatis|dramatic|hitam|neon|mewah|luxury)\b/.test(text)) {
    sceneType = 'studio-dark';
    advice = 'Latar gelap studio dipilih untuk menonjolkan kontras dan memberi kesan eksklusif pada produk.';
  }

  const style = /\b(minimal|clean|modern|elegan|profesional|desk|meja kerja)\b/.test(text)
    ? 'clean'
    : 'playful';

  return {
    title: cleanTitle,
    subtitle: 'Cetak 3D Presisi • Siap Pajang & Hadiah',
    badges: ['Desain 3D', 'Siap Edar', 'Edisi Katalog'],
    advice,
    description: `Model ${cleanTitle} mengikuti desain 3D yang diunggah. Lengkapi fungsi, ukuran, bahan, dan isi paket sesuai spesifikasi produk sebelum dipublikasikan ke toko online.`,
    sceneType,
    style
  };
}

export async function analyzePromptWithHermes({
  baseUrl = HERMES_CONFIG.baseUrl,
  apiKey = HERMES_CONFIG.apiKey,
  model = HERMES_CONFIG.model,
  prompt = '',
  fileName = ''
} = {}) {
  const fallback = inferCatalogFromPrompt(prompt, fileName);
  const cleanUrl = String(baseUrl || '').replace(/\/+$/, '');
  if (!cleanUrl) return fallback;

  const systemPrompt = [
    'Kamu adalah konsultan desain & pemasaran katalog produk cetak 3D dalam Bahasa Indonesia.',
    'Pengguna bisa mengetik permintaan singkat atau awam (misalnya "buatkan menjadi keren").',
    'Tugasmu: (1) berikan saran singkat (`advice`) mengapa pilihan gaya/latar cocok & cara menonjolkannya agar siap edar, (2) susun judul, subjudul, 3 badge singkat, dan deskripsi katalog.',
    'Balas HANYA JSON valid tanpa markdown fence dengan kunci persis:',
    '{"advice":"2 kalimat saran ramah tentang pilihan tema, sudut pandang, dan nilai jual produk","title":"nama produk maksimal 4 kata","subtitle":"1 kalimat singkat maksimal 8 kata","badges":["badge 1","badge 2","badge 3"],"description":"deskripsi listing e-commerce faktual maksimal 450 karakter","sceneType":"minimal-pastel","style":"playful"}',
    'sceneType wajib salah satu dari: warm-wood, festive-bokeh, minimal-pastel, modern-desk, studio-dark.',
    'style wajib salah satu dari: playful atau clean.'
  ].join(' ');

  const userContent = `Nama file model 3D: "${formatModelLabel(fileName)}". Permintaan pengguna: "${(prompt || '').trim() || 'Buatkan poster katalog produk yang menarik dan siap jual'}".`;

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${String(apiKey).trim()}`;

    const res = await fetch(`${cleanUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.5,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent }
        ]
      })
    });

    if (!res.ok) return fallback;
    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content || '';
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawContent);

    const allowedScenes = ['warm-wood', 'festive-bokeh', 'minimal-pastel', 'modern-desk', 'studio-dark'];
    const badges = Array.isArray(parsed.badges)
      ? parsed.badges.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 3)
      : [];

    return {
      advice: String(parsed.advice || fallback.advice).trim().slice(0, 400),
      title: String(parsed.title || fallback.title).trim().slice(0, 48),
      subtitle: String(parsed.subtitle || fallback.subtitle).trim().slice(0, 80),
      badges: badges.length > 0 ? badges : fallback.badges,
      description: String(parsed.description || fallback.description).trim().slice(0, 600),
      sceneType: allowedScenes.includes(parsed.sceneType) ? parsed.sceneType : fallback.sceneType,
      style: parsed.style === 'clean' ? 'clean' : 'playful'
    };
  } catch (err) {
    console.warn('[Hermes] Menggunakan fallback lokal:', err.message);
    return fallback;
  }
}

export async function analyzePromptWithGemini({ apiKey, prompt = '', fileName = '' }) {
  const fallback = inferCatalogFromPrompt(prompt, fileName);
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) return analyzePromptWithHermes({ prompt, fileName });

  const instruction = [
    `Nama file model 3D: "${formatModelLabel(fileName)}"`,
    `Prompt pengguna: "${(prompt || '').trim() || 'Foto produk studio elegan'}"`,
    '',
    'Tugas: Buat metadata poster dan deskripsi listing e-commerce dalam Bahasa Indonesia.',
    'Balas HANYA JSON valid dengan format:',
    '{"title":"nama produk maksimal 4 kata","subtitle":"1 kalimat singkat maksimal 8 kata","description":"deskripsi listing faktual maksimal 450 karakter","sceneType":"minimal-pastel","style":"playful"}'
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
      ...fallback,
      title: String(parsed.title || fallback.title).trim().slice(0, 48),
      subtitle: String(parsed.subtitle || fallback.subtitle).trim().slice(0, 80),
      description: String(parsed.description || fallback.description).trim().slice(0, 600),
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
    '- Commercial product photography quality, crisp focus, no text, no watermark, no logo.'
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
    throw new Error(`Gemini API gagal: ${apiMsg.split('\n')[0]}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((p) => p.inlineData?.data);
  if (!imagePart) {
    const textReply = parts.find((p) => p.text)?.text;
    throw new Error(textReply || 'Gemini tidak mengembalikan gambar.');
  }

  const outMime = imagePart.inlineData.mimeType || 'image/png';
  return `data:${outMime};base64,${imagePart.inlineData.data}`;
}

// ---------------------------------------------------------
// 5. GENERATOR GAMBAR LATAR AI (Untuk js/poster-maker.js)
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
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar latar AI'));
    img.src = url;
  });
}

// ---------------------------------------------------------
// 6. BINDING OTOMATIS KE ELEMEN studio.html
// ---------------------------------------------------------
function initStudioDatabaseBindings() {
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

  if (presetSelect && promptTextarea) {
    presetSelect.addEventListener('change', () => {
      const val = presetSelect.value;
      if (PRESET_PROMPTS[val] && !promptTextarea.value.trim()) {
        promptTextarea.value = PRESET_PROMPTS[val];
      }
    });
  }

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

  if (copywriteBtn) {
    copywriteBtn.addEventListener('click', async () => {
      const file = stlInput && stlInput.files && stlInput.files[0];
      const currentTitle = titleInput ? titleInput.value.trim() : '';
      const currentPrompt = promptTextarea ? promptTextarea.value.trim() : '';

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

window.StudioDB = {
  HERMES_CONFIG,
  getSavedTheme,
  getCatalogHistory,
  saveCatalogHistory,
  clearCatalogHistory,
  getGeminiApiKey,
  setGeminiApiKey,
  clearGeminiApiKey,
  inferCatalogFromPrompt,
  analyzePromptWithHermes,
  askHermesAssistant,
  analyzePromptWithGemini,
  generateProductPhotoWithGemini,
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