const DB_NAME = 'studio-3d-models';
const DB_VERSION = 1;
const STORE_NAME = 'models';
const MAX_MODELS = 10;

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('IndexedDB tidak tersedia.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB gagal dibuka.'));
  });
}

export async function saveModel(key, fileName, arrayBuffer) {
  try {
    if (!key || !fileName || !(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength === 0) {
      return false;
    }

    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put({
        key: String(key),
        fileName,
        arrayBuffer: arrayBuffer.slice(0),
        savedAt: Date.now()
      });
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Gagal menyimpan model.'));
      transaction.onabort = () => reject(transaction.error || new Error('Penyimpanan model dibatalkan.'));
    });
    db.close();
    await pruneModels();
    return true;
  } catch (error) {
    console.warn('[ModelStore] Gagal menyimpan model STL:', error);
    return false;
  }
}

export async function loadModel(key) {
  try {
    if (!key) return null;

    const db = await openDatabase();
    const record = await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(String(key));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Gagal membaca model.'));
    });
    db.close();
    return record;
  } catch (error) {
    console.warn('[ModelStore] Gagal membaca model STL:', error);
    return null;
  }
}

export async function pruneModels(maxModels = MAX_MODELS) {
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();
      request.onsuccess = () => {
        const records = request.result
          .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))
          .slice(Math.max(1, maxModels));
        records.forEach((record) => store.delete(record.key));
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Gagal membersihkan model.'));
      transaction.onabort = () => reject(transaction.error || new Error('Pembersihan model dibatalkan.'));
    });
    db.close();
    return true;
  } catch (error) {
    console.warn('[ModelStore] Gagal membersihkan model STL:', error);
    return false;
  }
}
