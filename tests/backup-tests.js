// 備份、還原、離線的測試

import { backupFileName, backupStatus, mergeBackup, parseBackup, toCsv, toJson } from '../js/backup.js';
import { openStore } from '../js/db.js';
import { shareOrDownload } from '../js/share.js';
import { subscriptionTotal } from '../js/subscriptions.js';
import { equal, resetDb, TEST_DB, test, throws, withStore } from './harness.js';

const NOW = new Date(2026, 11, 28, 13, 31);
const DAY = 86_400_000;

/** 放入一組有各種資料的紀錄 */
async function fill(store) {
  await store.saveCategory({ name: '電影', icon: 'ticket', color: 'violet', isMeal: false });
  const movie = (await store.listCategories()).at(-1);
  await store.saveRecord({ date: '2026-12-21', amount: 150, categoryId: 'food', note: '牛肉麵, "大碗"' });
  await store.saveRecord({ date: '2026-12-22', amount: 320, categoryId: movie.id, note: '' });
  await store.saveRecord({ date: '2026-12-23', amount: 390, categoryId: 'subscription', note: '影音', subscriptionType: 'monthly' });
  await store.saveIncome({ date: '2026-12-25', amount: 2000, note: '獎金', toBudget: true });
  await store.saveBudget('2026-12', 15000);
  await store.saveBudget('2027-02', 25000, { onlyThisMonth: true });
}
const roundTrip = (data) => parseBackup(toJson(data, NOW)).data;
const sizes = (d) => [d.categories, d.records, d.incomes, d.budgets, d.subscriptions].map((l) => l.length);

// ── 備份檔 ──
test('檔名包含當地日期和時間', () => {
  equal([backupFileName(NOW, 'json'), backupFileName(new Date(2027, 0, 5, 0, 7), 'csv')], ['記帳備份_20261228_1331.json', '記帳備份_20270105_0007.csv']);
});
test('CSV：開頭有 BOM 讓中文正常，逗號和引號正確，公式開頭的文字當作文字', () => {
  const entry = (date, amount, note, categoryId = 'food') => ({ date, amount, note, categoryId, createdAt: 1 });
  const csv = toCsv({
    categories: [{ id: 'food', name: '飲食' }],
    records: [entry('2026-12-21', 150, '牛肉麵, "大碗"'), entry('2026-12-20', 65, '+1 珍奶')],
    incomes: [entry('2026-12-25', 2000, '獎金', 'income')],
  });
  equal(csv, '\uFEFF日期,類型,項目,金額,備註\r\n2026-12-25,收入,收入,2000,獎金\r\n2026-12-21,支出,飲食,150,"牛肉麵, ""大碗"""\r\n2026-12-20,支出,飲食,65,\'+1 珍奶\r\n');
});
test('備份後取代還原，資料完全一樣', withStore(async (store) => {
  await fill(store);
  const before = await store.exportData();
  const file = parseBackup(toJson(before, NOW));
  equal(file.exportedAt.getTime(), NOW.getTime());
  await store.saveRecord({ date: '2026-12-29', amount: 1, categoryId: 'food', note: '之後記的' });
  await store.importData(file.data, 'replace');
  equal(await store.exportData(), before);
}));
test('錯誤的檔案會被擋下，並說明原因', async () => {
  const good = JSON.parse(toJson({ categories: [{ id: 'subscription', name: '訂閱費', color: 'violet', order: 0 }], records: [], budgets: [], subscriptions: [], incomes: [] }, NOW));
  const read = (change) => () => parseBackup(JSON.stringify({ ...good, ...change }));
  parseBackup(JSON.stringify(good));
  await throws(() => parseBackup('日期,金額'), '這不是備份檔。請選「記帳備份」開頭、.json 結尾的檔案');
  await throws(() => parseBackup('null'), '這不是記帳的備份檔');
  await throws(read({ app: '別的' }), '這不是記帳的備份檔');
  await throws(read({ format: 99 }), '這個備份來自較新的版本，請先更新 APP');
  const damaged = '備份檔的內容不完整，沒有還原';
  const r = { id: 'a', date: '2026-12-21', amount: 150, note: '', categoryId: 'subscription', createdAt: 1 };
  await throws(read({ records: undefined }), damaged);
  await throws(read({ records: [{ ...r, amount: '150' }] }), damaged);
  await throws(read({ records: [{ ...r, date: '2026-02-30' }] }), damaged);
  await throws(read({ records: [{ ...r, categoryId: '不存在' }] }), damaged);
  await throws(read({ records: [{ ...r, subscriptionId: '不存在' }] }), damaged);
  await throws(read({ budgets: [{ month: '2026-13', amount: 1 }] }), damaged);
});
test('還原途中出錯時，手機原本的資料不變', withStore(async (store) => {
  await fill(store);
  const before = await store.exportData();
  let failed = false;
  await store.importData({ ...before, incomes: [{ 沒有編號: true }] }, 'replace').catch(() => (failed = true));
  equal([failed, sizes(await store.exportData())], [true, sizes(before)]);
}));

// ── 合併 ──
test('同一個備份合併兩次，不會重複', withStore(async (store) => {
  await fill(store);
  const before = await store.exportData();
  await store.importData(roundTrip(before), 'merge');
  await store.importData(roundTrip(before), 'merge');
  equal(await store.exportData(), before);
}));
test('合併：保留手機新增的，補回備份裡的，同一筆用較新的版本', withStore(async (store) => {
  await fill(store);
  const backup = roundTrip(await store.exportData());
  const [first, second] = (await store.listRecords()).sort((a, b) => (a.date < b.date ? -1 : 1));
  await new Promise((r) => setTimeout(r, 5));
  await store.saveRecord({ ...first, amount: 180 });
  await store.deleteRecord(second.id);
  await store.saveRecord({ date: '2026-12-29', amount: 60, categoryId: 'drink', note: '' });
  await store.importData(backup, 'merge');
  equal((await store.listRecords()).sort((a, b) => (a.date < b.date ? -1 : 1)).map((r) => r.amount), [180, 320, 390, 60]);
}));
test('重新安裝後合併：同名的項目和訂閱視為同一個，訂閱費不會算兩次', withStore(async (store) => {
  await fill(store);
  const backup = roundTrip(await store.exportData());
  store.close();
  await resetDb();
  const fresh = await openStore(TEST_DB);
  try {
    await fresh.saveCategory({ name: '電影', icon: 'ticket', color: 'violet', isMeal: false });
    await fresh.saveRecord({ date: '2027-01-05', amount: 390, categoryId: 'subscription', note: '影音', subscriptionType: 'monthly' });
    await fresh.importData(backup, 'merge');
    const { categories, records, subs } = await fresh.loadAll();
    equal([categories.length, subs.length, records.length], [7, 1, 4]);
    equal(['2026-11', '2026-12', '2027-01', '2027-02'].map((m) => subscriptionTotal(subs, records, m)), [0, 390, 390, 390]);
    equal(records.filter((r) => !categories.some((c) => c.id === r.categoryId)).length, 0);
  } finally {
    fresh.close();
  }
}));
test('合併時，已結束的舊訂閱和重新訂閱的是不同筆', () => {
  const sub = (id, startMonth, endMonth) => ({ id, name: '影音', type: 'monthly', startMonth, endMonth, prices: [{ from: startMonth, amount: 390 }] });
  const empty = { categories: [], records: [], incomes: [], budgets: [] };
  const merge = (a, b) => mergeBackup({ ...empty, subscriptions: [a] }, { ...empty, subscriptions: [b] }).subscriptions.map((s) => s.id);
  equal(merge(sub('新', '2027-01', null), sub('舊', '2026-10', '2026-12')), ['新', '舊']);
  equal(merge(sub('新', '2026-11', null), sub('舊', '2026-10', '2026-12')), ['新']);
});

// ── 分享與提醒 ──
test('分享：成功、取消、失敗改下載、不支援改下載', async () => {
  const run = async (canShare, share) => {
    const saved = [];
    const result = await shareOrDownload(['json', 'csv'], { nav: { canShare: canShare ? () => true : undefined, share }, download: (f) => saved.push(f) });
    return [result, saved.length];
  };
  const fail = (name) => async () => { throw new DOMException('', name); };
  equal(await run(true, async () => {}), ['shared', 0]);
  equal(await run(true, fail('AbortError')), ['cancelled', 0]);
  equal(await run(true, fail('NotAllowedError')), ['downloaded', 2]);
  equal(await run(false), ['downloaded', 2]);
});
test('備份提醒：剛好 7 天不提醒，超過才提醒；沒備份過從第一筆開始算', () => {
  const now = NOW.getTime();
  const overdue = (last, items = []) => backupStatus(last, items, now).overdue;
  equal([overdue(now), overdue(now - 7 * DAY), overdue(now - 7 * DAY - 1)], [false, false, true]);
  equal([overdue(null), overdue(null, [{ createdAt: now }]), overdue(null, [{ createdAt: now - 8 * DAY }, { createdAt: now }])], [false, false, true]);
  equal([backupStatus(now - 8 * DAY, [], now).text, backupStatus(now, [], now).text], ['已經 8 天沒有備份了', '上次備份：12 月 28 日 週一 13:31']);
});
test('上次備份的時間會記住，還原也不會改掉', withStore(async (store) => {
  equal(await store.lastBackup(), null);
  await store.setLastBackup(123);
  await store.importData(await store.exportData(), 'replace');
  equal(await store.lastBackup(), 123);
}));

// ── 第三版的資料升級 ──
test('第三版資料升級：收入和其他資料都保留', async () => {
  await resetDb();
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(TEST_DB, 3);
    request.onupgradeneeded = () => {
      for (const [name, keyPath] of [['records', 'id'], ['categories', 'id'], ['budgets', 'month'], ['subscriptions', 'id'], ['incomes', 'id']]) {
        request.result.createObjectStore(name, { keyPath }).add({ id: 'a', month: '2026-12', order: 0 });
      }
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  const store = await openStore(TEST_DB);
  try {
    equal(sizes(await store.exportData()), [1, 1, 1, 1, 1]);
    equal(await store.lastBackup(), null);
  } finally {
    store.close();
    await resetDb();
  }
});

// ── 離線 ──
test('離線檔案清單和版本是最新的（失敗時請執行 tools/update-version.py）', async () => {
  const get = (path) => fetch(new URL(`../${path}`, import.meta.url), { cache: 'reload' });
  const code = await (await get('sw.js')).text();
  const { VERSION, FILES, fingerprint } = new Function('self', `${code}; return { VERSION, FILES, fingerprint };`)({ addEventListener() {} });
  const files = await Promise.all(FILES.map(async (name) => ({ name, bytes: new Uint8Array(await (await get(name)).arrayBuffer()) })));
  equal(await fingerprint(files), VERSION);
  const loaded = performance.getEntriesByType('resource').map((r) => r.name.split('/js/')[1]).filter(Boolean);
  equal(loaded.filter((name) => !FILES.includes(`js/${name.split('?')[0]}`)), []);
});
