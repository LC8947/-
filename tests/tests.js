import { addDays, formatDate, parseDateKey, relativeLabel, toDateKey } from '../js/dates.js';
import { openStore } from '../js/db.js';
import { confirmDialog } from '../js/dom.js';
import {
  formatAmount, groupByDate, pressKey, recentNotes, searchByNote, sortNewestFirst, validateRecord,
} from '../js/records.js';
import { equal, run, test } from './harness.js';

const TODAY = '2026-12-21';
const rec = (id, date, amount, categoryId = 'food', note = '', createdAt = id) =>
  ({ id, date, amount, categoryId, note, createdAt });

// ── 日期 ──
test('日期用當地時間：凌晨與深夜都算同一天', () => {
  equal(toDateKey(new Date(2026, 11, 21, 0, 5)), '2026-12-21');
  equal(toDateKey(new Date(2026, 11, 21, 7, 59)), '2026-12-21');
  equal(toDateKey(new Date(2026, 11, 21, 23, 59)), '2026-12-21');
});
test('不存在或格式錯誤的日期會被擋下', () => {
  equal(['2026-02-30', '2026-13-01', '', null, '2026/12/21'].map(parseDateKey), [null, null, null, null, null]);
});
test('前後一天可以跨月、跨年、遇到閏年', () => {
  equal(addDays('2026-12-31', 1), '2027-01-01');
  equal(addDays('2027-01-01', -1), '2026-12-31');
  equal(addDays('2028-02-28', 1), '2028-02-29');
});
test('今天、昨天、未來預定的標籤', () => {
  equal(
    ['2026-12-21', '2026-12-20', '2026-12-22', '2026-12-25', '2027-01-03', '2026-12-01'].map((d) => relativeLabel(d, TODAY)),
    ['今天', '昨天', '明天・預定', '預定', '預定', '']
  );
});
test('日期顯示星期，不同年時加上年份', () => {
  equal(formatDate('2026-12-21', TODAY), '12 月 21 日 週一');
  equal(formatDate('2027-01-03', TODAY), '2027 年 1 月 3 日 週日');
});

// ── 金額與檢查 ──
test('金額鍵盤：開頭不會有 0，可以退格，不會超過上限', () => {
  equal(pressKey('', '0'), '');
  equal(pressKey('', '00'), '');
  equal(pressKey('15', '0'), '150');
  equal(pressKey('1', '00'), '100');
  equal(pressKey('150', 'back'), '15');
  equal(pressKey('', 'back'), '');
  equal(pressKey('9999999', '9'), '9999999');
});
test('金額顯示千分位', () => {
  equal([0, 150, 1000, 1234567].map(formatAmount), ['0', '150', '1,000', '1,234,567']);
});
test('存檔前檢查：項目、金額、日期', () => {
  const ok = { date: TODAY, amount: 150, categoryId: 'food' };
  equal(validateRecord(ok), '');
  equal(validateRecord({ ...ok, date: '2027-01-15' }), ''); // 未來預定可以存
  equal(validateRecord({ ...ok, categoryId: null }), '請選擇項目');
  equal(validateRecord({ ...ok, amount: 0 }), '請輸入金額');
  equal(validateRecord({ ...ok, amount: 12.5 }), '請輸入金額');
  equal(validateRecord({ ...ok, date: '' }), '請選擇日期');
});

// ── 列表、搜尋、最近備註 ──
test('紀錄依日期分組並加總，新的在前', () => {
  const groups = groupByDate([rec(1, '2026-12-20', 65), rec(2, TODAY, 600), rec(3, '2026-12-25', 800), rec(4, TODAY, 150)]);
  equal(
    groups.map((g) => [g.date, g.total, g.records.map((r) => r.id)]),
    [['2026-12-25', 800, [3]], [TODAY, 750, [4, 2]], ['2026-12-20', 65, [1]]]
  );
});
test('排序不會改到原本的陣列', () => {
  const list = [rec(1, '2026-12-20', 1), rec(2, TODAY, 1)];
  sortNewestFirst(list);
  equal(list.map((r) => r.id), [1, 2]);
});
test('搜尋備註：不分大小寫與全形半形，多個關鍵字都要符合', () => {
  const list = [
    rec(1, TODAY, 1, 'food', '巷口麵店的牛肉麵'), rec(2, TODAY, 1, 'food', 'Ｃafe 的拿鐵'), rec(3, TODAY, 1, 'food', ''),
  ];
  const ids = (q) => searchByNote(list, q).map((r) => r.id);
  equal(ids('牛肉'), [1]);
  equal(ids('CAFE'), [2]);
  equal(ids('麵店 牛肉'), [1]);
  equal(ids('麵店 拿鐵'), []);
  equal(ids('  '), [1, 2, 3]);
});
test('最近備註：只列同項目、不重複、最近的在前、有數量上限', () => {
  const list = [
    rec(1, TODAY, 1, 'food', '蛋餅'), rec(2, TODAY, 1, 'food', '便當'), rec(3, TODAY, 1, 'drink', '珍奶'),
    rec(4, TODAY, 1, 'food', '蛋餅'), rec(5, TODAY, 1, 'food', ''),
  ];
  equal(recentNotes(list, 'food'), ['蛋餅', '便當']);
  equal(recentNotes(list, 'food', 1), ['蛋餅']);
  equal(recentNotes(list, 'social'), []);
});

// ── 資料庫（用獨立的測試資料庫，不會動到真正的紀錄）──
const DB = 'ledger-test';
const resetDb = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    // 剛關閉的連線要等讀取結束才會放開，所以短暫的 blocked 是正常的；超過 3 秒才算失敗
    setTimeout(() => reject(new Error('測試資料庫被其他分頁占用')), 3000);
  });
const withStore = (fn) => async () => {
  await resetDb();
  const store = await openStore(DB);
  try {
    await fn(store);
  } finally {
    store.close();
    await resetDb();
  }
};
const input = { date: TODAY, amount: 150, categoryId: 'food', note: '牛肉麵' };

test('第一次開啟有六個項目，只有飲食和手搖算餐費', withStore(async (store) => {
  const list = await store.listCategories();
  equal(list.map((c) => c.name), ['飲食', '手搖', '社交', '約會', '訂閱費', '其他']);
  equal(list.filter((c) => c.isMeal).map((c) => c.name), ['飲食', '手搖']);
}));
test('關掉再打開，紀錄還在，項目不會重複', async () => {
  await resetDb();
  let store = await openStore(DB);
  await store.saveRecord(input);
  store.close();
  store = await openStore(DB);
  try {
    equal((await store.listRecords()).map((r) => [r.date, r.amount, r.note]), [[TODAY, 150, '牛肉麵']]);
    equal((await store.listCategories()).length, 6);
  } finally {
    store.close();
    await resetDb();
  }
});
test('新增兩筆一樣的內容，會是兩筆不同的紀錄', withStore(async (store) => {
  await store.saveRecord(input);
  await store.saveRecord(input);
  const list = await store.listRecords();
  equal(list.length, 2);
  equal(new Set(list.map((r) => r.id)).size, 2);
}));
test('編輯會更新原本那筆，保留建立時間，並去掉備註前後空白', withStore(async (store) => {
  const old = await store.saveRecord(input);
  await store.saveRecord({ ...input, id: old.id, amount: 180, date: '2026-12-25', note: ' 大碗牛肉麵 ' });
  const list = await store.listRecords();
  equal(list.length, 1);
  equal([list[0].amount, list[0].date, list[0].note], [180, '2026-12-25', '大碗牛肉麵']);
  equal(list[0].createdAt, old.createdAt);
}));
test('刪除只會刪掉指定的那筆', withStore(async (store) => {
  const a = await store.saveRecord(input);
  const b = await store.saveRecord({ ...input, note: '珍奶' });
  await store.deleteRecord(a.id);
  equal((await store.listRecords()).map((r) => r.id), [b.id]);
}));

// ── 確認視窗 ──
test('確認視窗：取消回傳 false、確認回傳 true，並且立刻關閉', async () => {
  const options = { title: '測試', detail: '', confirmText: '刪除' };
  for (const [selector, expected] of [['.button', false], ['.danger', true]]) {
    const answer = confirmDialog(options);
    document.querySelector(`dialog ${selector}`).click();
    equal(document.querySelectorAll('dialog').length, 0);
    equal(await answer, expected);
  }
});

run();
