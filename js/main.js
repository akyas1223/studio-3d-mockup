import { ThreeStudio } from './three-studio.js';
import { downloadPosterPNG, generatePoster } from './poster-maker.js';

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

// 1. Upload File .STL
const stlInput = document.getElementById('stl-upload');
const sampleModelSelect = document.getElementById('sample-model');
const fileNameDisplay = document.getElementById('file-name');

async function loadModel(source, fileName, statusName = fileName) {
  stlInput.disabled = true;
  if (sampleModelSelect) sampleModelSelect.disabled = true;
  fileNameDisplay.textContent = `Memuat: ${statusName}`;

  try {
    if (typeof source === 'string') {
      await threeStudio.loadSTLFromURL(source);
    } else {
      await threeStudio.loadSTLFile(source);
    }

    studioState.hasModel = true;
    studioState.fileName = fileName;
    fileNameDisplay.textContent = `Aktif: ${statusName}`;
    document.getElementById('canvas-empty-state')?.classList.add('hidden');

    const cleanTitle = fileName.replace(/\.stl$/i, '').replace(/[-_]/g, ' ');
    document.getElementById('product-title').value = cleanTitle;
    threeStudio.setColor(studioState.color);
    threeStudio.setMaterial(studioState.material);
    threeStudio.applyLighting(studioState.lighting);
    threeStudio.setCameraPreset(studioState.angle);
  } catch (error) {
    fileNameDisplay.textContent = `Gagal memuat: ${statusName}`;
    alert(error.message);
  } finally {
    stlInput.disabled = false;
    if (sampleModelSelect) sampleModelSelect.disabled = false;
    stlInput.value = '';
    if (typeof source === 'string' && sampleModelSelect) sampleModelSelect.value = '';
  }
}

stlInput.addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (sampleModelSelect) sampleModelSelect.value = '';
  console.log('[UI -> 3D Engine] Memuat file STL:', file.name);
  loadModel(file, file.name);
});

if (sampleModelSelect) {
  sampleModelSelect.addEventListener('change', () => {
    const url = sampleModelSelect.value;
    if (!url) return;

    const option = sampleModelSelect.selectedOptions[0];
    const fileName = option.dataset.modelName || url.split('/').pop();
    console.log('[UI -> 3D Engine] Memuat model sampel:', url);
    loadModel(url, fileName, `Sampel: ${option.textContent.trim()}`);
  });
}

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
lightingSelect.addEventListener('change', (e) => {
  studioState.lighting = e.target.value;
  threeStudio.applyLighting(studioState.lighting);
});

// 5. Pilihan Sudut Kamera
const angleButtons = document.querySelectorAll('#angle-options .option-btn');
angleButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    angleButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.angle = btn.dataset.angle;
    threeStudio.setCameraPreset(studioState.angle);
  });
});

// 6. Pilihan Preset Suasana AI & Tombol Saran Prompt
const sceneSelect = document.getElementById('scene-preset');
const aiPromptInput = document.getElementById('ai-prompt');
const aiSuggestBtn = document.getElementById('ai-suggest-btn');

sceneSelect.addEventListener('change', (e) => {
  studioState.scenePreset = e.target.value;
  if (promptTemplates[studioState.scenePreset]) {
    aiPromptInput.value = promptTemplates[studioState.scenePreset];
  } else {
    aiPromptInput.value = '';
  }
});

aiSuggestBtn.addEventListener('click', () => {
  if (!studioState.hasModel) {
    alert('Silakan unggah file model 3D (.STL) terlebih dahulu agar AI dapat menyesuaikan saran suasana produk.');
    return;
  }

  const keys = Object.keys(promptTemplates);
  const randomKey = keys[Math.floor(Math.random() * keys.length)];
  sceneSelect.value = randomKey;
  aiPromptInput.value = promptTemplates[randomKey];
});

// 7. Tombol AI Copywriter Otomatis untuk Judul & Stiker Keunggulan
const aiCopywriteBtn = document.getElementById('ai-copywrite-btn');
aiCopywriteBtn.addEventListener('click', () => {
  if (!studioState.hasModel) {
    alert('Silakan unggah file model 3D (.STL) terlebih dahulu sebelum membuat teks promosi AI.');
    return;
  }

  const cleanTitle = studioState.fileName.replace(/\.stl$/i, '').replace(/[-_]/g, ' ');
  document.getElementById('product-title').value = cleanTitle;
  document.getElementById('product-subtitle').value = 'Small Gift, Big Happiness';
  document.getElementById('badge-1').value = 'Perfect Gift';
  document.getElementById('badge-2').value = 'Lightweight & Portable';
  document.getElementById('badge-3').value = 'Precision 3D Print';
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

// 9. Tombol Generate Foto Produk AI
const generateBtn = document.getElementById('generate-btn');
const generateButtonLabel = generateBtn.textContent;
generateBtn.addEventListener('click', async () => {
  if (!studioState.hasModel) {
    alert('Model 3D belum diunggah! Silakan pilih file .STL pada langkah 1 terlebih dahulu.');
    return;
  }

  const title = document.getElementById('product-title').value.trim();
  const prompt = aiPromptInput.value.trim();

  if (!title) {
    alert('Mohon isi Judul Produk sebelum membuat poster.');
    return;
  }

  const payload = {
    fileName: studioState.fileName,
    modelSettings: {
      color: studioState.color,
      material: studioState.material,
      lighting: studioState.lighting,
      angle: studioState.angle
    },
    aiPrompt: prompt,
    catalogText: {
      title: title,
      subtitle: document.getElementById('product-subtitle').value,
      badges: [
        document.getElementById('badge-1').value,
        document.getElementById('badge-2').value,
        document.getElementById('badge-3').value
      ]
    },
    exportConfig: {
      style: studioState.posterStyle,
      ratio: studioState.ratio
    }
  };

  console.log('[UI -> AI & Poster Engine] Mengirim data render:', payload);
  generateBtn.disabled = true;
  generateBtn.textContent = 'Membuat Poster...';
  try {
    await generatePoster(payload);
  } catch (error) {
    console.error('[Poster Engine] Gagal membuat poster.', error);
    alert(error.message);
  } finally {
    generateBtn.disabled = false;
    generateBtn.textContent = generateButtonLabel;
  }
});

document.getElementById('download-png-btn').addEventListener('click', () => {
  try {
    downloadPosterPNG();
  } catch (error) {
    console.error('[Poster Engine] Gagal mengunduh poster.', error);
    alert(error.message);
  }
});

const previewModal = document.getElementById('preview-modal');
document.getElementById('close-modal-btn').addEventListener('click', () => {
  previewModal.classList.add('hidden');
});
document.getElementById('edit-again-btn').addEventListener('click', () => {
  previewModal.classList.add('hidden');
});

// Navigasi 3 Tab Panel Kanan (UI Polish)
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab)?.classList.add('active');
  });
});
