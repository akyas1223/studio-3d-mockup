import * as THREE from 'three';
import { ThreeStudio } from './three-studio.js';
import { createProductPhoto } from './ai-photo.js';
import { clearSampleImage } from './ai-memory.js';
import {
  loadModel as loadStoredModel,
  saveModel as saveStoredModel
} from './model-store.js';
import {
  attachCatalogExtras,
  compressThumbnail,
  findNewDeviceEntryId,
  getCurrentUser,
  getDeviceCatalogIds,
  restoreCurrentUser,
  saveUserProject
} from './auth-storage.js';
import { initAuthUI, openAuthModal } from './auth-ui.js';
import { closeHistoryModal, initHistoryUI } from './history-ui.js';
import {
  generateProductCopywriting,
  generateSceneSuggestion,
  saveCatalogHistory
} from './database.js';

window.__studioMainHandlesAI = true;

const studioState = {
  hasModel: false,
  fileName: '',
  color: '#f8fafc',
  material: 'matte',
  lighting: 'studio',
  angle: 'isometric',
  scenePreset: 'custom',
  posterStyle: 'playful',
  ratio: '1:1',
  // Teks katalog hasil analisis AI / projek yang dimuat, terikat pada prompt tertentu
  // ({ prompt, title, subtitle, badges, style }). Dipakai saat menyimpan riwayat karena
  // studio.html hanya memiliki kolom prompt (tanpa input judul/subjudul/badge).
  generatedCopy: null
};

const threeStudio = new ThreeStudio('three-canvas-container');
window.ThreeStudio = threeStudio;

const promptTemplates = {
  'cozy-wood': 'Product photography placed on a warm rustic wooden slice coaster, soft cozy knitted blanket background, warm golden bokeh fairy lights, shallow depth of field, commercial studio lighting, 8k resolution.',
  'festive-gift': 'Commercial product showcase on soft plush fabric, festive gift box and warm twinkling lights blurred in background, cheerful cozy atmosphere, crisp product focus, high detail.',
  'minimal-pastel': 'Clean minimalist e-commerce product photography on a soft pastel podium, gentle natural window sunlight with soft shadows, modern aesthetic studio background.',
  'desk-setup': 'Sleek modern desk setup background with mechanical keyboard blurred in distance, subtle ambient LED accent light, sharp focus on the 3D printed product.'
};

// 0. Notifikasi Toast
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  while (container.children.length >= 3) container.firstElementChild.remove();

  const toast = document.createElement('div');
  toast.className = `toast-item toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('leaving');
    setTimeout(() => toast.remove(), 320);
  }, 3400);
}

// 1. Pemuatan Model: Unggah, Sampel Bawaan, dan Seret-Lepas
const stlInput = document.getElementById('stl-upload');
const sampleBtn = document.getElementById('load-sample-btn');
const sampleModelSelect = document.getElementById('sample-model');
const fileNameDisplay = document.getElementById('file-name');
const dropzone = document.getElementById('canvas-dropzone');

let isLoadingModel = false;
let modelStatusText = fileNameDisplay?.textContent || 'Belum ada model';
let activeModelBuffer = null;
let modelLoadPromise = null;

function setStatusText(text) {
  if (fileNameDisplay) fileNameDisplay.textContent = text;
}

function setModelControlsDisabled(disabled) {
  if (stlInput) stlInput.disabled = disabled;
  if (sampleBtn) sampleBtn.disabled = disabled;
  if (sampleModelSelect) sampleModelSelect.disabled = disabled;
}

async function loadModel(task, pendingName) {
  if (isLoadingModel) return modelLoadPromise || false;
  isLoadingModel = true;
  modelLoadPromise = (async () => {
    setModelControlsDisabled(true);
    setStatusText(`Memuat: ${pendingName}`);

    try {
      const { fileName, statusName = fileName, arrayBuffer } = await task();

      studioState.hasModel = true;
      studioState.fileName = fileName;
      activeModelBuffer = arrayBuffer instanceof ArrayBuffer ? arrayBuffer : null;
      modelStatusText = `Aktif: ${statusName}`;
      setStatusText(modelStatusText);
      document.getElementById('canvas-empty-state')?.classList.add('hidden');

      const cleanTitle = fileName.replace(/\.stl$/i, '').replace(/[-_]/g, ' ');
      const titleInput = document.getElementById('product-title');
      if (titleInput) titleInput.value = cleanTitle;

      threeStudio.setColor(studioState.color);
      threeStudio.setMaterial(studioState.material);
      threeStudio.applyLighting(studioState.lighting);
      threeStudio.setCameraPreset(studioState.angle);

      if (activeModelBuffer) {
        await saveStoredModel(fileName, fileName, activeModelBuffer);
      }
      return true;
    } catch (error) {
      console.error('[3D Engine] Gagal memuat model:', error);
      setStatusText(modelStatusText);
      showToast(error?.message || 'Gagal memuat model 3D.', 'error');
      return false;
    } finally {
      isLoadingModel = false;
      modelLoadPromise = null;
      setModelControlsDisabled(false);
      if (sampleModelSelect) sampleModelSelect.value = '';
    }
  })();
  return modelLoadPromise;
}

const isStlFile = (file) => file && /\.stl$/i.test(file.name);

function loadUserFile(file) {
  if (!file) return;
  if (!isStlFile(file)) {
    showToast(`"${file.name}" bukan file .STL. Pilih file berformat .STL.`, 'warning');
    return;
  }
  loadModel(async () => {
    const arrayBuffer = await file.arrayBuffer();
    await threeStudio.loadSTLFile(arrayBuffer);
    return { fileName: file.name, arrayBuffer };
  }, file.name);
}

stlInput?.addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (sampleModelSelect) sampleModelSelect.value = '';
  loadUserFile(file);
});

// 1b. Sampel Bawaan (dibungkus sebagai objek File agar 100% kompatibel dengan FileReader di three-studio.js)
const SAMPLE_MODEL_URLS = ['assets/models/sample.stl', 'assets/sample-cube.stl'];

function geometryToBinarySTL(geometry) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute('position');
  const triangleCount = position.count / 3;
  const buffer = new ArrayBuffer(84 + triangleCount * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangleCount, true);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const normal = new THREE.Vector3();

  let offset = 84;
  for (let i = 0; i < triangleCount; i++) {
    a.fromBufferAttribute(position, i * 3);
    b.fromBufferAttribute(position, i * 3 + 1);
    c.fromBufferAttribute(position, i * 3 + 2);
    normal.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).normalize();

    for (const vector of [normal, a, b, c]) {
      view.setFloat32(offset, vector.x, true);
      view.setFloat32(offset + 4, vector.y, true);
      view.setFloat32(offset + 8, vector.z, true);
      offset += 12;
    }
    offset += 2;
  }

  if (source !== geometry) source.dispose();
  return buffer;
}

function createProceduralSampleFile() {
  const geometry = new THREE.TorusKnotGeometry(1, 0.34, 180, 28, 2, 3);
  const buffer = geometryToBinarySTL(geometry);
  geometry.dispose();
  return new File([buffer], 'sampel-produk-3d.stl', { type: 'application/octet-stream' });
}

async function loadBundledSample() {
  for (const url of SAMPLE_MODEL_URLS) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const name = url.split('/').pop();
      const arrayBuffer = await response.arrayBuffer();
      await threeStudio.loadSTLFile(arrayBuffer);
      return { fileName: name, statusName: 'Sampel 3D', arrayBuffer };
    } catch (error) {
      // Lanjut ke sumber berikutnya
    }
  }

  const fallbackFile = createProceduralSampleFile();
  const arrayBuffer = await fallbackFile.arrayBuffer();
  await threeStudio.loadSTLFile(arrayBuffer);
  return { fileName: fallbackFile.name, statusName: 'Sampel 3D', arrayBuffer };
}

sampleBtn?.addEventListener('click', () => {
  if (sampleModelSelect) sampleModelSelect.value = '';
  loadModel(loadBundledSample, 'sampel 3D');
});

sampleModelSelect?.addEventListener('change', () => {
  const url = sampleModelSelect.value;
  if (!url) return;

  const option = sampleModelSelect.selectedOptions[0];
  const label = option.textContent.trim();
  const fileName = option.dataset.modelName || url.split('/').pop();
  loadModel(async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Gagal memuat model dari ${url}.`);
    const arrayBuffer = await response.arrayBuffer();
    await threeStudio.loadSTLFile(arrayBuffer);
    return { fileName, statusName: `Sampel: ${label}`, arrayBuffer };
  }, label);
});

const LANDING_SAMPLE_FILES = new Set([
  'sample-cube.stl',
  'keychain-tag.stl',
  'mini-vase.stl',
  'phone-stand.stl'
]);
const requestedSample = new URLSearchParams(window.location.search).get('sample');

if (requestedSample) {
  if (!LANDING_SAMPLE_FILES.has(requestedSample)) {
    showToast('Model sampel tidak dikenali. Silakan pilih model dari galeri beranda.', 'warning');
  } else {
    const sampleUrl = `assets/${requestedSample}`;
    loadModel(async () => {
      const response = await fetch(sampleUrl);
      if (!response.ok) throw new Error(`Gagal memuat model dari ${sampleUrl}.`);
      const arrayBuffer = await response.arrayBuffer();
      await threeStudio.loadSTLFile(arrayBuffer);
      return { fileName: requestedSample, statusName: requestedSample, arrayBuffer };
    }, requestedSample);
  }
}

// 1c. Seret-Lepas File .STL ke Kanvas
let dragDepth = 0;
const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');

function setDragActive(active) {
  dropzone?.classList.toggle('is-dragover', active);
}

dropzone?.addEventListener('dragenter', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  dragDepth += 1;
  setDragActive(true);
});

dropzone?.addEventListener('dragover', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = isLoadingModel ? 'none' : 'copy';
});

dropzone?.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) setDragActive(false);
});

dropzone?.addEventListener('drop', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  dragDepth = 0;
  setDragActive(false);
  if (isLoadingModel) return;

  const files = Array.from(event.dataTransfer.files);
  const stlFile = files.find(isStlFile);
  loadUserFile(stlFile || files[0]);
});

window.addEventListener('dragover', (event) => {
  if (hasFiles(event)) event.preventDefault();
});
window.addEventListener('drop', (event) => {
  if (hasFiles(event)) event.preventDefault();
  dragDepth = 0;
  setDragActive(false);
});
window.addEventListener('dragend', () => {
  dragDepth = 0;
  setDragActive(false);
});

// 2. Pilihan Warna Filamen
const colorButtons = document.querySelectorAll('.color-btn');
const customColorInput = document.getElementById('custom-color-input');
colorButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    colorButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.color = btn.dataset.color;
    threeStudio.setColor(studioState.color);
  });
});

customColorInput?.addEventListener('input', () => {
  colorButtons.forEach((btn) => btn.classList.remove('active'));
  studioState.color = customColorInput.value;
  threeStudio.setColor(studioState.color);
});

// 3. Pilihan Jenis Bahan (Matte, Glossy, Metallic)
const materialButtons = document.querySelectorAll('#material-options .option-btn');
materialButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    materialButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.material = btn.dataset.material;
    threeStudio.setMaterial(studioState.material);
  });
});

// 4. Pilihan Pencahayaan Studio
const lightingSelect = document.getElementById('lighting-select');
lightingSelect?.addEventListener('change', (e) => {
  studioState.lighting = e.target.value;
  threeStudio.applyLighting(studioState.lighting);
});

// 5. Pilihan Sudut Kamera
const angleButtons = document.querySelectorAll('#angle-options .option-btn');

function setActiveAngle(angle) {
  studioState.angle = angle;
  angleButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.angle === angle));
}

angleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setActiveAngle(btn.dataset.angle);
    threeStudio.setCameraPreset(studioState.angle);
  });
});

// 5b. Bilah Melayang: Auto-Rotate dan Reset Kamera
const autoRotateBtn = document.getElementById('auto-rotate-btn');
const resetCameraBtn = document.getElementById('reset-camera-btn');

let autoRotateEnabled = false;
if (threeStudio.controls) {
  threeStudio.controls.autoRotateSpeed = 2;
  threeStudio.controls.addEventListener('start', () => {
    if (threeStudio.cameraTransition) {
      threeStudio.cameraTransition = null;
    }
  });
}

function setAutoRotate(enabled) {
  autoRotateEnabled = enabled;
  if (threeStudio.controls) threeStudio.controls.autoRotate = enabled;
  if (autoRotateBtn) {
    autoRotateBtn.classList.toggle('active', enabled);
    autoRotateBtn.setAttribute('aria-pressed', String(enabled));
  }
}

autoRotateBtn?.addEventListener('click', () => setAutoRotate(!autoRotateEnabled));

resetCameraBtn?.addEventListener('click', () => {
  setAutoRotate(false);
  threeStudio.controls?.target.set(0, 0, 0);
  threeStudio.setCameraPreset('reset');
  setActiveAngle('isometric');
});

// 6. Prompt Katalog AI & Otomatisasi Teks Katalog
const aiPromptInput = document.getElementById('ai-prompt');

function setActivePosterStyle(style) {
  const target = style === 'clean' ? 'clean' : 'playful';
  studioState.posterStyle = target;
  document.querySelectorAll('#style-options .option-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.style === target);
  });
}

async function applyAIConceptToCatalog() {
  const currentTitle = document.getElementById('product-title')?.value.trim() || '';
  const currentPrompt = aiPromptInput?.value.trim() || '';
  const sourceName = studioState.fileName || currentTitle || currentPrompt.slice(0, 40) || 'Produk 3D';

  const copy = await generateProductCopywriting(sourceName, currentPrompt);
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };
  setVal('product-title', copy.title);
  setVal('product-subtitle', copy.subtitle);
  setVal('badge-1', copy.badges?.[0]);
  setVal('badge-2', copy.badges?.[1]);
  setVal('badge-3', copy.badges?.[2]);
  if (copy.style) setActivePosterStyle(copy.style);
  return copy;
}

// 8. Pilihan Gaya Tipografi & Rasio Ekspor
const styleButtons = document.querySelectorAll('#style-options .option-btn');
styleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    styleButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.posterStyle = btn.dataset.style;
  });
});

const ratioButtons = document.querySelectorAll('#ratio-options .option-btn');
ratioButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    ratioButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.ratio = btn.dataset.ratio;
  });
});

// 9. Tombol Buat Foto Produk (Cloudflare Workers AI)
const generateBtn = document.getElementById('generate-btn');
const generateButtonLabel = generateBtn?.textContent || 'Buat foto produk';
const loadingOverlay = document.getElementById('studio-loading-overlay');
const loadingText = document.getElementById('loading-status-text');
let lastPhotoUrl = '';
let photoMode = 'ai';

const modeButtons = document.querySelectorAll('#photo-mode-options .option-btn');
modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    modeButtons.forEach((b) => b.classList.toggle('active', b === btn));
    photoMode = btn.dataset.mode;
  });
});

function requireLogin(message) {
  openAuthModal('login');
  showToast(message, 'warning');
}

generateBtn?.addEventListener('click', async () => {
  if (!studioState.hasModel) {
    showToast('Muat model 3D terlebih dahulu.', 'warning');
    return;
  }
  let user;
  try {
    user = await restoreCurrentUser();
  } catch (error) {
    showToast(error.message, 'error');
    return;
  }
  if (!user) {
    requireLogin('Silakan masuk terlebih dahulu untuk membuat foto AI.');
    return;
  }
  const prompt = aiPromptInput?.value.trim() || '';
  if (!prompt) {
    showToast('Tulis prompt foto produk terlebih dahulu sebelum membuat.', 'warning');
    document.querySelector('.tab-btn[data-tab="tab-catalog"]')?.click();
    setTimeout(() => aiPromptInput?.focus(), 40);
    return;
  }

  generateBtn.disabled = true;
  const wasAutoRotating = autoRotateEnabled;
  if (wasAutoRotating && threeStudio.controls) threeStudio.controls.autoRotate = false;

  try {
    const { canvas, remaining, sampleIgnored } = await createProductPhoto({
      studio: threeStudio,
      mode: photoMode,
      ratio: studioState.ratio,
      angle: studioState.angle,
      prompt,
      onStatus: (text) => {
        generateBtn.textContent = text;
        if (loadingText) loadingText.textContent = text;
        loadingOverlay?.classList.remove('hidden');
      }
    });

    lastPhotoUrl = canvas.toDataURL('image/png');
    const resultImg = document.getElementById('preview-result-img');
    resultImg.src = lastPhotoUrl;
    resultImg.style.display = 'block';
    document.getElementById('preview-placeholder-box')?.style.setProperty('display', 'none');
    document.getElementById('preview-modal')?.classList.remove('hidden');
    showToast(`Foto produk berhasil dibuat. Sisa jatah hari ini: ${remaining}.`, 'info');
    if (sampleIgnored) showToast('AI menolak gambar contoh, jadi foto dibuat tanpanya.', 'warning');

    try {
      await syncProjectHistory({
        origin: 'poster',
        config: captureProjectConfig(),
        thumbnailSource: canvas,
        // Foto hasil disimpan lebih besar daripada thumbnail biasa agar bisa ditampilkan lagi dari Riwayat.
        thumbnailFit: studioState.ratio === '1:1' ? 'cover' : 'contain',
        thumbnailOptions: { size: 512, softLimit: 90000 }
      });
    } catch (historyError) {
      console.error('[History] Gagal menyimpan riwayat foto.', historyError);
      showToast('Foto dibuat, tetapi riwayat gagal disimpan.', 'warning');
    }
  } catch (error) {
    console.error('[AI Photo]', error);
    if (error.code === 'login') requireLogin('Silakan masuk sekali lagi agar server mengenali akun Anda.');
    else showToast(error?.message || 'Gagal membuat foto produk.', 'error');
  } finally {
    loadingOverlay?.classList.add('hidden');
    if (wasAutoRotating && threeStudio.controls) threeStudio.controls.autoRotate = true;
    generateBtn.disabled = false;
    generateBtn.textContent = generateButtonLabel;
  }
});

document.getElementById('download-png-btn')?.addEventListener('click', () => {
  if (!lastPhotoUrl) {
    showToast('Belum ada foto untuk diunduh.', 'warning');
    return;
  }
  const link = document.createElement('a');
  link.href = lastPhotoUrl;
  link.download = `foto-produk-${Date.now()}.png`;
  link.click();
});

const previewModal = document.getElementById('preview-modal');
document.getElementById('close-modal-btn')?.addEventListener('click', () => {
  previewModal?.classList.add('hidden');
});
document.getElementById('edit-again-btn')?.addEventListener('click', () => {
  previewModal?.classList.add('hidden');
});

// Navigasi 3 Tab Panel Kanan
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.remove('active');
      b.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    document.getElementById(btn.dataset.tab)?.classList.add('active');
  });
});

// ==========================================================================
// 10. Autentikasi, Simpan Projek & Sinkronisasi Riwayat
// ==========================================================================
// Aturan penyimpanan:
//  - Sudah masuk  -> semua konfigurasi + thumbnail disimpan ke riwayat akun (auth-storage.js).
//  - Belum masuk  -> disimpan ke window.StudioDB (perangkat) + tabel pendamping untuk
//                    thumbnail & pengaturan 3D, tampil di modal Riwayat sebagai riwayat perangkat.
const historyModal = document.getElementById('history-modal');
const saveProjectBtn = document.getElementById('save-project-btn');

initAuthUI({ onNotify: (msg, type) => showToast(msg, type) });
initHistoryUI({
  onNotify: (msg, type) => showToast(msg, type),
  onLoadProject: (project) => applyProjectToStudio(project)
});

const BUNDLED_SAMPLE_NAMES = new Set([
  ...SAMPLE_MODEL_URLS.map((url) => url.split('/').pop().toLowerCase()),
  'sampel-produk-3d.stl'
]);

function readField(id) {
  return document.getElementById(id)?.value.trim() || '';
}

function setField(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value || '';
}

function detectRatio() {
  return studioState.ratio;
}

function notifyHistoryChanged() {
  window.dispatchEvent(new CustomEvent('studio-history-change'));
}

/** Judul/subjudul/badge: kolom form jika ada, lalu teks AI/projek yang terikat prompt, lalu nama file. */
function resolveCatalogText(prompt) {
  const bound = studioState.generatedCopy && studioState.generatedCopy.prompt === prompt
    ? studioState.generatedCopy
    : null;
  const fileTitle = studioState.fileName
    ? studioState.fileName.replace(/\.stl$/i, '').replace(/[-_]/g, ' ')
    : '';
  const badgeFields = ['badge-1', 'badge-2', 'badge-3'].map(readField);

  return {
    title: readField('product-title') || bound?.title || fileTitle || 'Projek Studio 3D',
    subtitle: readField('product-subtitle') || bound?.subtitle || '',
    badges: badgeFields.some(Boolean) ? badgeFields : (bound?.badges || ['', '', ''])
  };
}

/** Mengumpulkan seluruh konfigurasi studio saat ini menjadi satu objek projek. */
function captureProjectConfig() {
  const prompt = aiPromptInput?.value.trim() || '';
  const bound = studioState.generatedCopy && studioState.generatedCopy.prompt === prompt
    ? studioState.generatedCopy
    : null;

  return {
    fileName: studioState.fileName,
    modelSettings: {
      color: studioState.color,
      material: studioState.material,
      lighting: studioState.lighting,
      angle: studioState.angle
    },
    scenePreset: studioState.scenePreset,
    aiPrompt: prompt,
    catalogText: resolveCatalogText(prompt),
    exportConfig: {
      style: bound?.style || studioState.posterStyle,
      ratio: detectRatio()
    }
  };
}

function capture3DSnapshot() {
  if (!studioState.hasModel || typeof threeStudio.captureTransparentSnapshot !== 'function') {
    return null;
  }
  try {
    return threeStudio.captureTransparentSnapshot();
  } catch (error) {
    console.warn('[History] Snapshot 3D untuk thumbnail gagal:', error);
    return null;
  }
}

/**
 * Menyimpan satu konfigurasi ke riwayat yang tepat (akun aktif atau perangkat).
 * @returns {Promise<{ target: 'account'|'device', projectId: string }>} Tujuan dan ID projek.
 */
async function syncProjectHistory({ origin, config, thumbnailSource, thumbnailFit = 'cover', thumbnailOptions = {}, catalogEntryId = '' }) {
  const thumbnail = thumbnailSource
    ? await compressThumbnail(thumbnailSource, { fit: thumbnailFit, ...thumbnailOptions })
    : null;
  try {
    await restoreCurrentUser();
  } catch (error) {
    if (getCurrentUser()) throw error;
    console.warn('[History] Sesi server tidak tersedia; menyimpan riwayat di perangkat.', error);
  }
  const user = getCurrentUser();
  let projectId = '';

  if (user) {
    const saved = await saveUserProject(user.userId, { ...config, origin, catalogId: catalogEntryId, thumbnail });
    projectId = saved.id;
    notifyHistoryChanged();
  } else {
    let entryId = catalogEntryId;
    if (origin === 'manual') {
      const entry = saveCatalogHistory({
        fileName: config.fileName,
        title: config.catalogText.title,
        subtitle: config.catalogText.subtitle,
        badges: config.catalogText.badges.filter(Boolean),
        prompt: config.aiPrompt,
        preset: config.scenePreset,
        style: config.exportConfig.style,
        ratio: config.exportConfig.ratio,
        backgroundUrl: ''
      });
      if (!entry) throw new Error('Riwayat perangkat tidak dapat ditulis.');
      entryId = entry.id;
    }

    if (entryId) {
      attachCatalogExtras(entryId, {
        origin,
        thumbnail,
        modelSettings: config.modelSettings,
        scenePreset: config.scenePreset
      });
    }
    projectId = entryId;
    notifyHistoryChanged();
  }

  if (projectId && activeModelBuffer) {
    await saveStoredModel(projectId, studioState.fileName, activeModelBuffer);
  }
  return { target: user ? 'account' : 'device', projectId };
}

const optionValues = (nodes, key) => Array.from(nodes, (node) => node.dataset[key]).filter(Boolean);
const pickOption = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** Mengembalikan konfigurasi tersimpan ke seluruh kontrol studio. */
async function applyProjectToStudio(project) {
  const settings = project.modelSettings || null; // null: entri perangkat tanpa pengaturan 3D
  const catalog = project.catalogText || {};
  const exportCfg = project.exportConfig || {};
  const projectTitle = catalog.title || 'Tanpa Judul';

  if (settings) {
    // 1. Warna
    const targetColor = (settings.color || '#f8fafc').toLowerCase();
    studioState.color = targetColor;
    let matchedPresetColor = false;
    colorButtons.forEach((btn) => {
      const isMatch = (btn.dataset.color || '').toLowerCase() === targetColor;
      btn.classList.toggle('active', isMatch);
      if (isMatch) matchedPresetColor = true;
    });
    if (!matchedPresetColor && customColorInput && /^#[0-9a-f]{6}$/.test(targetColor)) {
      customColorInput.value = targetColor;
    }

    // 2. Bahan
    studioState.material = pickOption(settings.material, optionValues(materialButtons, 'material'), 'matte');
    materialButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.material === studioState.material);
    });

    // 3. Pencahayaan
    const lightingOptions = lightingSelect ? Array.from(lightingSelect.options, (o) => o.value) : ['studio'];
    studioState.lighting = pickOption(settings.lighting, lightingOptions, 'studio');
    if (lightingSelect) lightingSelect.value = studioState.lighting;

    // 4. Sudut kamera
    studioState.angle = pickOption(settings.angle, optionValues(angleButtons, 'angle'), 'isometric');
    setActiveAngle(studioState.angle);

  }

  // 5. Suasana AI & teks katalog
  studioState.scenePreset = project.scenePreset || 'custom';
  const presetSelect = document.getElementById('scene-preset');
  if (presetSelect && Array.from(presetSelect.options).some((o) => o.value === studioState.scenePreset)) {
    presetSelect.value = studioState.scenePreset;
  }
  if (aiPromptInput) aiPromptInput.value = project.aiPrompt || '';

  const badges = Array.isArray(catalog.badges) ? catalog.badges : [];
  setField('product-title', catalog.title);
  setField('product-subtitle', catalog.subtitle);
  setField('badge-1', badges[0]);
  setField('badge-2', badges[1]);
  setField('badge-3', badges[2]);

  // 6. Gaya & rasio ekspor
  setActivePosterStyle(pickOption(exportCfg.style, ['playful', 'clean'], 'playful'));
  const ratios = ratioButtons.length ? optionValues(ratioButtons, 'ratio') : ['1:1', '9:16'];
  studioState.ratio = pickOption(exportCfg.ratio, ratios, '1:1');
  ratioButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.ratio === studioState.ratio));

  // Teks katalog yang dimuat tetap terbawa jika projek disimpan ulang tanpa mengubah prompt.
  studioState.generatedCopy = {
    prompt: (aiPromptInput?.value || '').trim(),
    title: catalog.title || '',
    subtitle: catalog.subtitle || '',
    badges: [0, 1, 2].map((i) => badges[i] || ''),
    style: studioState.posterStyle
  };

  // 7. Model 3D: muat buffer dari IndexedDB setelah pengaturan UI diterapkan.
  const savedFile = project.fileName || '';
  let modelHint = '';
  let modelLoaded = false;
  if (modelLoadPromise) await modelLoadPromise;

  const modelNeedsLoad = !studioState.hasModel
    || (savedFile && savedFile !== studioState.fileName);
  if (modelNeedsLoad) {
    const stored = project.id ? await loadStoredModel(project.id) : null;
    const fallback = stored || (savedFile ? await loadStoredModel(savedFile) : null);
    if (fallback?.arrayBuffer) {
      modelLoaded = await loadModel(async () => {
        await threeStudio.loadSTLFile(fallback.arrayBuffer);
        return {
          fileName: fallback.fileName || savedFile,
          statusName: fallback.fileName || savedFile,
          arrayBuffer: fallback.arrayBuffer
        };
      }, fallback.fileName || savedFile);
    } else if (!studioState.hasModel && BUNDLED_SAMPLE_NAMES.has(savedFile.toLowerCase())) {
      modelLoaded = await loadModel(loadBundledSample, 'sampel 3D');
    }

    if (!modelLoaded && studioState.hasModel) {
      modelHint = ` Model aktif dipertahankan (projek memakai "${savedFile || 'model lain'}").`;
    } else if (!modelLoaded) {
      modelHint = savedFile
        ? ` Unggah file "${savedFile}" untuk melihat tampilan 3D.`
        : ' Unggah file .STL untuk melihat tampilan 3D.';
    }
  }
  if (!modelLoaded && studioState.hasModel) {
    try {
      threeStudio.setColor(studioState.color);
      threeStudio.setMaterial(studioState.material);
      threeStudio.applyLighting(studioState.lighting);
      threeStudio.controls?.target.set(0, 0, 0);
      threeStudio.setCameraPreset(studioState.angle);
    } catch (error) {
      console.warn('[History] Sebagian pengaturan 3D gagal diterapkan:', error);
    }
  }
  if (!settings) modelHint = ` Pengaturan 3D tidak tersimpan pada entri ini.${modelHint}`;

  clearSampleImage(); // gambar contoh milik projek sebelumnya tidak ikut terbawa

  closeHistoryModal();
  if (project.origin === 'poster' && project.thumbnail) {
    lastPhotoUrl = project.thumbnail;
    const resultImg = document.getElementById('preview-result-img');
    resultImg.src = lastPhotoUrl;
    resultImg.style.display = 'block';
    document.getElementById('preview-placeholder-box')?.style.setProperty('display', 'none');
    document.getElementById('preview-modal')?.classList.remove('hidden');
  }
  showToast(`Projek "${projectTitle}" dimuat ke studio.${modelHint}`, 'info');
}

saveProjectBtn?.addEventListener('click', async () => {
  if (saveProjectBtn.disabled) return;
  saveProjectBtn.disabled = true;

  try {
    const { target } = await syncProjectHistory({
      origin: 'manual',
      config: captureProjectConfig(),
      thumbnailSource: capture3DSnapshot(),
      thumbnailFit: 'contain'
    });
    showToast(
      target === 'account'
        ? 'Projek berhasil disimpan ke riwayat akun!'
        : 'Projek disimpan di perangkat ini. Masuk untuk menyimpannya ke akun.',
      'info'
    );
  } catch (error) {
    console.error('[History] Gagal menyimpan projek:', error);
    showToast('Gagal menyimpan projek ke penyimpanan browser.', 'error');
  } finally {
    saveProjectBtn.disabled = false;
  }
});

// ==========================================================================
// 11. Pintasan Keyboard (Keyboard Shortcuts)
// ==========================================================================
document.addEventListener('keydown', (e) => {
  const active = document.activeElement;
  const tag = active?.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.isContentEditable;
  if (isTyping) return;

  // Ctrl + S / Cmd + S -> Simpan Projek
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveProjectBtn?.click();
    return;
  }

  // Jangan jalankan pintasan satu tombol jika modifier ditekan atau ada modal terbuka
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const authModalOpen = !document.getElementById('auth-modal')?.classList.contains('hidden');
  const historyOpen = !historyModal?.classList.contains('hidden');
  const previewOpen = !previewModal?.classList.contains('hidden');
  if (authModalOpen || historyOpen || previewOpen) return;

  // R -> Reset Kamera
  if (e.key.toLowerCase() === 'r') {
    e.preventDefault();
    resetCameraBtn?.click();
    return;
  }

  // Space -> Toggle Auto-Rotate
  if (e.code === 'Space') {
    e.preventDefault();
    setAutoRotate(!autoRotateEnabled);
  }
});