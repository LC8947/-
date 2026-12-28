// 一筆紀錄的顯示方式，首頁、紀錄頁、行事曆共用。

import { monthOf } from '../dates.js';
import { el } from '../dom.js';
import { iconTile } from '../icons.js';
import { formatAmount } from '../records.js';
import { isActive } from '../subscriptions.js';

/** 準備好項目和訂閱資料，回傳「把紀錄變成一列」的函式 */
export function rowMaker({ categories, subs }, onOpen) {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const subById = new Map(subs.map((s) => [s.id, s]));

  return (record) => {
    const category = categoryById.get(record.categoryId);
    const sub = subById.get(record.subscriptionId);
    const cancelled = sub && !isActive(sub, monthOf(record.date));
    const detail = `${category.name}${cancelled ? '・已取消，不計入預算' : ''}`;
    return el('button', { type: 'button', class: 'row', onclick: () => onOpen(record) },
      iconTile(category),
      el('span', { class: 'row-text' },
        el('span', { class: 'row-title' }, record.note || category.name),
        record.note || cancelled ? el('span', { class: 'muted small' }, detail) : null
      ),
      el('span', { class: 'row-amount' }, formatAmount(record.amount))
    );
  };
}
