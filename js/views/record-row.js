// 一筆紀錄的顯示方式，首頁和紀錄頁共用。

import { el } from '../dom.js';
import { iconTile } from '../icons.js';
import { formatAmount } from '../records.js';

export function recordRow(record, category, onOpen) {
  return el('button', { type: 'button', class: 'row', onclick: () => onOpen(record) },
    iconTile(category),
    el('span', { class: 'row-text' },
      el('span', { class: 'row-title' }, record.note || category.name),
      record.note ? el('span', { class: 'muted small' }, category.name) : null
    ),
    el('span', { class: 'row-amount' }, formatAmount(record.amount))
  );
}
