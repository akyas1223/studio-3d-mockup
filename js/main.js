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

// 1. Upload File .STL
const stlInput = document.getElementById('stl-upload');
const fileNameDisplay = document.getElementById('file-name');

stlInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  studioState.hasModel = true;
  studioState.fileName = file.name;
  fileNameDisplay.textContent = `Aktif: ${file.name}`;

  // Otomatis isi judul awal dari nama file tanpa ekstensi .stl
  const cleanTitle = file.name.replace(/\.stl$/i, '').replace(/[-_]/g, ' ');
  document.getElementById('product-title').value = cleanTitle;

  console.log('[UI -> 3D Engine] Memuat file STL:', file.name);
});

// 2. Pilihan Warna Filamen
const colorButtons = document.querySelectorAll('.color-btn');
colorButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    colorButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    studioState.color = btn.dataset.color;
  });
});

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
generateBtn.addEventListener('click', () => {
  if (!studioState.hasModel) {
    alert('Model 3D belum diunggah! Silakan pilih file .STL pada langkah 1 terlebih dahulu.');
    return;
  }

  const title = document.getElementById('product-title').value.trim();
  const prompt = aiPromptInput.value.trim();

  if (!prompt || !title) {
    alert('Mohon isi AI Scene Prompt dan Judul Produk (atau gunakan tombol Saran AI & Buat Teks AI).');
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
  alert(`Memproses foto produk AI untuk "${title}" (${studioState.ratio}). Siap disambungkan ke modul Anggota 2.`);
});