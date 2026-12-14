// Foto produk lewat api/generate.php (Cloudflare Workers AI).
import { loadImage } from './poster-maker.js';
import { getActiveMemory } from './ai-memory.js';

const MAX_REF = 511; // gambar acuan harus lebih kecil dari 512x512
const SIZES = { '1:1': [1024, 1024], '9:16': [720, 1280] };

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Perkecil tanpa mengubah proporsi; latar terang agar area transparan tidak jadi hitam.
async function shrinkSnapshot(image) {
  const scale = Math.min(1, MAX_REF / Math.max(image.width, image.height));
  const canvas = makeCanvas(Math.floor(image.width * scale), Math.floor(image.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => (blob ? resolve(blob) : reject(new Error('Potret model gagal diproses.'))), 'image/png'));
}

// Kotak piksel yang benar-benar berisi produk.
function productBounds(image) {
  const canvas = makeCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (data[(y * canvas.width + x) * 4 + 3] > 16) {
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) throw new Error('Model tidak terlihat. Atur ulang kamera lalu coba lagi.');
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function drawShadow(ctx, x, y, radius, flatness, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, flatness);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, `rgba(0,0,0,${alpha})`);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

// Mode "Bentuk asli": piksel potret STL ditempel apa adanya, hanya diskalakan seragam.
function placeProduct(ctx, snapshot, width, height, angle) {
  const box = productBounds(snapshot);
  const scale = Math.min((width * 0.68) / box.width, (height * 0.52) / box.height);
  const w = box.width * scale;
  const h = box.height * scale;
  const x = (width - w) / 2;
  const topView = angle === 'top';
  const y = topView ? (height - h) / 2 : height * 0.82 - h;
  if (topView) {
    drawShadow(ctx, width / 2 + w * 0.04, y + h / 2 + h * 0.06, w * 0.75, h / w, 0.35);
  } else {
    drawShadow(ctx, width / 2, y + h * 0.96, w * 0.72, 0.22, 0.3);
    drawShadow(ctx, width / 2, y + h * 0.97, w * 0.45, 0.14, 0.45);
  }
  ctx.drawImage(snapshot, box.x, box.y, box.width, box.height, x, y, w, h);
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    throw new Error('Server PHP tidak merespons dengan benar. Jalankan lewat "php -S localhost:8000 router.php", bukan Live Server.');
  }
}

export async function createProductPhoto({ studio, mode, ratio, angle, prompt, onStatus }) {
  const [width, height] = SIZES[ratio] || SIZES['1:1'];
  onStatus('Memotret posisi model...');
  const snapshot = await loadImage(studio.captureTransparentSnapshot({ aspectRatio: width / height }));

  const form = new FormData();
  form.append('mode', mode);
  form.append('ratio', ratio);
  form.append('angle', angle);
  form.append('prompt', prompt);
  const memory = getActiveMemory();
  if (memory) {
    form.append('memory_prompt', memory.stylePrompt || '');
    if (mode === 'ai' && memory.referenceImage) form.append('reference_image', memory.referenceImage);
  }
  if (mode === 'ai') form.append('image', await shrinkSnapshot(snapshot), 'model.png');

  onStatus(mode === 'ai' ? 'AI sedang membuat foto...' : 'AI sedang membuat latar...');
  let response;
  try {
    response = await fetch('api/generate.php', { method: 'POST', headers: { 'X-Studio': '1' }, body: form });
  } catch {
    throw new Error('Tidak bisa menghubungi server. Periksa koneksi Anda.');
  }
  const result = await readJson(response);
  if (!result.ok) throw Object.assign(new Error(result.error), { code: result.code });

  onStatus('Menyusun hasil...');
  const output = await loadImage(result.image);
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(output, 0, 0, width, height);
  if (mode === 'asli') placeProduct(ctx, snapshot, width, height, angle);
  return { canvas, remaining: result.remaining };
}
