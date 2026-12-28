// 資料存取（IndexedDB）。資料只存在這支手機裡，不會上傳。

import { DEFAULT_CATEGORIES } from './categories.js';

const DB_VERSION = 1;

/** 把 IndexedDB 的 request 變成 Promise */
const wait = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** 等整筆交易真正寫入完成 */
const finished = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

/** 開啟資料庫。測試時傳入不同名稱，就不會動到真正的資料 */
export async function openStore(name = 'ledger') {
  const request = indexedDB.open(name, DB_VERSION);
  request.onupgradeneeded = (event) => {
    const db = request.result;
    if (event.oldVersion < 1) {
      db.createObjectStore('records', { keyPath: 'id' });
      const categories = db.createObjectStore('categories', { keyPath: 'id' });
      DEFAULT_CATEGORIES.forEach((c) => categories.add(c));
    }
  };
  const db = await wait(request);
  // 另一個分頁要升級資料庫時，讓出連線，避免卡住
  db.onversionchange = () => db.close();

  const read = (store) => db.transaction(store).objectStore(store);

  return {
    async listCategories() {
      const list = await wait(read('categories').getAll());
      return list.sort((a, b) => a.order - b.order);
    },

    listRecords() {
      return wait(read('records').getAll());
    },

    getRecord(id) {
      return wait(read('records').get(id));
    },

    /** 有 id 是修改，沒有 id 是新增。回傳存好的紀錄 */
    async saveRecord({ id, date, amount, categoryId, note }) {
      const now = Date.now();
      const tx = db.transaction('records', 'readwrite');
      const store = tx.objectStore('records');
      const done = finished(tx);
      let old = null;
      if (id) old = await wait(store.get(id));
      const record = {
        id: id ?? crypto.randomUUID(),
        date,
        amount,
        categoryId,
        note: note.trim(),
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      };
      store.put(record);
      await done;
      return record;
    },

    async deleteRecord(id) {
      const tx = db.transaction('records', 'readwrite');
      const done = finished(tx);
      tx.objectStore('records').delete(id);
      await done;
    },

    close() {
      db.close();
    },
  };
}

/** 請瀏覽器不要自動清掉資料。不支援或被拒絕時照常使用 */
export async function requestPersistence() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
