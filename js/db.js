// 資料存取（IndexedDB）。資料只存在這支手機裡，不會上傳。

import { mergeBackup } from './backup.js';
import { DEFAULT_CATEGORIES, INCOME, SUBSCRIPTION_ID } from './categories.js';
import { monthOf } from './dates.js';
import { UserError } from './errors.js';
import { normalize } from './records.js';
import { cancelSubscription, createSubscription, linkSubscription } from './subscriptions.js';

const DB_VERSION = 4;

// 會放進備份檔的資料表
const BACKUP_STORES = ['categories', 'records', 'budgets', 'subscriptions', 'incomes'];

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

/** 建立或升級資料庫。每一段只處理一次版本變動，舊資料會保留 */
function upgrade(db, tx, oldVersion) {
  if (oldVersion < 1) {
    db.createObjectStore('records', { keyPath: 'id' });
    const categories = db.createObjectStore('categories', { keyPath: 'id' });
    DEFAULT_CATEGORIES.forEach((c) => categories.add(c));
  }
  if (oldVersion < 2) {
    db.createObjectStore('budgets', { keyPath: 'month' });
    const subscriptions = db.createObjectStore('subscriptions', { keyPath: 'id' });
    // 第一階段記的「訂閱費」還沒有清單，先當作該月的單次訂閱
    const records = tx.objectStore('records');
    records.getAll().onsuccess = (event) => {
      for (const record of event.target.result) {
        if (record.categoryId !== SUBSCRIPTION_ID) continue;
        const sub = createSubscription({
          id: crypto.randomUUID(), name: record.note || '訂閱費', amount: record.amount, type: 'once',
          month: monthOf(record.date), createdFrom: record.id, now: record.createdAt,
        });
        subscriptions.add(sub);
        records.put({ ...record, note: sub.name, subscriptionId: sub.id });
      }
    };
  }
  if (oldVersion < 3) db.createObjectStore('incomes', { keyPath: 'id' });
  if (oldVersion < 4) db.createObjectStore('meta', { keyPath: 'key' });
}

/** 開啟資料庫。測試時傳入不同名稱，就不會動到真正的資料 */
export async function openStore(name = 'ledger') {
  const request = indexedDB.open(name, DB_VERSION);
  request.onupgradeneeded = (event) => upgrade(request.result, request.transaction, event.oldVersion);
  const db = await wait(request);
  // 另一個分頁要升級資料庫時，讓出連線，避免卡住
  db.onversionchange = () => db.close();

  const getAll = (store) => wait(db.transaction(store).objectStore(store).getAll());

  /** 在同一筆交易裡讀寫一個或多個資料表，不會只存到一半。回傳 UserError 時會丟出 */
  async function change(names, work) {
    const tx = db.transaction(names, 'readwrite');
    const done = finished(tx);
    let result;
    try {
      result = await work(...names.map((name) => tx.objectStore(name)));
    } catch (error) {
      // 中途出錯時整筆作廢，已經清掉或寫入的都會恢復
      done.catch(() => {});
      try { tx.abort(); } catch { /* 已經自動作廢 */ }
      throw error;
    }
    await done;
    if (result instanceof UserError) throw result;
    return result;
  }

  return {
    async listCategories() {
      return (await getAll('categories')).sort((a, b) => a.order - b.order);
    },
    listRecords: () => getAll('records'),
    getRecord: (id) => wait(db.transaction('records').objectStore('records').get(id)),
    listBudgets: () => getAll('budgets'),
    listSubscriptions: () => getAll('subscriptions'),
    listIncomes: () => getAll('incomes'),
    getIncome: (id) => wait(db.transaction('incomes').objectStore('incomes').get(id)),

    /** 一次讀取計算預算需要的全部資料 */
    async loadAll() {
      const [categories, records, budgets, subs, incomes] = await Promise.all([
        this.listCategories(), this.listRecords(), this.listBudgets(), this.listSubscriptions(),
        this.listIncomes(),
      ]);
      return { categories, records, budgets, subs, incomes };
    },

    /**
     * 有 id 是修改，沒有 id 是新增。回傳存好的紀錄。
     * 項目是「訂閱費」時會同時更新清單；subscriptionType 是新訂閱的類型
     */
    saveRecord({ id, date, amount, categoryId, note, subscriptionType = 'monthly' }) {
      const now = Date.now();
      return change(['records', 'subscriptions'], async (recordStore, subStore) => {
        const [records, subs] = await Promise.all([wait(recordStore.getAll()), wait(subStore.getAll())]);
        const old = id ? records.find((r) => r.id === id) : null;
        const record = {
          id: id ?? crypto.randomUUID(), date, amount, categoryId, note: note.trim(),
          subscriptionId: null, createdAt: old?.createdAt ?? now, updatedAt: now,
        };

        if (categoryId === SUBSCRIPTION_ID) {
          const link = linkSubscription({
            subs, records, record, old, type: subscriptionType, newId: crypto.randomUUID(), now,
          });
          if (link.error) return new UserError(link.error);
          record.subscriptionId = link.subscription.id;
          if (link.changed) subStore.put(link.subscription);
        }

        // 這筆不再屬於原本的訂閱（例如選錯項目後改掉）：由它建立的清單項目一起取消
        const previous = subs.find((s) => s.id === old?.subscriptionId);
        const usedByOthers = records.some((r) => r.id !== id && r.subscriptionId === previous?.id);
        if (previous && previous.id !== record.subscriptionId && previous.createdFrom === id && !usedByOthers) {
          subStore.put({ ...cancelSubscription(previous, previous.startMonth), updatedAt: now });
        }

        recordStore.put(record);
        return record;
      });
    },

    /** 刪除紀錄。cancelFrom 有給月份時，同時從那個月起取消對應的訂閱 */
    deleteRecord(id, { cancelFrom } = {}) {
      return change(['records', 'subscriptions'], async (recordStore, subStore) => {
        const record = await wait(recordStore.get(id));
        if (cancelFrom && record?.subscriptionId) {
          const sub = await wait(subStore.get(record.subscriptionId));
          if (sub) subStore.put({ ...cancelSubscription(sub, cancelFrom), updatedAt: Date.now() });
        }
        recordStore.delete(id);
      });
    },

    /** onlyThisMonth：只改這個月，之後的月份維持原本的金額 */
    saveBudget(month, amount, { onlyThisMonth = false } = {}) {
      return change(['budgets'], async (budgets) => {
        const old = await wait(budgets.get(month));
        const value = onlyThisMonth ? { ...old, only: amount } : { amount };
        budgets.put({ ...value, month, updatedAt: Date.now() });
      });
    },

    saveSubscription: (sub) =>
      change(['subscriptions'], (subs) => void subs.put({ ...sub, updatedAt: Date.now() })),

    /** 有 id 是修改，沒有 id 是新增。toBudget：要不要加進那個月的預算 */
    saveIncome({ id, date, amount, note, toBudget }) {
      const now = Date.now();
      return change(['incomes'], async (incomes) => {
        const old = id ? await wait(incomes.get(id)) : null;
        const income = {
          id: id ?? crypto.randomUUID(), date, amount, categoryId: INCOME.id, note: note.trim(),
          toBudget: Boolean(toBudget), createdAt: old?.createdAt ?? now, updatedAt: now,
        };
        incomes.put(income);
        return income;
      });
    },

    deleteIncome: (id) => change(['incomes'], (incomes) => void incomes.delete(id)),

    // ── 項目管理 ──

    /** 有 id 是修改，沒有 id 是新增（排在最後） */
    saveCategory({ id, name, icon, color, isMeal }) {
      return change(['categories'], async (store) => {
        const list = await wait(store.getAll());
        const same = list.find((c) => c.id !== id && normalize(c.name) === normalize(name));
        if (same) return new UserError(`已經有「${same.name}」了${same.hidden ? '，目前是隱藏的' : ''}`);
        const old = list.find((c) => c.id === id);
        store.put({
          hidden: false, order: Math.max(-1, ...list.map((c) => c.order)) + 1, ...old,
          id: id ?? crypto.randomUUID(), name: name.trim(), icon, color, isMeal: Boolean(isMeal), updatedAt: Date.now(),
        });
      });
    },

    /** 和前一個（-1）或後一個（1）顯示中的項目交換位置 */
    moveCategory(id, step) {
      return change(['categories'], async (store) => {
        const visible = (await wait(store.getAll())).filter((c) => !c.hidden).sort((a, b) => a.order - b.order);
        const index = visible.findIndex((c) => c.id === id);
        const [a, b] = [visible[index], visible[index + step]];
        if (!a || !b) return;
        store.put({ ...a, order: b.order, updatedAt: Date.now() });
        store.put({ ...b, order: a.order, updatedAt: Date.now() });
      });
    },

    hideCategory(id, hidden) {
      return change(['categories'], async (store) => {
        const list = await wait(store.getAll());
        if (hidden && list.filter((c) => !c.hidden && c.id !== id).length === 0) return new UserError('至少要留一個項目');
        store.put({ ...list.find((c) => c.id === id), hidden, updatedAt: Date.now() });
      });
    },

    /** 只有沒用過的項目可以刪除 */
    deleteCategory(id) {
      return change(['categories', 'records'], async (store, recordStore) => {
        const [list, records] = await Promise.all([wait(store.getAll()), wait(recordStore.getAll())]);
        if (id === SUBSCRIPTION_ID || records.some((r) => r.categoryId === id)) return new UserError('這個項目只能隱藏，不能刪除');
        if (list.filter((c) => !c.hidden && c.id !== id).length === 0) return new UserError('至少要留一個項目');
        store.delete(id);
      });
    },

    // ── 備份 ──

    async exportData() {
      const lists = await Promise.all(BACKUP_STORES.map(getAll));
      return Object.fromEntries(BACKUP_STORES.map((name, i) => [name, lists[i]]));
    },

    /** 還原。mode：'merge' 合併｜'replace' 取代。全部成功才會生效 */
    importData(backup, mode) {
      return change(BACKUP_STORES, async (...stores) => {
        const lists = await Promise.all(stores.map((s) => wait(s.getAll())));
        const mine = Object.fromEntries(BACKUP_STORES.map((name, i) => [name, lists[i]]));
        const next = mode === 'replace' ? backup : mergeBackup(mine, backup);
        stores.forEach((s, i) => {
          s.clear();
          next[BACKUP_STORES[i]].forEach((item) => s.put(item));
        });
      });
    },

    /** 上次備份的時間（毫秒），沒備份過是 null */
    lastBackup: async () => (await wait(db.transaction('meta').objectStore('meta').get('lastBackup')))?.at ?? null,
    setLastBackup: (at) => change(['meta'], (meta) => void meta.put({ key: 'lastBackup', at })),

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
