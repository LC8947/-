// 首頁。第二階段會把最上方換成「今天還可以花的餐費」。

import { el } from '../dom.js';
import { formatDate, todayKey } from '../dates.js';
import { formatAmount, sortNewestFirst, sumAmount } from '../records.js';
import { recordRow } from './record-row.js';

export async function homeView({ store, go }) {
  const today = todayKey();
  const [categories, all] = await Promise.all([store.listCategories(), store.listRecords()]);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const records = sortNewestFirst(all.filter((r) => r.date === today));

  return el('div', { class: 'page with-cta' },
    el('p', { class: 'muted' }, formatDate(today)),
    el('section', { class: 'hero' },
      el('h1', {}, '今天已花'),
      el('p', { class: 'hero-number' }, formatAmount(sumAmount(records)))
    ),
    el('section', {},
      el('h2', {}, '今日紀錄'),
      records.length
        ? records.map((r) => recordRow(r, byId.get(r.categoryId), () => go(`#/edit/${r.id}`)))
        : el('p', { class: 'muted empty' }, '今天還沒有紀錄')
    ),
    el('div', { class: 'cta-bar' }, el('a', { class: 'button primary', href: '#/add' }, '＋ 記一筆'))
  );
}
