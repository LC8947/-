// 一筆紀錄（支出或收入）的顯示方式，首頁、紀錄頁、行事曆共用。

import { INCOME } from '../categories.js';
import { monthOf, todayKey } from '../dates.js';
import { el } from '../dom.js';
import { iconTile } from '../icons.js';
import { formatAmount, isIncome, totals } from '../records.js';
import { isActive } from '../subscriptions.js';

/** 準備好項目和訂閱資料，回傳「把紀錄變成一列」的函式 */
export function rowMaker({ categories, subs }, onOpen) {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const subById = new Map(subs.map((s) => [s.id, s]));

  return (record) => {
    if (isIncome(record)) return incomeRow(record, onOpen);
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

function incomeRow(income, onOpen) {
  let detail = INCOME.name;
  if (income.toBudget) detail += income.date > todayKey() ? '・到了那天加進預算' : '・加進預算';
  return el('button', { type: 'button', class: 'row', onclick: () => onOpen(income) },
    iconTile(INCOME),
    el('span', { class: 'row-text' },
      el('span', { class: 'row-title' }, income.note || INCOME.name),
      income.note || income.toBudget ? el('span', { class: 'muted small' }, detail) : null
    ),
    el('span', { class: 'row-amount income-text' }, `＋${formatAmount(income.amount)}`)
  );
}

/** 一天的合計，支出和收入分開；沒有的不顯示 */
export function dayTotal(items) {
  const { expense, income } = totals(items);
  return el('span', { class: 'day-total' },
    income ? el('span', { class: 'income-text' }, `＋${formatAmount(income)}`) : null,
    expense ? el('span', {}, formatAmount(expense)) : null);
}
