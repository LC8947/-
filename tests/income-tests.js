// 收入、未來月份預算的測試

import { budgetFor, budgetHistory, dailyMeal, monthSummary } from '../js/budget.js';
import { openStore } from '../js/db.js';
import { compactAmount, recentNotes, totals } from '../js/records.js';
import { equal, resetDb, TEST_DB, test, withStore } from './harness.js';

const TODAY = '2026-12-28'; // 含今天剩 4 天
const MONTH = '2026-12';
const mealIds = new Set(['food', 'drink']);
const budgets = [{ month: MONTH, amount: 15000 }];
const spend = (date, amount, categoryId = 'other') => ({ date, amount, categoryId, note: '', subscriptionId: null, createdAt: 1 });
const earn = (date, amount, toBudget = true, note = '') => ({ date, amount, categoryId: 'income', note, toBudget, createdAt: 1 });
const meal = (incomes, extra = {}) =>
  dailyMeal({ today: TODAY, budgets, subs: [], records: [spend('2026-12-10', 7400)], incomes, mealIds, ...extra });
const months = (list, ...keys) => keys.map((m) => budgetFor(list, m));

// ── 收入 ──
test('收入加進預算：剩 7,600、4 天是 1,900；加 2,000 後是 2,400', () => {
  equal([meal([]).quota, meal([earn(TODAY, 2000)]).quota], [1900, 2400]);
  equal(meal([earn('2026-12-05', 2000)]).remaining, 9600);
});
test('收入只做紀錄時，預算和每日餐費不變', () => {
  const m = meal([earn(TODAY, 40000, false)]);
  equal([m.quota, m.remaining, m.income, m.incomeOther], [1900, 7600, 0, 40000]);
});
test('未來的收入到了那天才加進預算', () => {
  const later = [earn('2026-12-30', 2000)];
  const now = meal(later);
  equal([now.quota, now.income, now.incomeLater], [1900, 0, 2000]);
  const then = meal(later, { today: '2026-12-30' });
  equal([then.quota, then.income, then.incomeLater], [4800, 2000, 0]); // 9600 ÷ 2
});
test('別的月份的收入不影響這個月', () => {
  equal(meal([earn('2026-11-30', 2000), earn('2027-01-01', 2000)]).quota, 1900);
});
test('收入可以把超支補回來', () => {
  const records = [spend('2026-12-10', 16000)];
  equal(meal([], { records }).status, 'month-over');
  const m = meal([earn(TODAY, 2000)], { records });
  equal([m.status, m.remaining, m.quota], ['ok', 1000, 250]);
});
test('過去的月份也會算進當時的收入', () => {
  const [h] = budgetHistory({
    today: '2027-01-05', budgets, subs: [], records: [spend('2026-12-10', 16000)], incomes: [earn('2026-12-31', 2000)],
  });
  equal([h.month, h.budget, h.income, h.total, h.remaining], [MONTH, 15000, 2000, 16000, 1000]);
});
test('支出和收入分開加總', () => {
  equal(totals([spend(TODAY, 150), earn(TODAY, 2000), spend(TODAY, 65)]), { expense: 215, income: 2000 });
  equal([9999, 42500].map((n) => compactAmount(n, 10_000)), ['9,999', '4.2萬']);
});
test('收入可以新增、修改、刪除，不會混進支出紀錄', withStore(async (store) => {
  const a = await store.saveIncome({ date: TODAY, amount: 4000, note: ' 薪水 ', toBudget: false });
  await store.saveIncome({ id: a.id, date: TODAY, amount: 40000, note: '薪水', toBudget: true });
  const { incomes, records } = await store.loadAll();
  equal(incomes.map((i) => [i.id === a.id, i.amount, i.note, i.toBudget, i.createdAt === a.createdAt]), [[true, 40000, '薪水', true, true]]);
  equal([records.length, recentNotes(incomes, 'income')], [0, ['薪水']]);
  await store.deleteIncome(a.id);
  equal((await store.listIncomes()).length, 0);
}));

// ── 未來月份的預算 ──
test('提前設定未來的預算：之後沿用，這個月不變', withStore(async (store) => {
  await store.saveBudget(MONTH, 15000);
  await store.saveBudget('2027-02', 18000);
  equal(months(await store.listBudgets(), MONTH, '2027-01', '2027-02', '2027-03'), [15000, 15000, 18000, 18000]);
}));
test('只改這個月：2 月 25,000，3 月回到 15,000', withStore(async (store) => {
  await store.saveBudget(MONTH, 15000);
  await store.saveBudget('2027-02', 25000, { onlyThisMonth: true });
  equal(months(await store.listBudgets(), '2027-01', '2027-02', '2027-03'), [15000, 25000, 15000]);
  // 之後再改 1 月，3 月會跟著新的金額，2 月不變
  await store.saveBudget('2027-01', 16000);
  equal(months(await store.listBudgets(), '2027-01', '2027-02', '2027-03'), [16000, 25000, 16000]);
}));
test('起始月份改成「只改這個月」時，之後的月份仍沿用原本金額；再改回沿用也可以', withStore(async (store) => {
  await store.saveBudget(MONTH, 15000);
  await store.saveBudget(MONTH, 20000, { onlyThisMonth: true });
  equal(months(await store.listBudgets(), MONTH, '2027-01'), [20000, 15000]);
  await store.saveBudget(MONTH, 17000);
  equal(months(await store.listBudgets(), MONTH, '2027-01'), [17000, 17000]);
}));
test('只設定單一月份時，其他月份仍是未設定', () => {
  const only = [{ month: '2026-10', only: 9000 }];
  equal(months(only, '2026-09', '2026-10', '2026-11'), [null, 9000, null]);
  equal(budgetHistory({ today: TODAY, budgets: only, subs: [], records: [], incomes: [] }).map((h) => h.month), ['2026-10']);
});
test('未來月份的明細：扣掉預定和訂閱，收入還沒到先不算', () => {
  const s = monthSummary({
    month: '2027-01', today: TODAY, budgets, subs: [], records: [spend('2027-01-10', 300)], incomes: [earn('2027-01-05', 2000)],
  });
  equal([s.budget, s.planned, s.incomeLater, s.remaining], [15000, 300, 2000, 14700]);
});

// ── 第二版的資料升級 ──
test('第二版資料升級：紀錄、預算、訂閱都保留，並可以記收入', async () => {
  await resetDb();
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(TEST_DB, 2);
    request.onupgradeneeded = () => {
      const make = (name, keyPath, value) => request.result.createObjectStore(name, { keyPath }).add(value);
      make('records', 'id', { id: 'a', ...spend(TODAY, 150, 'food') });
      make('categories', 'id', { id: 'food', name: '飲食', order: 0 });
      make('budgets', 'month', { month: MONTH, amount: 15000, updatedAt: 1 });
      make('subscriptions', 'id', { id: 's', name: '影音', type: 'monthly', startMonth: MONTH, endMonth: null, prices: [{ from: MONTH, amount: 390 }], createdAt: 1 });
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const store = await openStore(TEST_DB);
  try {
    await store.saveIncome({ date: TODAY, amount: 2000, note: '獎金', toBudget: true });
    const data = await store.loadAll();
    equal([data.records.length, data.categories.length, data.subs.length, data.incomes.length], [1, 1, 1, 1]);
    equal(monthSummary({ ...data, month: MONTH, today: TODAY }).remaining, 15000 + 2000 - 390 - 150);
  } finally {
    store.close();
    await resetDb();
  }
});
