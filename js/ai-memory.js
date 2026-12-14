// AI Memory: preset referensi produk (foto master + aturan gaya), disimpan di localStorage.
const KEY = 'ai_product_memories';
const ACTIVE_KEY = 'ai_active_memory';
const MAX_SIDE = 400;
const MAX_ITEMS = 12;

const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
let activeId = '';
try { activeId = localStorage.getItem(ACTIVE_KEY) || ''; } catch { /* abaikan */ }

export function getActiveMemory() {
  return read().find((m) => m.id === activeId) || null;
}

function setActive(id) {
  activeId = id;
  try { localStorage.setItem(ACTIVE_KEY, id); } catch { /* abaikan */ }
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

  const thumb = el('img', { className: 'aim-thumb', alt: '', hidden: true });
  const select = el('select', { className: 'select-input', id: 'aim-select' });
  const addBtn = el('button', { type: 'button', className: 'aim-btn', textContent: '+ Simpan Referensi' });
  const delBtn = el('button', { type: 'button', className: 'aim-btn aim-danger', textContent: 'Hapus' });
  slot.append(
    el('label', { className: 'group-title', htmlFor: 'aim-select', textContent: 'Memori produk' }),
    el('div', { className: 'aim-row' }, [thumb, select]),
    el('div', { className: 'aim-actions' }, [addBtn, delBtn])
  );

  const render = () => {
    const list = read();
    if (!list.some((m) => m.id === activeId)) setActive('');
    select.replaceChildren(el('option', { value: '', textContent: 'Tanpa memori' }),
      ...list.map((m) => el('option', { value: m.id, textContent: m.name })));
    select.value = activeId;
    const memory = getActiveMemory();
    thumb.hidden = !memory?.referenceImage;
    if (memory?.referenceImage) thumb.src = memory.referenceImage;
    delBtn.disabled = !memory;
  };
  select.addEventListener('change', () => { setActive(select.value); render(); });
  delBtn.addEventListener('click', () => {
    const memory = getActiveMemory();
    if (memory && window.confirm(`Hapus memori "${memory.name}"?`)) {
      write(read().filter((m) => m.id !== memory.id));
      setActive('');
      render();
    }
  });

  // Modal simpan referensi
  const name = el('input', { className: 'select-input', maxLength: 40, placeholder: 'Nama memori, mis. Kotak organizer hitam' });
  const file = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  const preview = el('img', { className: 'aim-thumb aim-preview', alt: '', hidden: true });
  const style = el('textarea', { className: 'textarea-input', rows: 3, maxLength: 600, placeholder: 'Aturan gaya, mis. warna hitam doff, cahaya lembut, latar putih bersih' });
  const error = el('p', { className: 'aim-error' });
  const cancel = el('button', { type: 'button', className: 'aim-btn', textContent: 'Batal' });
  const save = el('button', { type: 'button', className: 'aim-btn aim-primary', textContent: 'Simpan' });
  const modal = el('div', { className: 'aim-modal', hidden: true }, [
    el('div', { className: 'aim-card' }, [
      el('h3', { textContent: 'Simpan Referensi Produk' }),
      name, el('label', { className: 'aim-label', textContent: 'Foto master produk' }), file, preview,
      el('label', { className: 'aim-label', textContent: 'Aturan gaya visual' }), style, error,
      el('div', { className: 'aim-actions' }, [cancel, save])
    ])
  ]);
  document.body.append(modal);

  let image = '';
  const close = () => { modal.hidden = true; };
  addBtn.addEventListener('click', () => {
    [name.value, style.value, error.textContent, image, file.value] = ['', '', '', '', ''];
    preview.hidden = true;
    modal.hidden = false;
    name.focus();
  });
  cancel.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  file.addEventListener('change', async () => {
    error.textContent = '';
    try {
      image = await compressReference(file.files[0]);
      preview.src = image;
      preview.hidden = false;
    } catch (err) { image = ''; preview.hidden = true; error.textContent = err.message; }
  });
  save.addEventListener('click', () => {
    const list = read();
    if (!name.value.trim()) { error.textContent = 'Nama memori wajib diisi.'; return; }
    if (!image && !style.value.trim()) { error.textContent = 'Isi foto master atau aturan gaya.'; return; }
    if (list.length >= MAX_ITEMS) { error.textContent = `Maksimal ${MAX_ITEMS} memori. Hapus salah satu dulu.`; return; }
    const item = { id: `m${Date.now().toString(36)}`, name: name.value.trim(), referenceImage: image, stylePrompt: style.value.trim() };
    if (!write([...list, item])) { error.textContent = 'Penyimpanan browser penuh. Hapus memori lama.'; return; }
    setActive(item.id);
    render();
    close();
  });
  render();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
