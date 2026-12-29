// 預算、每日餐費、訂閱費、跨月與資料升級的測試

import { budgetFor, budgetHistory, dailyMeal, monthSummary } from '../js/budget.js';
import { addMonths, daysInMonth, formatMonth, monthGrid } from '../js/dates.js';
import { openStore } from '../js/db.js';
import { compactAmount } from '../js/records.js';
import { cancelSubscription, createSubscription, isActive, priceIn, setPrice, subscriptionTotal } from '../js/subscriptions.js';
import { equal, resetDb, TEST_DB, test, throws, withStore } from './harness.js';

const TODAY = '2026-12-21';
const MONTH = '2026-12';
const mealIds = new Set(['food', 'drink']);
let nextId = 0;
const rec = (date, amount, categoryId = 'food', subscriptionId = null) =>
  ({ id: `r${++nextId}`, date, amount, categoryId, note: '', subscriptionId, createdAt: nextId });
const sub = (id, amount, month = MONTH, type = 'monthly') =>
  createSubscription({ id, name: id, amount, type, month, now: ++nextId });

const budgets = [{ month: MONTH, amount: 15000 }];
const subs = [sub('訂閱', 1000)];
const before = [rec('2026-12-05', 3000, 'food'), rec('2026-12-20', 2000, 'social')];
const meal = (records, extra = {}) => dailyMeal({ today: TODAY, budgets, subs, records, mealIds, ...extra });
const pick = (m, ...keys) => keys.map((k) => m[k]);

// ── 使用者提供的驗算範例 ──
test('範例一：12/21，預算 15000、訂閱 1000、之前花 5000 → 額度 818', () => {
  const m = meal(before);
  equal(pick(m, 'daysLeft', 'quota', 'left', 'status'), [11, 818, 818, 'ok']);
  equal(m.remaining, 9000);
});
test('範例二：今天約會 600、午餐 150 → 額度 763，還可以花 613', () => {
  const m = meal([...before, rec(TODAY, 600, 'date'), rec(TODAY, 150, 'food')]);
  equal(pick(m, 'quota', 'left', 'mealToday', 'remaining', 'status'), [763, 613, 150, 8250, 'ok']);
});

// ── 每日餐費 ──
test('手搖也算餐費：只減少今天還可以花的，不改變額度', () => {
  const m = meal([...before, rec(TODAY, 65, 'drink')]);
  equal(pick(m, 'quota', 'left'), [818, 753]);
});
test('未來預定現在就扣掉，包含預定的餐費；下個月的不扣', () => {
  const m = meal([
    ...before, rec(TODAY, 600, 'date'), rec(TODAY, 150, 'food'),
    rec('2026-12-24', 800, 'date'), rec('2026-12-31', 1200, 'food'), rec('2027-01-03', 9999, 'date'),
  ]);
  equal(pick(m, 'quota', 'left', 'planned', 'spent', 'remaining'), [581, 431, 2000, 5750, 6250]);
});
test('今天超支：顯示超出的金額', () => {
  const m = meal([...before, rec(TODAY, 1000, 'food')]);
  equal(pick(m, 'quota', 'left', 'status'), [818, -182, 'today-over']);
});
test('整月超支：額度是 0，並算出超支多少', () => {
  const m = meal([...before, rec('2026-12-10', 10000, 'other'), rec(TODAY, 150, 'food')]);
  equal(pick(m, 'quota', 'status', 'remaining'), [0, 'month-over', -1150]);
});
test('預算剛好用完：額度 0，但不算超支', () => {
  const m = meal([...before, rec('2026-12-10', 9000, 'other')]);
  equal(pick(m, 'quota', 'left', 'remaining', 'status'), [0, 0, 0, 'ok']);
});
test('月底最後一天剩 1 天，月初第一天剩整個月', () => {
  equal(pick(meal(before, { today: '2026-12-31' }), 'daysLeft', 'quota'), [1, 9000]);
  equal(pick(meal([], { today: '2026-12-01' }), 'daysLeft', 'quota'), [31, 451]); // 14000 ÷ 31
});
test('上個月的支出不影響這個月', () => {
  equal(meal([...before, rec('2026-11-30', 8000)]).quota, 818);
});
test('還沒設定預算時不計算額度', () => {
  equal(pick(meal(before, { budgets: [] }), 'status', 'quota', 'remaining'), ['no-budget', null, null]);
});

// ── 跨月沿用 ──
test('新月份沿用上個月的預算；改新的月份不影響舊的', () => {
  equal(budgetFor(budgets, '2027-02'), 15000);
  const changed = [...budgets, { month: '2027-01', amount: 12000 }];
  equal(['2026-11', '2026-12', '2027-01', '2027-03'].map((m) => budgetFor(changed, m)), [null, 15000, 12000, 12000]);
});
test('每月訂閱沿用到新月份，單次只算當月', () => {
  const list = [sub('影音', 390), sub('修圖', 360, MONTH, 'once')];
  equal(['2026-11', '2026-12', '2027-01'].map((m) => subscriptionTotal(list, [], m)), [0, 750, 390]);
});
test('訂閱改價從當月開始，之前的月份不變', () => {
  const s = setPrice(setPrice(sub('影音', 390), '2027-02', 450), '2027-02', 460);
  equal(['2026-12', '2027-01', '2027-02', '2027-05'].map((m) => priceIn(s, m)), [390, 390, 460, 460]);
});
test('取消訂閱：這個月立刻不算（付過也一樣），之前的月份不變', () => {
  const s = cancelSubscription(sub('影音', 390, '2026-10'), MONTH);
  equal(['2026-10', '2026-11', '2026-12', '2027-01'].map((m) => isActive(s, m)), [true, true, false, false]);
  equal(subscriptionTotal([s], [rec('2026-12-05', 390, 'subscription', '影音')], MONTH), 0);
});

// ── 訂閱費不重複扣 ──
test('訂閱已記帳時以實付為準，不會扣兩次，也不算一般支出', () => {
  const paid = [rec('2026-12-05', 420, 'subscription', '影音')];
  const s = monthSummary({ month: MONTH, today: TODAY, budgets, subs: [sub('影音', 390)], records: paid });
  equal(pick(s, 'subscriptions', 'spent', 'remaining'), [420, 0, 14580]);
});
const entry = { date: TODAY, amount: 390, categoryId: 'subscription', note: '影音平台', subscriptionType: 'monthly' };
const totals = async (store, month = MONTH) => {
  const { subs: list, records } = await store.loadAll();
  return [list.filter((s) => isActive(s, month)).length, subscriptionTotal(list, records, month)];
};
test('從「訂閱費」記帳會寫入清單；下個月再記同名的不會重複新增', withStore(async (store) => {
  await store.saveRecord(entry);
  equal(await totals(store), [1, 390]);
  await store.saveRecord({ ...entry, date: '2027-01-05', amount: 400, note: ' 影音平台 ' });
  equal(await totals(store), [1, 390]);
  equal(await totals(store, '2027-01'), [1, 400]);
  equal(await totals(store, '2027-02'), [1, 390]);
}));
test('清單已有的訂閱，記帳後總額不變；同一個月不能記兩次', withStore(async (store) => {
  await store.saveSubscription({ ...sub('s1', 390), name: '影音平台' });
  await store.saveRecord(entry);
  equal(await totals(store), [1, 390]);
  await throws(() => store.saveRecord(entry), '這個月已經記過「影音平台」了');
  equal((await store.listRecords()).length, 1);
}));
test('訂閱費沒有名稱時不能儲存', withStore(async (store) => {
  await throws(() => store.saveRecord({ ...entry, note: '  ' }), '請輸入訂閱的名稱');
  equal((await store.listRecords()).length, 0);
}));
test('打錯金額後修正，清單的金額也一起修正', withStore(async (store) => {
  const r = await store.saveRecord({ ...entry, amount: 39 });
  await store.saveRecord({ ...entry, id: r.id });
  equal([await totals(store), await totals(store, '2027-01')], [[1, 390], [1, 390]]);
}));
test('選錯項目後改掉，剛建立的訂閱會一起取消', withStore(async (store) => {
  const r = await store.saveRecord({ ...entry, note: '牛肉麵', amount: 150 });
  await store.saveRecord({ id: r.id, date: TODAY, amount: 150, categoryId: 'food', note: '牛肉麵' });
  equal([await totals(store), await totals(store, '2027-01')], [[0, 0], [0, 0]]);
  equal((await store.listRecords())[0].subscriptionId, null);
}));
test('記錯月份後修正日期，訂閱從正確的月份開始', withStore(async (store) => {
  const r = await store.saveRecord({ ...entry, date: '2026-11-21' });
  await store.saveRecord({ ...entry, id: r.id });
  equal([await totals(store, '2026-11'), await totals(store)], [[0, 0], [1, 390]]);
}));
test('補記更早月份的訂閱，那個月也會算到，而且不會變成兩筆', withStore(async (store) => {
  await store.saveRecord(entry);
  await store.saveRecord({ ...entry, date: '2026-11-21', amount: 350 });
  equal([await totals(store, '2026-11'), await totals(store)], [[1, 350], [1, 390]]);
}));
test('刪除訂閱費紀錄：可以只刪紀錄，也可以同時取消訂閱', withStore(async (store) => {
  const a = await store.saveRecord(entry);
  await store.deleteRecord(a.id);
  equal(await totals(store), [1, 390]);
  const b = await store.saveRecord(entry);
  await store.deleteRecord(b.id, { cancelFrom: MONTH });
  equal([await totals(store), (await store.listRecords()).length], [[0, 0], 0]);
}));
test('清單改名後再編輯舊紀錄，不會多出一筆訂閱', withStore(async (store) => {
  const r = await store.saveRecord(entry);
  const [s] = await store.listSubscriptions();
  await store.saveSubscription({ ...s, name: '影音平台家庭版' });
  await store.saveRecord({ ...entry, id: r.id, amount: 420 });
  equal([await totals(store), (await store.listSubscriptions()).length], [[1, 420], 1]);
}));
test('取消後重新訂閱同名的，會是新的一筆', withStore(async (store) => {
  await store.saveSubscription(cancelSubscription({ ...sub('old', 390, '2026-10'), name: '影音平台' }, MONTH));
  await store.saveRecord(entry);
  equal([await totals(store, '2026-11'), await totals(store)], [[1, 390], [1, 390]]);
}));

// ── 預算紀錄與行事曆 ──
test('過去的月份：剩餘、超支、沒設定預算，中間空白的月份不列', () => {
  const history = budgetHistory({
    today: TODAY,
    budgets: [{ month: '2026-10', amount: 14000 }, { month: '2026-11', amount: 15000 }],
    subs: [sub('影音', 390, '2026-11')],
    records: [rec('2026-11-03', 14000), rec('2026-10-03', 14650), rec('2026-07-03', 500), rec(TODAY, 1)],
  });
  equal(history.map((h) => [h.month, h.budget, h.total, h.remaining]), [
    ['2026-11', 15000, 14390, 610], ['2026-10', 14000, 14650, -650], ['2026-07', null, 500, null],
  ]);
  equal(budgetHistory({ today: TODAY, budgets: [], subs: [], records: [] }), []);
});
test('月份計算：跨年、天數、閏年', () => {
  equal([addMonths('2026-12', 1), addMonths('2026-01', -1)], ['2027-01', '2025-12']);
  equal(['2026-12', '2027-02', '2028-02', '2026-04'].map(daysInMonth), [31, 28, 29, 30]);
  equal([formatMonth('2026-12', TODAY), formatMonth('2027-01', TODAY)], ['12 月', '2027 年 1 月']);
});
test('行事曆：12/1 是週二，前面空兩格，共 31 天', () => {
  const grid = monthGrid('2026-12');
  equal([grid.length, grid[1], grid[2], grid.at(-1)], [33, null, '2026-12-01', '2026-12-31']);
  equal([99999, 100000, 123456].map((n) => compactAmount(n)), ['99,999', '10萬', '12.3萬']);
});

// ── 第一階段的資料升級 ──
test('舊版資料升級：紀錄全部保留，舊的訂閱費變成當月單次', async () => {
  await resetDb();
  const old = [
    { id: 'a', date: TODAY, amount: 150, categoryId: 'food', note: '牛肉麵', createdAt: 1, updatedAt: 1 },
    { id: 'b', date: '2026-12-31', amount: 800, categoryId: 'date', note: '跨年', createdAt: 2, updatedAt: 2 },
    { id: 'c', date: TODAY, amount: 390, categoryId: 'subscription', note: '', createdAt: 3, updatedAt: 3 },
  ];
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(TEST_DB, 1);
    request.onupgradeneeded = () => {
      const records = request.result.createObjectStore('records', { keyPath: 'id' });
      old.forEach((r) => records.add(r));
      request.result.createObjectStore('categories', { keyPath: 'id' }).add({ id: 'food', name: '我改過的名稱', order: 0 });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const store = await openStore(TEST_DB);
  try {
    const { records, categories, subs: list } = await store.loadAll();
    equal(records.map((r) => [r.id, r.date, r.amount, r.note]), [
      ['a', TODAY, 150, '牛肉麵'], ['b', '2026-12-31', 800, '跨年'], ['c', TODAY, 390, '訂閱費'],
    ]);
    equal(categories.map((c) => c.name), ['我改過的名稱']);
    equal(list.map((s) => [s.type, s.startMonth, s.id === records[2].subscriptionId]), [['once', MONTH, true]]);
    equal(subscriptionTotal(list, records, MONTH), 390);
  } finally {
    store.close();
    await resetDb();
  }
});
