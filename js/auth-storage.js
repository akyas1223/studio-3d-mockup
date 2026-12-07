/**
 * auth-storage.js
 * Modul penyimpanan akun pengguna dan riwayat projek berbasis localStorage.
 * Dirancang modular agar mudah diganti dengan API backend/database di masa depan.
 */

const USERS_KEY = 'studio_users_v1';
const SESSION_KEY = 'studio_session_v1';
const PROJECTS_KEY = 'studio_projects_v1';

// Tabel pendamping untuk riwayat perangkat (window.StudioDB / js/database.js).
// database.js hanya menyimpan teks katalog; thumbnail & pengaturan 3D disimpan di sini
// supaya modul milik Anggota 3 tidak perlu diubah.
const DEVICE_EXTRAS_KEY = 'studio_catalog_extras_v1';
const DEVICE_HIDDEN_KEY = 'studio_catalog_hidden_v1';

export const PROJECT_SCHEMA_VERSION = 2;
const MAX_PROJECTS_PER_USER = 30;
const KEEP_THUMBS_ON_QUOTA = 8;

// Thumbnail: kotak kecil terkompresi agar localStorage tetap ringan.
export const THUMBNAIL_SIZE = 240;
const THUMBNAIL_SOFT_LIMIT = 45000; // karakter data URL; di atas ini dikompres ulang lebih kecil
const THUMBNAIL_HARD_LIMIT = 120000; // di atas ini ditolak saat membaca/menyimpan

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function encodeSecret(password) {
  try {
    return btoa(unescape(encodeURIComponent(String(password || ''))));
  } catch {
    return String(password || '');
  }
}

function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Mengambil data pengguna yang sedang aktif dari sesi.
 * @returns {{ userId: string, name: string, email: string, loginAt: string } | null}
 */
export function getCurrentUser() {
  const session = readJSON(SESSION_KEY, null);
  if (!session || !session.userId || !session.email) return null;
  return session;
}

/**
 * Mendaftarkan akun pengguna baru dan langsung membuatnya masuk.
 * @param {{ name: string, email: string, password: string }} payload
 */
export function registerUser({ name, email, password }) {
  const cleanName = String(name || '').trim();
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || '');

  if (cleanName.length < 2) {
    return { ok: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Format email tidak valid.' };
  }
  if (cleanPassword.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }

  const users = readJSON(USERS_KEY, []);
  if (users.some((u) => u.email === cleanEmail)) {
    return { ok: false, error: 'Email sudah terdaftar. Silakan masuk.' };
  }

  const newUser = {
    id: generateId('usr'),
    name: cleanName,
    email: cleanEmail,
    secret: encodeSecret(cleanPassword),
    createdAt: new Date().toISOString()
  };

  users.push(newUser);
  writeJSON(USERS_KEY, users);

  const session = {
    userId: newUser.id,
    name: newUser.name,
    email: newUser.email,
    loginAt: new Date().toISOString()
  };
  writeJSON(SESSION_KEY, session);

  return { ok: true, user: session };
}

/**
 * Memvalidasi email & kata sandi lalu membuat sesi aktif.
 * @param {{ email: string, password: string }} payload
 */
export function loginUser({ email, password }) {
  const cleanEmail = normalizeEmail(email);
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanPassword) {
    return { ok: false, error: 'Email dan kata sandi wajib diisi.' };
  }

  const users = readJSON(USERS_KEY, []);
  const matched = users.find(
    (u) => u.email === cleanEmail && u.secret === encodeSecret(cleanPassword)
  );

  if (!matched) {
    return { ok: false, error: 'Email atau kata sandi salah.' };
  }

  const session = {
    userId: matched.id,
    name: matched.name,
    email: matched.email,
    loginAt: new Date().toISOString()
  };
  writeJSON(SESSION_KEY, session);

  return { ok: true, user: session };
}

/** Menghapus sesi pengguna aktif. */
export function logoutUser() {
  localStorage.removeItem(SESSION_KEY);
}

// ==========================================================================
// Normalisasi data projek
// ==========================================================================
function cleanText(value, max = 300) {
  return String(value ?? '').trim().slice(0, max);
}

// Token bebas (mis. "matte", "isometric", "warm-wood"). Validasi terhadap opsi UI
// dilakukan saat "Muat ke Studio" agar penambahan opsi baru tidak hilang di storage.
function cleanToken(value, fallback) {
  const v = String(value ?? '').trim();
  return /^[\w:.-]{1,32}$/.test(v) ? v : fallback;
}

function cleanColor(value, fallback = '#f8fafc') {
  const v = String(value ?? '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v.toLowerCase() : fallback;
}

function cleanBadges(list) {
  const arr = Array.isArray(list) ? list : [];
  return [0, 1, 2].map((i) => cleanText(arr[i], 40));
}

function cleanIso(value) {
  const t = Date.parse(value);
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

function cleanThumbnail(value) {
  if (typeof value !== 'string') return null;
  if (!/^data:image\/(jpeg|webp|png);base64,/i.test(value)) return null;
  return value.length <= THUMBNAIL_HARD_LIMIT ? value : null;
}

function normalizeModelSettings(raw) {
  return {
    color: cleanColor(raw?.color),
    material: cleanToken(raw?.material, 'matte'),
    lighting: cleanToken(raw?.lighting, 'studio'),
    angle: cleanToken(raw?.angle, 'isometric')
  };
}

/**
 * Menormalkan satu projek (termasuk data lama v1) ke bentuk standar.
 * @returns {object|null} null jika data tidak valid.
 */
function normalizeProject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanText(raw.id, 80);
  if (!id) return null;

  return {
    id,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    savedAt: cleanIso(raw.savedAt),
    origin: raw.origin === 'poster' ? 'poster' : 'manual',
    catalogId: cleanText(raw.catalogId, 80),
    fileName: cleanText(raw.fileName, 160),
    modelSettings: normalizeModelSettings(raw.modelSettings),
    scenePreset: cleanToken(raw.scenePreset, 'custom'),
    aiPrompt: cleanText(raw.aiPrompt, 1200),
    catalogText: {
      title: cleanText(raw.catalogText?.title, 80),
      subtitle: cleanText(raw.catalogText?.subtitle, 160),
      badges: cleanBadges(raw.catalogText?.badges)
    },
    exportConfig: {
      style: cleanToken(raw.exportConfig?.style, 'playful'),
      ratio: cleanToken(raw.exportConfig?.ratio, '1:1')
    },
    thumbnail: cleanThumbnail(raw.thumbnail)
  };
}

// Tanda tangan konfigurasi (tanpa id/waktu/thumbnail) untuk mencegah entri ganda yang identik.
function projectSignature(project) {
  return JSON.stringify([
    project.fileName,
    project.modelSettings,
    project.scenePreset,
    project.aiPrompt,
    project.catalogText,
    project.exportConfig
  ]);
}

/**
 * Menulis daftar projek satu user dengan fallback bertahap jika kuota localStorage penuh:
 * buang thumbnail entri lama dulu, lalu semua thumbnail, terakhir pangkas entri terlama.
 */
function persistUserList(allProjects, userId, list) {
  const attempts = [
    (l) => l,
    (l) => l.map((p, i) => (i >= KEEP_THUMBS_ON_QUOTA ? { ...p, thumbnail: null } : p)),
    (l) => l.map((p, i) => (i >= 1 ? { ...p, thumbnail: null } : p)),
    (l) => l.map((p) => ({ ...p, thumbnail: null })),
    (l) => l.slice(0, 10).map((p) => ({ ...p, thumbnail: null }))
  ];

  let lastError = null;
  for (const transform of attempts) {
    const next = transform(list);
    try {
      allProjects[userId] = next;
      writeJSON(PROJECTS_KEY, allProjects);
      return next;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

// ==========================================================================
// Thumbnail ringan (JPEG ~240px)
// ==========================================================================
function loadImageFromSource(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar thumbnail tidak dapat dimuat.'));
    img.src = source;
  });
}

function sourceSize(source) {
  return {
    w: source.naturalWidth || source.videoWidth || source.width || 0,
    h: source.naturalHeight || source.videoHeight || source.height || 0
  };
}

// Perkecil bertahap (maks. 2x per langkah) agar hasil tetap halus tanpa aliasing.
function downscaleStepwise(source, targetW, targetH) {
  let { w, h } = sourceSize(source);
  let current = source;
  while (w / 2 >= targetW && h / 2 >= targetH) {
    w = Math.round(w / 2);
    h = Math.round(h / 2);
    const step = document.createElement('canvas');
    step.width = w;
    step.height = h;
    const sctx = step.getContext('2d');
    if (!sctx) return current;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(current, 0, 0, w, h);
    current = step;
  }
  return current;
}

function renderThumbnail(source, size, quality, fit, background) {
  const { w: sw, h: sh } = sourceSize(source);
  if (!sw || !sh) return null;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Latar netral agar transparansi PNG tidak menjadi hitam pada JPEG (aman di Mode Terang & Gelap).
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, background[0]);
  grad.addColorStop(1, background[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const scale = fit === 'contain'
    ? Math.min(size / sw, size / sh) * 0.88
    : Math.max(size / sw, size / sh);
  const dw = Math.round(sw * scale);
  const dh = Math.round(sh * scale);

  const reduced = downscaleStepwise(source, dw, dh);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(reduced, Math.round((size - dw) / 2), Math.round((size - dh) / 2), dw, dh);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Mengompres gambar/kanvas menjadi thumbnail persegi kecil (JPEG) untuk localStorage.
 * @param {HTMLCanvasElement|HTMLImageElement|ImageBitmap|string} source Kanvas, elemen gambar, atau data URL/URL.
 * @param {{ size?: number, quality?: number, fit?: 'cover'|'contain', background?: [string, string] }} [options]
 * @returns {Promise<string|null>} Data URL JPEG atau null jika gagal (kanvas tainted, dll).
 */
export async function compressThumbnail(source, options = {}) {
  const {
    size = THUMBNAIL_SIZE,
    quality = 0.72,
    fit = 'cover',
    background = ['#eef2fb', '#cfd9ef']
  } = options;

  if (!source) return null;
  try {
    const drawable = typeof source === 'string' ? await loadImageFromSource(source) : source;

    // Percobaan berurutan: ukuran/kualitas standar, lalu lebih kecil bila hasil masih besar.
    const passes = [
      [size, quality],
      [Math.round(size * 0.75), 0.6],
      [Math.round(size * 0.5), 0.5]
    ];
    let result = null;
    for (const [passSize, passQuality] of passes) {
      result = renderThumbnail(drawable, passSize, passQuality, fit, background);
      if (result && result.length <= THUMBNAIL_SOFT_LIMIT) return result;
    }
    return result && result.length <= THUMBNAIL_HARD_LIMIT ? result : null;
  } catch (err) {
    console.warn('[AuthStorage] Thumbnail gagal dibuat:', err);
    return null;
  }
}

// ==========================================================================
// Riwayat projek per akun
// ==========================================================================
/**
 * Mengambil seluruh daftar projek tersimpan milik user tertentu (terbaru dulu).
 * Data lama (v1) otomatis dinormalkan ke skema terbaru.
 * @param {string} userId
 */
export function getUserProjects(userId) {
  if (!userId) return [];
  const allProjects = readJSON(PROJECTS_KEY, {});
  const list = allProjects[userId];
  if (!Array.isArray(list)) return [];
  return list.map(normalizeProject).filter(Boolean);
}

/**
 * Menyimpan projek ke riwayat user. Jika konfigurasinya identik dengan projek terbaru,
 * entri tersebut diperbarui (waktu & thumbnail) alih-alih menambah entri ganda.
 * @param {string} userId
 * @param {object} projectData
 *   { fileName, modelSettings, scenePreset, aiPrompt, catalogText, exportConfig,
 *     thumbnail, origin: 'manual'|'poster', catalogId }
 */
export function saveUserProject(userId, projectData) {
  if (!userId) throw new Error('Pengguna belum masuk.');

  const allProjects = readJSON(PROJECTS_KEY, {});
  const currentList = getUserProjects(userId);

  const item = normalizeProject({
    ...projectData,
    id: generateId('prj'),
    savedAt: new Date().toISOString()
  });

  const latest = currentList[0];
  let saved = item;
  let rest = currentList;

  if (latest && projectSignature(latest) === projectSignature(item)) {
    saved = {
      ...latest,
      savedAt: item.savedAt,
      origin: item.origin === 'poster' || latest.origin === 'poster' ? 'poster' : 'manual',
      catalogId: item.catalogId || latest.catalogId,
      thumbnail: item.thumbnail || latest.thumbnail
    };
    rest = currentList.slice(1);
  }

  const nextList = [saved, ...rest].slice(0, MAX_PROJECTS_PER_USER);
  const persisted = persistUserList(allProjects, userId, nextList);
  return persisted.find((p) => p.id === saved.id) || saved;
}

/**
 * Menghapus projek dari riwayat user berdasarkan ID projek.
 * @param {string} userId
 * @param {string} projectId
 */
export function deleteUserProject(userId, projectId) {
  if (!userId || !projectId) return [];
  const allProjects = readJSON(PROJECTS_KEY, {});
  const currentList = Array.isArray(allProjects[userId]) ? allProjects[userId] : [];
  const nextList = currentList.filter((item) => item.id !== projectId);
  allProjects[userId] = nextList;
  writeJSON(PROJECTS_KEY, allProjects);
  return getUserProjects(userId);
}

// ==========================================================================
// Riwayat perangkat (window.StudioDB) + tabel pendamping
// ==========================================================================
function readStudioDBHistory() {
  try {
    const db = typeof window !== 'undefined' ? window.StudioDB : null;
    if (db && typeof db.getCatalogHistory === 'function') {
      const list = db.getCatalogHistory();
      return Array.isArray(list) ? list.filter((e) => e && e.id) : [];
    }
  } catch (err) {
    console.warn('[AuthStorage] Gagal membaca riwayat StudioDB:', err);
  }
  return [];
}

/** Daftar ID entri riwayat StudioDB saat ini (dipakai untuk mendeteksi entri baru). */
export function getDeviceCatalogIds() {
  return readStudioDBHistory().map((e) => String(e.id));
}

/**
 * Mencari entri StudioDB yang baru dibuat sejak snapshot ID sebelumnya
 * (mis. oleh generatePoster di poster-maker.js).
 * @param {string[]|Set<string>} beforeIds
 * @returns {string} ID entri baru, atau '' jika tidak ada.
 */
export function findNewDeviceEntryId(beforeIds) {
  const before = beforeIds instanceof Set ? beforeIds : new Set(beforeIds || []);
  const created = readStudioDBHistory().find((e) => !before.has(String(e.id)));
  return created ? String(created.id) : '';
}

function pruneToExistingIds(map, existingIds) {
  Object.keys(map).forEach((key) => {
    if (!existingIds.has(key)) delete map[key];
  });
  return map;
}

/**
 * Menyimpan thumbnail & pengaturan 3D untuk satu entri riwayat StudioDB.
 * @param {string} catalogId ID entri dari window.StudioDB
 * @param {{ origin?: string, thumbnail?: string|null, modelSettings?: object, scenePreset?: string }} extras
 * @returns {boolean} true jika berhasil disimpan.
 */
export function attachCatalogExtras(catalogId, extras = {}) {
  if (!catalogId) return false;
  const existingIds = new Set(getDeviceCatalogIds());
  const map = pruneToExistingIds(readJSON(DEVICE_EXTRAS_KEY, {}), existingIds);

  const entry = {
    origin: extras.origin === 'manual' ? 'manual' : 'poster',
    thumbnail: cleanThumbnail(extras.thumbnail),
    modelSettings: extras.modelSettings ? normalizeModelSettings(extras.modelSettings) : null,
    scenePreset: cleanToken(extras.scenePreset, 'custom')
  };

  try {
    map[catalogId] = entry;
    writeJSON(DEVICE_EXTRAS_KEY, map);
    return true;
  } catch {
    // Kuota penuh: simpan ulang tanpa thumbnail milik entri lama, lalu tanpa thumbnail baru.
    try {
      Object.values(map).forEach((e) => { e.thumbnail = null; });
      map[catalogId] = entry;
      writeJSON(DEVICE_EXTRAS_KEY, map);
      return true;
    } catch {
      try {
        map[catalogId] = { ...entry, thumbnail: null };
        writeJSON(DEVICE_EXTRAS_KEY, map);
        return true;
      } catch {
        return false;
      }
    }
  }
}

function normalizeDeviceEntry(entry, extras) {
  return {
    id: String(entry.id),
    schemaVersion: PROJECT_SCHEMA_VERSION,
    savedAt: cleanIso(entry.createdAt),
    origin: extras?.origin === 'manual' ? 'manual' : 'poster',
    catalogId: String(entry.id),
    fileName: cleanText(entry.fileName, 160),
    // null = pengaturan 3D tidak diketahui (entri dibuat tanpa tabel pendamping)
    modelSettings: extras?.modelSettings ? normalizeModelSettings(extras.modelSettings) : null,
    scenePreset: cleanToken(extras?.scenePreset || entry.preset, 'custom'),
    aiPrompt: cleanText(entry.prompt, 1200),
    catalogText: {
      title: cleanText(entry.title, 80),
      subtitle: cleanText(entry.subtitle, 160),
      badges: cleanBadges(entry.badges)
    },
    exportConfig: {
      style: cleanToken(entry.style, 'playful'),
      ratio: cleanToken(entry.ratio, '1:1')
    },
    thumbnail: cleanThumbnail(extras?.thumbnail)
  };
}

/**
 * Riwayat dari window.StudioDB dalam bentuk yang sama dengan projek akun.
 * Entri yang sudah disinkronkan ke akun `userId` (lewat catalogId) tidak ditampilkan lagi
 * agar tidak muncul ganda, begitu juga entri yang sudah dihapus dari tampilan.
 * @param {string|null} [userId]
 */
export function getDeviceHistory(userId = null) {
  const hidden = new Set(readJSON(DEVICE_HIDDEN_KEY, []));
  const extras = readJSON(DEVICE_EXTRAS_KEY, {});
  const synced = new Set(
    userId ? getUserProjects(userId).map((p) => p.catalogId).filter(Boolean) : []
  );

  return readStudioDBHistory()
    .filter((e) => !hidden.has(String(e.id)) && !synced.has(String(e.id)))
    .map((e) => normalizeDeviceEntry(e, extras[String(e.id)]));
}

/**
 * Menyembunyikan satu entri riwayat perangkat. StudioDB tidak menyediakan hapus per-ID,
 * jadi penghapusan dicatat di sini tanpa mengubah penyimpanan milik database.js.
 * @param {string} catalogId
 */
export function hideDeviceHistoryItem(catalogId) {
  if (!catalogId) return;
  const existingIds = new Set(getDeviceCatalogIds());

  const hidden = new Set(readJSON(DEVICE_HIDDEN_KEY, []).map(String));
  hidden.add(String(catalogId));
  const prunedHidden = [...hidden].filter((id) => existingIds.has(id));

  const extras = pruneToExistingIds(readJSON(DEVICE_EXTRAS_KEY, {}), existingIds);
  delete extras[catalogId];

  try {
    writeJSON(DEVICE_HIDDEN_KEY, prunedHidden);
    writeJSON(DEVICE_EXTRAS_KEY, extras);
  } catch (err) {
    console.warn('[AuthStorage] Gagal menyembunyikan entri riwayat perangkat:', err);
  }
} 