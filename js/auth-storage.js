/**
 * auth-storage.js
 * Modul penyimpanan akun pengguna dan riwayat projek berbasis localStorage.
 * Dirancang modular agar mudah diganti dengan API backend/database di masa depan.
 */

const USERS_KEY = 'studio_users_v1';
const SESSION_KEY = 'studio_session_v1';
const PROJECTS_KEY = 'studio_projects_v1';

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

/**
 * Mengambil seluruh daftar projek tersimpan milik user tertentu (terbaru dulu).
 * @param {string} userId
 */
export function getUserProjects(userId) {
  if (!userId) return [];
  const allProjects = readJSON(PROJECTS_KEY, {});
  const list = allProjects[userId];
  return Array.isArray(list) ? list : [];
}

/**
 * Menyimpan projek baru ke riwayat user.
 * @param {string} userId
 * @param {object} projectData
 */
export function saveUserProject(userId, projectData) {
  if (!userId) throw new Error('Pengguna belum masuk.');

  const allProjects = readJSON(PROJECTS_KEY, {});
  const currentList = Array.isArray(allProjects[userId]) ? allProjects[userId] : [];

  const item = {
    id: generateId('prj'),
    savedAt: new Date().toISOString(),
    fileName: projectData.fileName || '',
    modelSettings: {
      color: projectData.modelSettings?.color || '#f8fafc',
      material: projectData.modelSettings?.material || 'matte',
      lighting: projectData.modelSettings?.lighting || 'studio',
      angle: projectData.modelSettings?.angle || 'isometric'
    },
    scenePreset: projectData.scenePreset || 'custom',
    aiPrompt: projectData.aiPrompt || '',
    catalogText: {
      title: projectData.catalogText?.title || '',
      subtitle: projectData.catalogText?.subtitle || '',
      badges: Array.isArray(projectData.catalogText?.badges)
        ? projectData.catalogText.badges.slice(0, 3)
        : ['', '', '']
    },
    exportConfig: {
      style: projectData.exportConfig?.style || 'playful',
      ratio: projectData.exportConfig?.ratio || '1:1'
    },
    thumbnail: projectData.thumbnail || null
  };

  allProjects[userId] = [item, ...currentList];

  try {
    writeJSON(PROJECTS_KEY, allProjects);
  } catch (err) {
    // Jika kuota localStorage penuh karena thumbnail, simpan ulang tanpa thumbnail
    if (item.thumbnail) {
      item.thumbnail = null;
      allProjects[userId] = [item, ...currentList];
      writeJSON(PROJECTS_KEY, allProjects);
    } else {
      throw err;
    }
  }

  return item;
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
  return nextList;
}
