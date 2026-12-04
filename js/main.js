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

const promptTemplates = {
  'cozy-wood': 'Product photography placed on a warm rustic wooden slice coaster, soft cozy knitted blanket background, warm golden bokeh fairy lights, shallow depth of field, commercial studio lighting, 8k resolution.',
  'festive-gift': 'Commercial product showcase on soft plush fabric, festive gift box and warm twinkling lights blurred in background, cheerful cozy atmosphere, crisp product focus, high detail.',
  'minimal-pastel': 'Clean minimalist e-commerce product photography on a soft pastel podium, gentle natural window sunlight with soft shadows, modern aesthetic studio background.',
  'desk-setup': 'Sleek modern desk setup background with mechanical keyboard blurred in distance, subtle ambient LED accent light, sharp focus on the 3D printed product.'
};

// Helper: Toast Notification Liquid Glass
export function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  }, 3000);
}

// 0. Navigasi Tab Panel Kanan
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    tabButtons.forEach(b => b.classList.remove('active'));
    tabContents.forEach(c => c.classList.remove('active'));

    btn.classList.add('active');
    const target = document.getElementById(btn.dataset.tab);
    if (target) target.classList.add('active');
  });
});

// 1. Upload File .STL
const stlInput = document.getElementById('stl-upload');
const fileNameDisplay = document.getElementById('file-name');
const emptyState = document.getElementById('canvas-empty-state');

stlInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  studioState.hasModel = true;
  studioState.fileName = file.name;
  fileNameDisplay.textContent = `Aktif: ${file.name}`;
  if (emptyState) emptyState.classList.add('hidden');

  const cleanTitle = file.name.replace(/\.stl$/i, '').replace(/[-_]/g, ' ');
  document.getElementById('product-title').value = cleanTitle;

  showToast(`Model "${file.name}" siap dipratinjau`);
});

// 2. Pilihan Warna Filamen (Preset & Custom Color Picker)
const colorButtons = document.querySelectorAll('.color-btn');
const customColorInput = document.getElementById('custom-color-input');

colorButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    colorButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.color = btn.dataset.color;
  });
});

if (customColorInput) {
  customColorInput.addEventListener('input', (e) => {
    colorButtons.forEach(b => b.classList.remove('active'));
    studioState.color = e.target.value;
  });
}

// 3. Pilihan Jenis Bahan (Matte, Glossy, Metallic)
const materialButtons = document.querySelectorAll('#material-options .option-btn');
materialButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    materialButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.material = btn.dataset.material;
  });
});

// 4. Pilihan Pencahayaan Studio
const lightingSelect = document.getElementById('lighting-select');
lightingSelect.addEventListener('change', (e) => {
  studioState.lighting = e.target.value;
});

// 5. Pilihan Sudut Kamera
const angleButtons = document.querySelectorAll('#angle-options .option-btn');
angleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    angleButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.angle = btn.dataset.angle;
  });
});

// 6. Pilihan Preset Suasana AI & Tombol Saran Prompt
const sceneSelect = document.getElementById('scene-preset');
const aiPromptInput = document.getElementById('ai-prompt');
const aiSuggestBtn = document.getElementById('ai-suggest-btn');

sceneSelect.addEventListener('change', (e) => {
  studioState.scenePreset = e.target.value;
  aiPromptInput.value = promptTemplates[studioState.scenePreset] || '';
});

aiSuggestBtn.addEventListener('click', () => {
  if (!studioState.hasModel) {
    showToast('Unggah file model 3D (.STL) terlebih dahulu pada Tab 1.');
    return;
  }

  const keys = Object.keys(promptTemplates);
  const randomKey = keys[Math.floor(Math.random() * keys.length)];
  sceneSelect.value = randomKey;
  aiPromptInput.value = promptTemplates[randomKey];
  showToast('Saran suasana foto AI berhasil diterapkan');
});

// 7. Tombol AI Copywriter Otomatis
const aiCopywriteBtn = document.getElementById('ai-copywrite-btn');
aiCopywriteBtn.addEventListener('click', () => {
  if (!studioState.hasModel) {
    showToast('Unggah file model 3D (.STL) terlebih dahulu sebelum membuat teks AI.');
    return;
  }

  const cleanTitle = studioState.fileName.replace(/\.stl$/i, '').replace(/[-_]/g, ' ');
  document.getElementById('product-title').value = cleanTitle;
  document.getElementById('product-subtitle').value = 'Small Gift, Big Happiness';
  document.getElementById('badge-1').value = 'Perfect Gift';
  document.getElementById('badge-2').value = 'Lightweight & Portable';
  document.getElementById('badge-3').value = 'Precision 3D Print';
  showToast('Judul dan 3 stiker keunggulan berhasil dibuat');
});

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

// 9. Tombol Generate Foto Produk AI & Preview Modal
const generateBtn = document.getElementById('generate-btn');
const loadingOverlay = document.getElementById('studio-loading-overlay');
const loadingText = document.getElementById('loading-status-text');
const previewModal = document.getElementById('preview-modal');
const previewSummary = document.getElementById('preview-summary-text');

generateBtn.addEventListener('click', () => {
  if (!studioState.hasModel) {
    showToast('Model 3D belum diunggah! Pilih file .STL pada Tab 1.');
    return;
  }

  const title = document.getElementById('product-title').value.trim();
  const prompt = aiPromptInput.value.trim();

  if (!prompt || !title) {
    showToast('Lengkapi AI Scene Prompt dan Judul Produk pada Tab 3.');
    return;
  }

  loadingOverlay.classList.remove('hidden');
  loadingText.textContent = 'Mengambil tangkapan sudut objek 3D...';

  setTimeout(() => {
    loadingText.textContent = 'Menyusun latar belakang & tipografi katalog...';
  }, 700);

  setTimeout(() => {
    loadingOverlay.classList.add('hidden');
    previewSummary.innerHTML = `<strong>${title}</strong><br>Rasio: ${studioState.ratio} • Gaya: ${studioState.posterStyle}<br><small>Kanvas hasil render dari modul Anggota 2 akan tampil di area ini.</small>`;
    previewModal.classList.remove('hidden');
  }, 1400);
});

// Kontrol Modal Pratinjau
document.getElementById('close-modal-btn')?.addEventListener('click', () => {
  previewModal.classList.add('hidden');
});

document.getElementById('edit-again-btn')?.addEventListener('click', () => {
  previewModal.classList.add('hidden');
});

document.getElementById('download-png-btn')?.addEventListener('click', () => {
  showToast('Mengunduh file katalog PNG...');
});