// 項目管理、圖庫與自動配圖的測試

import { ICON_LIBRARY } from '../js/icon-library.js';
import { iconTile, lookFor, suggestIcons } from '../js/icons.js';
import { normalize } from '../js/records.js';
import { equal, test, throws, withStore } from './harness.js';

const best = (...names) => names.map((n) => suggestIcons(n).best);

// ── 圖庫 ──
test('圖庫至少 60 個，每個都有圖案和 3 個以上的關鍵字，id 不重複', () => {
  equal(ICON_LIBRARY.length >= 60, true);
  equal(new Set(ICON_LIBRARY.map((i) => i.id)).size, ICON_LIBRARY.length);
  equal(ICON_LIBRARY.filter((i) => i.words.length < 3 || !/\{[fd]\}/.test(i.art)).map((i) => i.id), []);
  equal(ICON_LIBRARY.filter((i) => iconTile({ icon: i.id, color: i.color }).querySelectorAll('svg > *').length === 0).map((i) => i.id), []);
});
test('同一個關鍵字不會出現在兩個圖示，也沒有大寫或空白', () => {
  const words = ICON_LIBRARY.flatMap((i) => i.words);
  equal(words.filter((w, i) => words.indexOf(w) !== i), []);
  equal(words.filter((w) => !w || w !== normalize(w)), []);
});
test('圖庫涵蓋要求的每一類', () => {
  equal(
    best('餐飲午餐', '飲料', '交通', '娛樂', '遊戲', '購物', '服飾', '美妝', '醫療', '學習', '居家', '水電', '通訊', '寵物', '禮物', '旅行', '運動'),
    ['food', 'drink', 'train', 'ticket', 'game', 'bag', 'tshirt', 'lipstick', 'hospital', 'gradcap', 'house', 'bolt', 'phone', 'paw', 'gift', 'suitcase', 'dumbbell']);
});

// ── 自動配圖 ──
test('依名稱配圖：電影是票券、捷運是列車', () => {
  equal(best('電影', '捷運', '看電影', '捷運月票', 'Netflix', 'ＫＴＶ'), ['ticket', 'train', 'ticket', 'train', 'tv', 'mic']);
});
test('關鍵字越長越優先，一樣長時取後面的', () => {
  equal(best('電費', '電話費', '水費', '水果', '寵物醫院', '寵物禮物', '生日禮物', '機車加油', '冰箱維修', '機車保養', '眼鏡行'),
    ['bolt', 'phone', 'drop', 'fruit', 'paw', 'gift', 'gift', 'fuel', 'wrench', 'car', 'glasses']);
});
test('對不到時用名稱第一個字，顏色固定', () => {
  const { best: icon, options } = suggestIcons('咕嚕');
  equal([icon, options], [null, []]);
  equal(iconTile({ name: '咕嚕', ...lookFor(null, '咕嚕') }).textContent, '咕');
  equal(lookFor(null, '咕嚕'), lookFor(null, '咕嚕'));
  equal(iconTile({ icon: '沒有這個圖', color: 'gray', name: '舊項目' }).textContent, '舊');
});
test('有備選可以換，最多 7 個，不重複，第一個是最符合的', () => {
  const { options } = suggestIcons('捷運');
  equal([options[0], options.length, new Set(options).size], ['train', 7, 7]);
  equal([suggestIcons('捷').best, suggestIcons('捷').options[0]], [null, 'train']); // 還沒打完也先給備選
});

// ── 項目管理 ──
const names = async (store) => (await store.listCategories()).map((c) => c.name);
const movie = { name: ' 電影 ', icon: 'ticket', color: 'violet', isMeal: false };

test('新增項目排在最後，改名和餐費開關會存下來', withStore(async (store) => {
  await store.saveCategory(movie);
  const added = (await store.listCategories()).at(-1);
  equal([added.name, added.icon, added.isMeal, added.hidden, added.order], ['電影', 'ticket', false, false, 6]);
  await store.saveCategory({ ...added, name: '看電影', isMeal: true });
  const list = await store.listCategories();
  equal([list.length, list.at(-1).name, list.at(-1).isMeal, list.at(-1).order], [7, '看電影', true, 6]);
}));
test('項目名稱不能重複，隱藏的也算', withStore(async (store) => {
  await throws(() => store.saveCategory({ ...movie, name: '飲食' }), '已經有「飲食」了');
  await store.hideCategory('drink', true);
  await throws(() => store.saveCategory({ ...movie, name: '手搖' }), '已經有「手搖」了，目前是隱藏的');
  equal((await names(store)).length, 6);
}));
test('排序：會跳過隱藏的項目，第一個不能再往前', withStore(async (store) => {
  await store.moveCategory('social', -1);
  equal((await names(store)).slice(0, 3), ['飲食', '社交', '手搖']);
  await store.moveCategory('food', -1);
  equal((await names(store))[0], '飲食');
  await store.hideCategory('social', true);
  await store.moveCategory('drink', -1);
  equal((await store.listCategories()).filter((c) => !c.hidden).map((c) => c.name).slice(0, 2), ['手搖', '飲食']);
}));
test('用過的項目只能隱藏，紀錄會保留；沒用過的可以刪除', withStore(async (store) => {
  await store.saveRecord({ date: '2026-12-21', amount: 150, categoryId: 'food', note: '' });
  await throws(() => store.deleteCategory('food'), '這個項目只能隱藏，不能刪除');
  await throws(() => store.deleteCategory('subscription'), '這個項目只能隱藏，不能刪除');
  await store.hideCategory('food', true);
  await store.deleteCategory('drink');
  equal(await names(store), ['飲食', '社交', '約會', '訂閱費', '其他']);
  equal((await store.listRecords()).length, 1);
}));
test('至少要留一個顯示中的項目', withStore(async (store) => {
  for (const id of ['drink', 'social', 'date', 'subscription', 'other']) await store.hideCategory(id, true);
  await throws(() => store.hideCategory('food', true), '至少要留一個項目');
  await throws(() => store.deleteCategory('food'), '至少要留一個項目');
}));
