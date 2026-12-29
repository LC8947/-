// 資料存取（IndexedDB）。資料只存在這支手機裡，不會上傳。

import { DEFAULT_CATEGORIES, INCOME, SUBSCRIPTION_ID } from './categories.js';
import { monthOf } from './dates.js';
import { cancelSubscription, createSubscription, linkSubscription } from './subscriptions.js';

const DB_VERSION = 3;

/** 可以直接顯示給使用者看的錯誤 */
export class UserError extends Error {}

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
}

/** 開啟資料庫。測試時傳入不同名稱，就不會動到真正的資料 */
export async function openStore(name = 'ledger') {
  const request = indexedDB.open(name, DB_VERSION);
  request.onupgradeneeded = (event) => upgrade(request.result, request.transaction, event.oldVersion);
  const db = await wait(request);
  // 另一個分頁要升級資料庫時，讓出連線，避免卡住
  db.onversionchange = () => db.close();

  const getAll = (store) => wait(db.transaction(store).objectStore(store).getAll());

  /** 單一資料表的讀寫。work 可以先讀再寫 */
  async function change(name, work) {
    const tx = db.transaction(name, 'readwrite');
    const done = finished(tx);
    const result = await work(tx.objectStore(name));
    await done;
    return result;
  }

  /** 在同一筆交易裡讀寫紀錄和訂閱費，兩邊不會只存到一半 */
  async function write(work) {
    const tx = db.transaction(['records', 'subscriptions'], 'readwrite');
    const done = finished(tx);
    const result = await work(tx.objectStore('records'), tx.objectStore('subscriptions'));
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
      return write(async (recordStore, subStore) => {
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
      return write(async (recordStore, subStore) => {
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
      return change('budgets', async (budgets) => {
        const old = await wait(budgets.get(month));
        const value = onlyThisMonth ? { ...old, only: amount } : { amount };
        budgets.put({ ...value, month, updatedAt: Date.now() });
      });
    },

    saveSubscription: (sub) =>
      change('subscriptions', (subs) => void subs.put({ ...sub, updatedAt: Date.now() })),

    /** 有 id 是修改，沒有 id 是新增。toBudget：要不要加進那個月的預算 */
    saveIncome({ id, date, amount, note, toBudget }) {
      const now = Date.now();
      return change('incomes', async (incomes) => {
        const old = id ? await wait(incomes.get(id)) : null;
        const income = {
          id: id ?? crypto.randomUUID(), date, amount, categoryId: INCOME.id, note: note.trim(),
          toBudget: Boolean(toBudget), createdAt: old?.createdAt ?? now, updatedAt: now,
        };
        incomes.put(income);
        return income;
      });
    },

    deleteIncome: (id) => change('incomes', (incomes) => void incomes.delete(id)),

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
