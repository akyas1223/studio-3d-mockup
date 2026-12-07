import * as THREE from 'three';
import { ThreeStudio } from './three-studio.js';
import { downloadPosterPNG, generatePoster } from './poster-maker.js';
import {
  deleteUserProject,
  getCurrentUser,
  getUserProjects,
  saveUserProject
} from './auth-storage.js';
import { initAuthUI, openAuthModal } from './auth-ui.js';
import {
  analyzePromptWithGemini,
  clearGeminiApiKey,
  generateProductCopywriting,
  generateSceneSuggestion,
  getGeminiApiKey,
  setGeminiApiKey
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
  ratio: '1:1'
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

function setStatusText(text) {
  if (fileNameDisplay) fileNameDisplay.textContent = text;
}

function setModelControlsDisabled(disabled) {
  if (stlInput) stlInput.disabled = disabled;
  if (sampleBtn) sampleBtn.disabled = disabled;
  if (sampleModelSelect) sampleModelSelect.disabled = disabled;
}

async function loadModel(task, pendingName) {
  if (isLoadingModel) return;
  isLoadingModel = true;
  setModelControlsDisabled(true);
  setStatusText(`Memuat: ${pendingName}`);

  try {
    const { fileName, statusName = fileName } = await task();

    studioState.hasModel = true;
    studioState.fileName = fileName;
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
  } catch (error) {
    console.error('[3D Engine] Gagal memuat model:', error);
    setStatusText(modelStatusText);
    showToast(error?.message || 'Gagal memuat model 3D.', 'error');
  } finally {
    isLoadingModel = false;
    setModelControlsDisabled(false);
    if (sampleModelSelect) sampleModelSelect.value = '';
  }
}

const isStlFile = (file) => file && /\.stl$/i.test(file.name);

function loadUserFile(file) {
  if (!file) return;
  if (!isStlFile(file)) {
    showToast(`"${file.name}" bukan file .STL. Pilih file berformat .STL.`, 'warning');
    return;
  }
  loadModel(async () => {
    await threeStudio.loadSTLFile(file);
    return { fileName: file.name };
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
      const blob = await response.blob();
      const name = url.split('/').pop();
      const stlFile = new File([blob], name, { type: 'application/octet-stream' });
      await threeStudio.loadSTLFile(stlFile);
      return { fileName: name, statusName: 'Sampel 3D' };
    } catch (error) {
      // Lanjut ke sumber berikutnya
    }
  }

  const fallbackFile = createProceduralSampleFile();
  await threeStudio.loadSTLFile(fallbackFile);
  return { fileName: fallbackFile.name, statusName: 'Sampel 3D' };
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
    await threeStudio.loadSTLFromURL(url);
    return { fileName, statusName: `Sampel: ${label}` };
  }, label);
});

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

// 9. Tombol Generate Foto Produk (Gemini 2.5 Flash Free Tier + Studio HD)
const generateBtn = document.getElementById('generate-btn');
const generateButtonLabel = generateBtn?.textContent || 'Generate Foto Produk (.PNG)';
generateBtn?.addEventListener('click', async () => {
  if (!studioState.hasModel) {
    showToast('Muat model 3D terlebih dahulu.', 'warning');
    return;
  }

  const geminiApiKey = getGeminiApiKey();
  if (!geminiApiKey) {
    showToast('Masukkan Google Gemini API Key terlebih dahulu sebelum membuat foto.', 'warning');
    openGeminiKeyModal();
    return;
  }

  const prompt = aiPromptInput?.value.trim() || '';
  if (!prompt) {
    showToast('Tulis prompt foto produk terlebih dahulu sebelum membuat.', 'warning');
    document.querySelector('.tab-btn[data-tab="tab-catalog"]')?.click();
    setTimeout(() => aiPromptInput?.focus(), 40);
    return;
  }

  const detectedRatio = /\b(9:16|story|vertikal|portrait)\b/i.test(prompt) ? '9:16' : studioState.ratio;

  generateBtn.disabled = true;
  generateBtn.textContent = geminiApiKey ? 'Menyusun Studio AI...' : 'Membuat Foto...';
  const wasAutoRotating = autoRotateEnabled;
  if (wasAutoRotating && threeStudio.controls) threeStudio.controls.autoRotate = false;

  try {
    const analyzed = await analyzePromptWithGemini({
      apiKey: geminiApiKey,
      prompt,
      fileName: studioState.fileName
    });

    const payload = {
      fileName: studioState.fileName,
      modelSettings: {
        color: studioState.color,
        material: studioState.material,
        lighting: studioState.lighting,
        angle: studioState.angle
      },
      aiPrompt: prompt,
      sceneType: analyzed.sceneType,
      catalogText: {
        title: analyzed.title,
        subtitle: analyzed.subtitle,
        badges: []
      },
      exportConfig: {
        style: analyzed.style || studioState.posterStyle,
        ratio: detectedRatio
      }
    };

    await generatePoster(payload);
    showToast('Foto produk berhasil dibuat!', 'info');
  } catch (error) {
    console.error('[Poster Engine] Gagal membuat poster.', error);
    showToast(error?.message || 'Gagal membuat foto produk.', 'error');
  } finally {
    if (wasAutoRotating && threeStudio.controls) threeStudio.controls.autoRotate = true;
    generateBtn.disabled = false;
    generateBtn.textContent = generateButtonLabel;
  }
});

document.getElementById('download-png-btn')?.addEventListener('click', () => {
  if (!aiPromptInput?.value.trim()) {
    showToast('Tulis prompt foto produk terlebih dahulu sebelum mengunduh.', 'warning');
    return;
  }
  try {
    downloadPosterPNG();
  } catch (error) {
    console.error('[Poster Engine] Gagal mengunduh poster.', error);
    showToast(error?.message || 'Gagal mengunduh PNG.', 'error');
  }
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
// 10. Autentikasi, Simpan Projek & Riwayat Projek per Akun
// ==========================================================================
const historyModal = document.getElementById('history-modal');
const historyListEl = document.getElementById('history-list');
const historyBtn = document.getElementById('history-btn');
const closeHistoryBtn = document.getElementById('close-history-btn');
const saveProjectBtn = document.getElementById('save-project-btn');

initAuthUI({
  onNotify: (msg, type) => showToast(msg, type),
  onAuthChange: (user) => {
    if (!user && historyModal && !historyModal.classList.contains('hidden')) {
      historyModal.classList.add('hidden');
    }
  }
});

async function createSmallThumbnail() {
  if (!studioState.hasModel || typeof threeStudio.captureTransparentSnapshot !== 'function') {
    return null;
  }
  try {
    const dataUrl = threeStudio.captureTransparentSnapshot();
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const size = 140;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

function formatSavedDate(isoString) {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(isoString));
  } catch {
    return isoString || '';
  }
}

function applyProjectToStudio(project) {
  const settings = project.modelSettings || {};
  const catalog = project.catalogText || {};
  const exportCfg = project.exportConfig || {};

  // 1. Warna
  const targetColor = (settings.color || '#f8fafc').toLowerCase();
  studioState.color = targetColor;
  let matchedPresetColor = false;
  colorButtons.forEach((btn) => {
    const isMatch = (btn.dataset.color || '').toLowerCase() === targetColor;
    btn.classList.toggle('active', isMatch);
    if (isMatch) matchedPresetColor = true;
  });
  if (!matchedPresetColor && customColorInput) {
    customColorInput.value = targetColor;
  }
  threeStudio.setColor(studioState.color);

  // 2. Bahan
  const targetMaterial = settings.material || 'matte';
  studioState.material = targetMaterial;
  materialButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.material === targetMaterial);
  });
  threeStudio.setMaterial(studioState.material);

  // 3. Pencahayaan
  const targetLighting = settings.lighting || 'studio';
  studioState.lighting = targetLighting;
  if (lightingSelect) lightingSelect.value = targetLighting;
  threeStudio.applyLighting(studioState.lighting);

  // 4. Sudut Kamera
  const targetAngle = settings.angle || 'isometric';
  setActiveAngle(targetAngle);
  threeStudio.setCameraPreset(targetAngle);

  // 5. Suasana AI & Teks Katalog
  studioState.scenePreset = project.scenePreset || 'custom';
  if (aiPromptInput) aiPromptInput.value = project.aiPrompt || '';

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };
  setVal('product-title', catalog.title);
  setVal('product-subtitle', catalog.subtitle);
  const badges = Array.isArray(catalog.badges) ? catalog.badges : [];
  setVal('badge-1', badges[0]);
  setVal('badge-2', badges[1]);
  setVal('badge-3', badges[2]);

  // 6. Gaya & Rasio Ekspor
  const targetStyle = exportCfg.style || 'playful';
  studioState.posterStyle = targetStyle;
  styleButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.style === targetStyle));

  const targetRatio = exportCfg.ratio || '1:1';
  studioState.ratio = targetRatio;
  ratioButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.ratio === targetRatio));

  historyModal?.classList.add('hidden');
  if (studioState.hasModel) {
    showToast(`Projek "${catalog.title || 'Tanpa Judul'}" dimuat ke studio.`, 'info');
  } else {
    showToast(`Pengaturan "${catalog.title || 'Tanpa Judul'}" dimuat. Unggah file .STL jika belum ada model.`, 'info');
  }
}

function renderHistoryList() {
  if (!historyListEl) return;
  const user = getCurrentUser();
  if (!user) return;

  const projects = getUserProjects(user.userId);
  historyListEl.innerHTML = '';

  if (projects.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = 'Belum ada projek tersimpan. Atur model 3D atau teks katalog Anda lalu klik "Simpan Projek".';
    historyListEl.appendChild(empty);
    return;
  }

  projects.forEach((project) => {
    const card = document.createElement('div');
    card.className = 'history-card';

    const thumb = document.createElement('div');
    thumb.className = 'history-thumb';
    if (project.thumbnail) {
      const img = document.createElement('img');
      img.src = project.thumbnail;
      img.alt = project.catalogText?.title || 'Thumbnail projek';
      thumb.appendChild(img);
    } else {
      const swatch = document.createElement('span');
      swatch.className = 'history-thumb-swatch';
      swatch.style.background = project.modelSettings?.color || '#f8fafc';
      thumb.appendChild(swatch);
    }

    const info = document.createElement('div');
    info.className = 'history-info';

    const title = document.createElement('div');
    title.className = 'history-title';
    title.textContent = project.catalogText?.title || 'Projek Tanpa Judul';

    const meta = document.createElement('div');
    meta.className = 'history-meta';
    const fileLabel = project.fileName || 'Belum ada file .STL';
    meta.textContent = `${fileLabel} • ${formatSavedDate(project.savedAt)}`;

    const badges = document.createElement('div');
    badges.className = 'history-badges';

    const colorBadge = document.createElement('span');
    colorBadge.className = 'history-badge';
    const dot = document.createElement('span');
    dot.className = 'history-color-dot';
    dot.style.background = project.modelSettings?.color || '#f8fafc';
    colorBadge.appendChild(dot);
    colorBadge.appendChild(document.createTextNode(project.modelSettings?.material || 'matte'));

    const ratioBadge = document.createElement('span');
    ratioBadge.className = 'history-badge';
    ratioBadge.textContent = project.exportConfig?.ratio || '1:1';

    badges.appendChild(colorBadge);
    badges.appendChild(ratioBadge);

    info.appendChild(title);
    info.appendChild(meta);
    info.appendChild(badges);

    const actions = document.createElement('div');
    actions.className = 'history-actions';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'history-load-btn';
    loadBtn.textContent = 'Muat ke Studio';
    loadBtn.addEventListener('click', () => applyProjectToStudio(project));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'history-delete-btn';
    delBtn.textContent = 'Hapus';
    delBtn.addEventListener('click', () => {
      deleteUserProject(user.userId, project.id);
      renderHistoryList();
      showToast('Projek dihapus dari riwayat.', 'info');
    });

    actions.appendChild(loadBtn);
    actions.appendChild(delBtn);

    card.appendChild(thumb);
    card.appendChild(info);
    card.appendChild(actions);
    historyListEl.appendChild(card);
  });
}

saveProjectBtn?.addEventListener('click', async () => {
  const user = getCurrentUser();
  if (!user) {
    showToast('Masuk terlebih dahulu untuk menyimpan riwayat projek.', 'warning');
    openAuthModal('login');
    return;
  }

  const title = document.getElementById('product-title')?.value.trim() || '';
  const fallbackTitle = studioState.fileName
    ? studioState.fileName.replace(/\.stl$/i, '').replace(/[-_]/g, ' ')
    : 'Projek Studio 3D';

  const thumbnail = await createSmallThumbnail();
  try {
    saveUserProject(user.userId, {
      fileName: studioState.fileName,
      modelSettings: {
        color: studioState.color,
        material: studioState.material,
        lighting: studioState.lighting,
        angle: studioState.angle
      },
      scenePreset: studioState.scenePreset,
      aiPrompt: aiPromptInput?.value.trim() || '',
      catalogText: {
        title: title || fallbackTitle,
        subtitle: document.getElementById('product-subtitle')?.value.trim() || '',
        badges: [
          document.getElementById('badge-1')?.value.trim() || '',
          document.getElementById('badge-2')?.value.trim() || '',
          document.getElementById('badge-3')?.value.trim() || ''
        ]
      },
      exportConfig: {
        style: studioState.posterStyle,
        ratio: studioState.ratio
      },
      thumbnail
    });
    showToast('Projek berhasil disimpan ke riwayat!', 'info');
  } catch (error) {
    console.error('[AuthStorage] Gagal menyimpan projek:', error);
    showToast('Gagal menyimpan projek ke penyimpanan browser.', 'error');
  }
});

historyBtn?.addEventListener('click', () => {
  const user = getCurrentUser();
  if (!user) {
    showToast('Masuk terlebih dahulu untuk melihat riwayat projek.', 'warning');
    openAuthModal('login');
    return;
  }
  renderHistoryList();
  historyModal?.classList.remove('hidden');
});

closeHistoryBtn?.addEventListener('click', () => {
  historyModal?.classList.add('hidden');
});

historyModal?.addEventListener('click', (e) => {
  if (e.target === historyModal) historyModal.classList.add('hidden');
});

// ==========================================================================
// 11. Pengaturan Google Gemini API Key
// ==========================================================================
const geminiKeyModal = document.getElementById('gemini-key-modal');
const geminiKeyBtn = document.getElementById('gemini-key-btn');
const closeGeminiKeyBtn = document.getElementById('close-gemini-key-btn');
const geminiKeyForm = document.getElementById('gemini-key-form');
const geminiKeyInput = document.getElementById('gemini-key-input');
const clearGeminiKeyBtn = document.getElementById('clear-gemini-key-btn');
const geminiKeyDot = document.getElementById('gemini-key-dot');

function updateGeminiKeyIndicator() {
  const hasKey = Boolean(getGeminiApiKey());
  geminiKeyDot?.classList.toggle('ready', hasKey);
}

function openGeminiKeyModal() {
  if (!geminiKeyModal) return;
  if (geminiKeyInput) geminiKeyInput.value = getGeminiApiKey();
  geminiKeyModal.classList.remove('hidden');
  setTimeout(() => geminiKeyInput?.focus(), 40);
}

function closeGeminiKeyModal() {
  geminiKeyModal?.classList.add('hidden');
}

updateGeminiKeyIndicator();
geminiKeyBtn?.addEventListener('click', openGeminiKeyModal);
closeGeminiKeyBtn?.addEventListener('click', closeGeminiKeyModal);
geminiKeyModal?.addEventListener('click', (e) => {
  if (e.target === geminiKeyModal) closeGeminiKeyModal();
});

geminiKeyForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const key = geminiKeyInput?.value.trim() || '';
  if (!key) {
    showToast('Masukkan Gemini API Key yang valid.', 'warning');
    return;
  }
  setGeminiApiKey(key);
  updateGeminiKeyIndicator();
  closeGeminiKeyModal();
  showToast('Gemini API Key berhasil disimpan!', 'info');
});

clearGeminiKeyBtn?.addEventListener('click', () => {
  clearGeminiApiKey();
  if (geminiKeyInput) geminiKeyInput.value = '';
  updateGeminiKeyIndicator();
  showToast('Gemini API Key dihapus.', 'info');
});

// ==========================================================================
// 12. Pintasan Keyboard (Keyboard Shortcuts)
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