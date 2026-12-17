// Gambar contoh poster: satu foto acuan gaya, disimpan di localStorage.
const KEY = 'poster_sample_image';
const MAX_SIDE = 400;
let sample = '';
try { sample = localStorage.getItem(KEY) || ''; } catch { /* abaikan */ }

export const getSampleImage = () => sample;

/** Dipanggil saat projek lain dimuat: gambar contoh tidak dibawa ke projek baru. */
export function clearSampleImage() {
  sample = '';
  try { localStorage.removeItem(KEY); } catch { /* abaikan */ }
  window.dispatchEvent(new Event('poster-sample-change'));
}

// Muat dalam kotak 400x400 tanpa mengubah proporsi, simpan sebagai JPEG base64.
export function compressReference(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
      reject(new Error('Pilih gambar PNG, JPG, atau WebP (maksimal 8 MB).'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar tidak bisa dibaca.')); };
    img.src = url;
  });
}

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  children.forEach((c) => node.append(c));
  return node;
}

function init() {
  const slot = document.getElementById('ai-memory-slot');
  if (!slot || slot.dataset.ready) return;
  slot.dataset.ready = '1';
  slot.classList.add('control-group');

  const thumb = el('img', { className: 'aim-thumb', alt: 'Gambar contoh terpilih' });
  const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true });
  const pick = el('button', { type: 'button', className: 'aim-btn', textContent: 'Pilih gambar contoh' });
  const remove = el('button', { type: 'button', className: 'aim-btn aim-danger', textContent: 'Lepas' });
  const error = el('p', { className: 'aim-error' });
  slot.append(
    el('span', { className: 'group-title', textContent: 'Gambar contoh poster' }),
    el('div', { className: 'aim-row' }, [thumb, pick]),
    el('div', { className: 'aim-actions' }, [remove]),
    error, file
  );

  const render = () => {
    thumb.hidden = !sample;
    if (sample) thumb.src = sample;
    remove.disabled = !sample;
  };
  const set = (value) => {
    sample = value;
    try { localStorage.setItem(KEY, value); } catch { /* tetap dipakai sampai halaman ditutup */ }
    render();
  };
  pick.addEventListener('click', () => file.click());
  remove.addEventListener('click', () => set(''));
  file.addEventListener('change', async () => {
    error.textContent = '';
    try { set(await compressReference(file.files[0])); } catch (err) { error.textContent = err.message; }
    file.value = '';
  });
  window.addEventListener('poster-sample-change', render);
  render();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
