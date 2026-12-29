// 首頁：今天還可以花的餐費、本月剩餘預算、剩餘天數、今日紀錄。

import { backupStatus } from '../backup.js';
import { dailyMeal } from '../budget.js';
import { formatDate, todayKey } from '../dates.js';
import { el } from '../dom.js';
import { formatAmount, sortNewestFirst, totals } from '../records.js';
import { rowMaker } from './record-row.js';

export async function homeView({ store, go }) {
  const today = todayKey();
  const [data, lastBackup] = await Promise.all([store.loadAll(), store.lastBackup()]);
  const mealIds = new Set(data.categories.filter((c) => c.isMeal).map((c) => c.id));
  const meal = dailyMeal({ ...data, today, mealIds });
  const records = sortNewestFirst([...data.records, ...data.incomes].filter((r) => r.date === today));
  const backup = backupStatus(lastBackup, [...data.records, ...data.incomes]);
  const row = rowMaker(data, (r) => go(`#/edit/${r.id}`));

  return el('div', { class: 'page with-cta' },
    el('p', { class: 'muted' }, formatDate(today)),
    backup.overdue ? el('a', { class: 'reminder', href: '#/settings' }, `${backup.text}，點這裡備份`) : null,
    meal.status === 'no-budget' ? noBudget(records) : hero(meal),
    el('section', {},
      el('h2', {}, '今日紀錄'),
      records.length ? records.map(row) : el('p', { class: 'muted empty' }, '今天還沒有紀錄')
    ),
    backup.overdue ? null : el('p', { class: 'muted small backup-line' }, backup.text),
    el('div', { class: 'cta-bar' }, el('a', { class: 'button primary', href: '#/add' }, '＋ 記一筆'))
  );
}

function hero(meal) {
  const over = meal.status === 'today-over';
  const number = { ok: meal.left, 'today-over': -meal.left, 'month-over': 0 }[meal.status];
  return el('section', { class: 'hero' },
    el('h1', {}, over ? '今天的餐費超出' : '今天還可以花的餐費'),
    el('p', { class: over ? 'hero-number danger-text' : 'hero-number' }, formatAmount(number)),
    el('p', { class: 'muted' }, `今日額度 ${formatAmount(meal.quota)}，已花 ${formatAmount(meal.mealToday)}`),
    meal.remaining < 0
      ? el('p', { class: 'notice' }, `這個月已經超支 ${formatAmount(-meal.remaining)} 元`)
      : null,
    el('div', { class: 'stats' },
      el('div', { class: 'card' },
        el('span', { class: 'muted small' }, '本月剩餘預算'),
        el('strong', {}, meal.remaining < 0 ? `−${formatAmount(-meal.remaining)}` : formatAmount(meal.remaining))),
      el('div', { class: 'card' },
        el('span', { class: 'muted small' }, '剩餘天數'),
        el('strong', {}, `${meal.daysLeft} 天`))
    )
  );
}

function noBudget(records) {
  return el('section', { class: 'hero' },
    el('h1', {}, '今天已花'),
    el('p', { class: 'hero-number' }, formatAmount(totals(records).expense)),
    el('p', { class: 'muted' }, '設定本月預算後，這裡會顯示今天還可以花多少餐費。'),
    el('a', { class: 'button gap-top', href: '#/budget/edit' }, '設定本月預算')
  );
}
