// 迷你測試工具：test() 登記測試，run() 依序執行並顯示結果。

import { openStore } from '../js/db.js';

const tests = [];

export const test = (name, fn) => tests.push({ name, fn });

export function equal(actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`應該是 ${b}\n實際是 ${a}`);
}

/** 內容有沒有錯誤訊息 */
export async function throws(fn, message) {
  try {
    await fn();
  } catch (error) {
    return equal(error.message, message);
  }
  throw new Error(`應該要出現「${message}」，但沒有`);
}

// 測試用獨立的資料庫，不會動到真正的紀錄
export const TEST_DB = 'ledger-test';

export const resetDb = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(TEST_DB);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    // 剛關閉的連線要等讀取結束才會放開，所以短暫的 blocked 是正常的；超過 3 秒才算失敗
    setTimeout(() => reject(new Error('測試資料庫被其他分頁占用')), 3000);
  });

export const withStore = (fn) => async () => {
  await resetDb();
  const store = await openStore(TEST_DB);
  try {
    await fn(store);
  } finally {
    store.close();
    await resetDb();
  }
};

export async function run() {
  const list = document.getElementById('results');
  let failed = 0;
  for (const { name, fn } of tests) {
    const item = document.createElement('li');
    try {
      await fn();
      item.className = 'pass';
      item.textContent = `通過　${name}`;
    } catch (error) {
      failed += 1;
      item.className = 'fail';
      item.textContent = `失敗　${name}\n${error.message}`;
    }
    list.append(item);
  }
  const text = failed ? `${failed} 項失敗，共 ${tests.length} 項` : `全部通過，共 ${tests.length} 項`;
  document.getElementById('summary').textContent = text;
  document.title = text;
}
